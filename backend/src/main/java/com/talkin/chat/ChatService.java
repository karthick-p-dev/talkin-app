package com.talkin.chat;

import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ChatService {

    public static class NotParticipantException extends RuntimeException {
        public NotParticipantException() { super("Not a participant of this conversation"); }
    }

    public static class InvalidMessageException extends RuntimeException {
        public InvalidMessageException(String m) { super(m); }
    }

    private static final int MAX_BODY = 2000;

    private final ConversationParticipantRepository participants;
    private final MessageRepository messages;

    public ChatService(ConversationParticipantRepository participants, MessageRepository messages) {
        this.participants = participants;
        this.messages = messages;
    }

    public Message send(Long userId, Long conversationId, String body) {
        requireParticipant(userId, conversationId);
        if (body == null || body.isBlank()) throw new InvalidMessageException("Message body is required");
        if (body.length() > MAX_BODY) throw new InvalidMessageException("Message is too long");
        return messages.save(new Message(conversationId, userId, body));
    }

    public List<Message> list(Long userId, Long conversationId) {
        requireParticipant(userId, conversationId);
        return messages.findByConversationIdOrderBySentAtAscIdAsc(conversationId);
    }

    private void requireParticipant(Long userId, Long conversationId) {
        if (!participants.existsById(new ConversationParticipant.Key(conversationId, userId))) {
            throw new NotParticipantException();
        }
    }
}
