package com.talkin.moments;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "moment_reports", uniqueConstraints = @UniqueConstraint(columnNames = {"kind", "item_id", "reporter_id"}))
public class ItemReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 10)
    private String kind;

    @Column(name = "item_id", nullable = false)
    private Long itemId;

    @Column(name = "reporter_id", nullable = false)
    private Long reporterId;

    @Column(nullable = false, length = 10)
    private String reason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected ItemReport() {}

    public ItemReport(String kind, Long itemId, Long reporterId, String reason) {
        this.kind = kind;
        this.itemId = itemId;
        this.reporterId = reporterId;
        this.reason = reason;
    }
}
