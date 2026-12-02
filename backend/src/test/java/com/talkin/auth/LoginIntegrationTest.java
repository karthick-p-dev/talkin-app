package com.talkin.auth;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class LoginIntegrationTest {

    @Autowired
    private MockMvc mvc;

    private static final String SIGNUP = "/api/users/signup";
    private static final String LOGIN  = "/api/auth/login";

    private void createUser(String username, String email, String password) throws Exception {
        mvc.perform(post(SIGNUP)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format(
                                "{\"username\":\"%s\",\"email\":\"%s\",\"password\":\"%s\"}",
                                username, email, password)))
                .andExpect(status().isCreated());
    }

    @Test
    void emailLogin_validCredentials_returnsToken() throws Exception {
        createUser("carol", "carol@example.com", "s3cret");

        mvc.perform(post(LOGIN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"provider":"email","identifier":"carol@example.com","credential":"s3cret"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isString())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void emailLogin_wrongPassword_returns401() throws Exception {
        createUser("dave", "dave@example.com", "correct");

        mvc.perform(post(LOGIN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"provider":"email","identifier":"dave@example.com","credential":"wrong"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }

    @Test
    void emailLogin_unknownEmail_returns401() throws Exception {
        mvc.perform(post(LOGIN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"provider":"email","identifier":"nobody@example.com","credential":"anything"}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unsupportedProvider_returns400() throws Exception {
        mvc.perform(post(LOGIN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"provider":"twitter","identifier":"x","credential":"y"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_PROVIDER"));
    }
}
