package com.talkin.chat;

import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TranslateIntroAndLimitTest.CountingConfig.class)
@TestPropertySource(properties = "talkin.translation.daily-chars=50")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class TranslateIntroAndLimitTest {

    static final AtomicInteger CALLS = new AtomicInteger();

    @TestConfiguration
    static class CountingConfig {
        @Bean @Primary
        TranslationProvider countingProvider() {
            return (text, lang) -> {
                CALLS.incrementAndGet();
                return "[" + lang + "] " + text;
            };
        }
    }

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;
    @Autowired TranslationUsageRepository usage;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String n) { return users.save(new User(n, n + "@example.com")).getId(); }

    private String body(String text, String lang) {
        return "{\"text\":\"" + text + "\",\"lang\":\"" + lang + "\"}";
    }

    private org.springframework.test.web.servlet.ResultActions tr(long u, String text, String lang) throws Exception {
        return mvc.perform(post("/api/translate").header("Authorization", bearer(u))
                .contentType(MediaType.APPLICATION_JSON).content(body(text, lang)));
    }

    @Test
    void translate_returnsTranslation_cachesAndRequiresAuth() throws Exception {
        long u = user("tia");
        CALLS.set(0);
        mvc.perform(post("/api/translate").contentType(MediaType.APPLICATION_JSON).content(body("hello", "es")))
                .andExpect(status().isUnauthorized());
        for (int i = 0; i < 2; i++) {
            tr(u, "hello", "es").andExpect(status().isOk())
                    .andExpect(jsonPath("$.translated").value("[es] hello"))
                    .andExpect(jsonPath("$.isTranslated").value(true));
        }
        assertEquals(1, CALLS.get());
        mvc.perform(get("/api/users/me/translation-usage").header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.usedToday").value(5)).andExpect(jsonPath("$.limit").value(50));
    }

    @Test
    void translate_validatesTextAndLang() throws Exception {
        long u = user("tib");
        tr(u, "", "es").andExpect(status().isBadRequest());
        tr(u, "a".repeat(1001), "es").andExpect(status().isBadRequest());
        tr(u, "hi", "").andExpect(status().isBadRequest());
        tr(u, "a".repeat(1000), "es").andExpect(status().isOk())
                .andExpect(jsonPath("$.reason").value("DAILY_LIMIT"));
    }

    @Test
    void overLimit_returnsOriginalWithReason_andCachedDoesNotCount() throws Exception {
        long u = user("tic");
        String t40 = "a".repeat(40);
        tr(u, t40, "es").andExpect(jsonPath("$.isTranslated").value(true));
        tr(u, t40, "es").andExpect(jsonPath("$.isTranslated").value(true));
        mvc.perform(get("/api/users/me/translation-usage").header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.usedToday").value(40));
        tr(u, "b".repeat(11), "es").andExpect(status().isOk())
                .andExpect(jsonPath("$.translated").value("b".repeat(11)))
                .andExpect(jsonPath("$.isTranslated").value(false))
                .andExpect(jsonPath("$.reason").value("DAILY_LIMIT"));
        tr(u, "b".repeat(10), "es").andExpect(jsonPath("$.isTranslated").value(true));
    }

    @Test
    void messageTranslationsCountToo_andOtherUsersAreSeparate() throws Exception {
        long a = user("tid"), b = user("tie");
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        long m = messages.save(new Message(c, a, "c".repeat(45))).getId();
        mvc.perform(get("/api/messages/" + m + "/translation?lang=es").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$.isTranslated").value(true));
        tr(b, "d".repeat(10), "es").andExpect(jsonPath("$.reason").value("DAILY_LIMIT"));
        tr(a, "d".repeat(10), "es").andExpect(jsonPath("$.isTranslated").value(true));
        mvc.perform(get("/api/messages/" + m + "/translation?lang=fr").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$.isTranslated").value(false))
                .andExpect(jsonPath("$.reason").value("DAILY_LIMIT"));
    }

    @Test
    void usageResetsOnNewUtcDay() throws Exception {
        long u = user("tif");
        usage.save(new TranslationUsage(u, LocalDate.now(ZoneOffset.UTC).minusDays(1), 50));
        mvc.perform(get("/api/users/me/translation-usage").header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.usedToday").value(0));
        tr(u, "hello", "es").andExpect(jsonPath("$.isTranslated").value(true));
    }
}
