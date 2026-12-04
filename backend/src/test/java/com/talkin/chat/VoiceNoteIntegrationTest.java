package com.talkin.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.media.MediaRepository;
import com.talkin.media.MediaStore;
import com.talkin.users.AccountCleanupService;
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

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class VoiceNoteIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MediaRepository mediaRows;
    @Autowired MediaStore store;
    @Autowired ObjectMapper json;
    @Autowired AccountCleanupService cleanup;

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

    private static byte[] m4a(int size) {
        byte[] d = new byte[size];
        for (int i = 0; i < size; i++) d[i] = (byte) (i % 251);
        byte[] head = {0, 0, 0, 0x20, 'f', 't', 'y', 'p', 'M', '4', 'A', ' '};
        System.arraycopy(head, 0, d, 0, head.length);
        return d;
    }

    private static byte[] webm() {
        byte[] d = new byte[600];
        d[0] = 0x1A; d[1] = 0x45; d[2] = (byte) 0xDF; d[3] = (byte) 0xA3;
        return d;
    }

    private MvcResult uploadAudio(long uid, String name, byte[] data, String durationMs, int expected) throws Exception {
        var req = multipart("/api/media/audio")
                .file(new MockMultipartFile("file", name, "audio/mp4", data))
                .header("Authorization", bearer(uid));
        if (durationMs != null) req.param("durationMs", durationMs);
        return mvc.perform(req).andExpect(status().is(expected)).andReturn();
    }

    private String audioId(long uid) throws Exception {
        MvcResult r = uploadAudio(uid, "v.m4a", m4a(2000), "12000", 201);
        return json.readTree(r.getResponse().getContentAsString()).get("id").asText();
    }

    private MvcResult sendVoice(long convo, long as, String voiceId, int expected) throws Exception {
        return mvc.perform(post("/api/conversations/" + convo + "/messages")
                        .header("Authorization", bearer(as))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"voiceId\":\"" + voiceId + "\",\"clientId\":\"" + voiceId.substring(0, 8) + "\"}"))
                .andExpect(status().is(expected)).andReturn();
    }

    private JsonNode body(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString());
    }

    @Test
    void m4aAndWebmAreAccepted_andServedWithSavedType() throws Exception {
        long u = user("va");
        MvcResult r = uploadAudio(u, "a.m4a", m4a(2000), "5000", 201);
        String id = body(r).get("id").asText();
        assertTrue(id.matches("[a-f0-9]{32}"));
        assertEquals(5000, body(r).get("durationMs").asInt());
        assertEquals("audio/mp4", mediaRows.findById(id).orElseThrow().getContentType());
        mvc.perform(get("/api/media/" + id))
                .andExpect(status().isOk())
                .andExpect(content().contentType("audio/mp4"))
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(content().bytes(m4a(2000)));

        MvcResult w = uploadAudio(u, "a.webm", webm(), "1000", 201);
        String wid = body(w).get("id").asText();
        mvc.perform(get("/api/media/" + wid)).andExpect(status().isOk()).andExpect(content().contentType("audio/webm"));
    }

    @Test
    void oggIsAccepted() throws Exception {
        long u = user("vo");
        byte[] ogg = new byte[300];
        System.arraycopy("OggS".getBytes(StandardCharsets.US_ASCII), 0, ogg, 0, 4);
        String id = body(uploadAudio(u, "a.ogg", ogg, "2000", 201)).get("id").asText();
        mvc.perform(get("/api/media/" + id)).andExpect(content().contentType("audio/ogg"));
    }

    @Test
    void textFileRenamedM4a_isRejected() throws Exception {
        long u = user("vt");
        byte[] text = "this is plain text, not audio at all".getBytes(StandardCharsets.US_ASCII);
        MvcResult r = uploadAudio(u, "a.m4a", text, "5000", 400);
        assertEquals("UNSUPPORTED_AUDIO", body(r).get("code").asText());
    }

    @Test
    void tooBig_is413() throws Exception {
        long u = user("vb");
        MvcResult r = uploadAudio(u, "a.m4a", m4a(3 * 1024 * 1024 + 1), "5000", 413);
        assertEquals("TOO_LARGE", body(r).get("code").asText());
        uploadAudio(u, "a.m4a", m4a(3 * 1024 * 1024), "5000", 201);
    }

    @Test
    void badDuration_is400() throws Exception {
        long u = user("vd");
        for (String d : new String[]{"500", "200000", "abc", null}) {
            MvcResult r = uploadAudio(u, "a.m4a", m4a(500), d, 400);
            assertEquals("BAD_DURATION", body(r).get("code").asText());
        }
        uploadAudio(u, "a.m4a", m4a(500), "120000", 201);
    }

    @Test
    void rangeRequest_returns206WithRightBytes() throws Exception {
        long u = user("vr");
        String id = audioId(u);
        byte[] all = m4a(2000);
        mvc.perform(get("/api/media/" + id).header("Range", "bytes=100-199"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Range", "bytes 100-199/2000"))
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(content().bytes(Arrays.copyOfRange(all, 100, 200)));
        mvc.perform(get("/api/media/" + id).header("Range", "bytes=1990-"))
                .andExpect(status().isPartialContent())
                .andExpect(content().bytes(Arrays.copyOfRange(all, 1990, 2000)));
        mvc.perform(get("/api/media/" + id).header("Range", "bytes=-5"))
                .andExpect(status().isPartialContent())
                .andExpect(content().bytes(Arrays.copyOfRange(all, 1995, 2000)));
        mvc.perform(get("/api/media/" + id).header("Range", "bytes=5000-"))
                .andExpect(status().isRequestedRangeNotSatisfiable());
    }

    @Test
    void sharedUploadLimit_withPhotos() throws Exception {
        long u = user("vl");
        for (int i = 0; i < 30; i++) uploadAudio(u, "a.m4a", m4a(100), "2000", 201);
        uploadAudio(u, "a.m4a", m4a(100), "2000", 429);
    }

    @Test
    void voiceMessage_sendListAndPreview() throws Exception {
        long a = user("vma"), b = user("vmb");
        long c = conversation(a, b);
        String v = audioId(a);
        MvcResult r = sendVoice(c, a, v, 201);
        assertTrue(body(r).get("body").isNull());
        assertEquals("/api/media/" + v, body(r).get("voice").get("url").asText());
        assertEquals(12000, body(r).get("voice").get("durationMs").asInt());
        assertNotNull(mediaRows.findById(v).orElseThrow().getAttachedTo());

        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].voice.durationMs").value(12000))
                .andExpect(jsonPath("$[0].canEdit").value(false));
        mvc.perform(get("/api/conversations").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].lastMessage.body").value("Voice message (0:12)"));
        mvc.perform(post("/api/conversations/" + c + "/messages")
                        .header("Authorization", bearer(a)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"hi\"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.voice").doesNotExist());
    }

    @Test
    void someoneElsesOrUsedUpload_is403() throws Exception {
        long a = user("vsa"), b = user("vsb");
        long c = conversation(a, b);
        String v = audioId(a);
        sendVoice(c, b, v, 403);
        sendVoice(c, a, v, 201);
        mvc.perform(post("/api/conversations/" + c + "/messages")
                        .header("Authorization", bearer(a)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"voiceId\":\"" + v + "\",\"clientId\":\"other\"}"))
                .andExpect(status().isForbidden());
        sendVoice(c, a, "0123456789abcdef0123456789abcdef", 403);
    }

    @Test
    void textAndVoiceTogether_is400() throws Exception {
        long a = user("vta"), b = user("vtb");
        long c = conversation(a, b);
        String v = audioId(a);
        mvc.perform(post("/api/conversations/" + c + "/messages")
                        .header("Authorization", bearer(a)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"hi\",\"voiceId\":\"" + v + "\"}"))
                .andExpect(status().isBadRequest());
        assertNull(mediaRows.findById(v).orElseThrow().getAttachedTo());
    }

    @Test
    void strangerLimit_countsVoiceMessages() throws Exception {
        long a = user("vla"), b = user("vlb");
        long c = conversation(a, b);
        for (int i = 0; i < 5; i++) sendVoice(c, a, audioId(a), 201);
        sendVoice(c, a, audioId(a), 403);
    }

    @Test
    void deleteForEveryone_removesFile_andEditIs403() throws Exception {
        long a = user("vea"), b = user("veb");
        long c = conversation(a, b);
        String v = audioId(a);
        long mid = body(sendVoice(c, a, v, 201)).get("id").asLong();
        mvc.perform(patch("/api/messages/" + mid).header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"x\"}"))
                .andExpect(status().isForbidden());
        assertTrue(store.load(v).isPresent());
        mvc.perform(delete("/api/messages/" + mid + "?for=everyone").header("Authorization", bearer(a)))
                .andExpect(status().isNoContent());
        assertTrue(store.load(v).isEmpty());
        mvc.perform(get("/api/media/" + v)).andExpect(status().isNotFound());
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].deleted").value(true))
                .andExpect(jsonPath("$[0].voice").doesNotExist());
    }

    @Test
    void deleteForMe_keepsFile() throws Exception {
        long a = user("vfa"), b = user("vfb");
        long c = conversation(a, b);
        String v = audioId(a);
        long mid = body(sendVoice(c, a, v, 201)).get("id").asLong();
        mvc.perform(delete("/api/messages/" + mid + "?for=me").header("Authorization", bearer(b)))
                .andExpect(status().isNoContent());
        assertTrue(store.load(v).isPresent());
    }

    @Test
    void purgedAccount_losesAudioFile() throws Exception {
        long a = user("vpa"), b = user("vpb");
        String v = audioId(a);
        assertTrue(store.load(v).isPresent());
        User u = users.findById(a).orElseThrow();
        u.setDeleteRequestedAt(Instant.now().minus(Duration.ofDays(400)));
        users.save(u);
        cleanup.purgeExpired();
        assertTrue(store.load(v).isEmpty());
        assertTrue(mediaRows.findById(v).isEmpty());
    }
}
