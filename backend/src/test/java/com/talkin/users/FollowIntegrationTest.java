package com.talkin.users;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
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
class FollowIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JwtUtil jwt;
    private final ObjectMapper om = new ObjectMapper();

    private long signup(String name) throws Exception {
        String body = mvc.perform(post("/api/users/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + name + "\",\"email\":\"" + name + "@example.com\",\"password\":\"pw123456\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode n = om.readTree(body);
        return n.get("id").asLong();
    }

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    @Test
    void followThenUnfollow_changesFollowerCount() throws Exception {
        long a = signup("anna"), b = signup("ben"), c = signup("cy");

        mvc.perform(post("/api/users/" + b + "/follow").header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(1))
                .andExpect(jsonPath("$.following").value(true));
        mvc.perform(post("/api/users/" + b + "/follow").header("Authorization", bearer(c)))
                .andExpect(jsonPath("$.followerCount").value(2));
        mvc.perform(post("/api/users/" + b + "/follow").header("Authorization", bearer(c)))
                .andExpect(jsonPath("$.followerCount").value(2));

        mvc.perform(delete("/api/users/" + b + "/follow").header("Authorization", bearer(a)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(1))
                .andExpect(jsonPath("$.following").value(false));
    }

    @Test
    void followSelf_returns400() throws Exception {
        long a = signup("self");
        mvc.perform(post("/api/users/" + a + "/follow").header("Authorization", bearer(a)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SELF_FOLLOW"));
    }

    @Test
    void missingOrBadToken_returns401() throws Exception {
        long a = signup("tok");
        mvc.perform(post("/api/users/" + a + "/follow")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/users/" + a + "/follow").header("Authorization", "Bearer junk"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unknownTarget_returns404() throws Exception {
        long a = signup("lone");
        mvc.perform(post("/api/users/99999/follow").header("Authorization", bearer(a)))
                .andExpect(status().isNotFound());
    }
}
