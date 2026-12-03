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
class PinIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired PinnedUserRepository pins;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private void pin(long me, long target, int expected) throws Exception {
        mvc.perform(post("/api/users/me/pins").header("Authorization", bearer(me))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":" + target + "}"))
                .andExpect(status().is(expected));
    }

    @Test
    void pinsListInOrder_withNoConversationYet() throws Exception {
        long a = user("pna"), b = user("pnb"), c = user("pnc");
        pin(a, c, 200);
        pin(a, b, 200);
        mvc.perform(get("/api/users/me/pins").header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(c))
                .andExpect(jsonPath("$[1].id").value(b))
                .andExpect(jsonPath("$[0].conversationId").doesNotExist())
                .andExpect(jsonPath("$[0].unreadCount").value(0))
                .andExpect(jsonPath("$[0].online").value(false))
                .andExpect(jsonPath("$[0].avatar").exists());
    }

    @Test
    void pinTwice_isNoOp_andDeleteRemoves() throws Exception {
        long a = user("pda"), b = user("pdb");
        pin(a, b, 200);
        pin(a, b, 200);
        assertEquals(1, pins.count());
        mvc.perform(delete("/api/users/me/pins/" + b).header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        assertEquals(0, pins.count());
    }

    @Test
    void eleventhPin_returns409PinLimit() throws Exception {
        long a = user("pla");
        for (int i = 0; i < 10; i++) pin(a, user("plx" + i), 200);
        long extra = user("plextra");
        mvc.perform(post("/api/users/me/pins").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":" + extra + "}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PIN_LIMIT"))
                .andExpect(jsonPath("$.limit").value(10));
        assertEquals(10, pins.countByOwnerId(a));
    }

    @Test
    void cannotPinSelfBlockedOrUnknown() throws Exception {
        long a = user("pva"), b = user("pvb"), c = user("pvc");
        pin(a, a, 400);
        pin(a, 9999, 404);
        mvc.perform(post("/api/users/" + b + "/block").header("Authorization", bearer(a))).andExpect(status().isOk());
        pin(a, b, 400);
        mvc.perform(post("/api/users/" + a + "/block").header("Authorization", bearer(c))).andExpect(status().isOk());
        pin(a, c, 400);
        pin(c, a, 400);
        assertEquals(0, pins.count());
    }

    @Test
    void blockingRemovesPin() throws Exception {
        long a = user("pka"), b = user("pkb");
        pin(a, b, 200);
        pin(b, a, 200);
        mvc.perform(post("/api/users/" + b + "/block").header("Authorization", bearer(a))).andExpect(status().isOk());
        assertEquals(0, pins.count());
    }

    @Test
    void pinStaysWhenChatHidden_andShowsConversationAndUnread() throws Exception {
        long a = user("pha"), b = user("phb");
        long convo = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(convo, a));
        participants.save(new ConversationParticipant(convo, b));
        mvc.perform(post("/api/conversations/" + convo + "/messages").header("Authorization", bearer(b))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"hi\"}"))
                .andExpect(status().isCreated());
        pin(a, b, 200);
        mvc.perform(get("/api/users/me/pins").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$[0].conversationId").value(convo))
                .andExpect(jsonPath("$[0].unreadCount").value(1));

        ConversationParticipant mine = participants.findById(new ConversationParticipant.Key(convo, a)).orElseThrow();
        mine.setHiddenAt(java.time.Instant.now());
        participants.save(mine);
        mvc.perform(get("/api/users/me/pins").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(b))
                .andExpect(jsonPath("$[0].conversationId").value(convo));
    }

    @Test
    void anonymousIsRejected() throws Exception {
        mvc.perform(get("/api/users/me/pins")).andExpect(status().isUnauthorized());
    }
}
