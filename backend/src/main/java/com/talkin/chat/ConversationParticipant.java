package com.talkin.chat;

import jakarta.persistence.*;

import java.io.Serializable;

@Entity
@Table(name = "conversation_participants",
        indexes = @Index(name = "idx_cp_user", columnList = "user_id"))
@IdClass(ConversationParticipant.Key.class)
public class ConversationParticipant {

    @Id
    @Column(name = "conversation_id")
    private Long conversationId;

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "last_read_at")
    private java.time.Instant lastReadAt;

    @Column(name = "delivered_up_to")
    private Long deliveredUpTo;

    @Column(name = "read_up_to")
    private Long readUpTo;

    @Column(name = "hidden_at")
    private java.time.Instant hiddenAt;

    protected ConversationParticipant() {}

    public ConversationParticipant(Long conversationId, Long userId) {
        this.conversationId = conversationId;
        this.userId = userId;
    }

    public Long getConversationId() { return conversationId; }
    public Long getUserId()         { return userId; }
    public java.time.Instant getLastReadAt() { return lastReadAt; }
    public void setLastReadAt(java.time.Instant v) { this.lastReadAt = v; }

    public java.time.Instant getHiddenAt() { return hiddenAt; }
    public void setHiddenAt(java.time.Instant v) { this.hiddenAt = v; }

    public Long getDeliveredUpTo() { return deliveredUpTo; }
    public Long getReadUpTo()      { return readUpTo; }
    public void setDeliveredUpTo(Long v) { this.deliveredUpTo = v; }
    public void setReadUpTo(Long v)      { this.readUpTo = v; }

    public record Key(Long conversationId, Long userId) implements Serializable {}
}
