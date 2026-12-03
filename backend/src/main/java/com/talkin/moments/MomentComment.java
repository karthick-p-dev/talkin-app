package com.talkin.moments;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "moment_comments", indexes = @Index(columnList = "moment_id, id"))
public class MomentComment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "moment_id", nullable = false)
    private Long momentId;

    @Column(name = "author_id", nullable = false)
    private Long authorId;

    @Column(nullable = false, length = 300)
    private String text;

    @Column(name = "reply_to_id")
    private Long replyToId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    protected MomentComment() {}

    public MomentComment(Long momentId, Long authorId, String text, Long replyToId, Instant createdAt) {
        this.momentId = momentId;
        this.authorId = authorId;
        this.text = text;
        this.replyToId = replyToId;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public Long getMomentId() { return momentId; }
    public Long getAuthorId() { return authorId; }
    public String getText() { return text; }
    public Long getReplyToId() { return replyToId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getDeletedAt() { return deletedAt; }
    public void setDeletedAt(Instant v) { this.deletedAt = v; }
}
