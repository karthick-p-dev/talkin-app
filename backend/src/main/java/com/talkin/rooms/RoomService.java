package com.talkin.rooms;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.talkin.calls.CallService;
import com.talkin.rooms.Room.JoinPolicy;
import com.talkin.rooms.RoomMember.Role;
import com.talkin.users.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class RoomService {

    static final int MAX_SIGNAL_BYTES = 16 * 1024;
    static final Set<String> SIGNAL_KINDS = Set.of("offer", "answer", "ice");
    static final Duration EXPIRY_WARNING = Duration.ofMinutes(5);
    static final int SEATS = 10;
    static final int WATCHERS = 10;
    static final int PAGE_SIZE = 20;
    static final int DAILY_ROOMS = 5;
    static final int MAX_TOPIC = 60;
    static final int MAX_BODY = 500;
    static final int MAX_CLIENT_ID = 64;
    static final int REPORT_MESSAGES = 50;
    static final Set<String> REASONS = Set.of("spam", "rude", "sexual", "hate", "other");

    public record Face(Long userId, String displayName, String username, Avatar avatar, String country, String gender,
                       Integer age) {}
    public record MemberView(Face user, Role role, boolean handRaised, Instant joinedAt, boolean muted,
                             boolean muteLocked) {}
    public record Seated(Long userId, Instant joinedAt) {}
    public record RoomDetail(Long id, String topic, String language, JoinPolicy joinPolicy, Room.State state,
                             boolean autoAccept, boolean voice, Face host, List<MemberView> members,
                             List<MemberView> waiting, List<Seated> seated, List<CallService.IceServer> iceServers,
                             Role myRole, long seatCount, long watcherCount, Instant createdAt,
                             Instant endsAt) {}
    public record RoomItem(Long id, String topic, String language, Face host, long seatCount, long watcherCount,
                           JoinPolicy joinPolicy, boolean voice, List<Face> firstFaces, Instant endsAt) {}
    public record Page(List<RoomItem> items, int page, boolean hasMore) {}
    public record MessageView(Long id, Long roomId, Long senderId, Face sender, String body, String clientId,
                              Instant createdAt) {}
    public record MessagePage(List<MessageView> items, Long nextBefore) {}

    private final RoomRepository rooms;
    private final RoomMemberRepository members;
    private final RoomMessageRepository messages;
    private final RoomInviteRepository invites;
    private final RoomReportRepository reports;
    private final UserRepository users;
    private final BlockRepository blocks;
    private final FollowRepository follows;
    private final AvatarProvider avatars;
    private final RoomEvents events;
    private final CallService callService;
    private final ObjectMapper json;
    private final Clock clock;
    private final long maxMinutes;

    public RoomService(RoomRepository rooms, RoomMemberRepository members, RoomMessageRepository messages,
                       RoomInviteRepository invites, RoomReportRepository reports, UserRepository users,
                       BlockRepository blocks, FollowRepository follows, AvatarProvider avatars, RoomEvents events,
                       CallService callService, ObjectMapper json, Clock clock,
                       @Value("${talkin.rooms.max-minutes:60}") long maxMinutes) {
        this.rooms = rooms;
        this.members = members;
        this.messages = messages;
        this.invites = invites;
        this.reports = reports;
        this.users = users;
        this.blocks = blocks;
        this.follows = follows;
        this.avatars = avatars;
        this.events = events;
        this.callService = callService;
        this.json = json;
        this.clock = clock;
        this.maxMinutes = maxMinutes;
    }

    // ---- create, list, read

    @Transactional
    public RoomDetail create(Long me, String rawTopic, String rawLanguage, JoinPolicy policy, boolean voice) {
        users.findById(me).filter(u -> !u.isInactive()).orElseThrow(() -> new UserNotFoundException(me));
        String topic = cleanTopic(rawTopic);
        String language = rawLanguage == null ? "" : rawLanguage.trim().toLowerCase(Locale.ROOT);
        if (language.isEmpty() || language.length() > 10) throw bad("INVALID_LANGUAGE", "language is required");
        Instant now = Instant.now(clock);
        if (rooms.existsByHostIdAndState(me, Room.State.LIVE)) {
            throw new RoomException(HttpStatus.CONFLICT, "ALREADY_HOSTING", "You already host a live room");
        }
        if (rooms.countByHostIdAndCreatedAtAfter(me, now.minus(Duration.ofDays(1))) >= DAILY_ROOMS) {
            throw new RoomException(HttpStatus.TOO_MANY_REQUESTS, "ROOM_LIMIT", "You can create 5 rooms per day");
        }
        Room room = new Room(topic, language, me, policy == null ? JoinPolicy.EVERYONE : policy, now);
        room.setVoice(voice);
        room.setEndsAt(now.plus(Duration.ofMinutes(maxMinutes)));
        room = rooms.save(room);
        members.save(new RoomMember(room.getId(), me, Role.HOST, now));
        return detail(me, room);
    }

    @Transactional
    public Page list(Long me, int page) {
        expireDue();
        User viewer = users.findById(me).orElseThrow(() -> new UserNotFoundException(me));
        Set<Long> blockedWithMe = new HashSet<>(blocks.blockedIdsOf(me));
        blockedWithMe.addAll(blocks.blockerIdsOf(me));
        Set<Long> reported = new HashSet<>(reports.hiddenRoomIds());
        Set<String> langs = new HashSet<>();
        langs.addAll(csv(viewer.getNativeLang()));
        langs.addAll(csv(viewer.getLearningLangs()));

        List<Room> live = new ArrayList<>();
        for (Room r : rooms.findByState(Room.State.LIVE)) if (!reported.contains(r.getId())) live.add(r);
        Map<Long, List<RoomMember>> byRoom = new HashMap<>();
        if (!live.isEmpty()) {
            for (RoomMember m : members.findByRoomIdInAndBannedFalse(live.stream().map(Room::getId).toList())) {
                byRoom.computeIfAbsent(m.getRoomId(), k -> new ArrayList<>()).add(m);
            }
        }
        List<Room> visible = new ArrayList<>();
        for (Room r : live) {
            if (blockedWithMe.contains(r.getHostId())) continue;
            boolean hide = byRoom.getOrDefault(r.getId(), List.of()).stream()
                    .anyMatch(m -> blockedWithMe.contains(m.getUserId()));
            if (!hide) visible.add(r);
        }
        visible.sort(Comparator.comparing((Room r) -> !langs.contains(r.getLanguage()))
                .thenComparing(Room::getCreatedAt, Comparator.reverseOrder())
                .thenComparing(Room::getId, Comparator.reverseOrder()));
        int from = Math.max(0, page) * PAGE_SIZE;
        List<Room> slice = from >= visible.size() ? List.of()
                : visible.subList(from, Math.min(visible.size(), from + PAGE_SIZE));
        List<RoomItem> items = new ArrayList<>();
        for (Room r : slice) {
            List<RoomMember> all = byRoom.getOrDefault(r.getId(), List.of());
            long seats = all.stream().filter(RoomMember::isSeated).count();
            List<Face> faces = all.stream().filter(RoomMember::isSeated)
                    .sorted(Comparator.comparing((RoomMember m) -> m.getRole() != Role.HOST)
                            .thenComparing(RoomMember::getJoinedAt).thenComparing(RoomMember::getId))
                    .limit(4).map(m -> face(m.getUserId())).toList();
            items.add(new RoomItem(r.getId(), r.getTopic(), r.getLanguage(), face(r.getHostId()), seats,
                    all.size() - seats, r.getJoinPolicy(), r.isVoice(), faces, r.getEndsAt()));
        }
        return new Page(items, Math.max(0, page), from + PAGE_SIZE < visible.size());
    }

    @Transactional
    public RoomDetail get(Long me, Long id) {
        Room room = lock(id);
        Optional<RoomMember> mine = members.findByRoomIdAndUserId(id, me);
        if (mine.isPresent() && mine.get().isBanned()) throw removed();
        if (mine.isEmpty() && paired(me, room.getHostId())) throw notFound();
        return detail(me, room);
    }

    // ---- join and leave

    @Transactional
    public RoomDetail join(Long me, Long id) {
        users.findById(me).filter(u -> !u.isInactive()).orElseThrow(() -> new UserNotFoundException(me));
        Room room = lock(id);
        Optional<RoomMember> existing = members.findByRoomIdAndUserId(id, me);
        if (existing.isPresent() && existing.get().isBanned()) throw removed();
        if (!room.isLive()) throw ended();
        if (existing.isPresent()) return detail(me, room);
        if (room.getJoinPolicy() == JoinPolicy.FOLLOWING && !follows.existsByFollowerIdAndFollowedId(room.getHostId(), me)) {
            throw new RoomException(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "The host only lets in people they follow");
        }
        if (room.getJoinPolicy() == JoinPolicy.INVITE && !invites.existsByRoomIdAndUserId(id, me)) {
            throw new RoomException(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "This room is invite only");
        }
        for (RoomMember m : members.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(id)) {
            if (paired(me, m.getUserId())) {
                throw new RoomException(HttpStatus.FORBIDDEN, "BLOCKED_PAIR", "You cannot join this room");
            }
        }
        Role role;
        boolean seatNow = (!room.isVoice() || room.isAutoAccept()) && members.countSeats(id) < SEATS;
        if (seatNow) role = Role.MEMBER;
        else if (members.countWatchers(id) < WATCHERS) role = Role.WATCHER;
        else throw new RoomException(HttpStatus.CONFLICT, "ROOM_FULL", "This room is full");
        RoomMember m = members.save(new RoomMember(id, me, role, Instant.now(clock)));
        emit(room, RoomEvents.MEMBER_JOINED, me, Map.of("member", memberView(m)));
        if (room.isVoice() && role == Role.WATCHER) {
            emitManagers(room, RoomEvents.HAND_RAISED, me, Map.of("userId", me, "waiting", true));
        }
        return detail(me, room);
    }

    @Transactional
    public void leave(Long me, Long id) {
        Room room = lock(id);
        RoomMember m = members.findByRoomIdAndUserId(id, me).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.NOT_FOUND, "NOT_IN_ROOM", "You are not in this room"));
        takeOut(room, m, false);
    }

    // ---- hands and seats

    @Transactional
    public void raiseHand(Long me, Long id) {
        Room room = liveLocked(id);
        RoomMember m = watcher(room, me);
        if (m.getHandRaisedAt() == null) {
            m.setHandRaisedAt(Instant.now(clock));
            emit(room, RoomEvents.HAND_RAISED, me, Map.of("userId", me));
        }
        if (room.isAutoAccept()) fillSeats(room);
    }

    @Transactional
    public void lowerHand(Long me, Long id) {
        Room room = liveLocked(id);
        RoomMember m = watcher(room, me);
        if (m.getHandRaisedAt() != null) {
            m.setHandRaisedAt(null);
            emit(room, RoomEvents.HAND_LOWERED, me, Map.of("userId", me));
        }
    }

    @Transactional
    public void accept(Long me, Long id, Long userId) {
        Room room = liveLocked(id);
        manager(room, me);
        RoomMember target = watcher(room, userId);
        if (members.countSeats(id) >= SEATS) {
            throw new RoomException(HttpStatus.CONFLICT, "NO_FREE_SEAT", "All 10 seats are taken");
        }
        seat(room, target);
    }

    @Transactional
    public void decline(Long me, Long id, Long userId) {
        Room room = liveLocked(id);
        manager(room, me);
        RoomMember target = watcher(room, userId);
        if (room.isVoice()) {
            takeOut(room, target, false);
            events.send(RoomEvents.REMOVED, id, Map.of("userId", userId, "declined", true), List.of(userId));
            return;
        }
        if (target.getHandRaisedAt() != null) {
            target.setHandRaisedAt(null);
            emit(room, RoomEvents.HAND_LOWERED, null, Map.of("userId", userId, "declined", true));
        }
    }

    @Transactional
    public void remove(Long me, Long id, Long userId) {
        Room room = liveLocked(id);
        RoomMember actor = manager(room, me);
        if (me.equals(userId)) throw bad("INVALID_TARGET", "Use leave to leave the room");
        RoomMember target = members.findByRoomIdAndUserId(id, userId).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.NOT_FOUND, "NOT_IN_ROOM", "That person is not in this room"));
        if (target.getRole() == Role.HOST || (actor.getRole() == Role.COHOST && target.getRole() == Role.COHOST)) {
            throw new RoomException(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "You cannot remove this person");
        }
        takeOut(room, target, true);
        events.send(RoomEvents.REMOVED, id, Map.of("userId", userId), List.of(userId));
    }

    @Transactional
    public void setCohost(Long me, Long id, Long userId, boolean on) {
        Room room = liveLocked(id);
        if (!me.equals(room.getHostId())) throw notAllowed();
        RoomMember target = members.findByRoomIdAndUserId(id, userId).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.NOT_FOUND, "NOT_IN_ROOM", "That person is not in this room"));
        Role from = on ? Role.MEMBER : Role.COHOST;
        if (target.getRole() != from) throw new RoomException(HttpStatus.CONFLICT, "INVALID_ROLE", "Wrong role for this change");
        target.setRole(on ? Role.COHOST : Role.MEMBER);
        emit(room, RoomEvents.ROLE_CHANGED, null, Map.of("userId", userId, "role", target.getRole()));
    }

    @Transactional
    public RoomDetail update(Long me, Long id, String rawTopic, JoinPolicy policy) {
        Room room = liveLocked(id);
        if (!me.equals(room.getHostId())) throw notAllowed();
        if (rawTopic == null && policy == null) throw bad("INVALID_REQUEST", "Nothing to change");
        if (rawTopic != null) room.setTopic(cleanTopic(rawTopic));
        if (policy != null) {
            room.setJoinPolicy(policy);
            // Strangers in a voice room only get a seat (and see each other's network address) when the host accepts them.
            if (room.isVoice() && policy == JoinPolicy.EVERYONE) room.setAutoAccept(false);
        }
        emit(room, RoomEvents.UPDATED, null, Map.of("topic", room.getTopic(), "joinPolicy", room.getJoinPolicy(),
                "autoAccept", room.isAutoAccept()));
        return detail(me, room);
    }

    @Transactional
    public void setAutoAccept(Long me, Long id, Boolean enabled) {
        if (enabled == null) throw bad("INVALID_REQUEST", "enabled is required");
        Room room = liveLocked(id);
        if (!me.equals(room.getHostId())) throw notAllowed();
        if (enabled && room.isVoice() && room.getJoinPolicy() == JoinPolicy.EVERYONE) {
            throw bad("AUTO_ACCEPT_NEEDS_PRIVATE_ROOM", "In a voice party for everyone, the host accepts each person");
        }
        room.setAutoAccept(enabled);
        emit(room, RoomEvents.UPDATED, null, Map.of("topic", room.getTopic(), "joinPolicy", room.getJoinPolicy(),
                "autoAccept", enabled));
        if (enabled) fillSeats(room);
    }

    @Transactional
    public void invite(Long me, Long id, Long userId) {
        Room room = liveLocked(id);
        manager(room, me);
        if (userId == null || !users.existsActiveById(userId)) throw new UserNotFoundException(userId);
        if (paired(me, userId)) throw new RoomException(HttpStatus.FORBIDDEN, "BLOCKED_PAIR", "You cannot invite this person");
        if (!invites.existsByRoomIdAndUserId(id, userId)) invites.save(new RoomInvite(id, userId));
    }

    @Transactional
    public void end(Long me, Long id) {
        Room room = liveLocked(id);
        if (!me.equals(room.getHostId())) throw notAllowed();
        endRoom(room);
    }

    // ---- mute and voice signalling

    @Transactional
    public void muteSelf(Long me, Long id, boolean mute) {
        Room room = liveLocked(id);
        RoomMember m = seated(room, me);
        if (!mute && m.isMuteLocked()) {
            throw new RoomException(HttpStatus.FORBIDDEN, "MUTE_LOCKED", "The host locked your microphone");
        }
        m.setMuted(mute);
        emitMic(room, m, me);
    }

    @Transactional
    public void muteOther(Long me, Long id, Long userId, boolean mute, boolean lock) {
        Room room = liveLocked(id);
        RoomMember actor = manager(room, me);
        if (me.equals(userId)) throw bad("INVALID_TARGET", "Use me/mute or me/unmute for yourself");
        RoomMember target = seated(room, userId);
        if (target.getRole() == Role.HOST
                || (actor.getRole() == Role.COHOST && target.getRole() == Role.COHOST)) throw notAllowed();
        target.setMuted(mute);
        target.setMuteLocked(mute && lock);
        emitMic(room, target, me);
    }

    /** Forwards opaque WebRTC data between two seated people of one live voice room; anything else is dropped. */
    @Transactional(readOnly = true)
    public void relay(Long me, Long roomId, Long to, String kind, JsonNode data) {
        if (roomId == null || to == null || to.equals(me) || kind == null || !SIGNAL_KINDS.contains(kind) || data == null) return;
        if (data.toString().getBytes(StandardCharsets.UTF_8).length > MAX_SIGNAL_BYTES) return;
        Room room = rooms.findById(roomId).orElse(null);
        if (room == null || !room.isLive() || !room.isVoice()) return;
        RoomMember a = members.findByRoomIdAndUserId(roomId, me).filter(x -> !x.isBanned() && x.isSeated()).orElse(null);
        RoomMember b = members.findByRoomIdAndUserId(roomId, to).filter(x -> !x.isBanned() && x.isSeated()).orElse(null);
        if (a == null || b == null || paired(me, to)) return;
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("from", me);
        payload.put("kind", kind);
        payload.put("data", data);
        events.send(RoomEvents.SIGNAL, roomId, payload, List.of(to));
    }

    // ---- chat

    @Transactional
    public MessageView send(Long me, Long id, String rawBody, String clientId) {
        Room room = lock(id);
        RoomMember m = members.findByRoomIdAndUserId(id, me).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.FORBIDDEN, "NOT_IN_ROOM", "You are not in this room"));
        if (!room.isLive()) throw ended();
        if (!m.isSeated()) {
            throw new RoomException(HttpStatus.FORBIDDEN, "WATCHER_READ_ONLY", "Watchers cannot write in the room");
        }
        if (m.isMuted() && !room.isVoice()) {
            throw new RoomException(HttpStatus.FORBIDDEN, "MUTED", "You are muted in this room");
        }
        String body = rawBody == null ? "" : rawBody.trim();
        if (body.isEmpty() || body.length() > MAX_BODY) throw bad("INVALID_MESSAGE", "Message must be 1 to 500 characters");
        if (clientId != null && clientId.length() > MAX_CLIENT_ID) throw bad("INVALID_MESSAGE", "clientId too long");
        if (clientId != null) {
            Optional<RoomMessage> dup = messages.findFirstByRoomIdAndSenderIdAndClientId(id, me, clientId);
            if (dup.isPresent()) return messageView(dup.get());
        }
        RoomMessage msg = messages.save(new RoomMessage(id, me, body, clientId, Instant.now(clock)));
        MessageView view = messageView(msg);
        emit(room, RoomEvents.MESSAGE, me, Map.of("message", view));
        return view;
    }

    @Transactional(readOnly = true)
    public MessagePage history(Long me, Long id, Long before, Integer limit) {
        rooms.findById(id).orElseThrow(RoomService::notFound);
        members.findByRoomIdAndUserId(id, me).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.FORBIDDEN, "NOT_IN_ROOM", "You are not in this room"));
        int size = limit == null ? 50 : Math.max(1, Math.min(limit, 100));
        List<RoomMessage> picked = new ArrayList<>();
        Long cursor = before;
        boolean more = false;
        while (picked.size() <= size) {
            List<RoomMessage> chunk = messages.page(id, cursor, PageRequest.of(0, 100));
            if (chunk.isEmpty()) break;
            for (RoomMessage m : chunk) {
                if (!paired(me, m.getSenderId())) picked.add(m);
            }
            cursor = chunk.get(chunk.size() - 1).getId();
            if (chunk.size() < 100) break;
        }
        if (picked.size() > size) {
            more = true;
            picked = new ArrayList<>(picked.subList(0, size));
        }
        Long next = more ? picked.get(picked.size() - 1).getId() : null;
        List<MessageView> items = new ArrayList<>();
        for (int i = picked.size() - 1; i >= 0; i--) items.add(messageView(picked.get(i)));
        return new MessagePage(items, next);
    }

    @Transactional
    public void report(Long me, Long id, String reason, Long memberId) {
        Room room = rooms.findById(id).orElseThrow(RoomService::notFound);
        members.findByRoomIdAndUserId(id, me).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.FORBIDDEN, "NOT_IN_ROOM", "You are not in this room"));
        String r = reason == null ? "" : reason.trim().toLowerCase(Locale.ROOT);
        if (!REASONS.contains(r)) throw bad("INVALID_REASON", "reason must be spam, rude, sexual, hate or other");
        if (memberId != null && (memberId.equals(me) || members.findByRoomIdAndUserId(id, memberId).isEmpty())) {
            throw bad("INVALID_MEMBER", "memberId must be someone else in this room");
        }
        if (reports.existsByRoomIdAndReporterId(id, me)) {
            throw new RoomException(HttpStatus.CONFLICT, "ALREADY_REPORTED", "Already reported");
        }
        List<Map<String, Object>> last = new ArrayList<>();
        for (RoomMessage m : messages.page(id, null, PageRequest.of(0, REPORT_MESSAGES))) {
            last.add(Map.of("id", m.getId(), "senderId", m.getSenderId(), "body", m.getBody(),
                    "createdAt", m.getCreatedAt().toString()));
        }
        Collections.reverse(last);
        String snapshot;
        try {
            snapshot = json.writeValueAsString(last);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        reports.save(new RoomReport(room.getId(), me, memberId, r, snapshot, Instant.now(clock)));
    }

    // ---- account deletion

    @Transactional
    public void purgeUser(Long userId) {
        for (Room r : rooms.findByHostId(userId)) {
            messages.deleteByRoomId(r.getId());
            invites.deleteByRoomId(r.getId());
            reports.deleteByRoomId(r.getId());
            members.deleteByRoomId(r.getId());
            rooms.delete(r);
        }
        rooms.flush();
        for (RoomMember m : members.findByUserId(userId)) {
            Room room = rooms.findForUpdate(m.getRoomId()).orElse(null);
            if (room != null && room.isLive() && !m.isBanned()) takeOut(room, m, false);
            else members.delete(m);
        }
        members.flush();
        messages.deleteBySenderId(userId);
        invites.deleteByUserId(userId);
        reports.deleteByReporterId(userId);
    }

    // ---- internals

    private void takeOut(Room room, RoomMember m, boolean ban) {
        boolean wasSeated = m.isSeated();
        Role old = m.getRole();
        Long userId = m.getUserId();
        if (ban) m.ban();
        else members.delete(m);
        members.flush();
        emit(room, RoomEvents.MEMBER_LEFT, userId, Map.of("userId", userId));
        if (!wasSeated) return;
        if (old == Role.HOST) {
            List<RoomMember> seated = members.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(room.getId()).stream()
                    .filter(RoomMember::isSeated).toList();
            Optional<RoomMember> next = seated.stream().filter(x -> x.getRole() == Role.COHOST).findFirst()
                    .or(() -> seated.stream().findFirst());
            if (next.isEmpty()) {
                endRoom(room);
                return;
            }
            next.get().setRole(Role.HOST);
            room.setHostId(next.get().getUserId());
            emit(room, RoomEvents.ROLE_CHANGED, null, Map.of("userId", next.get().getUserId(), "role", Role.HOST));
        }
        if (members.countSeats(room.getId()) == 0) {
            endRoom(room);
            return;
        }
        if (room.isAutoAccept()) {
            fillSeats(room);
        } else {
            List<Long> bosses = new ArrayList<>();
            for (RoomMember x : members.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(room.getId())) {
                if (x.getRole() == Role.HOST || x.getRole() == Role.COHOST) bosses.add(x.getUserId());
            }
            events.send(RoomEvents.SEAT_FREE, room.getId(), Map.of("seatCount", members.countSeats(room.getId())), bosses);
        }
    }

    private void fillSeats(Room room) {
        while (members.countSeats(room.getId()) < SEATS) {
            List<RoomMember> hands = room.isVoice() ? waiting(room.getId()) : members.handsUp(room.getId());
            if (hands.isEmpty()) return;
            seat(room, hands.get(0));
            members.flush();
        }
    }

    private void seat(Room room, RoomMember m) {
        m.setRole(Role.MEMBER);
        m.setHandRaisedAt(null);
        m.setJoinedAt(Instant.now(clock));
        emit(room, RoomEvents.ROLE_CHANGED, null, Map.of("userId", m.getUserId(), "role", Role.MEMBER));
    }

    private void endRoom(Room room) {
        endRoom(room, null);
    }

    private void endRoom(Room room, String reason) {
        room.end(Instant.now(clock));
        emit(room, RoomEvents.ENDED, null, reason == null ? Map.of() : Map.of("reason", reason));
    }

    private void emit(Room room, String type, Long actor, Map<String, Object> payload) {
        List<Long> to = new ArrayList<>();
        for (RoomMember m : members.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(room.getId())) {
            if (actor == null || !paired(actor, m.getUserId())) to.add(m.getUserId());
        }
        events.send(type, room.getId(), payload, to);
    }

    private void emitManagers(Room room, String type, Long actor, Map<String, Object> payload) {
        List<Long> to = new ArrayList<>();
        for (RoomMember m : members.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(room.getId())) {
            if ((m.getRole() == Role.HOST || m.getRole() == Role.COHOST) && !paired(actor, m.getUserId())) to.add(m.getUserId());
        }
        events.send(type, room.getId(), payload, to);
    }

    private void emitMic(Room room, RoomMember m, Long by) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("userId", m.getUserId());
        p.put("muted", m.isMuted());
        p.put("locked", m.isMuteLocked());
        p.put("byUserId", by);
        emit(room, RoomEvents.MIC, null, p);
    }

    private List<RoomMember> waiting(Long roomId) {
        return members.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(roomId).stream()
                .filter(x -> x.getRole() == Role.WATCHER)
                .sorted(Comparator.comparing((RoomMember x) -> x.getHandRaisedAt() == null)
                        .thenComparing(x -> x.getHandRaisedAt() == null ? x.getJoinedAt() : x.getHandRaisedAt())
                        .thenComparing(RoomMember::getId))
                .toList();
    }

    private RoomMember seated(Room room, Long userId) {
        RoomMember m = members.findByRoomIdAndUserId(room.getId(), userId).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.NOT_FOUND, "NOT_IN_ROOM", "That person is not in this room"));
        if (!m.isSeated()) throw new RoomException(HttpStatus.CONFLICT, "NOT_SEATED", "Only seated people can do this");
        return m;
    }

    private Room lock(Long id) {
        Room room = rooms.findForUpdate(id).orElseThrow(RoomService::notFound);
        if (room.isLive() && room.getEndsAt() != null && !room.getEndsAt().isAfter(Instant.now(clock))) {
            endRoom(room, "time_up");
        }
        return room;
    }

    @Scheduled(fixedDelayString = "${talkin.rooms.sweep-ms:30000}")
    @Transactional
    public void sweep() {
        expireDue();
        Instant now = Instant.now(clock);
        for (Long id : rooms.liveToWarnBy(now.plus(EXPIRY_WARNING))) {
            Room room = lock(id);
            if (!room.isLive() || room.isExpiringSent()) continue;
            room.setExpiringSent(true);
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("roomId", room.getId());
            p.put("endsAt", room.getEndsAt());
            emit(room, RoomEvents.EXPIRING, null, p);
        }
    }

    private void expireDue() {
        for (Long id : rooms.liveEndingBy(Instant.now(clock))) lock(id);
    }

    private Room liveLocked(Long id) {
        Room room = lock(id);
        if (!room.isLive()) throw ended();
        return room;
    }

    private RoomMember manager(Room room, Long me) {
        RoomMember m = members.findByRoomIdAndUserId(room.getId(), me).filter(x -> !x.isBanned()).orElseThrow(RoomService::notAllowed);
        if (m.getRole() != Role.HOST && m.getRole() != Role.COHOST) throw notAllowed();
        return m;
    }

    private RoomMember watcher(Room room, Long userId) {
        RoomMember m = members.findByRoomIdAndUserId(room.getId(), userId).filter(x -> !x.isBanned())
                .orElseThrow(() -> new RoomException(HttpStatus.NOT_FOUND, "NOT_IN_ROOM", "That person is not in this room"));
        if (m.getRole() != Role.WATCHER) throw new RoomException(HttpStatus.CONFLICT, "NOT_WATCHER", "Only watchers can do this");
        return m;
    }

    private boolean paired(Long a, Long b) {
        return !a.equals(b) && (blocks.existsByBlockerIdAndBlockedId(a, b) || blocks.existsByBlockerIdAndBlockedId(b, a));
    }

    private RoomDetail detail(Long me, Room room) {
        List<RoomMember> all = members.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(room.getId());
        long seats = all.stream().filter(RoomMember::isSeated).count();
        Role mine = all.stream().filter(m -> m.getUserId().equals(me)).map(RoomMember::getRole).findFirst().orElse(null);
        List<MemberView> views = all.stream().filter(m -> !paired(me, m.getUserId()))
                .sorted(Comparator.comparing((RoomMember m) -> m.getRole() == Role.WATCHER)
                        .thenComparing(m -> m.getRole() != Role.HOST).thenComparing(RoomMember::getJoinedAt))
                .map(this::memberView).toList();
        List<MemberView> waiting = all.stream().filter(m -> m.getRole() == Role.WATCHER && !paired(me, m.getUserId()))
                .map(this::memberView).toList();
        List<Seated> seated = all.stream().filter(m -> m.isSeated() && !paired(me, m.getUserId()))
                .map(m -> new Seated(m.getUserId(), m.getJoinedAt())).toList();
        List<CallService.IceServer> ice = room.isVoice() ? callService.iceServers() : List.of();
        return new RoomDetail(room.getId(), room.getTopic(), room.getLanguage(), room.getJoinPolicy(), room.getState(),
                room.isAutoAccept(), room.isVoice(), face(room.getHostId()), views, waiting, seated, ice, mine, seats,
                all.size() - seats, room.getCreatedAt(), room.getEndsAt());
    }

    private MemberView memberView(RoomMember m) {
        return new MemberView(face(m.getUserId()), m.getRole(), m.getHandRaisedAt() != null, m.getJoinedAt(), m.isMuted(),
                m.isMuteLocked());
    }

    private MessageView messageView(RoomMessage m) {
        return new MessageView(m.getId(), m.getRoomId(), m.getSenderId(), face(m.getSenderId()), m.getBody(),
                m.getClientId(), m.getCreatedAt());
    }

    private Face face(Long id) {
        return users.findById(id).map(u -> new Face(u.getId(), u.getDisplayName(), u.getUsername(), avatars.avatarFor(u),
                u.getCountry(), u.getGender(), ProfileService.ageOf(u.getBirthYear())))
                .orElse(new Face(id, "Deleted user", "deleted", null, null, null, null));
    }

    private static Set<String> csv(String v) {
        Set<String> out = new HashSet<>();
        if (v != null) for (String s : v.split(",")) if (!s.isBlank()) out.add(s.trim().toLowerCase(Locale.ROOT));
        return out;
    }

    private static String cleanTopic(String raw) {
        String t = raw == null ? "" : raw.trim();
        if (t.isEmpty() || t.length() > MAX_TOPIC) throw bad("INVALID_TOPIC", "Topic must be 1 to 60 characters");
        return t;
    }

    private static RoomException bad(String code, String msg) {
        return new RoomException(HttpStatus.BAD_REQUEST, code, msg);
    }

    private static RoomException notFound() {
        return new RoomException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Room not found");
    }

    private static RoomException notAllowed() {
        return new RoomException(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "You are not allowed to do this");
    }

    private static RoomException removed() {
        return new RoomException(HttpStatus.FORBIDDEN, "REMOVED", "You were removed from this room");
    }

    private static RoomException ended() {
        return new RoomException(HttpStatus.CONFLICT, "ROOM_ENDED", "This room has ended");
    }
}
