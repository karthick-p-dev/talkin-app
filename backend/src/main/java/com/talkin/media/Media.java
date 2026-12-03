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

    protected Media() {}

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
    public Long getAttachedTo() { return attachedTo; }
    public void setAttachedTo(Long attachedTo) { this.attachedTo = attachedTo; }
}
