package com.talkin.users;

import jakarta.persistence.*;

import java.io.Serializable;
import java.time.Instant;

@Entity
@Table(name = "pinned_users")
@IdClass(PinnedUser.Key.class)
public class PinnedUser {

    public record Key(Long ownerId, Long userId) implements Serializable {}

    @Id
    @Column(name = "owner_id")
    private Long ownerId;

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "pinned_at", nullable = false)
    private Instant pinnedAt;

    @Column(nullable = false)
    private int position;

    protected PinnedUser() {}

    public PinnedUser(Long ownerId, Long userId, Instant pinnedAt, int position) {
        this.ownerId = ownerId;
        this.userId = userId;
        this.pinnedAt = pinnedAt;
        this.position = position;
    }

    public Long getOwnerId() { return ownerId; }
    public Long getUserId() { return userId; }
    public Instant getPinnedAt() { return pinnedAt; }
    public int getPosition() { return position; }
}
