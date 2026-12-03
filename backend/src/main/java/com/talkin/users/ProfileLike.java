package com.talkin.users;

import jakarta.persistence.*;

import java.io.Serializable;
import java.time.Instant;

@Entity
@Table(name = "profile_likes", indexes = @Index(name = "idx_likes_liked", columnList = "liked_id, created_at"))
@IdClass(ProfileLike.Key.class)
public class ProfileLike {

    public record Key(Long likerId, Long likedId) implements Serializable {}

    @Id
    @Column(name = "liker_id")
    private Long likerId;

    @Id
    @Column(name = "liked_id")
    private Long likedId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected ProfileLike() {}

    public ProfileLike(Long likerId, Long likedId) {
        this.likerId = likerId;
        this.likedId = likedId;
    }

    public Long getLikerId() { return likerId; }
    public Long getLikedId() { return likedId; }
    public Instant getCreatedAt() { return createdAt; }
}
