package com.talkin.users;

import com.talkin.auth.JwtUtil;
import com.talkin.auth.RefreshTokenRepository;
import com.talkin.chat.Conversation;
import com.talkin.chat.ConversationParticipant;
import com.talkin.chat.ConversationParticipantRepository;
import com.talkin.chat.ConversationRepository;
import com.talkin.chat.Message;
import com.talkin.chat.MessageRepository;
import com.talkin.chat.TranslationProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class AccountLifecycleIntegrationTest {

    static final Instant NOW = Instant.parse("2026-12-03T10:00:00Z");

    @TestConfiguration
    static class FixedClock {
        @Bean @Primary
        Clock fixedClock() { return Clock.fixed(NOW, ZoneOffset.UTC); }

        // The stand-in translator returns the text unchanged, so this test provider tags the target language.
        @Bean @Primary
        TranslationProvider taggingProvider() { return (text, lang) -> "[" + lang + "] " + text; }
    }

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired UserAuthRepository auths;
    @Autowired RefreshTokenRepository tokens;
    @Autowired FollowRepository follows;
    @Autowired ProfileLikeRepository likes;
    @Autowired ProfileVisitRepository visits;
    @Autowired ReviewRepository reviews;
    @Autowired FeedbackRepository feedback;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;
    @Autowired AccountCleanupService cleanup;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private ResultActions as(long id, MockHttpServletRequestBuilder b) throws Exception {
        return mvc.perform(b.header("Authorization", bearer(id)));
    }

    private ResultActions putMe(long id, String json) throws Exception {
        return as(id, put("/api/users/me").contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private long chat(long a, long b) {
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        messages.save(new Message(c, a, "hi"));
        messages.save(new Message(c, b, "hello"));
        return c;
    }

    @Test
    void setupIsFree_thenEachFieldChangesOnce() throws Exception {
        long a = user("lc1");
        putMe(a, "{\"gender\":\"male\",\"birthYear\":1990,\"country\":\"BR\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.canChangeGender").value(true))
                .andExpect(jsonPath("$.canChangeBirthYear").value(true))
                .andExpect(jsonPath("$.canChangeCountry").value(true));
        putMe(a, "{\"gender\":\"female\",\"birthYear\":1991,\"country\":\"US\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.gender").value("female"))
                .andExpect(jsonPath("$.birthYear").value(1991))
                .andExpect(jsonPath("$.country").value("US"))
                .andExpect(jsonPath("$.canChangeGender").value(false))
                .andExpect(jsonPath("$.canChangeBirthYear").value(false))
                .andExpect(jsonPath("$.canChangeCountry").value(false));
        putMe(a, "{\"gender\":\"other\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FIELD_LOCKED")).andExpect(jsonPath("$.field").value("gender"));
        putMe(a, "{\"birthYear\":1980}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("birthYear"));
        putMe(a, "{\"country\":\"DE\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.field").value("country"));
        putMe(a, "{\"gender\":\"female\",\"country\":\"US\",\"displayName\":\"New Name\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("New Name"));
        as(a, get("/api/users/me")).andExpect(jsonPath("$.canChangeGender").value(false));
    }

    @Test
    void fieldsAreIndependent() throws Exception {
        long a = user("lc2");
        putMe(a, "{\"gender\":\"male\",\"birthYear\":1990,\"country\":\"BR\"}").andExpect(status().isOk());
        putMe(a, "{\"country\":\"US\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.canChangeCountry").value(false))
                .andExpect(jsonPath("$.canChangeGender").value(true));
        putMe(a, "{\"gender\":\"female\"}").andExpect(status().isOk());
    }

    @Test
    void settings_defaultAndSave() throws Exception {
        long a = user("lc3");
        putMe(a, "{\"nativeLang\":\"pt\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.translateTo").value("pt"))
                .andExpect(jsonPath("$.autoTranslate").value(true));
        putMe(a, "{\"nativeLang\":\"pt\",\"appLanguage\":\"es\",\"translateTo\":\"en\",\"autoTranslate\":false}")
                .andExpect(status().isOk());
        as(a, get("/api/users/me")).andExpect(jsonPath("$.appLanguage").value("es"))
                .andExpect(jsonPath("$.translateTo").value("en"))
                .andExpect(jsonPath("$.autoTranslate").value(false));
        putMe(a, "{\"translateTo\":\"not a lang\"}").andExpect(status().isBadRequest());
    }

    @Test
    void translation_withoutLang_usesTranslateTo() throws Exception {
        long a = user("lc4"), b = user("lc5");
        users.findById(a).ifPresent(u -> { u.setNativeLang("pt"); u.setTranslateTo("fr"); users.save(u); });
        long c = chat(a, b);
        long m = messages.findByConversationIdOrderBySentAtAscIdAsc(c).get(0).getId();
        as(a, get("/api/messages/" + m + "/translation")).andExpect(status().isOk())
                .andExpect(jsonPath("$.translated").value(org.hamcrest.Matchers.containsString("fr")));
    }

    @Test
    void hibernate_hidesUserEverywhere_andLoginReactivates() throws Exception {
        long a = user("hb1"), b = user("hb2");
        users.findById(b).ifPresent(u -> { u.setNativeLang("en"); users.save(u); });
        users.findById(a).ifPresent(u -> { u.setLearningLangs("en"); users.save(u); });
        long c = chat(a, b);
        follows.save(new Follow(a, b));
        follows.save(new Follow(b, a));
        likes.save(new ProfileLike(b, a));
        visits.save(new ProfileVisit(b, a, java.time.LocalDate.of(2026, 12, 3), Instant.now()));
        as(a, get("/api/users/discover")).andExpect(jsonPath("$.length()").value(1));

        as(b, post("/api/users/me/hibernate")).andExpect(status().isOk())
                .andExpect(jsonPath("$.hibernatedAt").isString());
        assertNotNull(users.findById(b).orElseThrow().getHibernatedAt());

        as(a, get("/api/users/discover")).andExpect(jsonPath("$.length()").value(0));
        as(a, get("/api/users/search?q=hb")).andExpect(jsonPath("$.length()").value(1));
        as(a, get("/api/users/me/following")).andExpect(jsonPath("$.length()").value(0));
        as(a, get("/api/users/me/followers")).andExpect(jsonPath("$.length()").value(0));
        as(a, get("/api/users/me/likes")).andExpect(jsonPath("$.length()").value(0));
        as(a, get("/api/users/me/visitors")).andExpect(jsonPath("$.length()").value(0));
        as(a, get("/api/users/" + b)).andExpect(status().isNotFound());
        as(a, get("/api/users/" + b + "/followers")).andExpect(status().isNotFound());
        as(a, post("/api/conversations/" + c + "/messages").contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"yo\"}")).andExpect(status().isNotFound());
        as(a, put("/api/users/" + b + "/like")).andExpect(status().isNotFound());
    }

    @Test
    void hibernatedUser_notInSearch_andLoginClearsFlag() throws Exception {
        mvc.perform(post("/api/users/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"sleepy\",\"email\":\"sleepy@example.com\",\"password\":\"pw123456\"}"))
                .andExpect(status().isCreated());
        long s = users.findByUsername("sleepy").orElseThrow().getId();
        long viewer = user("viewer");
        as(s, post("/api/users/me/hibernate")).andExpect(status().isOk());
        as(viewer, get("/api/users/search?q=sleepy")).andExpect(jsonPath("$.length()").value(0));

        String login = "{\"provider\":\"email\",\"identifier\":\"sleepy@example.com\",\"credential\":\"pw123456\"}";
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login))
                .andExpect(status().isOk()).andExpect(jsonPath("$.reactivated").value("hibernate"));
        assertNull(users.findById(s).orElseThrow().getHibernatedAt());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login))
                .andExpect(status().isOk()).andExpect(jsonPath("$.reactivated").doesNotExist());
        as(viewer, get("/api/users/search?q=sleepy")).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void delete_marksPending_hidesUser_andLoginCancels() throws Exception {
        mvc.perform(post("/api/users/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"leaver\",\"email\":\"leaver@example.com\",\"password\":\"pw123456\"}"))
                .andExpect(status().isCreated());
        long l = users.findByUsername("leaver").orElseThrow().getId();
        long viewer = user("viewer2");
        as(l, delete("/api/users/me")).andExpect(status().isOk()).andExpect(jsonPath("$.deleteRequestedAt").isString());
        as(viewer, get("/api/users/" + l)).andExpect(status().isNotFound());
        as(viewer, get("/api/users/search?q=leaver")).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"provider\":\"email\",\"identifier\":\"leaver@example.com\",\"credential\":\"pw123456\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.reactivated").value("delete"));
        assertNull(users.findById(l).orElseThrow().getDeleteRequestedAt());
        as(viewer, get("/api/users/" + l)).andExpect(status().isOk());
    }

    @Test
    void dailyJob_deletesAfter30Days_keepsMessages_andOthers() throws Exception {
        mvc.perform(post("/api/users/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"gone\",\"email\":\"gone@example.com\",\"password\":\"pw123456\"}"))
                .andExpect(status().isCreated());
        long g = users.findByUsername("gone").orElseThrow().getId();
        long recent = user("recent"), other = user("other");
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"provider\":\"email\",\"identifier\":\"gone@example.com\",\"credential\":\"pw123456\"}"))
                .andExpect(status().isOk());
        long c = chat(g, other);
        follows.save(new Follow(g, other));
        follows.save(new Follow(other, g));
        likes.save(new ProfileLike(other, g));
        visits.save(new ProfileVisit(g, other, java.time.LocalDate.of(2026, 12, 1), Instant.now()));
        reviews.save(new Review(g, other, 5, "nice"));
        reviews.save(new Review(other, recent, 4, "ok"));
        feedback.save(new Feedback(g, "bye"));
        users.findById(g).ifPresent(u -> { u.setDeleteRequestedAt(NOW.minus(31, ChronoUnit.DAYS)); users.save(u); });
        users.findById(recent).ifPresent(u -> { u.setDeleteRequestedAt(NOW.minus(29, ChronoUnit.DAYS)); users.save(u); });

        assertEquals(1, cleanup.purgeExpired());

        assertFalse(users.existsById(g));
        assertTrue(users.existsById(recent));
        assertTrue(auths.findAll().stream().noneMatch(a -> a.getUser().getId().equals(g)));
        assertEquals(0, tokens.count());
        assertEquals(0, follows.count());
        assertEquals(0, likes.count());
        assertEquals(0, visits.count());
        assertEquals(1, reviews.count());
        assertEquals(0, feedback.count());
        assertEquals(2, messages.findByConversationIdOrderBySentAtAscIdAsc(c).size());
        as(other, get("/api/conversations/" + c + "/messages")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].senderName").value("Deleted user"))
                .andExpect(jsonPath("$[1].senderName").value("other"));
        as(other, get("/api/conversations")).andExpect(jsonPath("$[0].otherUser.displayName").value("Deleted user"));
        as(other, post("/api/conversations/" + c + "/messages").contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"hello?\"}")).andExpect(status().isNotFound());
    }

    @Test
    void feedback_storesText_andValidates() throws Exception {
        long a = user("fb1");
        as(a, post("/api/feedback").contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"Love it\"}"))
                .andExpect(status().isCreated());
        var f = feedback.findAll().get(0);
        assertEquals(a, f.getUserId());
        assertEquals("Love it", f.getText());
        assertNotNull(f.getCreatedAt());
        as(a, post("/api/feedback").contentType(MediaType.APPLICATION_JSON).content("{\"text\":\" \"}"))
                .andExpect(status().isBadRequest());
        as(a, post("/api/feedback").contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"" + "x".repeat(1001) + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/feedback").contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"hi\"}"))
                .andExpect(status().isUnauthorized());
        assertEquals(1, feedback.count());
    }

    @Test
    void newEndpoints_requireJwt() throws Exception {
        mvc.perform(post("/api/users/me/hibernate")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/users/me")).andExpect(status().isUnauthorized());
    }
}
