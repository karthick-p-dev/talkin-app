package com.talkin.chat;

import com.talkin.users.ModerationService;
import com.talkin.users.UserNotFoundException;
import com.talkin.users.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class StartChatService {

    public record Started(Long conversationId, boolean created) {}

    public static class SelfChatException extends RuntimeException {
        public SelfChatException() { super("Cannot start a chat with yourself"); }
    }

    private final ConversationRepository conversations;
    private final ConversationParticipantRepository participants;
    private final ModerationService moderation;
    private final UserRepository users;

    public StartChatService(ConversationRepository conversations, ConversationParticipantRepository participants,
                            ModerationService moderation, UserRepository users) {
        this.conversations = conversations;
        this.participants = participants;
        this.moderation = moderation;
        this.users = users;
    }

    @Transactional
    public Started start(Long me, Long other) {
        if (other == null) throw new UserNotFoundException(null);
        if (me.equals(other)) throw new SelfChatException();
        if (!users.existsActiveById(other)) throw new UserNotFoundException(other);
        if (moderation.isBlocked(me, other) || moderation.isBlocked(other, me)) {
            throw new ChatService.BlockedException();
        }
        List<Long> existing = participants.findSharedConversationIds(me, other);
        if (!existing.isEmpty()) return new Started(existing.get(0), false);
        Long id = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(id, me));
        participants.save(new ConversationParticipant(id, other));
        return new Started(id, true);
    }
}
