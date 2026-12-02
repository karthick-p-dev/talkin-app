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
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TranslationQuotaFallbackTest.QuotaConfig.class)
class TranslationQuotaFallbackTest {

    @TestConfiguration
    static class QuotaConfig {
        @Bean @Primary
        TranslationProvider quotaProvider() {
            return (text, lang) -> { throw new TranslationQuotaExceededException("quota"); };
        }
    }

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;
    @Autowired TranslationCacheRepository cache;

    @Test
    void quotaExceeded_returnsOriginalText_notTranslated_andIsNotCached() throws Exception {
        long a = users.save(new User("qa", "qa@example.com")).getId();
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        long m = messages.save(new Message(c, a, "hello")).getId();
        mvc.perform(get("/api/messages/" + m + "/translation?lang=es").header("Authorization", "Bearer " + jwt.generate(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.translated").value("hello"))
                .andExpect(jsonPath("$.isTranslated").value(false));
        org.junit.jupiter.api.Assertions.assertTrue(
                cache.findById(new TranslationCache.Key(m, "es")).isEmpty());
    }
}
