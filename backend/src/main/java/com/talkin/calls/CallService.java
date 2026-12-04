package com.talkin.calls;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import com.talkin.chat.ChatEvent;
import com.talkin.chat.ChatEvents;
import com.talkin.chat.ChatService;
import com.talkin.chat.PresenceService;
import com.talkin.chat.StartChatService;
import com.talkin.users.Avatar;
import com.talkin.users.AvatarProvider;
import com.talkin.users.FollowRepository;
import com.talkin.users.ModerationService;
import com.talkin.users.RelationEnded;
import com.talkin.users.User;
import com.talkin.users.UserNotFoundException;
import com.talkin.users.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class CallService {

    public static final Duration RING_TIMEOUT = Duration.ofSeconds(30);
    public static final Duration OFFLINE_TIMEOUT = Duration.ofSeconds(30);
    public static final int MAX_SIGNAL_BYTES = 16 * 1024;
    private static final Set<String> SIGNAL_KINDS = Set.of("offer", "answer", "ice");

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record IceServer(List<String> urls, String username, String credential) {}

    public record UserCard(Long id, String displayName, Avatar avatar) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CallView(Long callId, Long conversationId, Call.State state, String endReason, Long callerId,
                           Long calleeId, Instant startedAt, Instant answeredAt, Instant endedAt,
                           UserCard otherUser, List<IceServer> iceServers) {}

    public record Started(Call call, boolean calleeBusy) {}

    private final CallRepository calls;
    private final ChatService chat;
    private final StartChatService startChat;
    private final ChatEvents events;
    private final UserRepository users;
    private final FollowRepository follows;
    private final ModerationService moderation;
    private final AvatarProvider avatars;
    private final PresenceService presence;
    private final Clock clock;
    private final List<String> stun;
    private final List<String> turn;
    private final String turnUser;
    private final String turnCredential;
    private final Map<Long, Instant> offlineSince = new ConcurrentHashMap<>();

    public CallService(CallRepository calls, ChatService chat, StartChatService startChat, ChatEvents events,
                       UserRepository users, FollowRepository follows, ModerationService moderation,
                       AvatarProvider avatars, PresenceService presence, Clock clock,
                       @Value("${talkin.calls.stun:stun:stun.l.google.com:19302}") String stun,
                       @Value("${talkin.calls.turn:}") String turn,
                       @Value("${talkin.calls.turn-username:}") String turnUser,
                       @Value("${talkin.calls.turn-credential:}") String turnCredential) {
        this.calls = calls;
        this.chat = chat;
        this.startChat = startChat;
        this.events = events;
        this.users = users;
        this.follows = follows;
        this.moderation = moderation;
        this.avatars = avatars;
        this.presence = presence;
        this.clock = clock;
        this.stun = split(stun);
        this.turn = split(turn);
        this.turnUser = turnUser;
        this.turnCredential = turnCredential;
    }

    private static List<String> split(String csv) {
        return Arrays.stream(csv.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    public List<IceServer> iceServers() {
        List<IceServer> out = new ArrayList<>();
        if (!stun.isEmpty()) out.add(new IceServer(stun, null, null));
        if (!turn.isEmpty()) {
            out.add(new IceServer(turn, turnUser.isBlank() ? null : turnUser,
                    turnCredential.isBlank() ? null : turnCredential));
        }
        return out;
    }

    @Transactional
    public Started start(Long me, Long other) {
        if (other == null || !users.existsActiveById(other)) throw new UserNotFoundException(other);
        if (me.equals(other)) throw api(HttpStatus.BAD_REQUEST, "SELF_CALL", "Cannot call yourself");
        expireStale();
        if (moderation.isBlocked(me, other) || moderation.isBlocked(other, me)) throw new ChatService.BlockedException();
        if (!follows.existsByFollowerIdAndFollowedId(me, other) || !follows.existsByFollowerIdAndFollowedId(other, me)) {
            throw api(HttpStatus.FORBIDDEN, "NOT_MUTUAL", "Both of you must follow each other to call");
        }
        if (!calls.findLiveFor(me).isEmpty()) throw api(HttpStatus.CONFLICT, "BUSY", "You are already in a call");
        boolean calleeBusy = !calls.findLiveFor(other).isEmpty();
        Long conversationId = startChat.start(me, other).conversationId();
        Call c = calls.save(new Call(me, other, conversationId, clock.instant()));
        if (calleeBusy) {
            finish(c, Call.BUSY, false);
            return new Started(c, true);
        }
        User caller = users.findById(me).orElseThrow(() -> new UserNotFoundException(me));
        Map<String, Object> data = new HashMap<>();
        data.put("callId", c.getId());
        data.put("conversationId", conversationId);
        data.put("caller", card(caller));
        events.publish(new ChatEvent(ChatEvent.CALL_INCOMING, conversationId, me, List.of(other), data));
        return new Started(c, false);
    }

    @Transactional
    public Call accept(Long me, Long id) {
        expireStale();
        Call c = require(id);
        if (!c.getCalleeId().equals(me)) throw notAllowed();
        requireState(c, Call.State.RINGING);
        c.answer(clock.instant());
        calls.save(c);
        publishState(c);
        return c;
    }

    @Transactional
    public Call decline(Long me, Long id) {
        expireStale();
        Call c = require(id);
        if (!c.getCalleeId().equals(me)) throw notAllowed();
        requireState(c, Call.State.RINGING);
        finish(c, Call.DECLINED, true);
        return c;
    }

    @Transactional
    public Call cancel(Long me, Long id) {
        expireStale();
        Call c = require(id);
        if (!c.getCallerId().equals(me)) throw notAllowed();
        if (c.getState() == Call.State.ENDED) return c;
        requireState(c, Call.State.RINGING);
        finish(c, Call.CANCELLED, true);
        return c;
    }

    @Transactional
    public Call end(Long me, Long id) {
        expireStale();
        Call c = require(id);
        if (!c.isParty(me)) throw notAllowed();
        if (c.getState() == Call.State.ENDED) return c;
        requireState(c, Call.State.ACTIVE);
        finish(c, Call.COMPLETED, true);
        return c;
    }

    @Transactional
    public Call failed(Long me, Long id) {
        expireStale();
        Call c = require(id);
        if (!c.isParty(me)) throw notAllowed();
        if (c.getState() != Call.State.ENDED) finish(c, Call.FAILED, true);
        return c;
    }

    @Transactional
    public Optional<CallView> active(Long me) {
        expireStale();
        return calls.findLiveFor(me).stream().findFirst().map(c -> {
            Long otherId = c.otherParty(me);
            UserCard other = users.findById(otherId).map(this::card)
                    .orElse(new UserCard(otherId, "Deleted user", null));
            return new CallView(c.getId(), c.getConversationId(), c.getState(), c.getEndReason(), c.getCallerId(),
                    c.getCalleeId(), c.getStartedAt(), c.getAnsweredAt(), c.getEndedAt(), other, iceServers());
        });
    }

    public CallView view(Call c) {
        return new CallView(c.getId(), c.getConversationId(), c.getState(), c.getEndReason(), c.getCallerId(),
                c.getCalleeId(), c.getStartedAt(), c.getAnsweredAt(), c.getEndedAt(), null, null);
    }

    /** Forwards opaque signalling data to the other party; anything invalid is dropped silently. */
    @Transactional(readOnly = true)
    public void relay(Long me, Long callId, String kind, JsonNode data) {
        if (callId == null || kind == null || !SIGNAL_KINDS.contains(kind) || data == null) return;
        if (data.toString().getBytes(StandardCharsets.UTF_8).length > MAX_SIGNAL_BYTES) return;
        Call c = calls.findById(callId).orElse(null);
        if (c == null || !c.isParty(me) || c.getState() == Call.State.ENDED) return;
        Map<String, Object> payload = new HashMap<>();
        payload.put("callId", callId);
        payload.put("kind", kind);
        payload.put("data", data);
        payload.put("from", me);
        events.publish(new ChatEvent(ChatEvent.CALL_SIGNAL, c.getConversationId(), me,
                List.of(c.otherParty(me)), payload));
    }

    @EventListener
    @Transactional
    public void onRelationEnded(RelationEnded e) {
        for (Call c : calls.findLiveFor(e.userA())) {
            if (c.getState() == Call.State.RINGING && c.isParty(e.userB())) finish(c, Call.CANCELLED, true);
        }
    }

    @Scheduled(fixedDelayString = "${talkin.calls.sweep-ms:5000}")
    @Transactional
    public void sweep() {
        expireStale();
        Instant now = clock.instant();
        for (Call c : calls.findByState(Call.State.ACTIVE)) {
            if (presence.hasSocket(c.getCallerId()) || presence.hasSocket(c.getCalleeId())) {
                offlineSince.remove(c.getId());
                continue;
            }
            Instant since = offlineSince.putIfAbsent(c.getId(), now);
            if (since != null && !now.isBefore(since.plus(OFFLINE_TIMEOUT))) finish(c, Call.COMPLETED, true);
        }
    }

    private void expireStale() {
        Instant cutoff = clock.instant().minus(RING_TIMEOUT);
        for (Call c : calls.findByStateAndStartedAtLessThanEqual(Call.State.RINGING, cutoff)) {
            finish(c, Call.NO_ANSWER, true);
        }
    }

    private void finish(Call c, String reason, boolean notify) {
        Instant now = clock.instant();
        c.end(reason, now);
        calls.save(c);
        offlineSince.remove(c.getId());
        long duration = c.getAnsweredAt() == null ? 0 : Duration.between(c.getAnsweredAt(), now).toMillis();
        chat.addCallLog(c.getConversationId(), c.getCallerId(), c.getId(), reason, duration, now);
        if (notify) publishState(c);
    }

    private void publishState(Call c) {
        Map<String, Object> data = new HashMap<>();
        data.put("callId", c.getId());
        data.put("state", c.getState());
        data.put("endReason", c.getEndReason());
        data.put("callerId", c.getCallerId());
        data.put("calleeId", c.getCalleeId());
        data.put("answeredAt", c.getAnsweredAt());
        events.publish(new ChatEvent(ChatEvent.CALL_STATE, c.getConversationId(), c.getCallerId(),
                List.of(c.getCallerId(), c.getCalleeId()), data));
    }

    private UserCard card(User u) {
        String name = u.getDisplayName() == null || u.getDisplayName().isBlank() ? u.getUsername() : u.getDisplayName();
        return new UserCard(u.getId(), name, avatars.avatarFor(u));
    }

    private Call require(Long id) {
        return calls.findById(id).orElseThrow(() -> api(HttpStatus.NOT_FOUND, "CALL_NOT_FOUND", "Call not found"));
    }

    private void requireState(Call c, Call.State expected) {
        if (c.getState() != expected) {
            throw api(HttpStatus.CONFLICT, "INVALID_STATE", "Call is " + c.getState() + ", not " + expected);
        }
    }

    private static ChatService.ApiException notAllowed() {
        return api(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "You cannot do this on this call");
    }

    private static ChatService.ApiException api(HttpStatus status, String code, String message) {
        return new ChatService.ApiException(status, code, message);
    }
}
