package com.talkin.calls;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.users.Follow;
import com.talkin.users.FollowRepository;
import com.talkin.users.ModerationService;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
class CallIntegrationTest {

    static class MutableClock extends Clock {
        volatile Instant now = Instant.now();
        @Override public ZoneId getZone() { return ZoneId.of("UTC"); }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    @TestConfiguration
    static class TestClock {
        @Bean @Primary
        MutableClock testClock() { return new MutableClock(); }
    }

    static final AtomicInteger SEQ = new AtomicInteger();
    static final ObjectMapper JSON = new ObjectMapper();

    @LocalServerPort int port;
    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired FollowRepository follows;
    @Autowired ModerationService moderation;
    @Autowired CallService callService;
    @Autowired CallRepository calls;
    @Autowired MutableClock clock;
    @Autowired ObjectMapper mapper;

    final List<WebSocketStompClient> clients = new ArrayList<>();

    static class Socket {
        final BlockingQueue<Map<String, Object>> events = new LinkedBlockingQueue<>();
        StompSession session;

        Map<String, Object> next(String type) throws InterruptedException {
            long end = System.currentTimeMillis() + 3000;
            while (System.currentTimeMillis() < end) {
                Map<String, Object> e = events.poll(end - System.currentTimeMillis(), TimeUnit.MILLISECONDS);
                if (e != null && type.equals(e.get("type"))) return e;
            }
            return fail("no " + type + " event");
        }

        boolean none(String type) throws InterruptedException {
            long end = System.currentTimeMillis() + 1000;
            while (System.currentTimeMillis() < end) {
                Map<String, Object> e = events.poll(end - System.currentTimeMillis(), TimeUnit.MILLISECONDS);
                if (e != null && type.equals(e.get("type"))) return false;
            }
            return true;
        }
    }

    @BeforeEach
    void setUp() {
        clock.now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MILLIS);
    }

    @AfterEach
    void stop() {
        clients.forEach(WebSocketStompClient::stop);
    }

    private Socket connect(long userId) throws Exception {
        jakarta.websocket.WebSocketContainer container = jakarta.websocket.ContainerProvider.getWebSocketContainer();
        container.setDefaultMaxTextMessageBufferSize(64 * 1024);
        WebSocketStompClient c = new WebSocketStompClient(new StandardWebSocketClient(container));
        MappingJackson2MessageConverter conv = new MappingJackson2MessageConverter();
        conv.setObjectMapper(mapper);
        c.setMessageConverter(conv);
        clients.add(c);
        Socket s = new Socket();
        StompHeaders h = new StompHeaders();
        h.add("Authorization", "Bearer " + jwt.generate(userId));
        s.session = c.connectAsync("ws://localhost:" + port + "/ws",
                new org.springframework.web.socket.WebSocketHttpHeaders(), h,
                new StompSessionHandlerAdapter() {}).get(5, TimeUnit.SECONDS);
        s.session.subscribe("/user/queue/events", new StompFrameHandler() {
            @Override public Type getPayloadType(StompHeaders headers) { return Map.class; }
            @SuppressWarnings("unchecked")
            @Override public void handleFrame(StompHeaders headers, Object payload) {
                s.events.add((Map<String, Object>) payload);
            }
        });
        Thread.sleep(200);
        return s;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> payload(Map<String, Object> e) {
        return (Map<String, Object>) e.get("payload");
    }

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user() {
        String n = "cl" + SEQ.incrementAndGet() + "x" + (System.nanoTime() % 100000);
        User u = new User(n, n + "@example.com");
        u.setDisplayName("Name " + n);
        return users.save(u).getId();
    }

    private void mutual(long a, long b) {
        follows.save(new Follow(a, b));
        follows.save(new Follow(b, a));
    }

    private ResultActions post(long as, String path, String body) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                .header("Authorization", bearer(as)).contentType(MediaType.APPLICATION_JSON)
                .content(body == null ? "" : body));
    }

    private ResultActions startCall(long as, long to) throws Exception {
        return post(as, "/api/calls", "{\"userId\":" + to + "}");
    }

    private long start(long as, long to) throws Exception {
        String r = startCall(as, to).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JSON.readTree(r).get("callId").asLong();
    }

    private JsonNode json(ResultActions r) throws Exception {
        return JSON.readTree(r.andReturn().getResponse().getContentAsString());
    }

    private JsonNode convoOf(long viewer, long conversationId) throws Exception {
        return json(mvc.perform(get("/api/conversations/" + conversationId).header("Authorization", bearer(viewer)))
                .andExpect(status().isOk()));
    }

    private JsonNode messages(long viewer, long conversationId) throws Exception {
        return json(mvc.perform(get("/api/conversations/" + conversationId + "/messages")
                .header("Authorization", bearer(viewer))).andExpect(status().isOk()));
    }

    private long conversationOf(long callId) {
        return calls.findById(callId).orElseThrow().getConversationId();
    }

    @Test
    void mutualFollowersCanCallAndCalleeGetsIncomingWithCallerCard() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        Socket sb = connect(b);
        JsonNode r = json(startCall(a, b).andExpect(status().isCreated())
                .andExpect(jsonPath("$.callId").isNumber())
                .andExpect(jsonPath("$.conversationId").isNumber())
                .andExpect(jsonPath("$.iceServers[0].urls[0]").value("stun:stun.l.google.com:19302")));
        assertEquals(1, r.get("iceServers").size(), "no relay server by default");
        Map<String, Object> incoming = sb.next("call.incoming");
        Map<String, Object> p = payload(incoming);
        assertEquals(r.get("callId").asLong(), ((Number) p.get("callId")).longValue());
        @SuppressWarnings("unchecked") Map<String, Object> caller = (Map<String, Object>) p.get("caller");
        assertEquals(a, ((Number) caller.get("id")).longValue());
        assertNotNull(caller.get("displayName"));
        assertNotNull(caller.get("avatar"));
    }

    @Test
    void oneWayFollowIsNotMutual() throws Exception {
        long a = user(), b = user();
        follows.save(new Follow(a, b));
        startCall(a, b).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_MUTUAL"));
        startCall(b, a).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_MUTUAL"));
    }

    @Test
    void blockedEitherWayIsForbidden() throws Exception {
        long a = user(), b = user(), c = user();
        mutual(a, b);
        mutual(a, c);
        moderation.block(b, a);
        moderation.block(a, c);
        startCall(a, b).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
        startCall(a, c).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
    }

    @Test
    void callerAlreadyInCallGets409Busy() throws Exception {
        long a = user(), b = user(), c = user();
        mutual(a, b);
        mutual(a, c);
        start(a, b);
        startCall(a, c).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("BUSY"));
    }

    @Test
    void calleeBusyEndsAtOnceWithBusyLogAndOneUnread() throws Exception {
        long a = user(), b = user(), c = user();
        mutual(a, b);
        mutual(c, b);
        start(a, b);
        JsonNode body = json(startCall(c, b).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CALLEE_BUSY")));
        Call busy = calls.findById(body.get("callId").asLong()).orElseThrow();
        assertEquals(Call.State.ENDED, busy.getState());
        assertEquals("busy", busy.getEndReason());
        long conv = body.get("conversationId").asLong();
        JsonNode msgs = messages(c, conv);
        assertEquals(1, msgs.size());
        assertEquals("busy", msgs.get(0).get("call").get("endReason").asText());
        assertTrue(msgs.get(0).get("call").get("outgoing").asBoolean());
        assertEquals(1, convoOf(b, conv).get("unreadCount").asInt());
        assertEquals(0, convoOf(c, conv).get("unreadCount").asInt());
        assertEquals("Missed voice call", convoOf(b, conv).get("lastMessage").get("body").asText());
        assertEquals("Voice call", convoOf(c, conv).get("lastMessage").get("body").asText());
    }

    @Test
    void wrongPersonCannotAcceptDeclineCancelOrEnd() throws Exception {
        long a = user(), b = user(), x = user();
        mutual(a, b);
        long id = start(a, b);
        post(a, "/api/calls/" + id + "/accept", null).andExpect(status().isForbidden());
        post(a, "/api/calls/" + id + "/decline", null).andExpect(status().isForbidden());
        post(b, "/api/calls/" + id + "/cancel", null).andExpect(status().isForbidden());
        post(x, "/api/calls/" + id + "/accept", null).andExpect(status().isForbidden());
        post(x, "/api/calls/" + id + "/end", null).andExpect(status().isForbidden());
        post(x, "/api/calls/" + id + "/failed", null).andExpect(status().isForbidden());
        post(a, "/api/calls/" + id + "/end", null).andExpect(status().isConflict());
        post(b, "/api/calls/99999/accept", null).andExpect(status().isNotFound());
        post(b, "/api/calls/" + id + "/accept", null).andExpect(status().isOk());
        post(x, "/api/calls/" + id + "/end", null).andExpect(status().isForbidden());
        post(a, "/api/calls/" + id + "/cancel", null).andExpect(status().isConflict());
    }

    @Test
    void acceptThenEndLogsDurationAndPushesStateToBoth() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        Socket sa = connect(a), sb = connect(b);
        long id = start(a, b);
        long conv = conversationOf(id);
        post(b, "/api/calls/" + id + "/accept", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("ACTIVE"));
        for (Socket s : List.of(sa, sb)) {
            Map<String, Object> st = payload(s.next("call.state"));
            assertEquals("ACTIVE", st.get("state"));
            assertEquals(a, ((Number) st.get("callerId")).longValue());
            assertEquals(b, ((Number) st.get("calleeId")).longValue());
            assertNotNull(st.get("answeredAt"));
        }
        assertEquals(id, json(mvc.perform(get("/api/calls/active").header("Authorization", bearer(a)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("ACTIVE"))
                .andExpect(jsonPath("$.otherUser.id").value(b))).get("callId").asLong());
        mvc.perform(get("/api/calls/active").header("Authorization", bearer(b))).andExpect(status().isOk())
                .andExpect(jsonPath("$.otherUser.id").value(a));

        clock.now = clock.now.plus(Duration.ofSeconds(65));
        post(a, "/api/calls/" + id + "/end", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("ENDED")).andExpect(jsonPath("$.endReason").value("completed"));
        assertEquals("ENDED", payload(sb.next("call.state")).get("state"));
        post(b, "/api/calls/" + id + "/end", null).andExpect(status().isOk());
        mvc.perform(get("/api/calls/active").header("Authorization", bearer(a))).andExpect(status().isNoContent());

        JsonNode forCaller = messages(a, conv).get(0);
        JsonNode forCallee = messages(b, conv).get(0);
        assertEquals("completed", forCaller.get("call").get("endReason").asText());
        assertEquals(65000, forCaller.get("call").get("durationMs").asLong());
        assertTrue(forCaller.get("call").get("outgoing").asBoolean());
        assertFalse(forCallee.get("call").get("outgoing").asBoolean());
        assertFalse(forCaller.get("canEdit").asBoolean());
        assertEquals(1, messages(a, conv).size(), "second end must not log again");
        assertEquals("Voice call", convoOf(b, conv).get("lastMessage").get("body").asText());
        assertEquals(0, convoOf(b, conv).get("unreadCount").asInt());
        JsonNode plain = json(post(a, "/api/conversations/" + conv + "/messages", "{\"body\":\"hi\"}")
                .andExpect(status().isCreated()));
        assertTrue(plain.get("call").isNull());
    }

    @Test
    void ringingForThirtySecondsEndsAsNoAnswerAndIsMissedForCallee() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long id = start(a, b);
        long conv = conversationOf(id);
        clock.now = clock.now.plusSeconds(29);
        mvc.perform(get("/api/calls/active").header("Authorization", bearer(b))).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("RINGING"));
        clock.now = clock.now.plusSeconds(2);
        mvc.perform(get("/api/calls/active").header("Authorization", bearer(b))).andExpect(status().isNoContent());
        Call c = calls.findById(id).orElseThrow();
        assertEquals("no_answer", c.getEndReason());
        post(b, "/api/calls/" + id + "/accept", null).andExpect(status().isConflict());
        assertEquals(1, convoOf(b, conv).get("unreadCount").asInt());
        assertEquals("Missed voice call", convoOf(b, conv).get("lastMessage").get("body").asText());
        assertEquals("Voice call", convoOf(a, conv).get("lastMessage").get("body").asText());
        assertEquals(0, convoOf(a, conv).get("unreadCount").asInt());
    }

    @Test
    void scheduledSweepEndsStaleRingingCall() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long id = start(a, b);
        clock.now = clock.now.plusSeconds(31);
        callService.sweep();
        assertEquals("no_answer", calls.findById(id).orElseThrow().getEndReason());
    }

    @Test
    void declineAndCancelEndTheCall() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long d = start(a, b);
        long conv = conversationOf(d);
        post(b, "/api/calls/" + d + "/decline", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.endReason").value("declined"));
        assertEquals("Voice call", convoOf(b, conv).get("lastMessage").get("body").asText());
        assertEquals(0, convoOf(b, conv).get("unreadCount").asInt());
        long c = start(a, b);
        post(a, "/api/calls/" + c + "/cancel", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.endReason").value("cancelled"));
        assertEquals("Missed voice call", convoOf(b, conv).get("lastMessage").get("body").asText());
        assertEquals(1, convoOf(b, conv).get("unreadCount").asInt());
        long f = start(b, a);
        post(a, "/api/calls/" + f + "/failed", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.endReason").value("failed"));
    }

    @Test
    void signalIsRelayedOnlyToTheOtherPartyOfMyCall() throws Exception {
        long a = user(), b = user(), x = user();
        mutual(a, b);
        long id = start(a, b);
        Socket sa = connect(a), sb = connect(b), sx = connect(x);
        sa.session.send("/app/call.signal", Map.of("callId", id, "kind", "offer", "data", Map.of("sdp", "v=0")));
        Map<String, Object> got = sb.next("call.signal");
        Map<String, Object> p = payload(got);
        assertEquals("offer", p.get("kind"));
        assertEquals(id, ((Number) p.get("callId")).longValue());
        assertEquals(a, ((Number) p.get("from")).longValue());
        assertEquals("v=0", ((Map<?, ?>) p.get("data")).get("sdp"));

        sx.session.send("/app/call.signal", Map.of("callId", id, "kind", "ice", "data", Map.of("c", "x")));
        sb.session.send("/app/call.signal", Map.of("callId", id, "kind", "answer", "data", Map.of("sdp", "ans")));
        assertEquals("answer", payload(sa.next("call.signal")).get("kind"));
        assertTrue(sx.none("call.signal"), "stranger gets nothing");
        assertTrue(sb.none("call.signal"), "sender and other side get no echo or stranger signal");
        assertTrue(sa.none("call.signal"));
    }

    @Test
    void oversizedAndEndedCallSignalsAreDropped() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long id = start(a, b);
        Socket sa = connect(a), sb = connect(b);
        sa.session.send("/app/call.signal", Map.of("callId", id, "kind", "ice", "data", Map.of("blob", "x".repeat(20 * 1024))));
        assertTrue(sb.none("call.signal"));
        sa.session.send("/app/call.signal", Map.of("callId", id, "kind", "ice", "data", Map.of("blob", "x".repeat(8 * 1024))));
        assertEquals("ice", payload(sb.next("call.signal")).get("kind"));
        post(a, "/api/calls/" + id + "/cancel", null).andExpect(status().isOk());
        sa.session.send("/app/call.signal", Map.of("callId", id, "kind", "ice", "data", Map.of("c", "late")));
        assertTrue(sb.none("call.signal"));
    }

    @Test
    void unfollowOrBlockWhileRingingCancelsTheCall() throws Exception {
        long a = user(), b = user(), c = user();
        mutual(a, b);
        mutual(a, c);
        long first = start(a, b);
        mvc.perform(delete("/api/users/" + a + "/follow").header("Authorization", bearer(b))).andExpect(status().isOk());
        assertEquals("cancelled", calls.findById(first).orElseThrow().getEndReason());
        long second = start(a, c);
        moderation.block(c, a);
        assertEquals("cancelled", calls.findById(second).orElseThrow().getEndReason());
        mvc.perform(get("/api/calls/active").header("Authorization", bearer(a))).andExpect(status().isNoContent());
    }

    @Test
    void activeCallEndsWhenBothSidesHaveNoSocketFor30Seconds() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long id = start(a, b);
        post(b, "/api/calls/" + id + "/accept", null).andExpect(status().isOk());
        callService.sweep();
        clock.now = clock.now.plusSeconds(29);
        callService.sweep();
        assertEquals(Call.State.ACTIVE, calls.findById(id).orElseThrow().getState());
        clock.now = clock.now.plusSeconds(2);
        callService.sweep();
        assertEquals("completed", calls.findById(id).orElseThrow().getEndReason());
    }

    @Test
    void activeCallSurvivesWhileOneSideHasASocket() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long id = start(a, b);
        post(b, "/api/calls/" + id + "/accept", null).andExpect(status().isOk());
        connect(a);
        callService.sweep();
        clock.now = clock.now.plusSeconds(120);
        callService.sweep();
        assertEquals(Call.State.ACTIVE, calls.findById(id).orElseThrow().getState());
    }

    @Test
    void callMessagesCannotBeEditedRepliedReactedOrDeletedForEveryone() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long id = start(a, b);
        long conv = conversationOf(id);
        post(a, "/api/calls/" + id + "/cancel", null).andExpect(status().isOk());
        long mid = messages(a, conv).get(0).get("id").asLong();
        mvc.perform(patch("/api/messages/" + mid).header("Authorization", bearer(a))
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"x\"}")).andExpect(status().isBadRequest());
        post(b, "/api/conversations/" + conv + "/messages", "{\"body\":\"re\",\"replyToId\":" + mid + "}")
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/messages/" + mid + "/reaction").header("Authorization", bearer(b))
                .contentType(MediaType.APPLICATION_JSON).content("{\"kind\":\"heart\"}")).andExpect(status().isForbidden());
        mvc.perform(delete("/api/messages/" + mid + "?for=everyone").header("Authorization", bearer(a)))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/messages/" + mid + "?for=me").header("Authorization", bearer(a)))
                .andExpect(status().isNoContent());
        assertEquals(0, messages(a, conv).size());
        assertEquals(1, messages(b, conv).size());
    }

    @Test
    void callMessagesDoNotCountForStrangerLimit() throws Exception {
        long a = user(), b = user();
        mutual(a, b);
        long conv = conversationOf(start(a, b));
        for (int i = 0; i < 6; i++) {
            long id = calls.findLiveFor(a).get(0).getId();
            post(a, "/api/calls/" + id + "/cancel", null).andExpect(status().isOk());
            if (i < 5) start(a, b);
        }
        assertEquals(6, messages(a, conv).size());
        follows.deleteAll(follows.findAll().stream()
                .filter(f -> f.getFollowerId().equals(b) && f.getFollowedId().equals(a)).toList());
        assertEquals(5, json(mvc.perform(get("/api/conversations/" + conv).header("Authorization", bearer(a))))
                .get("sendLimit").get("remaining").asInt());
    }
}
