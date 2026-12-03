package com.talkin.chat;

import com.talkin.auth.JwtUtil;
import com.talkin.users.Block;
import com.talkin.users.BlockRepository;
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
class BulkPresenceHideIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name, boolean online, String visibility) {
        User u = new User(name, name + "@example.com");
        if (online) u.setLastSeenAt(Instant.now());
        if (visibility != null) u.setLastSeenVisibility(visibility);
        return users.save(u).getId();
    }

    private long user(String name) { return user(name, false, null); }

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
    void bulkPresenceFollowsSameRulesAsSingle() throws Exception {
        long me = user("bp_me");
        long on = user("bp_on", true, null);
        long off = user("bp_off");
        long hiddenOne = user("bp_hid", true, "nobody");
        long blocker = user("bp_blk", true, null);
        blocks.save(new Block(blocker, me));
        mvc.perform(get("/api/users/presence").param("ids", on + "," + off + "," + hiddenOne + "," + blocker + ",999999")
                        .header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$['" + on + "']").value(true))
                .andExpect(jsonPath("$['" + off + "']").value(false))
                .andExpect(jsonPath("$['" + hiddenOne + "']").value(false))
                .andExpect(jsonPath("$['" + blocker + "']").value(false))
                .andExpect(jsonPath("$['999999']").value(false));
        mvc.perform(get("/api/users/" + on + "/presence").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.online").value(true));
    }

    @Test
    void bulkPresenceRejectsMoreThan100IdsAndNeedsToken() throws Exception {
        long me = user("bp_me2");
        StringBuilder ids = new StringBuilder();
        for (int i = 1; i <= 101; i++) ids.append(i).append(i < 101 ? "," : "");
        mvc.perform(get("/api/users/presence").param("ids", ids.toString()).header("Authorization", bearer(me)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/users/presence").param("ids", "1").accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void hideAndUnhideMoveChatBetweenLists_participantOnly() throws Exception {
        long me = user("hd_me"), a = user("hd_a"), b = user("hd_b"), x = user("hd_x");
        long c1 = conversation(me, a), c2 = conversation(me, b);
        mvc.perform(post("/api/conversations/" + c1 + "/hide").header("Authorization", bearer(x)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/conversations/" + c1 + "/hide").header("Authorization", bearer(me)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(c2));
        mvc.perform(get("/api/conversations").param("hidden", "true").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(c1));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(post("/api/conversations/" + c1 + "/unhide").header("Authorization", bearer(x)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/conversations/" + c1 + "/unhide").header("Authorization", bearer(me)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void newMessageFromOtherPersonBringsHiddenChatBack() throws Exception {
        long me = user("hm_me"), a = user("hm_a");
        long c = conversation(me, a);
        mvc.perform(post("/api/conversations/" + c + "/hide").header("Authorization", bearer(me)))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/conversations/" + c + "/messages").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"hello\"}"))
                .andExpect(status().is2xxSuccessful());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].unreadCount").value(1));
        mvc.perform(get("/api/conversations").param("hidden", "true").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void myOwnMessageDoesNotUnhideMyChat() throws Exception {
        long me = user("ho_me"), a = user("ho_a");
        long c = conversation(me, a);
        mvc.perform(post("/api/conversations/" + c + "/hide").header("Authorization", bearer(me)));
        mvc.perform(post("/api/conversations/" + c + "/messages").header("Authorization", bearer(me))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"hi\"}"))
                .andExpect(status().is2xxSuccessful());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void hiddenChatsAreLeftOutOfUnreadCounts() throws Exception {
        long me = user("hu_me"), a = user("hu_a"), b = user("hu_b");
        Instant t = Instant.parse("2026-01-01T00:00:00Z");
        long c1 = conversation(me, a), c2 = conversation(me, b);
        message(c1, a, "one", t);
        message(c2, b, "two", t.plusSeconds(5));
        mvc.perform(post("/api/conversations/" + c1 + "/hide").header("Authorization", bearer(me)));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].unreadCount").value(1));
    }

    @Test
    void pagedListReturnsItemsAndCursorNewestFirst() throws Exception {
        long me = user("pg_me");
        Instant t = Instant.parse("2026-02-01T00:00:00Z");
        long[] ids = new long[5];
        for (int i = 0; i < 5; i++) {
            long o = user("pg_o" + i);
            ids[i] = conversation(me, o);
            message(ids[i], o, "m" + i, t.plusSeconds(i * 10L));
        }
        var first = mvc.perform(get("/api/conversations").param("paged", "true").param("limit", "2")
                        .header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(ids[4]))
                .andExpect(jsonPath("$.items[1].id").value(ids[3]))
                .andExpect(jsonPath("$.nextCursor.id").value(ids[3]))
                .andExpect(jsonPath("$.nextCursor.updatedAt").value(t.plusSeconds(30).toString()))
                .andReturn();
        mvc.perform(get("/api/conversations").param("paged", "true").param("limit", "2")
                        .param("before", t.plusSeconds(30).toString()).param("beforeId", String.valueOf(ids[3]))
                        .header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.items[0].id").value(ids[2]))
                .andExpect(jsonPath("$.items[1].id").value(ids[1]))
                .andExpect(jsonPath("$.nextCursor.id").value(ids[1]));
        mvc.perform(get("/api/conversations").param("paged", "true").param("limit", "2")
                        .param("before", t.plusSeconds(10).toString()).param("beforeId", String.valueOf(ids[1]))
                        .header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(ids[0]))
                .andExpect(jsonPath("$.nextCursor").doesNotExist());
    }

    @Test
    void defaultPageSizeIs20AndLimitCapsAt50_plainListWhenNotPaged() throws Exception {
        long me = user("pd_me");
        for (int i = 0; i < 55; i++) conversation(me, user("pd_o" + i));
        mvc.perform(get("/api/conversations").param("paged", "true").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.items.length()").value(20))
                .andExpect(jsonPath("$.nextCursor").exists());
        mvc.perform(get("/api/conversations").param("paged", "true").param("limit", "500")
                        .header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.items.length()").value(50));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(55));
    }

    @Test
    void otherUserOnlineUsesPresenceRules() throws Exception {
        long me = user("ou_me");
        long on = user("ou_on", true, null);
        long hid = user("ou_hid", true, "nobody");
        long cOn = conversation(me, on), cHid = conversation(me, hid);
        message(cOn, on, "a", Instant.parse("2026-03-01T00:00:10Z"));
        message(cHid, hid, "b", Instant.parse("2026-03-01T00:00:00Z"));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].otherUser.online").value(true))
                .andExpect(jsonPath("$[1].otherUser.online").value(false));
    }
}
