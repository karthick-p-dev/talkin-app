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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class FullProfileIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired FollowRepository follows;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    @Test
    void otherProfile_returnsFieldsCountsAndFlags() throws Exception {
        long a = user("fpa"), b = user("fpb"), c = user("fpc");
        User ub = users.findById(b).get();
        ub.setDisplayName("Bee"); ub.setNativeLang("es"); ub.setLearningLangs("en,fr");
        ub.setInterests("music,food"); ub.setIntro("hola"); ub.setCountry("ES");
        users.save(ub);
        follows.save(new Follow(a, b));
        follows.save(new Follow(c, b));
        follows.save(new Follow(b, c));
        blocks.save(new Block(a, c));

        mvc.perform(get("/api/users/" + b).header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Bee"))
                .andExpect(jsonPath("$.username").value("fpb"))
                .andExpect(jsonPath("$.avatar.initials").exists())
                .andExpect(jsonPath("$.country").value("ES"))
                .andExpect(jsonPath("$.nativeLang").value("es"))
                .andExpect(jsonPath("$.learningLangs[1]").value("fr"))
                .andExpect(jsonPath("$.interests[0]").value("music"))
                .andExpect(jsonPath("$.intro").value("hola"))
                .andExpect(jsonPath("$.followersCount").value(2))
                .andExpect(jsonPath("$.followingCount").value(1))
                .andExpect(jsonPath("$.isFollowing").value(true))
                .andExpect(jsonPath("$.isBlockedByMe").value(false));

        mvc.perform(get("/api/users/" + c).header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isFollowing").value(false))
                .andExpect(jsonPath("$.isBlockedByMe").value(true));
    }

    @Test
    void otherProfile_canCallOnlyWhenMutualAndNotBlocked() throws Exception {
        long a = user("fra"), b = user("frb"), c = user("frc"), d = user("frd");
        follows.save(new Follow(a, b));
        follows.save(new Follow(b, a));
        follows.save(new Follow(a, c));
        follows.save(new Follow(a, d));
        follows.save(new Follow(d, a));
        blocks.save(new Block(a, d));
        mvc.perform(get("/api/users/" + b).header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.canCall").value(true));
        mvc.perform(get("/api/users/" + c).header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.canCall").value(false));
        mvc.perform(get("/api/users/" + d).header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.canCall").value(false));
    }

    @Test
    void otherProfile_404Unknown_403WhenTheyBlockedMe_401Anonymous() throws Exception {
        long a = user("fqa"), b = user("fqb");
        blocks.save(new Block(b, a));
        mvc.perform(get("/api/users/999999").header("Authorization", bearer(a)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
        mvc.perform(get("/api/users/" + b).header("Authorization", bearer(a)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("BLOCKED"));
        mvc.perform(get("/api/users/" + b)).andExpect(status().isUnauthorized());
    }

    @Test
    void me_hasInterestsAndCounts_andPutSavesInterests() throws Exception {
        long a = user("fra"), b = user("frb");
        follows.save(new Follow(b, a));
        follows.save(new Follow(a, b));
        mvc.perform(put("/api/users/me").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"A\",\"interests\":[\"music\",\"travel\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.interests[1]").value("travel"));
        mvc.perform(get("/api/users/me").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$.interests[0]").value("music"))
                .andExpect(jsonPath("$.followersCount").value(1))
                .andExpect(jsonPath("$.followingCount").value(1));
    }

    @Test
    void put_rejectsMoreThanTenInterests() throws Exception {
        long a = user("fsa");
        mvc.perform(put("/api/users/me").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"interests\":[\"1\",\"2\",\"3\",\"4\",\"5\",\"6\",\"7\",\"8\",\"9\",\"10\",\"11\"]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PROFILE"));
    }

    @Test
    void blockedList_showsMyBlocks_andNeedsToken() throws Exception {
        long a = user("fta"), b = user("ftb");
        mvc.perform(get("/api/users/me/blocked").header("Authorization", bearer(a)))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        blocks.save(new Block(a, b));
        mvc.perform(get("/api/users/me/blocked").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$[0].id").value(b))
                .andExpect(jsonPath("$[0].username").value("ftb"));
        mvc.perform(get("/api/users/me/blocked").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$").isEmpty());
        mvc.perform(get("/api/users/me/blocked")).andExpect(status().isUnauthorized());
    }

    @Test
    void translation_withoutLang_usesCallerNativeLang() throws Exception {
        long a = user("fua"), b = user("fub");
        User ua = users.findById(a).get();
        ua.setNativeLang("es");
        users.save(ua);
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        long m = messages.save(new Message(c, b, "hello")).getId();
        mvc.perform(get("/api/messages/" + m + "/translation").header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isTranslated").value(true));
        mvc.perform(get("/api/messages/" + m + "/translation").header("Authorization", bearer(b)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LANG"));
    }
}
