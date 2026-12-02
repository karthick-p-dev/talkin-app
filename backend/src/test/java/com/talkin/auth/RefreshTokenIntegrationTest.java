package com.talkin.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class RefreshTokenIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private RefreshTokenRepository repo;
    private final ObjectMapper json = new ObjectMapper();

    private JsonNode login() throws Exception {
        mvc.perform(post("/api/users/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"rita\",\"email\":\"rita@example.com\",\"password\":\"s3cret\"}"))
                .andExpect(status().isCreated());
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"provider\":\"email\",\"identifier\":\"rita@example.com\",\"credential\":\"s3cret\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    private String call(String path, String refresh, int expected) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh + "\"}"))
                .andExpect(status().is(expected)).andReturn().getResponse().getContentAsString();
    }

    @Test
    void loginReturnsBothTokens_storedOnlyHashed() throws Exception {
        JsonNode pair = login();
        assertFalse(pair.get("token").asText().isEmpty());
        String refresh = pair.get("refreshToken").asText();
        assertFalse(refresh.isEmpty());
        assertEquals(1, repo.count());
        assertTrue(repo.findByTokenHash(refresh).isEmpty());
    }

    @Test
    void refreshRotates_oldTokenStopsWorking() throws Exception {
        String old = login().get("refreshToken").asText();
        JsonNode fresh = json.readTree(call("/api/auth/refresh", old, 200));
        assertNotEquals(old, fresh.get("refreshToken").asText());
        assertFalse(fresh.get("token").asText().isEmpty());
        call("/api/auth/refresh", old, 401);
        call("/api/auth/refresh", fresh.get("refreshToken").asText(), 200);
    }

    @Test
    void logoutRevokesRefreshToken() throws Exception {
        String refresh = login().get("refreshToken").asText();
        call("/api/auth/logout", refresh, 204);
        call("/api/auth/refresh", refresh, 401);
    }

    @Test
    void unknownRefreshToken_returns401() throws Exception {
        call("/api/auth/refresh", "nope", 401);
    }
}
