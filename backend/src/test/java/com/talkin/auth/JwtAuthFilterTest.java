package com.talkin.auth;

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
class JwtAuthFilterTest {

    @Autowired private MockMvc mvc;
    @Autowired private JwtUtil jwt;

    @Test
    void protectedRoute_missingOrBadToken_returns401WithCode() throws Exception {
        mvc.perform(get("/api/anything"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(get("/api/users/me").header("Authorization", "Bearer garbage"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(get("/api/users/me").header("Authorization", "Basic abc"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validToken_passesFilter() throws Exception {
        mvc.perform(get("/api/anything").header("Authorization", "Bearer " + jwt.generate(1L)))
                .andExpect(status().isNotFound());
    }

    @Test
    void signupAndAuthRoutes_areOpen() throws Exception {
        mvc.perform(post("/api/users/signup").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"filteruser\",\"email\":\"f@example.com\",\"password\":\"pw123456\"}"))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"provider\":\"email\",\"email\":\"nobody@example.com\",\"password\":\"x\"}"))
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }
}
