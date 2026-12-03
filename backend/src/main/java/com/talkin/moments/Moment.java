package com.talkin.moments;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "moments", indexes = @Index(columnList = "author_id, id"))
public class Moment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "author_id", nullable = false)
    private Long authorId;

    @Column(nullable = false, length = 500)
    private String text;

    // Comma-separated media ids, in display order.
    @Column(name = "media_ids", length = 200)
    private String mediaIds;

    @Column(length = 10)
    private String lang;

    @Column(name = "comments_off", nullable = false)
    private boolean commentsOff;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    protected Moment() {}

    public Moment(Long authorId, String text, String mediaIds, String lang, Instant createdAt) {
        this.authorId = authorId;
        this.text = text;
        this.mediaIds = mediaIds;
        this.lang = lang;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public Long getAuthorId() { return authorId; }
    public String getText() { return text; }
    public String getMediaIds() { return mediaIds; }
    public String getLang() { return lang; }
    public boolean isCommentsOff() { return commentsOff; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getDeletedAt() { return deletedAt; }
    public void setCommentsOff(boolean v) { this.commentsOff = v; }
    public void setDeletedAt(Instant v) { this.deletedAt = v; }
}
