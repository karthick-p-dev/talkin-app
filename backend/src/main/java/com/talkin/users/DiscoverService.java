package com.talkin.users;

import com.talkin.chat.PresenceService;
import com.talkin.moments.Moment;
import com.talkin.moments.MomentRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class DiscoverService {

    public static final int DEFAULT_LIMIT = 20;
    public static final int MAX_LIMIT = 50;
    /** Newest accounts considered per request; scoring and shuffling happen in memory over this window. */
    static final int CANDIDATES = 500;
    private static final Set<String> GENDERS = Set.of("female", "male", "other");

    static final int PER_SHARED_INTEREST = 3;
    static final int SPEAKS_WHAT_I_LEARN = 4;
    static final int LEARNS_WHAT_I_SPEAK = 2;
    static final int ONLINE = 3;
    static final int RECENT = 1;
    static final int RANDOM_SPAN = 5; // random part is 0..4

    /** Single-value filters; null means any. A null seed means "today's seed for this user". */
    public record Filter(String gender, String lang, String country, boolean recentActive, int page, int limit, Long seed) {
        public Filter(String gender, String lang, String country, boolean recentActive, int page, int limit) {
            this(gender, lang, country, recentActive, page, limit, null);
        }
        public static Filter none() { return new Filter(null, null, null, false, 0, DEFAULT_LIMIT, null); }
    }

    private record Row(User user, PresenceService.Activity activity, List<String> shared, int score) {}

    private final UserRepository users;
    private final AvatarProvider avatars;
    private final PresenceService presence;
    private final Clock clock;
    private final MomentRepository moments;

    public DiscoverService(UserRepository users, AvatarProvider avatars, PresenceService presence, Clock clock,
                           MomentRepository moments) {
        this.moments = moments;
        this.users = users;
        this.avatars = avatars;
        this.presence = presence;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<DiscoverResponse> discover(Long userId) {
        return discover(userId, Filter.none());
    }

    @Transactional(readOnly = true)
    public List<DiscoverResponse> discover(Long userId, Filter f) {
        User me = users.findById(userId).orElseThrow(() -> new UserNotFoundException(userId));
        String gender = clean(f.gender());
        if (gender != null && !GENDERS.contains(gender)) throw new IllegalArgumentException("gender must be female, male or other");
        String lang = clean(f.lang());
        String country = f.country() == null || f.country().isBlank() ? null : f.country().trim().toUpperCase(Locale.ROOT);
        int limit = Math.max(1, Math.min(MAX_LIMIT, f.limit()));
        int page = Math.max(0, f.page());
        long seed = f.seed() != null ? f.seed() : dailySeed(userId);

        Set<String> myInterests = lowerSet(me.getInterests());
        Set<String> iLearn = lowerSet(me.getLearningLangs());
        String iSpeak = clean(me.getNativeLang());

        return users.discoverFiltered(userId, gender, country, lang, PageRequest.of(0, CANDIDATES)).stream()
                .map(u -> score(u, presence.activity(userId, u), myInterests, iLearn, iSpeak, seed, userId))
                .filter(r -> !f.recentActive() || r.activity().recentActive())
                .sorted(Comparator.comparingInt(Row::score).reversed().thenComparing(r -> r.user().getId()))
                .skip((long) page * limit)
                .limit(limit)
                .map(r -> toResponse(r, userId))
                .toList();
    }

    private Row score(User u, PresenceService.Activity a, Set<String> myInterests, Set<String> iLearn, String iSpeak,
                      long seed, Long me) {
        List<String> shared = split(u.getInterests()).stream()
                .filter(i -> myInterests.contains(i.toLowerCase(Locale.ROOT))).distinct().toList();
        int s = shared.size() * PER_SHARED_INTEREST;
        String theySpeak = clean(u.getNativeLang());
        if (theySpeak != null && iLearn.contains(theySpeak)) s += SPEAKS_WHAT_I_LEARN;
        if (iSpeak != null && lowerSet(u.getLearningLangs()).contains(iSpeak)) s += LEARNS_WHAT_I_SPEAK;
        if (a.online()) s += ONLINE;
        else if (a.recentActive()) s += RECENT;
        s += randomPart(seed, me, u.getId());
        return new Row(u, a, shared, s);
    }

    /** Same (seed, viewer, person) always gives the same 0..4, so pages stay steady. */
    public static int randomPart(long seed, long viewer, long person) {
        long h = seed * 0x9E3779B97F4A7C15L ^ viewer * 0xC2B2AE3D27D4EB4FL ^ person * 0x165667B19E3779F9L;
        h ^= (h >>> 33);
        h *= 0xFF51AFD7ED558CCDL;
        h ^= (h >>> 33);
        return (int) Math.floorMod(h, RANDOM_SPAN);
    }

    private long dailySeed(Long userId) {
        return LocalDate.now(clock.withZone(ZoneOffset.UTC)).toEpochDay() * 31 + userId;
    }

    static final int COVER_PHOTOS = 3;
    static final int COVER_MOMENTS = 10;

    private DiscoverResponse toResponse(Row r, Long viewer) {
        User u = r.user();
        PresenceService.Activity a = r.activity();
        List<String> photoIds = new java.util.ArrayList<>();
        for (Moment m : moments.byAuthor(viewer, Long.MAX_VALUE, u.getId(), PageRequest.of(0, COVER_MOMENTS))) {
            photoIds.addAll(split(m.getMediaIds()));
        }
        List<String> cover = photoIds.stream().limit(COVER_PHOTOS).map(id -> "/api/media/" + id).toList();
        return new DiscoverResponse(u.getId(), u.getDisplayName(), u.getUsername(), avatars.avatarFor(u),
                u.getCountry(), u.getNativeLang(), split(u.getLearningLangs()), u.getIntro(),
                ProfileService.ageOf(u.getBirthYear()), u.getGender(), a.online(), a.recentActive(), r.shared(),
                cover, photoIds.size());
    }

    private static String clean(String s) {
        return s == null || s.isBlank() ? null : s.trim().toLowerCase(Locale.ROOT);
    }

    private static Set<String> lowerSet(String csv) {
        Set<String> out = new LinkedHashSet<>();
        for (String s : split(csv)) if (!s.isEmpty()) out.add(s.toLowerCase(Locale.ROOT));
        return out;
    }

    private static List<String> split(String csv) {
        return csv == null || csv.isBlank() ? List.of() : Arrays.stream(csv.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
