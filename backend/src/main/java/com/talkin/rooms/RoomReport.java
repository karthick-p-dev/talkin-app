package com.talkin.rooms;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "room_reports", uniqueConstraints = @UniqueConstraint(columnNames = {"roomId", "reporterId"}))
public class RoomReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long roomId;

    @Column(nullable = false)
    private Long reporterId;

    private Long memberId;

    @Column(nullable = false, length = 10)
    private String reason;

    /** The last 50 messages at report time, as JSON. */
    @Lob
    @Column(nullable = false)
    private String messagesJson;

    @Column(nullable = false)
    private Instant createdAt;

    protected RoomReport() {}

    public RoomReport(Long roomId, Long reporterId, Long memberId, String reason, String messagesJson, Instant createdAt) {
        this.roomId = roomId;
        this.reporterId = reporterId;
        this.memberId = memberId;
        this.reason = reason;
        this.messagesJson = messagesJson;
        this.createdAt = createdAt;
    }

    public Long getRoomId() { return roomId; }
    public Long getReporterId() { return reporterId; }
    public Long getMemberId() { return memberId; }
    public String getReason() { return reason; }
    public String getMessagesJson() { return messagesJson; }
}
