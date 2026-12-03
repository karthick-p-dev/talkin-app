package com.talkin.chat;

import com.talkin.users.ModerationService;
import com.talkin.users.UserNotFoundException;
import com.talkin.users.UserRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ChatService {

    public static class NotParticipantException extends RuntimeException {
        public NotParticipantException() { super("Not a participant of this conversation"); }
    }

    public static class BlockedException extends RuntimeException {
        public BlockedException() { super("You are blocked by this user"); }
    }

    public static class InvalidMessageException extends RuntimeException {
        public InvalidMessageException(String m) { super(m); }
    }

    private static final int MAX_BODY = 2000;

    private final ConversationParticipantRepository participants;
    private final MessageRepository messages;

    private final ModerationService moderation;
    private final UserRepository users;

    public ChatService(ConversationParticipantRepository participants, MessageRepository messages,
                       ModerationService moderation, UserRepository users) {
        this.users = users;
        this.participants = participants;
        this.messages = messages;
        this.moderation = moderation;
    }

    public Message send(Long userId, Long conversationId, String body) {
        requireParticipant(userId, conversationId);
        List<Long> others = participants.findByConversationId(conversationId).stream()
                .map(ConversationParticipant::getUserId)
                .filter(id -> !id.equals(userId))
                .toList();
        for (Long id : others) {
            if (!users.existsActiveById(id)) throw new UserNotFoundException(id);
        }
        boolean blocked = others.stream().anyMatch(id -> moderation.isBlocked(id, userId));
        if (blocked) throw new BlockedException();
        if (body == null || body.isBlank()) throw new InvalidMessageException("Message body is required");
        if (body.length() > MAX_BODY) throw new InvalidMessageException("Message is too long");
        return messages.save(new Message(conversationId, userId, body));
    }

    public List<Message> list(Long userId, Long conversationId) {
        requireParticipant(userId, conversationId);
        return messages.findByConversationIdOrderBySentAtAscIdAsc(conversationId);
    }

    @org.springframework.transaction.annotation.Transactional
    public void markRead(Long userId, Long conversationId) {
        ConversationParticipant p = participants.findById(new ConversationParticipant.Key(conversationId, userId))
                .orElseThrow(NotParticipantException::new);
        p.setLastReadAt(java.time.Instant.now());
    }

    private void requireParticipant(Long userId, Long conversationId) {
        if (!participants.existsById(new ConversationParticipant.Key(conversationId, userId))) {
            throw new NotParticipantException();
        }
    }
}
