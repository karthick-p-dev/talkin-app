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

    public record OtherUser(Long id, String username, String displayName, String country, Avatar avatar) {}

    public record ConversationSummary(Long id, OtherUser otherUser, LastMessage lastMessage, Instant updatedAt,
                                      long unreadCount) {}

    private final ConversationParticipantRepository participants;
    private final ConversationRepository conversations;
    private final MessageRepository messages;
    private final UserRepository users;
    private final AvatarProvider avatars;

    public ConversationListService(ConversationParticipantRepository participants,
                                   ConversationRepository conversations,
                                   MessageRepository messages,
                                   UserRepository users,
                                   AvatarProvider avatars) {
        this.avatars = avatars;
        this.participants = participants;
        this.conversations = conversations;
        this.messages = messages;
        this.users = users;
    }

    public List<ConversationSummary> list(Long userId) {
        return participants.findByUserId(userId).stream()
                .map(p -> summarize(userId, p))
                .sorted(Comparator.comparing(ConversationSummary::updatedAt).reversed()
                        .thenComparing(ConversationSummary::id, Comparator.reverseOrder()))
                .toList();
    }

    private ConversationSummary summarize(Long userId, ConversationParticipant mine) {
        Long conversationId = mine.getConversationId();
        Optional<Message> last = messages.findFirstByConversationIdOrderBySentAtDescIdDesc(conversationId);
        OtherUser other = participants.findByConversationId(conversationId).stream()
                .map(ConversationParticipant::getUserId)
                .filter(id -> !id.equals(userId))
                .findFirst()
                .map(id -> users.findById(id).map(this::toOther)
                        .orElseGet(() -> new OtherUser(id, "deleted", "Deleted user", null, null)))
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

    private OtherUser toOther(User u) {
        return new OtherUser(u.getId(), u.getUsername(), u.getDisplayName(), u.getCountry(), avatars.avatarFor(u));
    }
}
