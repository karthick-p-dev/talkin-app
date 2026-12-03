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
import java.time.Year;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class AgeGenderUnreadIntegrationTest {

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

    private void message(long convo, long sender, Instant at) {
        Message m = new Message(convo, sender, "hi");
        m.setSentAt(at);
        messages.save(m);
    }

    private void putMe(long id, String json, int expected) throws Exception {
        mvc.perform(put("/api/users/me").header("Authorization", bearer(id))
                .contentType(MediaType.APPLICATION_JSON).content(json)).andExpect(status().is(expected));
    }

    @Test
    void genderAndBirthYear_savedAndReturned_ageComputed() throws Exception {
        long me = user("ag_me"), other = user("ag_o");
        int year = Year.now().getValue() - 30;
        putMe(me, "{\"gender\":\"female\",\"birthYear\":" + year + "}", 200);

        mvc.perform(get("/api/users/me").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.gender").value("female"))
                .andExpect(jsonPath("$.birthYear").value(year))
                .andExpect(jsonPath("$.age").value(30));
        mvc.perform(get("/api/users/" + me).header("Authorization", bearer(other)))
                .andExpect(jsonPath("$.gender").value("female"))
                .andExpect(jsonPath("$.age").value(30))
                .andExpect(jsonPath("$.birthYear").doesNotExist());
    }

    @Test
    void unknownAgeAndGender_areNull_andNullGenderAccepted() throws Exception {
        long me = user("ag_n"), other = user("ag_n2");
        putMe(me, "{\"gender\":null}", 200);
        mvc.perform(get("/api/users/" + me).header("Authorization", bearer(other)))
                .andExpect(jsonPath("$.gender").value((Object) null))
                .andExpect(jsonPath("$.age").value((Object) null));
    }

    @Test
    void invalidGenderOrBirthYear_rejected() throws Exception {
        long me = user("ag_bad");
        putMe(me, "{\"gender\":\"robot\"}", 400);
        putMe(me, "{\"birthYear\":1899}", 400);
        putMe(me, "{\"birthYear\":" + (Year.now().getValue() - 12) + "}", 400);
        putMe(me, "{\"birthYear\":" + (Year.now().getValue() - 13) + "}", 200);
        putMe(me, "{\"birthYear\":1900}", 200);
    }

    @Test
    void discoverCards_includeAgeAndCountry() throws Exception {
        long me = user("ag_dm"), o = user("ag_do");
        User um = users.findById(me).get(); um.setLearningLangs("es"); users.save(um);
        User uo = users.findById(o).get();
        uo.setNativeLang("es"); uo.setCountry("ES"); uo.setBirthYear(Year.now().getValue() - 25); users.save(uo);
        mvc.perform(get("/api/users/discover").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==" + o + ")].age").value(25))
                .andExpect(jsonPath("$[?(@.id==" + o + ")].country").value("ES"));
    }

    @Test
    void conversationList_hasOtherUserCountryAvatarAndUnreadCount_readResets() throws Exception {
        long me = user("ur_me"), o = user("ur_o");
        User uo = users.findById(o).get(); uo.setCountry("JP"); users.save(uo);
        long c = conversation(me, o);
        Instant t = Instant.now().minusSeconds(100);
        message(c, o, t);
        message(c, o, t.plusSeconds(1));
        message(c, me, t.plusSeconds(2));

        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].otherUser.country").value("JP"))
                .andExpect(jsonPath("$[0].otherUser.avatar.initials").exists())
                .andExpect(jsonPath("$[0].unreadCount").value(2));

        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(me)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].unreadCount").value(2));

        mvc.perform(post("/api/conversations/" + c + "/read").header("Authorization", bearer(me)))
                .andExpect(status().is2xxSuccessful());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].unreadCount").value(0));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(o)))
                .andExpect(jsonPath("$[0].unreadCount").value(1));

        message(c, o, Instant.now().plusSeconds(5));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].unreadCount").value(1));
    }

    @Test
    void markRead_nonParticipantGets403() throws Exception {
        long a = user("mr_a"), b = user("mr_b"), x = user("mr_x");
        long c = conversation(a, b);
        mvc.perform(post("/api/conversations/" + c + "/read").header("Authorization", bearer(x)))
                .andExpect(status().isForbidden());
    }
}
