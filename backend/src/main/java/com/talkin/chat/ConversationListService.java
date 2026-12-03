package com.talkin.chat;

import com.talkin.users.User;
import com.talkin.users.UserRepository;
import com.talkin.users.Avatar;
import com.talkin.users.AvatarProvider;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
public class ConversationListService {

    public record LastMessage(Long id, String body, Long senderId, Instant sentAt) {}

    public record OtherUser(Long id, String username, String displayName, String country, Avatar avatar, boolean online) {}

    public record ConversationSummary(Long id, OtherUser otherUser, LastMessage lastMessage, Instant updatedAt,
                                      long unreadCount) {}

    public record Cursor(Instant updatedAt, Long id) {}

    public record Page(List<ConversationSummary> items, Cursor nextCursor) {}

    private final ConversationParticipantRepository participants;
    private final ConversationRepository conversations;
    private final MessageRepository messages;
    private final UserRepository users;
    private final AvatarProvider avatars;
    private final PresenceService presence;

    public ConversationListService(ConversationParticipantRepository participants,
                                   ConversationRepository conversations,
                                   MessageRepository messages,
                                   UserRepository users,
                                   AvatarProvider avatars,
                                   PresenceService presence) {
        this.presence = presence;
        this.avatars = avatars;
        this.participants = participants;
        this.conversations = conversations;
        this.messages = messages;
        this.users = users;
    }

    public List<ConversationSummary> list(Long userId, boolean hidden) {
        return participants.findByUserId(userId).stream()
                .filter(p -> (p.getHiddenAt() != null) == hidden)
                .map(p -> summarize(userId, p))
                .sorted(Comparator.comparing(ConversationSummary::updatedAt).reversed()
                        .thenComparing(ConversationSummary::id, Comparator.reverseOrder()))
                .toList();
    }

    public Object page(Long userId, boolean hidden, Integer limit, Instant before, Long beforeId, boolean paged) {
        int size = limit == null ? 20 : Math.max(1, Math.min(limit, 50));
        List<ConversationSummary> rest = list(userId, hidden).stream()
                .filter(c -> before == null || c.updatedAt().isBefore(before)
                        || (c.updatedAt().equals(before) && beforeId != null && c.id() < beforeId))
                .toList();
        List<ConversationSummary> items = rest.size() > size ? rest.subList(0, size) : rest;
        if (!paged) return items;
        ConversationSummary last = items.isEmpty() ? null : items.get(items.size() - 1);
        Cursor next = rest.size() > size && last != null ? new Cursor(last.updatedAt(), last.id()) : null;
        return new Page(items, next);
    }

    private ConversationSummary summarize(Long userId, ConversationParticipant mine) {
        Long conversationId = mine.getConversationId();
        Optional<Message> last = messages.findFirstByConversationIdOrderBySentAtDescIdDesc(conversationId);
        OtherUser other = participants.findByConversationId(conversationId).stream()
                .map(ConversationParticipant::getUserId)
                .filter(id -> !id.equals(userId))
                .findFirst()
                .map(id -> users.findById(id).map(u -> toOther(userId, u))
                        .orElseGet(() -> new OtherUser(id, "deleted", "Deleted user", null, null, false)))
                .orElse(null);
        Instant updated = last.map(Message::getSentAt)
                .orElseGet(() -> conversations.findById(conversationId).orElseThrow().getCreatedAt());
        LastMessage lm = last.map(m -> new LastMessage(m.getId(), m.getBody(), m.getSenderId(), m.getSentAt()))
                .orElse(null);
        Instant readAt = mine.getLastReadAt();
        long unread = readAt == null
                ? messages.countByConversationIdAndSenderIdNot(conversationId, userId)
                : messages.countByConversationIdAndSenderIdNotAndSentAtAfter(conversationId, userId, readAt);
        return new ConversationSummary(conversationId, other, lm, updated, unread);
    }

    private OtherUser toOther(Long viewerId, User u) {
        return new OtherUser(u.getId(), u.getUsername(), u.getDisplayName(), u.getCountry(), avatars.avatarFor(u),
                presence.online(viewerId, u.getId()));
    }
}
