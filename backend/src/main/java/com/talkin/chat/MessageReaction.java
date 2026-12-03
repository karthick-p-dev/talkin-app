package com.talkin.chat;

import jakarta.persistence.*;

import java.io.Serializable;
import java.util.Objects;

@Entity
@Table(name = "message_reactions")
@IdClass(MessageReaction.Key.class)
public class MessageReaction {

    public static class Key implements Serializable {
        public Long messageId;
        public Long userId;

        public Key() {}
        public Key(Long messageId, Long userId) { this.messageId = messageId; this.userId = userId; }

        @Override public boolean equals(Object o) {
            return o instanceof Key k && Objects.equals(messageId, k.messageId) && Objects.equals(userId, k.userId);
        }
        @Override public int hashCode() { return Objects.hash(messageId, userId); }
    }

    @Id
    @Column(name = "message_id")
    private Long messageId;

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false, length = 20)
    private String kind;

    protected MessageReaction() {}

    public MessageReaction(Long messageId, Long userId, String kind) {
        this.messageId = messageId;
        this.userId = userId;
        this.kind = kind;
    }

    public Long getMessageId() { return messageId; }
    public Long getUserId()    { return userId; }
    public String getKind()    { return kind; }
    public void setKind(String kind) { this.kind = kind; }
}
