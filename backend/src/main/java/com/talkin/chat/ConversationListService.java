package com.talkin.chat;

import com.talkin.users.User;
import com.talkin.users.UserRepository;
import com.talkin.users.UserSummary;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
public class ConversationListService {

    public record LastMessage(Long id, String body, Long senderId, Instant sentAt) {}

    public record ConversationSummary(Long id, UserSummary otherUser, LastMessage lastMessage, Instant updatedAt) {}

    private final ConversationParticipantRepository participants;
    private final ConversationRepository conversations;
    private final MessageRepository messages;
    private final UserRepository users;

    public ConversationListService(ConversationParticipantRepository participants,
                                   ConversationRepository conversations,
                                   MessageRepository messages,
                                   UserRepository users) {
        this.participants = participants;
        this.conversations = conversations;
        this.messages = messages;
        this.users = users;
    }

    public List<ConversationSummary> list(Long userId) {
        return participants.findByUserId(userId).stream()
                .map(p -> summarize(userId, p.getConversationId()))
                .sorted(Comparator.comparing(ConversationSummary::updatedAt).reversed()
                        .thenComparing(ConversationSummary::id, Comparator.reverseOrder()))
                .toList();
    }

    private ConversationSummary summarize(Long userId, Long conversationId) {
        Optional<Message> last = messages.findFirstByConversationIdOrderBySentAtDescIdDesc(conversationId);
        UserSummary other = participants.findByConversationId(conversationId).stream()
                .map(ConversationParticipant::getUserId)
                .filter(id -> !id.equals(userId))
                .findFirst()
                .map(id -> users.findById(id).map(ConversationListService::toSummary)
                        .orElseGet(() -> new UserSummary(id, "deleted", "Deleted user")))
                .orElse(null);
        Instant updated = last.map(Message::getSentAt)
                .orElseGet(() -> conversations.findById(conversationId).orElseThrow().getCreatedAt());
        LastMessage lm = last.map(m -> new LastMessage(m.getId(), m.getBody(), m.getSenderId(), m.getSentAt()))
                .orElse(null);
        return new ConversationSummary(conversationId, other, lm, updated);
    }

    private static UserSummary toSummary(User u) {
        return new UserSummary(u.getId(), u.getUsername(), u.getDisplayName());
    }
}
