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
class UserSearchIntegrationTest {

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
    void prefixMatchIsCaseInsensitive() throws Exception {
        long me = signup("zed");
        signup("Abby"); signup("abel"); signup("cab"); signup("xab");
        mvc.perform(get("/api/users/search").param("q", "AB").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].username").value("Abby"))
                .andExpect(jsonPath("$[1].username").value("abel"));
    }

    @Test
    void resultsCappedAt20() throws Exception {
        long me = signup("zed");
        for (int i = 0; i < 25; i++) signup(String.format("ab%02d", i));
        mvc.perform(get("/api/users/search").param("q", "ab").header("Authorization", bearer(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(20));
    }

    @Test
    void wildcardCharsAreLiteralAndBlankIsEmpty() throws Exception {
        long me = signup("zed");
        signup("abc");
        mvc.perform(get("/api/users/search").param("q", "%").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/users/search").param("q", " ").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void missingToken_returns401() throws Exception {
        mvc.perform(get("/api/users/search").param("q", "ab")).andExpect(status().isUnauthorized());
    }
}
