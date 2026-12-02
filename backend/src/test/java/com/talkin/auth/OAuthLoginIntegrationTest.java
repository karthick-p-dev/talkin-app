package com.talkin.auth;

import com.talkin.users.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class OAuthLoginIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @MockitoBean GoogleTokenVerifier google;
    @MockitoBean MetaTokenVerifier meta;

    private String body(String provider, String token) {
        return "{\"provider\":\"" + provider + "\",\"credential\":\"" + token + "\"}";
    }

    @Test
    void google_firstLogin_createsUserAndReturnsToken() throws Exception {
        when(google.verify("g-token")).thenReturn(new OAuthIdentity("g-sub-1", "ann@example.com", "Ann Lee"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("google", "g-token")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());

        assertEquals(1, users.count());
    }

    @Test
    void google_secondLogin_reusesSameUser() throws Exception {
        when(google.verify("g-token")).thenReturn(new OAuthIdentity("g-sub-1", "ann@example.com", "Ann Lee"));

        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("google", "g-token")))
                    .andExpect(status().isOk());
        }
        assertEquals(1, users.count());
    }

    @Test
    void google_invalidToken_returns401() throws Exception {
        when(google.verify("bad")).thenThrow(new InvalidCredentialsException());

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("google", "bad")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        assertEquals(0, users.count());
    }

    @Test
    void meta_firstLogin_createsUserAndReturnsToken() throws Exception {
        when(meta.verify("m-token")).thenReturn(new OAuthIdentity("m-user-9", null, null));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("meta", "m-token")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
        assertEquals(1, users.count());
    }

    @Test
    void meta_invalidToken_returns401() throws Exception {
        when(meta.verify("bad")).thenThrow(new InvalidCredentialsException());

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("meta", "bad")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sameEmailOnGoogleAndMeta_doesNotMergeAccounts() throws Exception {
        when(google.verify("g")).thenReturn(new OAuthIdentity("g-1", "same@example.com", "Sam"));
        when(meta.verify("m")).thenReturn(new OAuthIdentity("m-1", "same@example.com", "Sam"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("google", "g")))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body("meta", "m")))
                .andExpect(status().isOk());
        assertEquals(2, users.count());
    }
}
