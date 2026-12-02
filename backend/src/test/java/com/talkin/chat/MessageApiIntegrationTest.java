package com.talkin.chat;

import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class MessageApiIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private long conversation(long a, long b) {
        long id = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(id, a));
        participants.save(new ConversationParticipant(id, b));
        return id;
    }

    private void send(long convo, long as, String body) throws Exception {
        mvc.perform(post("/api/conversations/" + convo + "/messages")
                        .header("Authorization", bearer(as))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"" + body + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.body").value(body))
                .andExpect(jsonPath("$.senderId").value(as));
    }

    @Test
    void postThenGet_returnsSentMessage() throws Exception {
        long a = user("msga"), b = user("msgb");
        long c = conversation(a, b);
        send(c, a, "hello");
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(b)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].body").value("hello"))
                .andExpect(jsonPath("$[0].senderId").value(a));
    }

    @Test
    void nonParticipant_gets403_onPostAndGet() throws Exception {
        long a = user("pa"), b = user("pb"), x = user("px");
        long c = conversation(a, b);
        mvc.perform(post("/api/conversations/" + c + "/messages")
                        .header("Authorization", bearer(x))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"hi\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(x)))
                .andExpect(status().isForbidden());
    }

    @Test
    void blankBody_returns400_andNoToken_returns401() throws Exception {
        long a = user("ba"), b = user("bb");
        long c = conversation(a, b);
        mvc.perform(post("/api/conversations/" + c + "/messages")
                        .header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"  \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/conversations/" + c + "/messages")).andExpect(status().isUnauthorized());
    }
}
