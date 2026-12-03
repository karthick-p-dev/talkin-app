package com.talkin.users;

import com.talkin.chat.MessageRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ReviewService {

    private final ReviewRepository reviews;
    private final UserRepository users;
    private final BlockRepository blocks;
    private final MessageRepository messages;
    private final AvatarProvider avatars;

    public ReviewService(ReviewRepository reviews, UserRepository users, BlockRepository blocks,
                         MessageRepository messages, AvatarProvider avatars) {
        this.reviews = reviews;
        this.users = users;
        this.blocks = blocks;
        this.messages = messages;
        this.avatars = avatars;
    }

    @Transactional
    public ReviewResponse put(Long me, Long id, ReviewRequest req) {
        if (me.equals(id)) throw new InvalidReviewException("You cannot review yourself", "SELF_REVIEW");
        requireUser(id);
        if (isBlocked(me, id)) throw new BlockedException();
        if (!messages.existsBetween(me, id)) {
            throw new NotAllowedException("Exchange a message before reviewing");
        }
        // Reviews are text only (Karthick, 2026-12-03). Stars are still accepted from old clients but optional.
        String text = req == null || req.text() == null ? "" : req.text().trim();
        if (text.isEmpty()) {
            throw new InvalidReviewException("text is required", "INVALID_REVIEW");
        }
        Integer stars = req.stars();
        if (stars != null && (stars < 1 || stars > 5)) {
            throw new InvalidReviewException("stars must be 1 to 5", "INVALID_REVIEW");
        }
        if (text.length() > 300) {
            throw new InvalidReviewException("text too long", "INVALID_REVIEW");
        }
        Review r = reviews.findByReviewerIdAndRevieweeId(me, id).orElse(null);
        if (r == null) {
            r = reviews.save(new Review(me, id, stars, text));
        } else {
            r.update(stars, text);
        }
        return toResponse(r);
    }

    @Transactional
    public void delete(Long me, Long id) {
        requireUser(id);
        reviews.deleteByReviewerIdAndRevieweeId(me, id);
    }

    @Transactional(readOnly = true)
    public List<ReviewResponse> list(Long me, Long id, int page, int size) {
        requireUser(id);
        if (blocks.existsByBlockerIdAndBlockedId(id, me)) throw new BlockedException();
        return reviews.findByRevieweeIdOrderByCreatedAtDescIdDesc(id, PageRequest.of(page, size)).stream()
                .map(this::toResponse).toList();
    }

    public long count(Long id) { return reviews.countByRevieweeId(id); }

    public Double average(Long id) {
        Double avg = reviews.averageStars(id);
        return avg == null ? null : Math.round(avg * 10) / 10.0;
    }

    public boolean canReview(Long me, Long id) {
        return !me.equals(id) && !isBlocked(me, id) && messages.existsBetween(me, id);
    }

    public ReviewResponse mine(Long me, Long id) {
        return reviews.findByReviewerIdAndRevieweeId(me, id).map(this::toResponse).orElse(null);
    }

    private boolean isBlocked(Long a, Long b) {
        return blocks.existsByBlockerIdAndBlockedId(a, b) || blocks.existsByBlockerIdAndBlockedId(b, a);
    }

    private void requireUser(Long id) {
        if (!users.existsById(id)) throw new UserNotFoundException(id);
    }

    private ReviewResponse toResponse(Review r) {
        User u = users.findById(r.getReviewerId()).orElseThrow(() -> new UserNotFoundException(r.getReviewerId()));
        String name = u.getDisplayName() == null || u.getDisplayName().isBlank() ? u.getUsername() : u.getDisplayName();
        return new ReviewResponse(r.getId(), u.getId(), name, avatars.avatarFor(u), r.getStars(), r.getText(),
                r.getCreatedAt(), r.getUpdatedAt());
    }
}
