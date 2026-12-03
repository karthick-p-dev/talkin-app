package com.talkin.users;

import jakarta.persistence.*;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "profile_visits",
        uniqueConstraints = @UniqueConstraint(columnNames = {"visitor_id", "visited_id", "visit_day"}),
        indexes = {@Index(name = "idx_visits_visited", columnList = "visited_id, visited_at"),
                @Index(name = "idx_visits_visitor", columnList = "visitor_id, visited_at")})
public class ProfileVisit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "visitor_id", nullable = false)
    private Long visitorId;

    @Column(name = "visited_id", nullable = false)
    private Long visitedId;

    @Column(name = "visit_day", nullable = false)
    private LocalDate visitDay;

    @Column(name = "visited_at", nullable = false)
    private Instant visitedAt;

    protected ProfileVisit() {}

    public ProfileVisit(Long visitorId, Long visitedId, LocalDate visitDay, Instant visitedAt) {
        this.visitorId = visitorId;
        this.visitedId = visitedId;
        this.visitDay = visitDay;
        this.visitedAt = visitedAt;
    }

    public void touch(Instant at) { this.visitedAt = at; }

    public Long getId() { return id; }
    public Long getVisitorId() { return visitorId; }
    public Long getVisitedId() { return visitedId; }
    public Instant getVisitedAt() { return visitedAt; }
}
