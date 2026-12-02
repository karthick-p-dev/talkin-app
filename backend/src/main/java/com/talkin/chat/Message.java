package com.talkin.chat;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "messages",
        indexes = @Index(name = "idx_messages_conversation", columnList = "conversation_id, sent_at"))
public class Message {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Column(name = "sender_id", nullable = false)
    private Long senderId;

    @Column(nullable = false, length = 20)
    private String type = "text";

    @Column(columnDefinition = "TEXT")
    private String body;

    @Column(name = "media_url", columnDefinition = "TEXT")
    private String mediaUrl;

    @Column(name = "sent_at", nullable = false)
    private Instant sentAt = Instant.now();

    protected Message() {}

    public Message(Long conversationId, Long senderId, String body) {
        this.conversationId = conversationId;
        this.senderId = senderId;
        this.body = body;
    }

    public Long getId()             { return id; }
    public Long getConversationId() { return conversationId; }
    public Long getSenderId()       { return senderId; }
    public String getType()         { return type; }
    public String getBody()         { return body; }
    public String getMediaUrl()     { return mediaUrl; }
    public Instant getSentAt()      { return sentAt; }

    public void setSentAt(Instant v) { this.sentAt = v; }
}
