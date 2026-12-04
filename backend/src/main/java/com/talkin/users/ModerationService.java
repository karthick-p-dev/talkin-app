package com.talkin.users;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ModerationService {

    private static final int MAX_REASON = 1000;

    private final BlockRepository blocks;
    private final ReportRepository reports;
    private final UserRepository users;
    private final PinnedUserRepository pins;
    private final org.springframework.context.ApplicationEventPublisher publisher;

    public ModerationService(BlockRepository blocks, ReportRepository reports, UserRepository users,
                             PinnedUserRepository pins,
                             org.springframework.context.ApplicationEventPublisher publisher) {
        this.publisher = publisher;
        this.pins = pins;
        this.blocks = blocks;
        this.reports = reports;
        this.users = users;
    }

    @Transactional
    public void block(Long blockerId, Long targetId) {
        validate(blockerId, targetId);
        if (!blocks.existsByBlockerIdAndBlockedId(blockerId, targetId)) {
            blocks.save(new Block(blockerId, targetId));
        }
        pins.deletePin(blockerId, targetId);
        pins.deletePin(targetId, blockerId);
        publisher.publishEvent(new RelationEnded(blockerId, targetId));
    }

    @Transactional
    public Report report(Long reporterId, Long targetId, String reason) {
        validate(reporterId, targetId);
        if (reason != null && reason.length() > MAX_REASON) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "reason too long");
        }
        return reports.save(new Report(reporterId, targetId, reason));
    }

    public boolean isBlocked(Long blockerId, Long blockedId) {
        return blocks.existsByBlockerIdAndBlockedId(blockerId, blockedId);
    }

    private void validate(Long actorId, Long targetId) {
        if (actorId.equals(targetId)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "cannot target yourself");
        if (!users.existsActiveById(targetId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "user not found");
    }
}
