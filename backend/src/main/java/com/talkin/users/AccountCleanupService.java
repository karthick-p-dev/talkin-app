package com.talkin.users;

import com.talkin.auth.RefreshTokenRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

@Service
public class AccountCleanupService {

    static final Duration GRACE = Duration.ofDays(30);

    private final Clock clock;
    private final UserRepository users;
    private final UserAuthRepository auths;
    private final RefreshTokenRepository tokens;
    private final FollowRepository follows;
    private final ProfileLikeRepository likes;
    private final ProfileVisitRepository visits;
    private final ReviewRepository reviews;
    private final BlockRepository blocks;
    private final FeedbackRepository feedback;
    private final PinnedUserRepository pins;
    private final com.talkin.moments.MomentCleanup moments;
    private final com.talkin.rooms.RoomService roomService;

    public AccountCleanupService(Clock clock, UserRepository users, UserAuthRepository auths,
                                 RefreshTokenRepository tokens, FollowRepository follows,
                                 ProfileLikeRepository likes, ProfileVisitRepository visits,
                                 ReviewRepository reviews, BlockRepository blocks, FeedbackRepository feedback,
                                 PinnedUserRepository pins, com.talkin.moments.MomentCleanup moments,
                                 com.talkin.rooms.RoomService roomService) {
        this.roomService = roomService;
        this.moments = moments;
        this.pins = pins;
        this.clock = clock;
        this.users = users;
        this.auths = auths;
        this.tokens = tokens;
        this.follows = follows;
        this.likes = likes;
        this.visits = visits;
        this.reviews = reviews;
        this.blocks = blocks;
        this.feedback = feedback;
    }

    @Scheduled(cron = "0 0 3 * * *")
    @Transactional
    public int purgeExpired() {
        Instant cutoff = Instant.now(clock).minus(GRACE);
        var due = users.findByDeleteRequestedAtBefore(cutoff);
        for (User u : due) {
            Long id = u.getId();
            auths.deleteAllByUser(id);
            tokens.deleteAllByUser(id);
            follows.deleteAllInvolving(id);
            likes.deleteAllInvolving(id);
            visits.deleteAllInvolving(id);
            reviews.deleteAllInvolving(id);
            blocks.deleteAllInvolving(id);
            pins.deleteAllInvolving(id);
            moments.purgeUser(id);
            roomService.purgeUser(id);
            feedback.deleteAllByUser(id);
            users.delete(u);
        }
        return due.size();
    }
}
