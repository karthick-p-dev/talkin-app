package com.talkin.users;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class ProfileService {

    private static final Set<String> ISO_COUNTRIES = Set.of(Locale.getISOCountries());

    private final UserRepository users;
    private final AvatarProvider avatars;
    private final GeoLocationProvider geo;

    public ProfileService(UserRepository users, AvatarProvider avatars, GeoLocationProvider geo) {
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
        return toResponse(user);
    }

    private ProfileResponse toResponse(User u) {
        List<String> learning = u.getLearningLangs() == null || u.getLearningLangs().isBlank()
                ? List.of() : Arrays.asList(u.getLearningLangs().split(","));
        return new ProfileResponse(u.getId(), u.getUsername(), u.getDisplayName(), u.getNativeLang(),
                learning, u.getCountry(), u.getIntro(), avatars.avatarFor(u),
                u.getDetectedCountry(), u.getDetectedRegion());
    }
}
