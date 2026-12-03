package com.talkin.users;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.Year;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ProfileService {

    private static final Set<String> ISO_COUNTRIES = Set.of(Locale.getISOCountries());

    private static final Set<String> GENDERS = Set.of("male", "female", "other");

    private final UserRepository users;
    private final AvatarProvider avatars;
    private final GeoLocationProvider geo;
    private final FollowRepository follows;
    private final BlockRepository blocks;
    private final ReviewService reviews;
    private final LikeVisitService likeVisits;

    public ProfileService(UserRepository users, AvatarProvider avatars, GeoLocationProvider geo,
                          FollowRepository follows, BlockRepository blocks, ReviewService reviews, LikeVisitService likeVisits) {
        this.likeVisits = likeVisits;
        this.reviews = reviews;
        this.follows = follows;
        this.blocks = blocks;
        this.users = users;
        this.avatars = avatars;
        this.geo = geo;
    }

    /** The IP is used for the lookup only and is never stored. */
    @Transactional
    public ProfileResponse get(Long userId, String clientIp) {
        User user = users.findById(userId).orElseThrow(() -> new UserNotFoundException(userId));
        if (clientIp != null) {
            geo.locate(clientIp).ifPresent(g -> {
                user.setDetectedCountry(g.country());
                user.setDetectedRegion(g.region());
                user.setLocationUpdatedAt(Instant.now());
            });
        }
        return toResponse(user);
    }

    @Transactional
    public ProfileResponse update(Long userId, ProfileRequest req) {
        User user = users.findById(userId).orElseThrow(() -> new UserNotFoundException(userId));
        String country = req.country() == null || req.country().isBlank()
                ? null : req.country().toUpperCase(Locale.ROOT);
        if (country != null && !ISO_COUNTRIES.contains(country)) {
            throw new InvalidProfileException("country must be an ISO 3166-1 code");
        }
        if (req.displayName() != null && req.displayName().length() > 100) {
            throw new InvalidProfileException("displayName too long");
        }
        if (req.intro() != null && req.intro().length() > 300) {
            throw new InvalidProfileException("intro too long");
        }
        String learning = req.learningLangs() == null ? null : String.join(",", req.learningLangs());
        if (learning != null && learning.length() > 100) {
            throw new InvalidProfileException("learningLangs too long");
        }
        user.setDisplayName(req.displayName());
        user.setNativeLang(req.nativeLang());
        user.setLearningLangs(learning);
        user.setCountry(country);
        user.setIntro(req.intro());
        String gender = req.gender() == null ? null : req.gender().toLowerCase(Locale.ROOT);
        if (gender != null && !GENDERS.contains(gender)) {
            throw new InvalidProfileException("gender must be male, female or other");
        }
        if (req.birthYear() != null
                && (req.birthYear() < 1900 || req.birthYear() > Year.now().getValue() - 13)) {
            throw new InvalidProfileException("birthYear out of range");
        }
        user.setGender(gender);
        user.setBirthYear(req.birthYear());
        if (req.interests() != null) {
            if (req.interests().size() > 10) throw new InvalidProfileException("at most 10 interests");
            for (String i : req.interests()) {
                if (i == null || i.isBlank() || i.contains(",") || i.length() > 25) {
                    throw new InvalidProfileException("invalid interest");
                }
            }
            user.setInterests(req.interests().stream().map(String::trim).collect(Collectors.joining(",")));
        }
        return toResponse(user);
    }

    private ProfileResponse toResponse(User u) {
        List<String> learning = u.getLearningLangs() == null || u.getLearningLangs().isBlank()
                ? List.of() : Arrays.asList(u.getLearningLangs().split(","));
        return new ProfileResponse(u.getId(), u.getUsername(), u.getDisplayName(), u.getNativeLang(),
                learning, u.getCountry(), u.getIntro(), avatars.avatarFor(u),
                u.getDetectedCountry(), u.getDetectedRegion(), split(u.getInterests()),
                follows.countByFollowedId(u.getId()), follows.countByFollowerId(u.getId()),
                likeVisits.likesCount(u.getId()), likeVisits.visitorsCount(u.getId()),
                u.getGender(), u.getBirthYear(), ageOf(u.getBirthYear()));
    }

    static Integer ageOf(Integer birthYear) {
        return birthYear == null ? null : Year.now().getValue() - birthYear;
    }

    private static List<String> split(String s) {
        return s == null || s.isBlank() ? List.of() : Arrays.asList(s.split(","));
    }

    @Transactional
    public OtherProfileResponse view(Long me, Long id) {
        User u = users.findById(id).orElseThrow(() -> new UserNotFoundException(id));
        if (blocks.existsByBlockerIdAndBlockedId(id, me)) throw new BlockedException();
        likeVisits.recordVisit(me, id);
        return new OtherProfileResponse(u.getId(), u.getUsername(), u.getDisplayName(), avatars.avatarFor(u),
                u.getCountry(), u.getNativeLang(), split(u.getLearningLangs()), split(u.getInterests()),
                u.getIntro(), follows.countByFollowedId(id), follows.countByFollowerId(id),
                follows.existsByFollowerIdAndFollowedId(me, id), blocks.existsByBlockerIdAndBlockedId(me, id),
                reviews.count(me, id), reviews.average(me, id), reviews.canReview(me, id), reviews.mine(me, id),
                likeVisits.likesCount(id), likeVisits.isLikedBy(me, id),
                u.getGender(), ageOf(u.getBirthYear()));
    }

    @Transactional(readOnly = true)
    public List<FollowUser> followers(Long me, Long id, int page, int size) {
        requireVisible(me, id);
        return users.findFollowers(id, PageRequest.of(page, size)).stream().map(this::toFollowUser).toList();
    }

    @Transactional(readOnly = true)
    public List<FollowUser> following(Long me, Long id, int page, int size) {
        requireVisible(me, id);
        return users.findFollowingPage(id, PageRequest.of(page, size)).stream().map(this::toFollowUser).toList();
    }

    private void requireVisible(Long me, Long id) {
        if (!users.existsById(id)) throw new UserNotFoundException(id);
        if (blocks.existsByBlockerIdAndBlockedId(id, me)) throw new BlockedException();
    }

    private FollowUser toFollowUser(User u) {
        return new FollowUser(u.getId(), u.getUsername(), u.getDisplayName(), avatars.avatarFor(u), u.getCountry());
    }

    @Transactional(readOnly = true)
    public List<UserSummary> blocked(Long me) {
        return blocks.findByBlockerIdOrderByCreatedAtDesc(me).stream()
                .flatMap(b -> users.findById(b.getBlockedId()).stream())
                .map(u -> new UserSummary(u.getId(), u.getUsername(), u.getDisplayName()))
                .toList();
    }
}
