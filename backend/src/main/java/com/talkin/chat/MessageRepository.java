package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

public interface MessageRepository extends JpaRepository<Message, Long> {
    List<Message> findByConversationIdOrderBySentAtAscIdAsc(Long conversationId);
    Optional<Message> findFirstByConversationIdOrderBySentAtDescIdDesc(Long conversationId);

    Optional<Message> findFirstByConversationIdAndSenderIdAndClientId(Long cid, Long senderId, String clientId);
    Optional<Message> findFirstByConversationIdOrderByIdDesc(Long conversationId);

    @Query("""
            select m from Message m where m.conversationId = :c and m.id > :after
            and not exists (select 1 from MessageHidden h where h.messageId = m.id and h.userId = :u)
            order by m.id asc""")
    List<Message> pageAfter(@Param("c") Long c, @Param("u") Long u, @Param("after") Long after, Pageable page);

    @Query("""
            select m from Message m where m.conversationId = :c and m.id < :before
            and not exists (select 1 from MessageHidden h where h.messageId = m.id and h.userId = :u)
            order by m.id desc""")
    List<Message> pageBefore(@Param("c") Long c, @Param("u") Long u, @Param("before") Long before, Pageable page);

    @Query("""
            select m from Message m where m.conversationId = :c
            and not exists (select 1 from MessageHidden h where h.messageId = m.id and h.userId = :u)
            order by m.id desc""")
    List<Message> pageLatest(@Param("c") Long c, @Param("u") Long u, Pageable page);

    boolean existsByConversationIdAndSenderIdNot(Long cid, Long uid);

    long countByConversationIdAndSenderId(Long cid, Long uid);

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
