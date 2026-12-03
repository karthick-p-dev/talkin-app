package com.talkin.users;

import com.talkin.auth.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Year;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// Gender and age reach every list the app shows a badge in (Home, Search, followers, visitors).
@SpringBootTest
@AutoConfigureMockMvc
class GenderAgeInListsIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private void putMe(long id, String json) throws Exception {
        mvc.perform(put("/api/users/me").header("Authorization", bearer(id))
                .contentType(MediaType.APPLICATION_JSON).content(json)).andExpect(status().isOk());
    }

    @Test
    void discoverSearchFollowersAndVisitors_carryGenderAndAge() throws Exception {
        long me = user("gal_me"), her = user("gal_her");
        int year = Year.now().getValue() - 25;
        putMe(me, "{\"nativeLang\":\"ta\",\"learningLangs\":[\"es\"]}");
        putMe(her, "{\"nativeLang\":\"es\",\"learningLangs\":[\"ta\"],\"gender\":\"female\",\"birthYear\":" + year + "}");

        mvc.perform(get("/api/users/discover").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[?(@.id == " + her + ")].gender").value("female"))
                .andExpect(jsonPath("$[?(@.id == " + her + ")].age").value(25));

        mvc.perform(get("/api/users/search?q=gal_her").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].gender").value("female"))
                .andExpect(jsonPath("$[0].age").value(25));

        mvc.perform(post("/api/users/" + her + "/follow").header("Authorization", bearer(me)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/users/me/following").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].gender").value("female"))
                .andExpect(jsonPath("$[0].age").value(25));

        mvc.perform(get("/api/users/" + her).header("Authorization", bearer(me))).andExpect(status().isOk());
        mvc.perform(get("/api/users/me/visited").header("Authorization", bearer(me)))
                .andExpect(jsonPath("$[0].gender").value("female"))
                .andExpect(jsonPath("$[0].age").value(25));
    }
}
