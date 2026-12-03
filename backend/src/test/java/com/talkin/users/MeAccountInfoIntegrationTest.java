package com.talkin.users;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// Settings -> Account shows the email and sign-in method from GET /api/users/me, only to the owner.
@SpringBootTest
@AutoConfigureMockMvc
class MeAccountInfoIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void meReturnsEmailAndSignInMethod_otherProfileDoesNot() throws Exception {
        mvc.perform(post("/api/users/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"acct_me\",\"email\":\"acct_me@example.com\",\"password\":\"Secret123!\"}"))
                .andExpect(status().isCreated());
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"provider\":\"email\",\"identifier\":\"acct_me@example.com\",\"credential\":\"Secret123!\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode login = json.readTree(body);
        String bearer = "Bearer " + login.get("token").asText();

        String me = mvc.perform(get("/api/users/me").header("Authorization", bearer))
                .andExpect(jsonPath("$.email").value("acct_me@example.com"))
                .andExpect(jsonPath("$.signInMethods[0]").value("email"))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(me).get("id").asLong();

        mvc.perform(post("/api/users/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"acct_o\",\"email\":\"acct_o@example.com\",\"password\":\"Secret123!\"}"))
                .andExpect(status().isCreated());
        String other = json.readTree(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"provider\":\"email\",\"identifier\":\"acct_o@example.com\",\"credential\":\"Secret123!\"}"))
                .andReturn().getResponse().getContentAsString()).get("token").asText();
        mvc.perform(get("/api/users/" + id).header("Authorization", "Bearer " + other))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").doesNotExist())
                .andExpect(jsonPath("$.signInMethods").doesNotExist());
    }
}
