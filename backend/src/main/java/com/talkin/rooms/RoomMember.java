package com.talkin.rooms;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "room_members", uniqueConstraints = @UniqueConstraint(columnNames = {"roomId", "userId"}))
public class RoomMember {

    public enum Role { HOST, COHOST, MEMBER, WATCHER }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long roomId;

    @Column(nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Role role;

    /** For seated people this is when they took the seat; it decides who becomes host next. */
    @Column(nullable = false)
    private Instant joinedAt;

    private Instant handRaisedAt;

    @Column(nullable = false)
    private boolean banned;

    @Column(nullable = false)
    private boolean muted;

    @Column(nullable = false)
    private boolean muteLocked;

    protected RoomMember() {}

    public RoomMember(Long roomId, Long userId, Role role, Instant joinedAt) {
        this.roomId = roomId;
        this.userId = userId;
        this.role = role;
        this.joinedAt = joinedAt;
    }

    public Long getId() { return id; }
    public Long getRoomId() { return roomId; }
    public Long getUserId() { return userId; }
    public Role getRole() { return role; }
    public Instant getJoinedAt() { return joinedAt; }
    public Instant getHandRaisedAt() { return handRaisedAt; }
    public boolean isBanned() { return banned; }
    public boolean isMuted() { return muted; }
    public boolean isMuteLocked() { return muteLocked; }
    public boolean isSeated() { return role != Role.WATCHER; }

    public void setRole(Role v) { this.role = v; }
    public void setJoinedAt(Instant v) { this.joinedAt = v; }
    public void setHandRaisedAt(Instant v) { this.handRaisedAt = v; }

    public void setMuted(boolean v) { this.muted = v; }
    public void setMuteLocked(boolean v) { this.muteLocked = v; }

    public void ban() {
        this.banned = true;
        this.role = Role.WATCHER;
        this.handRaisedAt = null;
    }
}
