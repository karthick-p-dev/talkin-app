package com.talkin.chat;

import jakarta.persistence.*;

import java.io.Serializable;
import java.time.Instant;

@Entity
@Table(name = "message_hidden")
@IdClass(MessageHidden.Key.class)
public class MessageHidden {

    public record Key(Long messageId, Long userId) implements Serializable {}

    @Id
    @Column(name = "message_id")
    private Long messageId;

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "hidden_at", nullable = false)
    private Instant hiddenAt;

    protected MessageHidden() {}

    public MessageHidden(Long messageId, Long userId, Instant hiddenAt) {
        this.messageId = messageId;
        this.userId = userId;
        this.hiddenAt = hiddenAt;
    }

    public Long getMessageId() { return messageId; }
    public Long getUserId()    { return userId; }
}
