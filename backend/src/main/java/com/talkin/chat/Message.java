package com.talkin.chat;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "messages",
        indexes = {
                @Index(name = "idx_messages_conversation", columnList = "conversation_id, sent_at"),
                @Index(name = "idx_messages_conversation_id", columnList = "conversation_id, id")},
        uniqueConstraints = @UniqueConstraint(name = "uq_messages_client",
                columnNames = {"conversation_id", "sender_id", "client_id"}))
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

    @Column(name = "voice_id", length = 32)
    private String voiceId;

    @Column(name = "image_id", length = 32)
    private String imageId;

    @Column(name = "sent_at", nullable = false)
    private Instant sentAt = Instant.now();

    @Column(name = "reply_to_id")
    private Long replyToId;

    @Column(name = "edited_at")
    private Instant editedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "client_id", length = 36)
    private String clientId;

    @Column(name = "call_id")
    private Long callId;

    @Column(name = "call_end_reason", length = 20)
    private String callEndReason;

    @Column(name = "call_duration_ms")
    private Long callDurationMs;

    @Column(name = "original_body", columnDefinition = "TEXT")
    private String originalBody;

    @Column(name = "original_lang", length = 16)
    private String originalLang;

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
    public String getVoiceId()      { return voiceId; }
    public String getImageId()      { return imageId; }
    public Instant getSentAt()      { return sentAt; }

    public Long getReplyToId()      { return replyToId; }
    public Instant getEditedAt()    { return editedAt; }
    public Instant getDeletedAt()   { return deletedAt; }
    public String getClientId()     { return clientId; }
    public String getOriginalBody() { return originalBody; }
    public String getOriginalLang() { return originalLang; }
    public boolean isDeleted()      { return deletedAt != null; }

    public Long getCallId()            { return callId; }
    public String getCallEndReason()   { return callEndReason; }
    public Long getCallDurationMs()    { return callDurationMs; }
    public boolean isCall()            { return "call".equals(type); }

    public void setCall(Long id, String endReason, long durationMs) {
        this.type = "call";
        this.callId = id;
        this.callEndReason = endReason;
        this.callDurationMs = durationMs;
    }

    public void setSentAt(Instant v)    { this.sentAt = v; }
    public void setReplyToId(Long v)    { this.replyToId = v; }
    public void setClientId(String v)   { this.clientId = v; }
    public void setType(String v)       { this.type = v; }
    public void setVoiceId(String v)    { this.voiceId = v; }
    public void setImageId(String v)    { this.imageId = v; }
    public void setBody(String v)       { this.body = v; }
    public void setOriginal(String body, String lang) { this.originalBody = body; this.originalLang = lang; }
    public void setEditedAt(Instant v)  { this.editedAt = v; }
    public void setDeletedAt(Instant v) { this.deletedAt = v; }
}
