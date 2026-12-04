package com.talkin.rooms;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "rooms", indexes = @Index(columnList = "state, hostId"))
public class Room {

    public enum JoinPolicy { EVERYONE, FOLLOWING, INVITE }
    public enum State { LIVE, ENDED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String topic;

    @Column(nullable = false, length = 10)
    private String language;

    @Column(nullable = false)
    private Long hostId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private JoinPolicy joinPolicy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private State state = State.LIVE;

    @Column(nullable = false)
    private boolean autoAccept;

    @Column(nullable = false)
    private boolean voice;

    @Column(nullable = false)
    private Instant createdAt;

    private Instant endedAt;

    private Instant endsAt;

    private boolean expiringSent;

    protected Room() {}

    public Room(String topic, String language, Long hostId, JoinPolicy joinPolicy, Instant createdAt) {
        this.topic = topic;
        this.language = language;
        this.hostId = hostId;
        this.joinPolicy = joinPolicy;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public String getTopic() { return topic; }
    public String getLanguage() { return language; }
    public Long getHostId() { return hostId; }
    public JoinPolicy getJoinPolicy() { return joinPolicy; }
    public State getState() { return state; }
    public boolean isAutoAccept() { return autoAccept; }
    public boolean isVoice() { return voice; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getEndedAt() { return endedAt; }
    public Instant getEndsAt() { return endsAt; }
    public boolean isExpiringSent() { return expiringSent; }
    public void setEndsAt(Instant v) { this.endsAt = v; }
    public void setExpiringSent(boolean v) { this.expiringSent = v; }
    public boolean isLive() { return state == State.LIVE; }

    public void setTopic(String v) { this.topic = v; }
    public void setJoinPolicy(JoinPolicy v) { this.joinPolicy = v; }
    public void setHostId(Long v) { this.hostId = v; }
    public void setAutoAccept(boolean v) { this.autoAccept = v; }
    public void setVoice(boolean v) { this.voice = v; }

    public void end(Instant at) {
        this.state = State.ENDED;
        this.endedAt = at;
    }
}
