package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

public interface MessageHiddenRepository extends JpaRepository<MessageHidden, MessageHidden.Key> {
}
