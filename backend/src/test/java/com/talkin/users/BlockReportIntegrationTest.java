package com.talkin.users;

import com.talkin.auth.JwtUtil;
import com.talkin.chat.Conversation;
import com.talkin.chat.ConversationParticipant;
import com.talkin.chat.ConversationParticipantRepository;
import com.talkin.chat.ConversationRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class BlockReportIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired ReportRepository reports;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private void send(long convo, long as, int expected) throws Exception {
        mvc.perform(post("/api/conversations/" + convo + "/messages")
                        .header("Authorization", bearer(as))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"hi\"}"))
                .andExpect(status().is(expected));
    }

    @Test
    void blockedUser_messagesRejectedWith403() throws Exception {
        long a = user("bla"), b = user("blb");
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        send(c, b, 201);

        mvc.perform(post("/api/users/" + b + "/block").header("Authorization", bearer(a)))
                .andExpect(status().isOk());
        assertTrue(blocks.existsByBlockerIdAndBlockedId(a, b));

        send(c, b, 403);
        send(c, a, 201);
    }

    @Test
    void report_storesRow_andRejectsSelfUnknownAndAnonymous() throws Exception {
        long a = user("rpa"), b = user("rpb");
        mvc.perform(post("/api/users/" + b + "/report").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"spam\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber());
        assertEquals(1, reports.count());
        Report r = reports.findAll().get(0);
        assertEquals(a, r.getReporterId());
        assertEquals(b, r.getReportedId());
        assertEquals("spam", r.getReason());

        mvc.perform(post("/api/users/" + a + "/report").header("Authorization", bearer(a)))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/users/9999/report").header("Authorization", bearer(a)))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/users/" + b + "/report")).andExpect(status().isUnauthorized());
        assertEquals(1, reports.count());
    }
}
