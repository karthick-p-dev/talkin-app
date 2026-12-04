package com.talkin.users;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FollowService {

    private final FollowRepository follows;
    private final UserRepository users;

    private final org.springframework.context.ApplicationEventPublisher publisher;

    public FollowService(FollowRepository follows, UserRepository users,
                         org.springframework.context.ApplicationEventPublisher publisher) {
        this.publisher = publisher;
        this.follows = follows;
        this.users = users;
    }

    @Transactional
    public FollowResponse follow(Long followerId, Long targetId) {
        if (followerId.equals(targetId)) throw new SelfFollowException();
        requireUser(targetId);
        if (!follows.existsByFollowerIdAndFollowedId(followerId, targetId)) {
            follows.save(new Follow(followerId, targetId));
        }
        return new FollowResponse(targetId, true, follows.countByFollowedId(targetId));
    }

    @Transactional
    public FollowResponse unfollow(Long followerId, Long targetId) {
        requireUser(targetId);
        follows.deleteByFollowerIdAndFollowedId(followerId, targetId);
        publisher.publishEvent(new RelationEnded(followerId, targetId));
        return new FollowResponse(targetId, false, follows.countByFollowedId(targetId));
    }

    private void requireUser(Long id) {
        if (!users.existsActiveById(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "user not found");
    }
}
