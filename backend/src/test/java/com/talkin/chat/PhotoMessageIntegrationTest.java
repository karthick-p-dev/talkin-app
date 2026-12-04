package com.talkin.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.media.MediaRepository;
import com.talkin.media.MediaStore;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class PhotoMessageIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MediaRepository mediaRows;
    @Autowired MediaStore store;
    @Autowired ObjectMapper json;

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private long conversation(long a, long b) {
        long id = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(id, a));
        participants.save(new ConversationParticipant(id, b));
        return id;
    }

    private String photoId(long uid) throws Exception {
        BufferedImage img = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        MvcResult r = mvc.perform(multipart("/api/media")
                        .file(new MockMultipartFile("file", "p.jpg", "image/jpeg", out.toByteArray()))
                        .header("Authorization", bearer(uid)))
                .andExpect(status().isCreated()).andReturn();
        return json.readTree(r.getResponse().getContentAsString()).get("id").asText();
    }

    private MvcResult send(long convo, long as, String content, int expected) throws Exception {
        return mvc.perform(post("/api/conversations/" + convo + "/messages")
                        .header("Authorization", bearer(as)).contentType(MediaType.APPLICATION_JSON)
                        .content(content))
                .andExpect(status().is(expected)).andReturn();
    }

    private MvcResult sendPhoto(long convo, long as, String imageId, int expected) throws Exception {
        return send(convo, as, "{\"imageId\":\"" + imageId + "\",\"clientId\":\"" + imageId.substring(0, 8) + "\"}",
                expected);
    }

    private JsonNode body(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString());
    }

    @Test
    void sendPhoto_showsInListAndPreview() throws Exception {
        long a = user("pa"), b = user("pb");
        long c = conversation(a, b);
        String p = photoId(a);
        MvcResult r = sendPhoto(c, a, p, 201);
        assertTrue(body(r).get("body").isNull());
        assertEquals("/api/media/" + p, body(r).get("image").get("url").asText());
        assertEquals(40, body(r).get("image").get("width").asInt());
        assertEquals(30, body(r).get("image").get("height").asInt());
        assertNotNull(mediaRows.findById(p).orElseThrow().getAttachedTo());
        mvc.perform(get("/api/media/" + p)).andExpect(status().isOk());

        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].image.width").value(40))
                .andExpect(jsonPath("$[0].canEdit").value(false));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].lastMessage.body").value("Photo"));
        send(c, a, "{\"body\":\"hi\"}", 201);
    }

    @Test
    void someoneElsesOrUsedUpload_is403() throws Exception {
        long a = user("pc"), b = user("pd");
        long c = conversation(a, b);
        String p = photoId(a);
        sendPhoto(c, b, p, 403);
        sendPhoto(c, a, p, 201);
        send(c, a, "{\"imageId\":\"" + p + "\",\"clientId\":\"other\"}", 403);
        sendPhoto(c, a, "0123456789abcdef0123456789abcdef", 403);
    }

    @Test
    void textAndPhotoTogether_is400() throws Exception {
        long a = user("pe"), b = user("pf");
        long c = conversation(a, b);
        String p = photoId(a);
        send(c, a, "{\"body\":\"hi\",\"imageId\":\"" + p + "\"}", 400);
        assertNull(mediaRows.findById(p).orElseThrow().getAttachedTo());
    }

    @Test
    void strangerLimit_countsPhotos() throws Exception {
        long a = user("pg"), b = user("ph");
        long c = conversation(a, b);
        for (int i = 0; i < 5; i++) sendPhoto(c, a, photoId(a), 201);
        sendPhoto(c, a, photoId(a), 403);
    }

    @Test
    void deleteForEveryone_removesFile_andEditIs403() throws Exception {
        long a = user("pi"), b = user("pj");
        long c = conversation(a, b);
        String p = photoId(a);
        long mid = body(sendPhoto(c, a, p, 201)).get("id").asLong();
        mvc.perform(patch("/api/messages/" + mid).header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"x\"}"))
                .andExpect(status().isForbidden());
        assertTrue(store.load(p).isPresent());
        mvc.perform(delete("/api/messages/" + mid + "?for=everyone").header("Authorization", bearer(a)))
                .andExpect(status().isNoContent());
        assertTrue(store.load(p).isEmpty());
        mvc.perform(get("/api/media/" + p)).andExpect(status().isNotFound());
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].deleted").value(true))
                .andExpect(jsonPath("$[0].image").doesNotExist());
    }

    @Test
    void deleteForMe_keepsFile() throws Exception {
        long a = user("pk"), b = user("pl");
        long c = conversation(a, b);
        String p = photoId(a);
        long mid = body(sendPhoto(c, a, p, 201)).get("id").asLong();
        mvc.perform(delete("/api/messages/" + mid + "?for=me").header("Authorization", bearer(b)))
                .andExpect(status().isNoContent());
        assertTrue(store.load(p).isPresent());
    }

    @Test
    void blockedUserCannotSendPhoto() throws Exception {
        long a = user("pm"), b = user("pn");
        long c = conversation(a, b);
        String p = photoId(a);
        mvc.perform(post("/api/users/" + a + "/block").header("Authorization", bearer(b)));
        send(c, a, "{\"imageId\":\"" + p + "\"}", 403);
        assertNull(mediaRows.findById(p).orElseThrow().getAttachedTo());
    }

    @Test
    void photoInAReply() throws Exception {
        long a = user("po"), b = user("pp");
        long c = conversation(a, b);
        long first = body(send(c, a, "{\"body\":\"hello\"}", 201)).get("id").asLong();
        send(c, b, "{\"body\":\"hey\"}", 201);
        String p = photoId(b);
        MvcResult r = send(c, b, "{\"imageId\":\"" + p + "\",\"replyToId\":" + first + "}", 201);
        assertEquals(first, body(r).get("replyTo").get("id").asLong());
        assertEquals("/api/media/" + p, body(r).get("image").get("url").asText());
    }
}
