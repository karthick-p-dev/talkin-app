package com.talkin.users;

import com.talkin.auth.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ProfileIntegrationTest {

    static final String IP = "203.0.113.77";

    @TestConfiguration
    static class Cfg {
        @Bean @Primary
        GeoLocationProvider geo() {
            return ip -> IP.equals(ip) ? Optional.of(new GeoLocation("IN", "Tamil Nadu")) : Optional.empty();
        }
    }

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired JwtUtil jwt;
    @Autowired JdbcTemplate jdbc;

    private User user(String username) {
        return users.save(new User(username, username + "@example.com"));
    }

    private String bearer(User u) {
        return "Bearer " + jwt.generate(u.getId());
    }

    private static RequestPostProcessor from(String ip) {
        return r -> { r.setRemoteAddr(ip); return r; };
    }

    @Test
    void put_thenGet_persistsProfile() throws Exception {
        User u = user("karthick");
        mvc.perform(put("/api/users/me").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"displayName":"Karthick Raja","nativeLang":"ta","learningLangs":["en","es"],
                                 "country":"in","intro":"Hello"}"""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.country").value("IN"));

        mvc.perform(get("/api/users/me").header("Authorization", bearer(u)).with(from("198.51.100.1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Karthick Raja"))
                .andExpect(jsonPath("$.nativeLang").value("ta"))
                .andExpect(jsonPath("$.learningLangs[0]").value("en"))
                .andExpect(jsonPath("$.learningLangs[1]").value("es"))
                .andExpect(jsonPath("$.country").value("IN"))
                .andExpect(jsonPath("$.intro").value("Hello"))
                .andExpect(jsonPath("$.avatar.initials").value("KR"))
                .andExpect(jsonPath("$.avatar.color").value(org.hamcrest.Matchers.startsWith("#")));
    }

    @Test
    void avatar_usesUsernameWhenNoDisplayName_andColorIsStable() throws Exception {
        User u = user("zed");
        String first = mvc.perform(get("/api/users/me").header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.avatar.initials").value("Z"))
                .andReturn().getResponse().getContentAsString();
        String second = mvc.perform(get("/api/users/me").header("Authorization", bearer(u)))
                .andReturn().getResponse().getContentAsString();
        assertEquals(first, second);
    }

    @Test
    void get_returnsDetectedLocation_andNeverStoresIp() throws Exception {
        User u = user("ravi");
        mvc.perform(get("/api/users/me").header("Authorization", bearer(u))
                        .header("X-Forwarded-For", "198.51.100.9").with(from(IP)))
                .andExpect(jsonPath("$.detectedCountry").value("IN"))
                .andExpect(jsonPath("$.detectedRegion").value("Tamil Nadu"));

        List<String> columns = jdbc.queryForList(
                "select column_name from information_schema.columns where table_name = 'USERS' and table_schema = 'PUBLIC'", String.class);
        for (String col : columns) {
            jdbc.queryForList("select \"" + col + "\" from users", Object.class)
                    .forEach(v -> assertFalse(String.valueOf(v).contains(IP), "IP stored in " + col));
        }
    }

    @Test
    void invalidCountry_returns400() throws Exception {
        User u = user("bad");
        mvc.perform(put("/api/users/me").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"country\":\"ZZZ\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PROFILE"));
    }

    @Test
    void withoutToken_returns401() throws Exception {
        mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/users/me").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }
}
