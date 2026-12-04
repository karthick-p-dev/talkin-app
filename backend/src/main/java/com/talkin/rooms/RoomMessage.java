package com.talkin.rooms;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "room_messages", indexes = @Index(columnList = "roomId, id"))
public class RoomMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long roomId;

    @Column(nullable = false)
    private Long senderId;

    @Column(nullable = false, length = 500)
    private String body;

    @Column(length = 64)
    private String clientId;

    @Column(nullable = false)
    private Instant createdAt;

    protected RoomMessage() {}

    public RoomMessage(Long roomId, Long senderId, String body, String clientId, Instant createdAt) {
        this.roomId = roomId;
        this.senderId = senderId;
        this.body = body;
        this.clientId = clientId;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public Long getRoomId() { return roomId; }
    public Long getSenderId() { return senderId; }
    public String getBody() { return body; }
    public String getClientId() { return clientId; }
    public Instant getCreatedAt() { return createdAt; }
}
