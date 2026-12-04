package com.talkin.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import software.amazon.awssdk.services.s3.S3Client;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(MediaR2IntegrationTest.Config.class)
class MediaR2IntegrationTest {

    static final FakeS3Server fake;
    static final String PUBLIC_BASE = "https://img.example.com";
    static volatile boolean usePublic;

    static {
        try { fake = new FakeS3Server(); } catch (Exception e) { throw new ExceptionInInitializerError(e); }
    }

    @AfterAll
    static void stop() { fake.close(); }

    /** Same R2 code, with the public base switched per test. */
    static class SwitchingStore implements MediaStore {
        private final R2MediaStore withBase, withoutBase;
        SwitchingStore(S3Client c) {
            withBase = new R2MediaStore(c, "bucket", PUBLIC_BASE);
            withoutBase = new R2MediaStore(c, "bucket", "");
        }
        private R2MediaStore cur() { return usePublic ? withBase : withoutBase; }
        public void save(String id, byte[] b) throws java.io.IOException { cur().save(id, b); }
        public Optional<byte[]> load(String id) throws java.io.IOException { return cur().load(id); }
        public void delete(String id) throws java.io.IOException { cur().delete(id); }
        public Optional<String> publicUrl(String id) { return cur().publicUrl(id); }
    }

    @TestConfiguration
    static class Config {
        @Bean @Primary
        MediaStore r2Store() {
            return new SwitchingStore(R2MediaStore.buildClient("acct", "k", "s", "bucket", fake.endpoint(), true));
        }
    }

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ObjectMapper json;

    private JsonNode upload() throws Exception {
        long id = users.save(new User("u" + System.nanoTime(), System.nanoTime() + "@example.com")).getId();
        BufferedImage img = new BufferedImage(20, 20, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        MvcResult r = mvc.perform(multipart("/api/media")
                        .file(new MockMultipartFile("file", "a.jpg", "image/jpeg", out.toByteArray()))
                        .header("Authorization", "Bearer " + jwt.generate(id)))
                .andExpect(status().isCreated()).andReturn();
        return json.readTree(r.getResponse().getContentAsString());
    }

    @Test
    void withPublicBaseUploadReturnsCdnUrlAndGetRedirects() throws Exception {
        usePublic = true;
        JsonNode body = upload();
        String id = body.get("id").asText();
        assertEquals(PUBLIC_BASE + "/" + id + ".jpg", body.get("url").asText());
        assertNotNull(fake.objects.get(id + ".jpg"));
        mvc.perform(get("/api/media/" + id))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", PUBLIC_BASE + "/" + id + ".jpg"));
    }

    @Test
    void withoutPublicBaseBackendStreamsFromR2() throws Exception {
        usePublic = false;
        JsonNode body = upload();
        String id = body.get("id").asText();
        assertEquals("/api/media/" + id, body.get("url").asText());
        byte[] served = mvc.perform(get("/api/media/" + id))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/jpeg"))
                .andReturn().getResponse().getContentAsByteArray();
        assertArrayEquals(fake.objects.get(id + ".jpg").data(), served);
        mvc.perform(get("/api/media/00000000000000000000000000000000")).andExpect(status().isNotFound());
    }
}
