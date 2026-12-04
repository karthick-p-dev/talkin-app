package com.talkin.rooms;

import jakarta.persistence.*;

@Entity
@Table(name = "room_invites", uniqueConstraints = @UniqueConstraint(columnNames = {"roomId", "userId"}))
public class RoomInvite {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long roomId;

    @Column(nullable = false)
    private Long userId;

    protected RoomInvite() {}

    public RoomInvite(Long roomId, Long userId) {
        this.roomId = roomId;
        this.userId = userId;
    }
}
