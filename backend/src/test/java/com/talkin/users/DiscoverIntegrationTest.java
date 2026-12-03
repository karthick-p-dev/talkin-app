package com.talkin.users;

import com.talkin.auth.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;
import java.time.Instant;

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

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name, String nativeLang, String learning) {
        return user(name, nativeLang, learning, "ES", null, null);
    }

    private long user(String name, String nativeLang, String learning, String country, String gender, Duration seenAgo) {
        User u = new User(name, name + "@example.com");
        u.setDisplayName(name.toUpperCase());
        u.setNativeLang(nativeLang);
        u.setLearningLangs(learning);
        u.setCountry(country);
        u.setGender(gender);
        u.setIntro("hi " + name);
        if (seenAgo != null) u.setLastSeenAt(Instant.now().minus(seenAgo));
        return users.save(u).getId();
    }

    @Test
    void noFilter_showsEveryoneNewestFirst_withoutSelfOrBlocked() throws Exception {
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
                .andExpect(jsonPath("$[0].id").value(newest))
                .andExpect(jsonPath("$[1].id").value(other))
                .andExpect(jsonPath("$[2].id").value(old))
                .andExpect(jsonPath("$[0].username").value("new"))
                .andExpect(jsonPath("$[0].displayName").value("NEW"))
                .andExpect(jsonPath("$[0].avatar.initials").isString())
                .andExpect(jsonPath("$[0].country").value("ES"))
                .andExpect(jsonPath("$[0].nativeLang").value("fr"))
                .andExpect(jsonPath("$[0].learningLangs[1]").value("es"))
                .andExpect(jsonPath("$[0].intro").value("hi new"))
                .andExpect(jsonPath("$[0].online").value(false))
                .andExpect(jsonPath("$[0].recentActive").value(false));
    }

    @Test
    void langFilter_matchesNativeOrLearning() throws Exception {
        long me = user("me", "en", "es");
        long nat = user("nat", "ta", "en");
        long learns = user("lrn", "fr", "en,ta");
        user("no", "de", "en,tam");
        mvc.perform(get("/api/users/discover?lang=TA").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(learns))
                .andExpect(jsonPath("$[1].id").value(nat));
    }

    @Test
    void genderAndCountryFilters_areSingleValue() throws Exception {
        long me = user("me", "en", "es");
        long f = user("f", "es", "en", "MX", "female", null);
        user("m", "es", "en", "MX", "male", null);
        user("fes", "es", "en", "ES", "female", null);
        mvc.perform(get("/api/users/discover?gender=female&country=mx").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(f))
                .andExpect(jsonPath("$[0].gender").value("female"));
        mvc.perform(get("/api/users/discover?gender=robot").header("Authorization", bearer(me)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void recentActive_isOnlineOrSeenWithin24h_andOnlineComesFirst() throws Exception {
        long me = user("me", "en", "es");
        long twoHours = user("h2", "es", "en", "ES", null, Duration.ofHours(2));
        long online = user("on", "es", "en", "ES", null, Duration.ZERO);
        user("old", "es", "en", "ES", null, Duration.ofDays(2));
        user("never", "es", "en", "ES", null, null);
        mvc.perform(get("/api/users/discover?recentActive=true").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(online))
                .andExpect(jsonPath("$[0].online").value(true))
                .andExpect(jsonPath("$[0].recentActive").value(true))
                .andExpect(jsonPath("$[1].id").value(twoHours))
                .andExpect(jsonPath("$[1].online").value(false))
                .andExpect(jsonPath("$[1].recentActive").value(true));
        // without the filter the recent ones still come first
        mvc.perform(get("/api/users/discover").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].id").value(online))
                .andExpect(jsonPath("$[1].id").value(twoHours));
    }

    @Test
    void hiddenLastSeen_readsNotActive() throws Exception {
        long me = user("me", "en", "es");
        long hid = user("hid", "es", "en", "ES", null, Duration.ZERO);
        long fol = user("fol", "es", "en", "ES", null, Duration.ofHours(1));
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
}
