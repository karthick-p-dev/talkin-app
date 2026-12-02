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
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TranslationTest.CountingConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class TranslationTest {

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
    @Autowired TranslationService service;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String n) { return users.save(new User(n, n + "@example.com")).getId(); }

    private long[] setup() {
        long a = user("tra"), b = user("trb");
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        long m = messages.save(new Message(c, a, "hello")).getId();
        return new long[]{a, b, m};
    }

    @Test
    void translation_isReturnedFromProvider_andCached() throws Exception {
        long[] s = setup();
        CALLS.set(0);
        for (int i = 0; i < 2; i++) {
            mvc.perform(get("/api/messages/" + s[2] + "/translation?lang=es").header("Authorization", bearer(s[1])))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.translated").value("[es] hello"));
        }
        assertEquals(1, CALLS.get());
        service.translate(s[1], s[2], "fr");
        assertEquals(2, CALLS.get());
    }

    @Test
    void errors_403_404_400_401() throws Exception {
        long[] s = setup();
        long x = user("trx");
        mvc.perform(get("/api/messages/" + s[2] + "/translation?lang=es").header("Authorization", bearer(x)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/messages/9999/translation?lang=es").header("Authorization", bearer(s[0])))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/messages/" + s[2] + "/translation").header("Authorization", bearer(s[0])))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/messages/" + s[2] + "/translation?lang=es")).andExpect(status().isUnauthorized());
    }
}
