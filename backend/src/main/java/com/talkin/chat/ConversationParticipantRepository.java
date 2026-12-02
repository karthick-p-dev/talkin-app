package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ConversationParticipantRepository
        extends JpaRepository<ConversationParticipant, ConversationParticipant.Key> {
    List<ConversationParticipant> findByConversationId(Long conversationId);
    List<ConversationParticipant> findByUserId(Long userId);

    @Query("""
            select a.conversationId from ConversationParticipant a, ConversationParticipant b
            where a.conversationId = b.conversationId and a.userId = :x and b.userId = :y
            order by a.conversationId
            """)
    List<Long> findSharedConversationIds(@Param("x") Long x, @Param("y") Long y);
}
