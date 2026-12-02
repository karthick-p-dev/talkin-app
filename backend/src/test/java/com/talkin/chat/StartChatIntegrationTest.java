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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class StartChatIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private String start(long me, long other) {
        return "{\"userId\":" + other + "}";
    }

    @Test
    void createsThenReturnsExisting_fromEitherSide() throws Exception {
        long a = user("sc_a"), b = user("sc_b");
        String first = mvc.perform(post("/api/conversations").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content(start(a, b)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = Long.parseLong(first.replaceAll("\\D+", ""));
        mvc.perform(post("/api/conversations").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content(start(a, b)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
        mvc.perform(post("/api/conversations").header("Authorization", bearer(b))
                        .contentType(MediaType.APPLICATION_JSON).content(start(b, a)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
    }

    @Test
    void blockedEitherWay_is403_self_is400_noToken_is401() throws Exception {
        long a = user("sc_c"), b = user("sc_d");
        mvc.perform(post("/api/users/" + b + "/block").header("Authorization", bearer(a)))
                .andExpect(status().is2xxSuccessful());
        mvc.perform(post("/api/conversations").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content(start(a, b)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
        mvc.perform(post("/api/conversations").header("Authorization", bearer(b))
                        .contentType(MediaType.APPLICATION_JSON).content(start(b, a)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
        mvc.perform(post("/api/conversations").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content(start(a, a)))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/conversations").contentType(MediaType.APPLICATION_JSON).content(start(a, b)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void followingListsNewestFirst_andNeedsToken() throws Exception {
        long me = user("sc_me"), x = user("sc_x"), y = user("sc_y"), z = user("sc_z");
        for (long t : new long[]{x, y}) {
            mvc.perform(post("/api/users/" + t + "/follow").header("Authorization", bearer(me)))
                    .andExpect(status().isOk());
        }
        mvc.perform(get("/api/users/me/following").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(y))
                .andExpect(jsonPath("$[1].id").value(x))
                .andExpect(jsonPath("$[0].username").value("sc_y"))
                .andExpect(jsonPath("$[0].avatar.initials").exists())
                .andExpect(jsonPath("$[0].online").value(false));
        mvc.perform(get("/api/users/me/following")).andExpect(status().isUnauthorized());
    }
}
