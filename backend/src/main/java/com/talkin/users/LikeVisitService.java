package com.talkin.users;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

@Service
public class LikeVisitService {

    private final ProfileLikeRepository likes;
    private final ProfileVisitRepository visits;
    private final UserRepository users;
    private final BlockRepository blocks;
    private final AvatarProvider avatars;

    public LikeVisitService(ProfileLikeRepository likes, ProfileVisitRepository visits, UserRepository users,
                            BlockRepository blocks, AvatarProvider avatars) {
        this.likes = likes;
        this.visits = visits;
        this.users = users;
        this.blocks = blocks;
        this.avatars = avatars;
    }

    @Transactional
    public Map<String, Object> like(Long me, Long id) {
        guard(me, id);
        if (!likes.existsByLikerIdAndLikedId(me, id)) likes.save(new ProfileLike(me, id));
        return state(id, true);
    }

    @Transactional
    public Map<String, Object> unlike(Long me, Long id) {
        guard(me, id);
        likes.deleteByLikerIdAndLikedId(me, id);
        return state(id, false);
    }

    private Map<String, Object> state(Long id, boolean liked) {
        return Map.of("userId", id, "isLikedByMe", liked, "likesCount", likes.countByLikedId(id));
    }

    private void guard(Long me, Long id) {
        if (me.equals(id)) throw new SelfLikeException();
        if (!users.existsActiveById(id)) throw new UserNotFoundException(id);
        if (blocks.existsByBlockerIdAndBlockedId(me, id) || blocks.existsByBlockerIdAndBlockedId(id, me)) {
            throw new BlockedException();
        }
    }

    public long likesCount(Long id) { return likes.countByLikedId(id); }

    public boolean isLikedBy(Long me, Long id) { return likes.existsByLikerIdAndLikedId(me, id); }

    public long visitorsCount(Long me) {
        return visits.countDistinctVisitors(me, Instant.now().minus(30, ChronoUnit.DAYS));
    }

    /** One row per pair per UTC day; later opens that day only move visitedAt. */
    @Transactional
    public void recordVisit(Long visitor, Long visited) {
        if (visitor.equals(visited) || !users.existsActiveById(visitor)) return;
        if (blocks.existsByBlockerIdAndBlockedId(visitor, visited)
                || blocks.existsByBlockerIdAndBlockedId(visited, visitor)) return;
        Instant now = Instant.now();
        var day = now.atZone(ZoneOffset.UTC).toLocalDate();
        visits.findByVisitorIdAndVisitedIdAndVisitDay(visitor, visited, day).ifPresentOrElse(
                v -> v.touch(now), () -> visits.save(new ProfileVisit(visitor, visited, day, now)));
    }

    @Transactional(readOnly = true)
    public List<TimedUser> likers(Long me, int page, int size) {
        return likes.findVisibleLikes(me, PageRequest.of(page, size)).stream()
                .flatMap(l -> users.findById(l.getLikerId()).filter(x -> !x.isInactive()).stream().map(u -> row(u, l.getCreatedAt()))).toList();
    }

    @Transactional(readOnly = true)
    public List<TimedUser> visitors(Long me, int page, int size) {
        return visits.findVisitors(me, PageRequest.of(page, size)).stream()
                .flatMap(v -> users.findById(v.getVisitorId()).filter(x -> !x.isInactive()).stream().map(u -> row(u, v.getVisitedAt()))).toList();
    }

    @Transactional(readOnly = true)
    public List<TimedUser> visited(Long me, int page, int size) {
        return visits.findVisited(me, PageRequest.of(page, size)).stream()
                .flatMap(v -> users.findById(v.getVisitedId()).filter(x -> !x.isInactive()).stream().map(u -> row(u, v.getVisitedAt()))).toList();
    }

    private TimedUser row(User u, Instant at) {
        return new TimedUser(u.getId(), u.getUsername(), u.getDisplayName(), avatars.avatarFor(u), u.getCountry(), at,
                u.getGender(), ProfileService.ageOf(u.getBirthYear()));
    }
}
