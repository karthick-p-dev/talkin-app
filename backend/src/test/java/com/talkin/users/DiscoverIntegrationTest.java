package com.talkin.users;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class DiscoverIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired FollowRepository follows;
    @Autowired ObjectMapper json;
    @Autowired com.talkin.moments.MomentRepository momentRepo;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name, String nativeLang, String learning) {
        return user(name, nativeLang, learning, "ES", null, null, null);
    }

    private long user(String name, String nativeLang, String learning, String country, String gender, Duration seenAgo, String interests) {
        User u = new User(name, name + "@example.com");
        u.setDisplayName(name.toUpperCase());
        u.setNativeLang(nativeLang);
        u.setLearningLangs(learning);
        u.setCountry(country);
        u.setGender(gender);
        u.setInterests(interests);
        u.setIntro("hi " + name);
        if (seenAgo != null) u.setLastSeenAt(Instant.now().minus(seenAgo));
        return users.save(u).getId();
    }

    private List<Long> ids(String url, long me) throws Exception {
        String body = mvc.perform(get(url).header("Authorization", bearer(me))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<Long> out = new ArrayList<>();
        for (JsonNode n : json.readTree(body)) out.add(n.get("id").asLong());
        return out;
    }

    private static Object[] asInts(long... v) {
        Object[] o = new Object[v.length];
        for (int i = 0; i < v.length; i++) o[i] = (int) v[i];
        return o;
    }

    @Test
    void noFilter_showsEveryone_withoutSelfOrBlocked_withAllFields() throws Exception {
        long me = user("me", "en", "es,fr");
        long old = user("old", "es", "en");
        long blockedByMe = user("bbm", "es", "en");
        long blocksMe = user("bm", "fr", "en");
        long other = user("oth", "de", "en");
        long newest = user("new", "fr", "en,es");
        blocks.save(new Block(me, blockedByMe));
        blocks.save(new Block(blocksMe, me));

        mvc.perform(get("/api/users/discover").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[*].id", containsInAnyOrder(asInts(newest, other, old))));
        mvc.perform(get("/api/users/discover?country=ES&lang=fr").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].id").value(newest))
                .andExpect(jsonPath("$[0].username").value("new"))
                .andExpect(jsonPath("$[0].displayName").value("NEW"))
                .andExpect(jsonPath("$[0].avatar.initials").isString())
                .andExpect(jsonPath("$[0].country").value("ES"))
                .andExpect(jsonPath("$[0].nativeLang").value("fr"))
                .andExpect(jsonPath("$[0].learningLangs[1]").value("es"))
                .andExpect(jsonPath("$[0].intro").value("hi new"))
                .andExpect(jsonPath("$[0].online").value(false))
                .andExpect(jsonPath("$[0].recentActive").value(false))
                .andExpect(jsonPath("$[0].sharedInterests").isArray());
    }

    @Test
    void langFilter_matchesNativeOrLearning() throws Exception {
        long me = user("me", "en", "es");
        long nat = user("nat", "ta", "en");
        long learns = user("lrn", "fr", "en,ta");
        user("no", "de", "en,tam");
        mvc.perform(get("/api/users/discover?lang=TA").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[*].id", containsInAnyOrder(asInts(nat, learns))));
    }

    @Test
    void genderAndCountryFilters_areSingleValue() throws Exception {
        long me = user("me", "en", "es");
        long f = user("f", "es", "en", "MX", "female", null, null);
        user("m", "es", "en", "MX", "male", null, null);
        user("fes", "es", "en", "ES", "female", null, null);
        mvc.perform(get("/api/users/discover?gender=female&country=mx").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(f))
                .andExpect(jsonPath("$[0].gender").value("female"));
        mvc.perform(get("/api/users/discover?gender=robot").header("Authorization", bearer(me)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void recentActive_isOnlineOrSeenWithin24h() throws Exception {
        long me = user("me", "en", "es");
        long twoHours = user("h2", "es", "en", "ES", null, Duration.ofHours(2), null);
        long online = user("on", "es", "en", "ES", null, Duration.ZERO, null);
        user("old", "es", "en", "ES", null, Duration.ofDays(2), null);
        user("never", "es", "en", "ES", null, null, null);
        mvc.perform(get("/api/users/discover?recentActive=true").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[*].id", containsInAnyOrder(asInts(online, twoHours))))
                .andExpect(jsonPath("$[?(@.id == " + online + ")].online").value(true))
                .andExpect(jsonPath("$[?(@.id == " + twoHours + ")].online").value(false))
                .andExpect(jsonPath("$[?(@.id == " + twoHours + ")].recentActive").value(true));
    }

    @Test
    void hiddenLastSeen_readsNotActive() throws Exception {
        long me = user("me", "en", "es");
        long hid = user("hid", "es", "en", "ES", null, Duration.ZERO, null);
        long fol = user("fol", "es", "en", "ES", null, Duration.ofHours(1), null);
        User h = users.findById(hid).orElseThrow();
        h.setLastSeenVisibility("nobody");
        users.save(h);
        User fo = users.findById(fol).orElseThrow();
        fo.setLastSeenVisibility("following");
        users.save(fo);
        mvc.perform(get("/api/users/discover?recentActive=true").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(0));
        follows.save(new Follow(fol, me));
        mvc.perform(get("/api/users/discover?recentActive=true").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(fol));
    }

    @Test
    void sharedInterestsAndLanguageMatch_rankFirst_forAnySeed() throws Exception {
        long me = user("me", "en", "es", "IN", null, null, "Music,Books,Food");
        // +3 +3 +3 interests, +4 speaks Spanish, +2 learns English = 15; random part is at most 4
        long best = user("best", "es", "en", "ES", null, null, "music,books,food");
        long none1 = user("n1", "de", "fr", "DE", null, null, "Cars");
        long none2 = user("n2", "de", "fr", "DE", null, null, null);
        for (long seed = 1; seed <= 5; seed++) {
            List<Long> order = ids("/api/users/discover?seed=" + seed, me);
            assertThat(order).containsExactlyInAnyOrder(best, none1, none2);
            assertThat(order.get(0)).isEqualTo(best);
        }
        mvc.perform(get("/api/users/discover?seed=1").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].sharedInterests", containsInAnyOrder("music", "books", "food")));
    }

    @Test
    void sameSeed_sameOrder_noRepeatsAcrossPages_otherSeedShuffles() throws Exception {
        long me = user("me", "en", "es");
        for (int i = 0; i < 30; i++) user("s" + i, "es", "en");
        List<Long> a = ids("/api/users/discover?seed=42", me);
        List<Long> b = ids("/api/users/discover?seed=42", me);
        assertThat(a).hasSize(20).isEqualTo(b);
        List<Long> p2 = ids("/api/users/discover?seed=42&page=1", me);
        assertThat(p2).hasSize(10);
        Set<Long> all = new HashSet<>(a);
        all.addAll(p2);
        assertThat(all).hasSize(30);
        boolean changed = false;
        for (long s = 1; s <= 10 && !changed; s++) changed = !ids("/api/users/discover?seed=" + s, me).equals(a);
        assertThat(changed).isTrue();
        // no seed: steady order within the day
        assertThat(ids("/api/users/discover", me)).isEqualTo(ids("/api/users/discover", me));
    }

    @Test
    void pagesOfTwentyByDefault_limitCappedAtFifty() throws Exception {
        long me = user("cap", "en", "es");
        for (int i = 0; i < 25; i++) user("s" + i, "es", "en");
        mvc.perform(get("/api/users/discover").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(20));
        mvc.perform(get("/api/users/discover?page=1").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(5));
        mvc.perform(get("/api/users/discover?limit=500").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(25));
    }

    @Test
    void requiresToken() throws Exception {
        mvc.perform(get("/api/users/discover")).andExpect(status().isUnauthorized());
    }

    private JsonNode card(long viewer, long person) throws Exception {
        String body = mvc.perform(get("/api/users/discover").header("Authorization", bearer(viewer)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        for (JsonNode n : json.readTree(body)) if (n.get("id").asLong() == person) return n;
        throw new AssertionError("person not in discover");
    }

    private void moment(long author, String media, long minutesAgo) {
        momentRepo.save(new com.talkin.moments.Moment(author, "t", media, "en", Instant.now().minus(Duration.ofMinutes(minutesAgo))));
    }

    @Test
    void coverPhotos_areNewestThree_withTotal_andEmptyWithoutPhotos() throws Exception {
        long me = user("me", "en", "es");
        long a = user("aa", "es", "en");
        long b = user("bb", "es", "en");
        moment(a, "m1,m2", 30);
        moment(a, null, 20);
        moment(a, "m3,m4", 10);
        JsonNode ca = card(me, a);
        assertThat(ca.get("coverPhotos")).hasSize(3);
        assertThat(ca.get("coverPhotos").get(0).asText()).isEqualTo("/api/media/m3");
        assertThat(ca.get("coverPhotos").get(2).asText()).isEqualTo("/api/media/m1");
        assertThat(ca.get("coverPhotoTotal").asInt()).isEqualTo(4);
        JsonNode cb = card(me, b);
        assertThat(cb.get("coverPhotos")).isEmpty();
        assertThat(cb.get("coverPhotoTotal").asInt()).isZero();
    }

    @Test
    void coverPhotos_skipDeletedMoments() throws Exception {
        long me = user("me", "en", "es");
        long a = user("aa", "es", "en");
        moment(a, "m1", 30);
        com.talkin.moments.Moment gone = new com.talkin.moments.Moment(a, "t", "m2", "en", Instant.now());
        gone.setDeletedAt(Instant.now());
        momentRepo.save(gone);
        assertThat(card(me, a).get("coverPhotos")).hasSize(1);
    }
}
