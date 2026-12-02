package com.talkin.users;

import com.talkin.auth.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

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

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name, String nativeLang, String learning) {
        User u = new User(name, name + "@example.com");
        u.setDisplayName(name.toUpperCase());
        u.setNativeLang(nativeLang);
        u.setLearningLangs(learning);
        u.setCountry("ES");
        u.setIntro("hi " + name);
        return users.save(u).getId();
    }

    @Test
    void returnsMatchingUsersNewestFirst_withoutSelfBlockedOrNonMatching() throws Exception {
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
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(newest))
                .andExpect(jsonPath("$[1].id").value(old))
                .andExpect(jsonPath("$[0].username").value("new"))
                .andExpect(jsonPath("$[0].displayName").value("NEW"))
                .andExpect(jsonPath("$[0].avatar.initials").isString())
                .andExpect(jsonPath("$[0].country").value("ES"))
                .andExpect(jsonPath("$[0].nativeLang").value("fr"))
                .andExpect(jsonPath("$[0].learningLangs[1]").value("es"))
                .andExpect(jsonPath("$[0].intro").value("hi new"));
    }

    @Test
    void capsAtTwenty() throws Exception {
        long me = user("cap", "en", "es");
        for (int i = 0; i < 25; i++) user("s" + i, "es", "en");
        mvc.perform(get("/api/users/discover").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(20));
    }

    @Test
    void requiresToken() throws Exception {
        mvc.perform(get("/api/users/discover")).andExpect(status().isUnauthorized());
    }
}
