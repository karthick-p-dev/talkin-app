package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface MessageReactionRepository extends JpaRepository<MessageReaction, MessageReaction.Key> {
    List<MessageReaction> findByMessageIdIn(Collection<Long> messageIds);
}
