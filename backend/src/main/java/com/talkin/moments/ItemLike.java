package com.talkin.moments;

import jakarta.persistence.*;

import java.time.Instant;

/** A like on a moment (kind MOMENT) or a comment (kind COMMENT). */
@Entity
@Table(name = "moment_likes", uniqueConstraints = @UniqueConstraint(columnNames = {"kind", "item_id", "user_id"}))
public class ItemLike {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 10)
    private String kind;

    @Column(name = "item_id", nullable = false)
    private Long itemId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected ItemLike() {}

    public ItemLike(String kind, Long itemId, Long userId) {
        this.kind = kind;
        this.itemId = itemId;
        this.userId = userId;
    }
}
