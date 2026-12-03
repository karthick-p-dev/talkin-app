package com.talkin.users;

import com.talkin.chat.ConversationParticipant;
import com.talkin.chat.ConversationParticipantRepository;
import com.talkin.chat.MessageRepository;
import com.talkin.chat.PresenceService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class PinService {

    public record PinView(Long id, String displayName, Avatar avatar, String country, boolean online,
                          Long conversationId, long unreadCount) {}

    public static class PinLimitException extends RuntimeException {
        private final int limit;

        public PinLimitException(int limit) {
            super("pin limit reached");
            this.limit = limit;
        }

        public int getLimit() { return limit; }
    }

    private final PinnedUserRepository pins;
    private final BlockRepository blocks;
    private final UserRepository users;
    private final AvatarProvider avatars;
    private final PresenceService presence;
    private final ConversationParticipantRepository participants;
    private final MessageRepository messages;
    private final Clock clock;
    private final int limit;

    public PinService(PinnedUserRepository pins, BlockRepository blocks, UserRepository users,
                      AvatarProvider avatars, PresenceService presence,
                      ConversationParticipantRepository participants, MessageRepository messages, Clock clock,
                      @Value("${talkin.chat.pin-limit:10}") int limit) {
        this.pins = pins;
        this.blocks = blocks;
        this.users = users;
        this.avatars = avatars;
        this.presence = presence;
        this.participants = participants;
        this.messages = messages;
        this.clock = clock;
        this.limit = limit;
    }

    @Transactional(readOnly = true)
    public List<PinView> list(Long me) {
        List<PinView> out = new ArrayList<>();
        for (PinnedUser p : pins.findByOwnerIdOrderByPositionAscUserIdAsc(me)) {
            users.findById(p.getUserId()).ifPresent(u -> out.add(view(me, u)));
        }
        return out;
    }

    @Transactional
    public void pin(Long me, Long target) {
        if (me.equals(target)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "cannot pin yourself");
        if (!users.existsActiveById(target)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "user not found");
        if (blocks.existsByBlockerIdAndBlockedId(me, target) || blocks.existsByBlockerIdAndBlockedId(target, me)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "cannot pin a blocked user");
        }
        if (pins.existsByOwnerIdAndUserId(me, target)) return;
        if (pins.countByOwnerId(me) >= limit) throw new PinLimitException(limit);
        pins.save(new PinnedUser(me, target, Instant.now(clock), pins.maxPosition(me) + 1));
    }

    @Transactional
    public void unpin(Long me, Long target) {
        pins.deletePin(me, target);
    }

    private PinView view(Long me, User u) {
        List<Long> shared = participants.findSharedConversationIds(me, u.getId());
        Long conversationId = shared.isEmpty() ? null : shared.get(0);
        long unread = 0;
        if (conversationId != null) {
            Instant readAt = participants.findById(new ConversationParticipant.Key(conversationId, me))
                    .map(ConversationParticipant::getLastReadAt).orElse(null);
            unread = readAt == null
                    ? messages.countByConversationIdAndSenderIdNot(conversationId, me)
                    : messages.countByConversationIdAndSenderIdNotAndSentAtAfter(conversationId, me, readAt);
        }
        return new PinView(u.getId(), u.getDisplayName(), avatars.avatarFor(u), u.getCountry(),
                presence.online(me, u.getId()), conversationId, unread);
    }
}
