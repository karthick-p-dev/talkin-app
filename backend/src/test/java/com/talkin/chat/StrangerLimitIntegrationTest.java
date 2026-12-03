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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class StrangerLimitIntegrationTest {

    static final AtomicInteger SEQ = new AtomicInteger();
    static final ObjectMapper JSON = new ObjectMapper();

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user() {
        String n = "sl" + SEQ.incrementAndGet();
        return users.save(new User(n, n + "@example.com")).getId();
    }

    private long convo(long a, long b) {
        long id = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(id, a));
        participants.save(new ConversationParticipant(id, b));
        return id;
    }

    private ResultActions postMsg(long c, long as, String clientId) throws Exception {
        return mvc.perform(post("/api/conversations/" + c + "/messages").header("Authorization", bearer(as))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"hi\",\"clientId\":\"" + clientId + "\"}"));
    }

    private JsonNode send(long c, long as) throws Exception {
        String r = postMsg(c, as, java.util.UUID.randomUUID().toString()).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JSON.readTree(r);
    }

    private void sendFails(long c, long as) throws Exception {
        postMsg(c, as, java.util.UUID.randomUUID().toString()).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("WAITING_FOR_REPLY"))
                .andExpect(jsonPath("$.limit").value(5));
    }

    private void follow(long who, long target) throws Exception {
        mvc.perform(post("/api/users/" + target + "/follow").header("Authorization", bearer(who)))
                .andExpect(status().is2xxSuccessful());
    }

    private JsonNode one(long c, long as) throws Exception {
        return JSON.readTree(mvc.perform(get("/api/conversations/" + c).header("Authorization", bearer(as)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private JsonNode inList(long c, long as) throws Exception {
        JsonNode all = JSON.readTree(mvc.perform(get("/api/conversations").header("Authorization", bearer(as)))
                .andReturn().getResponse().getContentAsString());
        for (JsonNode n : all) if (n.get("id").asLong() == c) return n;
        throw new AssertionError("not listed");
    }

    @Test
    void fiveSendThenSixthFails_andRemainingShown() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        assertEquals(5, one(c, a).get("sendLimit").get("remaining").asInt());
        for (int i = 0; i < 5; i++) send(c, a);
        sendFails(c, a);
        assertEquals(0, one(c, a).get("sendLimit").get("remaining").asInt());
        assertEquals(0, inList(c, a).get("sendLimit").get("remaining").asInt());
        assertEquals(true, one(c, b).get("sendLimit").isNull());
        assertEquals(true, inList(c, b).get("sendLimit").isNull());
    }

    @Test
    void replyLiftsLimitForBoth() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        for (int i = 0; i < 5; i++) send(c, a);
        send(c, b);
        for (int i = 0; i < 8; i++) send(c, a);
        assertEquals(true, one(c, a).get("sendLimit").isNull());
    }

    @Test
    void deletedMessagesStillCount() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long first = send(c, a).get("id").asLong();
        for (int i = 0; i < 4; i++) send(c, a);
        mvc.perform(delete("/api/messages/" + first + "?for=everyone").header("Authorization", bearer(a)))
                .andExpect(status().is2xxSuccessful());
        sendFails(c, a);
    }

    @Test
    void followByOtherLiftsLimit_butOwnFollowDoesNot() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        for (int i = 0; i < 5; i++) send(c, a);
        follow(a, b);
        sendFails(c, a);
        follow(b, a);
        send(c, a);
        assertEquals(true, one(c, a).get("sendLimit").isNull());
    }

    @Test
    void sameClientIdDoesNotUseSlot() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        for (int i = 0; i < 4; i++) send(c, a);
        postMsg(c, a, "dup-1").andExpect(status().isCreated());
        postMsg(c, a, "dup-1").andExpect(status().isOk());
        sendFails(c, a);
    }

    @Test
    void recipientIsNeverLimitedWhenOtherStarted() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        send(c, a);
        for (int i = 0; i < 8; i++) send(c, b);
        send(c, a);
    }
}
