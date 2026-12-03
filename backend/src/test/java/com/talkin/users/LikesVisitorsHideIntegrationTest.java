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
class LikesVisitorsHideIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired ProfileLikeRepository likes;
    @Autowired ProfileVisitRepository visits;
    @Autowired ReviewRepository reviews;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private ResultActions getAs(long as, String path) throws Exception {
        return mvc.perform(get(path).header("Authorization", bearer(as)));
    }

    private ResultActions send(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder b, long as)
            throws Exception {
        return mvc.perform(b.header("Authorization", bearer(as)));
    }

    private void chat(long a, long b) {
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        messages.save(new Message(c, a, "hi"));
        messages.save(new Message(c, b, "hello"));
    }

    @Test
    void like_isIdempotent_andCountsShowOnProfiles() throws Exception {
        long a = user("lka"), b = user("lkb");
        send(put("/api/users/" + b + "/like"), a).andExpect(status().isOk())
                .andExpect(jsonPath("$.likesCount").value(1)).andExpect(jsonPath("$.isLikedByMe").value(true));
        send(put("/api/users/" + b + "/like"), a).andExpect(status().isOk())
                .andExpect(jsonPath("$.likesCount").value(1));
        assertEquals(1, likes.count());
        getAs(a, "/api/users/" + b).andExpect(jsonPath("$.likesCount").value(1))
                .andExpect(jsonPath("$.isLikedByMe").value(true));
        getAs(b, "/api/users/me").andExpect(jsonPath("$.likesCount").value(1));
        send(delete("/api/users/" + b + "/like"), a).andExpect(status().isOk())
                .andExpect(jsonPath("$.isLikedByMe").value(false));
        send(delete("/api/users/" + b + "/like"), a).andExpect(status().isOk());
        assertEquals(0, likes.count());
    }

    @Test
    void like_rejectsSelf_unknown_andBlockedEitherWay() throws Exception {
        long a = user("lla"), b = user("llb"), c = user("llc");
        send(put("/api/users/" + a + "/like"), a).andExpect(status().isBadRequest());
        send(put("/api/users/9999/like"), a).andExpect(status().isNotFound());
        blocks.save(new Block(a, b));
        send(put("/api/users/" + b + "/like"), a).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("BLOCKED"));
        send(put("/api/users/" + a + "/like"), b).andExpect(status().isForbidden());
        send(delete("/api/users/" + b + "/like"), a).andExpect(status().isForbidden());
        mvc.perform(put("/api/users/" + c + "/like")).andExpect(status().isUnauthorized());
    }

    @Test
    void likesList_isNewestFirst_ownerOnly_paged() throws Exception {
        long a = user("lma"), b = user("lmb"), c = user("lmc"), me = user("lmm");
        send(put("/api/users/" + me + "/like"), a).andExpect(status().isOk());
        Thread.sleep(5);
        send(put("/api/users/" + me + "/like"), b).andExpect(status().isOk());
        Thread.sleep(5);
        send(put("/api/users/" + me + "/like"), c).andExpect(status().isOk());
        getAs(me, "/api/users/me/likes").andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3)).andExpect(jsonPath("$[0].id").value(c))
                .andExpect(jsonPath("$[2].id").value(a)).andExpect(jsonPath("$[0].at").exists());
        getAs(me, "/api/users/me/likes?page=1&size=2").andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(a));
        getAs(a, "/api/users/me/likes").andExpect(jsonPath("$.length()").value(0));
        blocks.save(new Block(me, b));
        getAs(me, "/api/users/me/likes").andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void visit_recordedOncePerDay_notSelfNorBlocked() throws Exception {
        long a = user("vsa"), b = user("vsb"), c = user("vsc");
        getAs(a, "/api/users/" + b).andExpect(status().isOk());
        var first = visits.findAll().get(0).getVisitedAt();
        Thread.sleep(5);
        getAs(a, "/api/users/" + b).andExpect(status().isOk());
        assertEquals(1, visits.count());
        assertTrue(visits.findAll().get(0).getVisitedAt().isAfter(first));
        getAs(a, "/api/users/" + a).andExpect(status().isOk());
        assertEquals(1, visits.count());
        blocks.save(new Block(c, a));
        getAs(a, "/api/users/" + c).andExpect(status().isForbidden());
        blocks.save(new Block(a, b));
        getAs(a, "/api/users/" + b).andExpect(status().isOk());
        assertEquals(1, visits.count());
    }

    @Test
    void visitors_visited_listsAndCount() throws Exception {
        long a = user("vla"), b = user("vlb"), me = user("vlm");
        getAs(a, "/api/users/" + me).andExpect(status().isOk());
        Thread.sleep(5);
        getAs(b, "/api/users/" + me).andExpect(status().isOk());
        getAs(a, "/api/users/" + me).andExpect(status().isOk());
        getAs(me, "/api/users/me/visitors").andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2)).andExpect(jsonPath("$[0].id").value(a))
                .andExpect(jsonPath("$[1].id").value(b)).andExpect(jsonPath("$[0].at").exists())
                .andExpect(jsonPath("$[0].username").value("vla"));
        getAs(me, "/api/users/me").andExpect(jsonPath("$.visitorsCount").value(2));
        getAs(a, "/api/users/me/visited").andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(me));
        getAs(me, "/api/users/me/visited").andExpect(jsonPath("$.length()").value(0));
        getAs(me, "/api/users/me/visitors?page=1&size=1").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void visitorsCount_ignoresVisitsOlderThan30Days() throws Exception {
        long a = user("voa"), me = user("vom");
        visits.save(new ProfileVisit(a, me, java.time.LocalDate.now().minusDays(40),
                java.time.Instant.now().minus(40, java.time.temporal.ChronoUnit.DAYS)));
        getAs(me, "/api/users/me").andExpect(jsonPath("$.visitorsCount").value(0));
    }

    private long review(long from, long to) {
        return reviews.save(new Review(from, to, 4, "nice")).getId();
    }

    @Test
    void hide_hidesFromOthers_butOwnerAndReviewerStillSee() throws Exception {
        long a = user("rha"), b = user("rhb"), me = user("rhm");
        long ra = review(a, me), rb = review(b, me);
        send(put("/api/users/me/reviews/" + ra + "/hidden"), me).andExpect(status().isOk())
                .andExpect(jsonPath("$.hidden").value(true));
        getAs(b, "/api/users/" + me + "/reviews").andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(rb)).andExpect(jsonPath("$[0].hidden").doesNotExist());
        getAs(b, "/api/users/" + me).andExpect(jsonPath("$.reviewCount").value(1));
        getAs(me, "/api/users/" + me + "/reviews").andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[?(@.id==" + ra + ")].hidden").value(true))
                .andExpect(jsonPath("$[?(@.id==" + rb + ")].hidden").value(false));
        getAs(me, "/api/users/" + me).andExpect(jsonPath("$.reviewCount").value(2));
        getAs(a, "/api/users/" + me).andExpect(jsonPath("$.myReview.id").value(ra))
                .andExpect(jsonPath("$.myReview.hidden").doesNotExist());
        send(delete("/api/users/me/reviews/" + ra + "/hidden"), me).andExpect(status().isOk())
                .andExpect(jsonPath("$.hidden").value(false));
        getAs(b, "/api/users/" + me).andExpect(jsonPath("$.reviewCount").value(2));
    }

    @Test
    void hide_is404ForReviewNotAboutMe_andReviewerCanStillDelete() throws Exception {
        long a = user("ria"), b = user("rib"), me = user("rim");
        long r = review(a, b);
        send(put("/api/users/me/reviews/" + r + "/hidden"), me).andExpect(status().isNotFound());
        send(delete("/api/users/me/reviews/" + r + "/hidden"), me).andExpect(status().isNotFound());
        send(put("/api/users/me/reviews/9999/hidden"), me).andExpect(status().isNotFound());
        long mine = review(a, me);
        send(put("/api/users/me/reviews/" + mine + "/hidden"), me).andExpect(status().isOk());
        send(delete("/api/users/" + me + "/review"), a).andExpect(status().isNoContent());
        assertFalse(reviews.findById(mine).isPresent());
        mvc.perform(put("/api/users/me/reviews/" + r + "/hidden").contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized());
    }
}
