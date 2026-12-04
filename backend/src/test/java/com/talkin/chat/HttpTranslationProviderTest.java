package com.talkin.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"talkin.translation.provider=http", "talkin.translation.token=secret-1",
        "talkin.translation.http-timeout-ms=700", "talkin.translation.daily-chars=100"})
@AutoConfigureMockMvc
class HttpTranslationProviderTest {

    static final ObjectMapper JSON = new ObjectMapper();
    static final AtomicInteger CALLS = new AtomicInteger();
    static final AtomicReference<String> AUTH = new AtomicReference<>();
    static final AtomicReference<String> LAST_BODY = new AtomicReference<>();
    static final AtomicInteger STATUS = new AtomicInteger(200);
    static final AtomicLong DELAY_MS = new AtomicLong(0);
    static final AtomicInteger SEQ = new AtomicInteger();
    static final HttpServer FAKE;

    static {
        try {
            FAKE = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            FAKE.createContext("/translate", ex -> {
                CALLS.incrementAndGet();
                AUTH.set(ex.getRequestHeaders().getFirst("Authorization"));
                String in = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                LAST_BODY.set(in);
                try {
                    Thread.sleep(DELAY_MS.get());
                } catch (InterruptedException ignored) { }
                byte[] out;
                int code = STATUS.get();
                if (code == 200) {
                    JsonNode req = JSON.readTree(in);
                    out = JSON.writeValueAsBytes(java.util.Map.of(
                            "translated", "<" + req.get("target").asText() + "> " + req.get("text").asText(),
                            "detected", "en"));
                } else {
                    out = "{}".getBytes(StandardCharsets.UTF_8);
                }
                ex.getResponseHeaders().add("Content-Type", "application/json");
                try {
                    ex.sendResponseHeaders(code, out.length);
                    ex.getResponseBody().write(out);
                } catch (java.io.IOException ignored) { }
                ex.close();
            });
            FAKE.setExecutor(java.util.concurrent.Executors.newCachedThreadPool());
            FAKE.start();
        } catch (java.io.IOException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("talkin.translation.url", () -> "http://127.0.0.1:" + FAKE.getAddress().getPort());
    }

    @AfterAll
    static void stop() { FAKE.stop(0); }

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MessageRepository messages;
    @Autowired TranslationProvider provider;

    @BeforeEach
    void reset() {
        CALLS.set(0);
        STATUS.set(200);
        DELAY_MS.set(0);
        AUTH.set(null);
        LAST_BODY.set(null);
    }

    private long user() {
        String n = "ht" + SEQ.incrementAndGet() + System.nanoTime();
        return users.save(new User(n, n + "@example.com")).getId();
    }

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private ResultActions tr(long u, String text, String target) throws Exception {
        return mvc.perform(post("/api/translate").header("Authorization", bearer(u))
                .contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(java.util.Map.of("text", text, "target", target))));
    }

    private long usedToday(long u) throws Exception {
        String body = mvc.perform(get("/api/users/me/translation-usage").header("Authorization", bearer(u)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JSON.readTree(body).get("usedToday").asLong();
    }

    @Test
    void happyPath_usesHttpProvider_sendsTokenAndContract() throws Exception {
        assertInstanceOf(HttpTranslationProvider.class, provider);
        long u = user();
        tr(u, "hello", "ja").andExpect(status().isOk())
                .andExpect(jsonPath("$.translated").value("<ja> hello"))
                .andExpect(jsonPath("$.isTranslated").value(true));
        assertEquals("Bearer secret-1", AUTH.get());
        JsonNode sent = JSON.readTree(LAST_BODY.get());
        assertEquals("hello", sent.get("text").asText());
        assertEquals("ja", sent.get("target").asText());
        assertTrue(sent.has("source") && sent.get("source").isNull());
        assertEquals(5, usedToday(u));
    }

    @Test
    void cacheHit_doesNotCallServiceTwice() throws Exception {
        long u = user();
        String text = "cached " + System.nanoTime();
        tr(u, text, "fr").andExpect(status().isOk());
        tr(u, text, "fr").andExpect(status().isOk());
        assertEquals(1, CALLS.get());
    }

    @Test
    void serverError_answers503_andUsesNoCharactersAndCachesNothing() throws Exception {
        long u = user();
        STATUS.set(500);
        String text = "broken " + System.nanoTime();
        tr(u, text, "es").andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("TRANSLATE_UNAVAILABLE"));
        assertEquals(0, usedToday(u));
        STATUS.set(200);
        tr(u, text, "es").andExpect(status().isOk());
        assertEquals(2, CALLS.get());
    }

    @Test
    void timeout_answers503_andUsesNoCharacters() throws Exception {
        long u = user();
        DELAY_MS.set(1500);
        tr(u, "slow " + System.nanoTime(), "es").andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("TRANSLATE_UNAVAILABLE"));
        assertEquals(0, usedToday(u));
    }

    @Test
    void atTheLimit_answers429_withLimitAndUsed() throws Exception {
        long u = user();
        tr(u, "a".repeat(90) + System.nanoTime() % 10, "de").andExpect(status().isOk());
        int before = CALLS.get();
        tr(u, "b".repeat(20), "de").andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TRANSLATE_LIMIT"))
                .andExpect(jsonPath("$.limit").value(100))
                .andExpect(jsonPath("$.used").value(91));
        assertEquals(before, CALLS.get());
    }

    @Test
    void over1000Characters_answers400TooLong() throws Exception {
        tr(user(), "a".repeat(1001), "es").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("TOO_LONG"));
    }

    @Test
    void messageTranslation_acceptsAnySupportedLanguage() throws Exception {
        long a = user(), b = user();
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        long m = messages.save(new Message(c, a, "hi")).getId();
        mvc.perform(get("/api/messages/" + m + "/translation?lang=ja").header("Authorization", bearer(b)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.translated").value("<ja> hi"));
        mvc.perform(get("/api/messages/" + m + "/translation?lang=pt-BR").header("Authorization", bearer(b)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.translated").value("<pt-br> hi"));
    }

    @Test
    void original_isSavedAndReturnedOnlyToTheSender() throws Exception {
        long a = user(), b = user();
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        String json = JSON.writeValueAsString(java.util.Map.of("body", "hola", "originalBody", "hello",
                "originalLang", "en"));
        String created = mvc.perform(post("/api/conversations/" + c + "/messages").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.original.body").value("hello"))
                .andExpect(jsonPath("$.original.lang").value("en"))
                .andReturn().getResponse().getContentAsString();
        long id = JSON.readTree(created).get("id").asLong();
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(b)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].body").value("hola"))
                .andExpect(jsonPath("$[0].original").doesNotExist());
        mvc.perform(get("/api/conversations/" + c + "/messages").header("Authorization", bearer(a)))
                .andExpect(jsonPath("$[0].original.body").value("hello"));

        mvc.perform(patch("/api/messages/" + id).header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"hola!\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.original").doesNotExist());
        assertNull(messages.findById(id).orElseThrow().getOriginalBody());
    }

    @Test
    void original_isClearedOnDelete_andLimitedTo1000() throws Exception {
        long a = user(), b = user();
        long c = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(c, a));
        participants.save(new ConversationParticipant(c, b));
        mvc.perform(post("/api/conversations/" + c + "/messages").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(java.util.Map.of("body", "x", "originalBody", "a".repeat(1001)))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("TOO_LONG"));
        String created = mvc.perform(post("/api/conversations/" + c + "/messages").header("Authorization", bearer(a))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(java.util.Map.of("body", "x", "originalBody", "a".repeat(1000)))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = JSON.readTree(created).get("id").asLong();
        mvc.perform(delete("/api/messages/" + id + "?for=everyone").header("Authorization", bearer(a)))
                .andExpect(status().isNoContent());
        assertNull(messages.findById(id).orElseThrow().getOriginalBody());
    }

    @Test
    void startup_failsFastWithoutUrl() {
        var app = new SpringApplication(com.talkin.TalkinApplication.class);
        app.setWebApplicationType(WebApplicationType.NONE);
        Exception e = assertThrows(Exception.class, () -> app.run(
                "--talkin.translation.provider=http", "--talkin.translation.url=",
                "--spring.datasource.url=jdbc:h2:mem:httpfail;DB_CLOSE_DELAY=-1"));
        Throwable t = e;
        boolean found = false;
        while (t != null) {
            if (t.getMessage() != null && t.getMessage().contains("TALKIN_TRANSLATION_URL")) found = true;
            t = t.getCause();
        }
        assertTrue(found, "message should name TALKIN_TRANSLATION_URL");
    }
}
