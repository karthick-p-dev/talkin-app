package com.talkin.calls;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "calls", indexes = {
        @Index(name = "idx_calls_caller", columnList = "caller_id, state"),
        @Index(name = "idx_calls_callee", columnList = "callee_id, state")})
public class Call {

    public enum State { RINGING, ACTIVE, ENDED }

    public static final String COMPLETED = "completed";
    public static final String DECLINED = "declined";
    public static final String MISSED = "missed";
    public static final String NO_ANSWER = "no_answer";
    public static final String BUSY = "busy";
    public static final String CANCELLED = "cancelled";
    public static final String FAILED = "failed";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "caller_id", nullable = false)
    private Long callerId;

    @Column(name = "callee_id", nullable = false)
    private Long calleeId;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private State state = State.RINGING;

    @Column(name = "end_reason", length = 20)
    private String endReason;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "answered_at")
    private Instant answeredAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    protected Call() {}

    public Call(Long callerId, Long calleeId, Long conversationId, Instant startedAt) {
        this.callerId = callerId;
        this.calleeId = calleeId;
        this.conversationId = conversationId;
        this.startedAt = startedAt;
    }

    public Long getId()             { return id; }
    public Long getCallerId()       { return callerId; }
    public Long getCalleeId()       { return calleeId; }
    public Long getConversationId() { return conversationId; }
    public State getState()         { return state; }
    public String getEndReason()    { return endReason; }
    public Instant getStartedAt()   { return startedAt; }
    public Instant getAnsweredAt()  { return answeredAt; }
    public Instant getEndedAt()     { return endedAt; }

    public boolean isParty(Long userId) { return callerId.equals(userId) || calleeId.equals(userId); }
    public Long otherParty(Long userId) { return callerId.equals(userId) ? calleeId : callerId; }

    public void answer(Instant at) {
        this.state = State.ACTIVE;
        this.answeredAt = at;
    }

    public void end(String reason, Instant at) {
        this.state = State.ENDED;
        this.endReason = reason;
        this.endedAt = at;
    }
}
