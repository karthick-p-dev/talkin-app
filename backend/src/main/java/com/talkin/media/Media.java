package com.talkin.media;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "media", indexes = @Index(columnList = "owner_id, created_at"))
public class Media {

    @Id
    @Column(length = 32)
    private String id;

    @Column(name = "owner_id", nullable = false)
    private Long ownerId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private int width;

    @Column(nullable = false)
    private int height;

    @Column(name = "attached_to")
    private Long attachedTo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Kind kind = Kind.IMAGE;

    @Column(name = "content_type", length = 40)
    private String contentType;

    @Column(name = "duration_ms")
    private Integer durationMs;

    public enum Kind { IMAGE, AUDIO }

    protected Media() {}

    public static Media audio(String id, Long ownerId, Instant createdAt, String contentType, int durationMs) {
        Media m = new Media(id, ownerId, createdAt, 0, 0);
        m.kind = Kind.AUDIO;
        m.contentType = contentType;
        m.durationMs = durationMs;
        return m;
    }

    public Media(String id, Long ownerId, Instant createdAt, int width, int height) {
        this.id = id;
        this.ownerId = ownerId;
        this.createdAt = createdAt;
        this.width = width;
        this.height = height;
    }

    public String getId() { return id; }
    public Long getOwnerId() { return ownerId; }
    public Instant getCreatedAt() { return createdAt; }
    public int getWidth() { return width; }
    public int getHeight() { return height; }
    public Kind getKind() { return kind; }
    public String getContentType() { return contentType; }
    public Integer getDurationMs() { return durationMs; }
    public Long getAttachedTo() { return attachedTo; }
    public void setAttachedTo(Long attachedTo) { this.attachedTo = attachedTo; }
}
