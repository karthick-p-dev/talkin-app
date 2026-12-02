package com.talkin.chat;

import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ConversationListIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;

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

    private void message(long convo, long sender, String body, Instant at) {
        Message m = new Message(convo, sender, body);
        m.setSentAt(at);
        messages.save(m);
    }

    @Test
    void returnsOwnConversationsWithLastMessage_newestFirst() throws Exception {
        long me = user("cl_me"), a = user("cl_a"), b = user("cl_b"), x = user("cl_x"), y = user("cl_y");
        Instant t = Instant.parse("2026-01-01T00:00:00Z");
        long older = conversation(me, a);
        long newer = conversation(me, b);
        long foreign = conversation(x, y);
        message(older, me, "old-first", t);
        message(older, a, "old-last", t.plusSeconds(10));
        message(newer, b, "new-last", t.plusSeconds(60));
        message(foreign, x, "secret", t.plusSeconds(120));

        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(newer))
                .andExpect(jsonPath("$[0].otherUser.id").value(b))
                .andExpect(jsonPath("$[0].lastMessage.body").value("new-last"))
                .andExpect(jsonPath("$[1].id").value(older))
                .andExpect(jsonPath("$[1].otherUser.id").value(a))
                .andExpect(jsonPath("$[1].lastMessage.body").value("old-last"));
    }

    @Test
    void emptyConversationHasNullLastMessage_andNoTokenGets401() throws Exception {
        long me = user("cl_m2"), a = user("cl_a2");
        conversation(me, a);
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].lastMessage").doesNotExist());
        mvc.perform(get("/api/conversations").accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized());
    }
}
