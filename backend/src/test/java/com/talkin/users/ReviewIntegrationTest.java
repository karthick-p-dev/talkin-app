package com.talkin.users;

import com.talkin.auth.JwtUtil;
import com.talkin.chat.Conversation;
import com.talkin.chat.ConversationParticipant;
import com.talkin.chat.ConversationParticipantRepository;
import com.talkin.chat.ConversationRepository;
import com.talkin.chat.Message;
import com.talkin.chat.MessageRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ReviewIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired FollowRepository follows;
    @Autowired ReviewRepository reviews;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private void chat(long a, long b) {
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        messages.save(new Message(c, a, "hi"));
        messages.save(new Message(c, b, "hello"));
    }

    private ResultActions putReview(long as, long target, String json) throws Exception {
        return mvc.perform(put("/api/users/" + target + "/review").header("Authorization", bearer(as))
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void put_createsThenUpdates_oneRowPerPair() throws Exception {
        long a = user("rva"), b = user("rvb");
        chat(a, b);
        putReview(a, b, "{\"stars\":4,\"text\":\"kind\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.stars").value(4)).andExpect(jsonPath("$.reviewerId").value(a));
        putReview(a, b, "{\"stars\":2,\"text\":\"meh\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.stars").value(2));
        assertEquals(1, reviews.count());
        assertEquals("meh", reviews.findAll().get(0).getText());
    }

    @Test
    void put_rejectsSelf_notAllowed_blocked_andBadInput() throws Exception {
        long a = user("rwa"), b = user("rwb"), c = user("rwc");
        putReview(a, a, "{\"stars\":5}").andExpect(status().isBadRequest());
        putReview(a, b, "{\"stars\":5}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOT_ALLOWED"));
        chat(a, b);
        putReview(a, b, "{\"text\":\"text only is fine\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.text").value("text only is fine"))
                .andExpect(jsonPath("$.stars").doesNotExist());
        putReview(a, b, "{\"text\":\"   \"}").andExpect(status().isBadRequest());
        putReview(a, b, "{}").andExpect(status().isBadRequest());
        putReview(a, b, "{\"stars\":0,\"text\":\"x\"}").andExpect(status().isBadRequest());
        putReview(a, b, "{\"stars\":6,\"text\":\"x\"}").andExpect(status().isBadRequest());
        putReview(a, b, "{\"stars\":3,\"text\":\"" + "x".repeat(301) + "\"}").andExpect(status().isBadRequest());
        putReview(a, b, "{\"stars\":3,\"text\":\"" + "x".repeat(300) + "\"}").andExpect(status().isOk());

        blocks.save(new Block(b, a));
        putReview(a, b, "{\"stars\":5}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("BLOCKED"));
        blocks.deleteAll();
        blocks.save(new Block(a, b));
        putReview(a, b, "{\"stars\":5}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("BLOCKED"));
        putReview(a, c, "{\"stars\":5}").andExpect(status().isForbidden());
        putReview(a, 9999, "{\"stars\":5}").andExpect(status().isNotFound());
    }

    @Test
    void delete_removesMine() throws Exception {
        long a = user("rda"), b = user("rdb");
        chat(a, b);
        putReview(a, b, "{\"stars\":5,\"text\":\"ok\"}").andExpect(status().isOk());
        mvc.perform(delete("/api/users/" + b + "/review").header("Authorization", bearer(a)))
                .andExpect(status().isNoContent());
        assertEquals(0, reviews.count());
    }

    @Test
    void list_newestFirst_paged_withReviewerInfo() throws Exception {
        long t = user("rlt"), a = user("rla"), b = user("rlb"), c = user("rlc");
        for (long r : new long[]{a, b, c}) {
            chat(r, t);
            putReview(r, t, "{\"stars\":3,\"text\":\"from " + r + "\"}").andExpect(status().isOk());
            Thread.sleep(5);
        }
        mvc.perform(get("/api/users/" + t + "/reviews?page=0&size=2").header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].reviewerId").value(c))
                .andExpect(jsonPath("$[0].reviewerName").value("rlc"))
                .andExpect(jsonPath("$[0].reviewerAvatar.initials").exists())
                .andExpect(jsonPath("$[1].reviewerId").value(b));
        mvc.perform(get("/api/users/" + t + "/reviews?page=1&size=2").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].reviewerId").value(a));
        mvc.perform(get("/api/users/" + t + "/reviews")).andExpect(status().isUnauthorized());
    }

    @Test
    void profile_hasReviewSummary() throws Exception {
        long t = user("rpt"), a = user("rpa"), b = user("rpb");
        mvc.perform(get("/api/users/" + t).header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.reviewCount").value(0))
                .andExpect(jsonPath("$.averageStars").doesNotExist())
                .andExpect(jsonPath("$.canReview").value(false))
                .andExpect(jsonPath("$.myReview").doesNotExist());
        chat(a, t);
        chat(b, t);
        putReview(a, t, "{\"stars\":5,\"text\":\"a\"}").andExpect(status().isOk());
        putReview(b, t, "{\"stars\":4,\"text\":\"b\"}").andExpect(status().isOk());
        long d = user("rpd");
        chat(d, t);
        putReview(d, t, "{\"stars\":4,\"text\":\"d\"}").andExpect(status().isOk());
        mvc.perform(get("/api/users/" + t).header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.reviewCount").value(3))
                .andExpect(jsonPath("$.averageStars").value(4.3))
                .andExpect(jsonPath("$.canReview").value(true))
                .andExpect(jsonPath("$.myReview.stars").value(5));
    }

    @Test
    void followerAndFollowingLists_newestFirst_paged() throws Exception {
        long t = user("flt"), a = user("fla"), b = user("flb"), c = user("flc");
        for (long f : new long[]{a, b, c}) {
            follows.save(new Follow(f, t));
            Thread.sleep(5);
        }
        follows.save(new Follow(t, a));
        mvc.perform(get("/api/users/" + t + "/followers?page=0&size=2").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(c))
                .andExpect(jsonPath("$[0].username").value("flc"))
                .andExpect(jsonPath("$[0].avatar.initials").exists())
                .andExpect(jsonPath("$[1].id").value(b));
        mvc.perform(get("/api/users/" + t + "/followers?page=1&size=2").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/users/" + t + "/following").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(a));
        mvc.perform(get("/api/users/me/followers").header("Authorization", bearer(t)))
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].id").value(c));
        mvc.perform(get("/api/users/me/following?page=0&size=5").header("Authorization", bearer(t)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(a));
        mvc.perform(get("/api/users/" + t + "/followers")).andExpect(status().isUnauthorized());
        blocks.save(new Block(t, b));
        mvc.perform(get("/api/users/" + t + "/followers").header("Authorization", bearer(b)))
                .andExpect(status().isForbidden());
    }
}
