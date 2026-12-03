package com.talkin.users;

import com.talkin.chat.PresenceService;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class DiscoverService {

    public static final int DEFAULT_LIMIT = 20;
    public static final int MAX_LIMIT = 50;
    /** Newest accounts considered per request; sorting by activity happens in memory over this window. */
    static final int CANDIDATES = 500;
    private static final Set<String> GENDERS = Set.of("female", "male", "other");

    /** Single-value filters; null means any. */
    public record Filter(String gender, String lang, String country, boolean recentActive, int page, int limit) {
        public static Filter none() { return new Filter(null, null, null, false, 0, DEFAULT_LIMIT); }
    }

    private record Row(User user, PresenceService.Activity activity) {}

    private final UserRepository users;
    private final AvatarProvider avatars;
    private final PresenceService presence;

    public DiscoverService(UserRepository users, AvatarProvider avatars, PresenceService presence) {
        this.users = users;
        this.avatars = avatars;
        this.presence = presence;
    }

    @Transactional(readOnly = true)
    public List<DiscoverResponse> discover(Long userId) {
        return discover(userId, Filter.none());
    }

    @Transactional(readOnly = true)
    public List<DiscoverResponse> discover(Long userId, Filter f) {
        users.findById(userId).orElseThrow(() -> new UserNotFoundException(userId));
        String gender = clean(f.gender());
        if (gender != null && !GENDERS.contains(gender)) throw new IllegalArgumentException("gender must be female, male or other");
        String lang = clean(f.lang());
        String country = f.country() == null || f.country().isBlank() ? null : f.country().trim().toUpperCase(Locale.ROOT);
        int limit = Math.max(1, Math.min(MAX_LIMIT, f.limit()));
        int page = Math.max(0, f.page());

        Comparator<Row> order = Comparator
                .comparing((Row r) -> !r.activity().online())
                .thenComparing(r -> r.activity().recentActive() ? r.user().getLastSeenAt() : null,
                        Comparator.nullsLast(Comparator.<Instant>reverseOrder()))
                .thenComparing(r -> r.user().getId(), Comparator.reverseOrder());

        return users.discoverFiltered(userId, gender, country, lang, PageRequest.of(0, CANDIDATES)).stream()
                .map(u -> new Row(u, presence.activity(userId, u)))
                .filter(r -> !f.recentActive() || r.activity().recentActive())
                .sorted(order)
                .skip((long) page * limit)
                .limit(limit)
                .map(r -> toResponse(r.user(), r.activity()))
                .toList();
    }

    private DiscoverResponse toResponse(User u, PresenceService.Activity a) {
        return new DiscoverResponse(u.getId(), u.getDisplayName(), u.getUsername(), avatars.avatarFor(u),
                u.getCountry(), u.getNativeLang(), split(u.getLearningLangs()), u.getIntro(),
                ProfileService.ageOf(u.getBirthYear()), u.getGender(), a.online(), a.recentActive());
    }

    private static String clean(String s) {
        return s == null || s.isBlank() ? null : s.trim().toLowerCase(Locale.ROOT);
    }

    private static List<String> split(String csv) {
        return csv == null || csv.isBlank() ? List.of() : Arrays.stream(csv.split(",")).map(String::trim).toList();
    }
}
