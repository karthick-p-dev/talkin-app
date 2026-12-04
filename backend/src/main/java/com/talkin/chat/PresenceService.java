package com.talkin.chat;

import com.talkin.users.FollowRepository;
import com.talkin.users.ModerationService;
import com.talkin.users.User;
import com.talkin.users.UserNotFoundException;
import com.talkin.users.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class PresenceService {

    public record Presence(boolean online, Instant lastSeenAt) {}

    private static final Duration RECENT = Duration.ofSeconds(30);

    private final Map<Long, Integer> sockets = new ConcurrentHashMap<>();
    private final UserRepository users;
    private final FollowRepository follows;
    private final ModerationService moderation;
    private final ConversationParticipantRepository participants;
    private final ChatEvents events;
    private final Clock clock;

    public PresenceService(UserRepository users, FollowRepository follows, ModerationService moderation,
                           ConversationParticipantRepository participants, ChatEvents events, Clock clock) {
        this.users = users;
        this.follows = follows;
        this.moderation = moderation;
        this.participants = participants;
        this.events = events;
        this.clock = clock;
    }

    @Transactional
    public void touch(Long userId) {
        users.findById(userId).ifPresent(u -> {
            u.setLastSeenAt(clock.instant());
            users.save(u);
        });
    }

    public void connected(Long userId) {
        if (sockets.merge(userId, 1, Integer::sum) == 1) announce(userId, true);
    }

    public void disconnected(Long userId) {
        Integer left = sockets.compute(userId, (k, v) -> v == null || v <= 1 ? null : v - 1);
        if (left == null) {
            touch(userId);
            announce(userId, false);
        }
    }

    public boolean hasSocket(Long userId) {
        return sockets.containsKey(userId);
    }

    @Transactional(readOnly = true)
    public Presence view(Long viewerId, Long targetId) {
        User target = users.findById(targetId).filter(u -> !u.isInactive())
                .orElseThrow(() -> new UserNotFoundException(targetId));
        if (!viewerId.equals(targetId) && !canSee(viewerId, target)) return new Presence(false, null);
        return new Presence(isOnline(target), target.getLastSeenAt());
    }

    @Transactional(readOnly = true)
    public Map<Long, Boolean> bulkOnline(Long viewerId, java.util.Collection<Long> ids) {
        Map<Long, Boolean> out = new java.util.LinkedHashMap<>();
        for (Long id : ids) out.put(id, online(viewerId, id));
        return out;
    }

    @Transactional(readOnly = true)
    public boolean online(Long viewerId, Long targetId) {
        return users.findById(targetId).filter(u -> !u.isInactive())
                .map(u -> (viewerId.equals(targetId) || canSee(viewerId, u)) && isOnline(u))
                .orElse(false);
    }

    /** Online now, and online or seen in the last 24 h. Both false when the owner hides last seen from the viewer. */
    public record Activity(boolean online, boolean recentActive) {}

    public static final Duration RECENT_ACTIVE = Duration.ofHours(24);

    @Transactional(readOnly = true)
    public Activity activity(Long viewerId, User u) {
        if (!viewerId.equals(u.getId()) && !canSee(viewerId, u)) return new Activity(false, false);
        boolean on = isOnline(u);
        Instant seen = u.getLastSeenAt();
        boolean recent = on || (seen != null && !clock.instant().isAfter(seen.plus(RECENT_ACTIVE)));
        return new Activity(on, recent);
    }

    private boolean canSee(Long viewerId, User owner) {
        if (moderation.isBlocked(owner.getId(), viewerId)) return false;
        return switch (owner.getLastSeenVisibility()) {
            case "nobody" -> false;
            case "following" -> follows.existsByFollowerIdAndFollowedId(owner.getId(), viewerId);
            default -> true;
        };
    }

    private boolean isOnline(User u) {
        if (sockets.containsKey(u.getId())) return true;
        return u.getLastSeenAt() != null && !clock.instant().isAfter(u.getLastSeenAt().plus(RECENT));
    }

    private void announce(Long userId, boolean online) {
        User owner = users.findById(userId).orElse(null);
        if (owner == null) return;
        Set<Long> audience = new LinkedHashSet<>();
        for (ConversationParticipant mine : participants.findByUserId(userId)) {
            for (ConversationParticipant p : participants.findByConversationId(mine.getConversationId())) {
                if (!p.getUserId().equals(userId) && canSee(p.getUserId(), owner)) audience.add(p.getUserId());
            }
        }
        if (audience.isEmpty()) return;
        events.publish(new ChatEvent(ChatEvent.PRESENCE, null, userId, java.util.List.copyOf(audience),
                Map.of("userId", userId, "online", online)));
    }
}
