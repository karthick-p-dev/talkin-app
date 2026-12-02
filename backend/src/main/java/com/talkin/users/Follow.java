package com.talkin.users;

import jakarta.persistence.*;

import java.io.Serializable;
import java.time.Instant;

@Entity
@Table(name = "follows", indexes = @Index(name = "idx_follows_followed", columnList = "followed_id"))
@IdClass(Follow.Key.class)
public class Follow {

    public record Key(Long followerId, Long followedId) implements Serializable {}

    @Id
    @Column(name = "follower_id")
    private Long followerId;

    @Id
    @Column(name = "followed_id")
    private Long followedId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected Follow() {}

    public Follow(Long followerId, Long followedId) {
        this.followerId = followerId;
        this.followedId = followedId;
    }

    public Long getFollowerId() { return followerId; }
    public Long getFollowedId() { return followedId; }
}
