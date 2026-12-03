package com.talkin.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
class ReactionsAndAfterTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }
    private long user(String n) { return users.save(new User(n, n + "@example.com")).getId(); }

    private long convo(long a, long b) {
        long id = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(id, a));
        participants.save(new ConversationParticipant(id, b));
        return id;
    }

    private long send(long c, long as, String body) throws Exception {
        String res = mvc.perform(post("/api/conversations/" + c + "/messages")
                        .header("Authorization", bearer(as)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"" + body + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        JsonNode n = new ObjectMapper().readTree(res);
        return n.get("id").asLong();
    }

    private void react(long msg, long as, String kind, int expected) throws Exception {
        mvc.perform(put("/api/messages/" + msg + "/reaction").header("Authorization", bearer(as))
                .contentType(MediaType.APPLICATION_JSON).content("{\"kind\":\"" + kind + "\"}"))
                .andExpect(status().is(expected));
    }

    @Test
    void afterReturnsOnlyNewerMessages() throws Exception {
        long a = user("aftera"), b = user("afterb"), c = convo(a, b);
        long first = send(c, a, "one");
        send(c, a, "two");
        mvc.perform(get("/api/conversations/" + c + "/messages?after=" + first).header("Authorization", bearer(b)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].body").value("two"));
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void reactionShowsInListOnePerPersonAndCanBeRemoved() throws Exception {
        long a = user("reacta"), b = user("reactb"), c = convo(a, b);
        long m = send(c, a, "hola");
        react(m, b, "heart", 204);
        react(m, b, "laugh", 204);
        react(m, a, "wow", 204);
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$[0].reactions.length()").value(2))
                .andExpect(jsonPath("$[0].reactions[?(@.userId==" + b + ")].kind").value("laugh"));
        mvc.perform(delete("/api/messages/" + m + "/reaction").header("Authorization", bearer(b)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$[0].reactions.length()").value(1));
    }

    @Test
    void rejectsUnknownKindOutsidersAndMissingMessages() throws Exception {
        long a = user("rejecta"), b = user("rejectb"), x = user("rejectx"), c = convo(a, b);
        long m = send(c, a, "hola");
        react(m, b, "poop", 400);
        react(m, x, "heart", 403);
        react(9999, b, "heart", 404);
        mvc.perform(delete("/api/messages/" + m + "/reaction").header("Authorization", bearer(x)))
                .andExpect(status().isForbidden());
    }
}
