package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ConversationParticipantRepository
        extends JpaRepository<ConversationParticipant, ConversationParticipant.Key> {
    List<ConversationParticipant> findByConversationId(Long conversationId);
    List<ConversationParticipant> findByUserId(Long userId);
}
