package com.talkin.users;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "reviews",
        uniqueConstraints = @UniqueConstraint(columnNames = {"reviewer_id", "reviewee_id"}),
        indexes = @Index(name = "idx_reviews_reviewee", columnList = "reviewee_id, created_at"))
public class Review {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reviewer_id", nullable = false)
    private Long reviewerId;

    @Column(name = "reviewee_id", nullable = false)
    private Long revieweeId;

    @Column(nullable = false)
    private int stars;

    @Column(length = 300)
    private String text;

    @Column(nullable = false)
    private boolean hidden;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = createdAt;

    protected Review() {}

    public Review(Long reviewerId, Long revieweeId, int stars, String text) {
        this.reviewerId = reviewerId;
        this.revieweeId = revieweeId;
        this.stars = stars;
        this.text = text;
    }

    public void update(int stars, String text) {
        this.stars = stars;
        this.text = text;
        this.updatedAt = Instant.now();
    }

    public void setHidden(boolean hidden) { this.hidden = hidden; }
    public boolean isHidden() { return hidden; }
    public Long getId() { return id; }
    public Long getReviewerId() { return reviewerId; }
    public Long getRevieweeId() { return revieweeId; }
    public int getStars() { return stars; }
    public String getText() { return text; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
