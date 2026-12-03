package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MessageRepository extends JpaRepository<Message, Long> {
    List<Message> findByConversationIdOrderBySentAtAscIdAsc(Long conversationId);
    Optional<Message> findFirstByConversationIdOrderBySentAtDescIdDesc(Long conversationId);

    long countByConversationIdAndSenderIdNot(Long cid, Long uid);

    long countByConversationIdAndSenderIdNotAndSentAtAfter(Long cid, Long uid, java.time.Instant since);

    @Query("""
            select count(m) > 0 from Message m
            where m.conversationId in (
                select a.conversationId from ConversationParticipant a, ConversationParticipant b
                where a.conversationId = b.conversationId and a.userId = :x and b.userId = :y)
            """)
    boolean existsBetween(@Param("x") Long x, @Param("y") Long y);
}
