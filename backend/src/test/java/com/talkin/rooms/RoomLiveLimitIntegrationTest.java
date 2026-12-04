package com.talkin.rooms;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.users.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
class RoomLiveLimitIntegrationTest {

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

    private static final AtomicInteger SEQ = new AtomicInteger();

    @LocalServerPort int port;
    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired FollowRepository follows;
    @Autowired BlockRepository blocks;
    @Autowired RoomService roomService;
    @Autowired RoomRepository rooms;
    @Autowired MutableClock clock;

    final List<WebSocketStompClient> clients = new ArrayList<>();

    @AfterEach
    void stop() {
        clients.forEach(WebSocketStompClient::stop);
    }

    private long user() {
        String n = "rl" + SEQ.incrementAndGet() + "x" + (System.nanoTime() % 100000);
        User u = new User(n, n + "@example.com");
        u.setDisplayName("Name " + n);
        return users.save(u).getId();
    }

    private record Res(int status, JsonNode body) {}

    private Res call(HttpMethod m, String path, long as, String body) throws Exception {
        MockHttpServletRequestBuilder b = request(m, path).header("Authorization", "Bearer " + jwt.generate(as));
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(body);
        MvcResult r = mvc.perform(b).andReturn();
        String s = r.getResponse().getContentAsString();
        return new Res(r.getResponse().getStatus(), s.isBlank() ? null : json.readTree(s));
    }

    private Res get(String path, long as) throws Exception { return call(HttpMethod.GET, path, as, null); }
    private Res post(String path, long as, String body) throws Exception { return call(HttpMethod.POST, path, as, body); }

    private long room(long host) throws Exception {
        Res r = post("/api/rooms", host, "{\"topic\":\"Talk\",\"language\":\"en\",\"joinPolicy\":\"EVERYONE\"}");
        assertEquals(201, r.status(), String.valueOf(r.body()));
        return r.body().get("id").asLong();
    }

    static class Socket {
        final BlockingQueue<Map<String, Object>> events = new LinkedBlockingQueue<>();

        Map<String, Object> next(String type) throws InterruptedException {
            long end = System.currentTimeMillis() + 3000;
            while (System.currentTimeMillis() < end) {
                Map<String, Object> e = events.poll(end - System.currentTimeMillis(), TimeUnit.MILLISECONDS);
                if (e != null && type.equals(e.get("type"))) return e;
            }
            return fail("no " + type + " event");
        }

        boolean none(String type) throws InterruptedException {
            long end = System.currentTimeMillis() + 800;
            while (System.currentTimeMillis() < end) {
                Map<String, Object> e = events.poll(end - System.currentTimeMillis(), TimeUnit.MILLISECONDS);
                if (e != null && type.equals(e.get("type"))) return false;
            }
            return true;
        }
    }

    private Socket connect(long userId) throws Exception {
        WebSocketStompClient c = new WebSocketStompClient(new StandardWebSocketClient());
        MappingJackson2MessageConverter conv = new MappingJackson2MessageConverter();
        conv.setObjectMapper(json);
        c.setMessageConverter(conv);
        clients.add(c);
        Socket s = new Socket();
        StompHeaders h = new StompHeaders();
        h.add("Authorization", "Bearer " + jwt.generate(userId));
        StompSession session = c.connectAsync("ws://localhost:" + port + "/ws",
                new org.springframework.web.socket.WebSocketHttpHeaders(), h,
                new StompSessionHandlerAdapter() {}).get(5, TimeUnit.SECONDS);
        session.subscribe("/user/queue/rooms", new StompFrameHandler() {
            @Override public Type getPayloadType(StompHeaders headers) { return Map.class; }
            @SuppressWarnings("unchecked")
            @Override public void handleFrame(StompHeaders headers, Object payload) {
                s.events.add((Map<String, Object>) payload);
            }
        });
        Thread.sleep(200);
        return s;
    }

    @Test
    void endsAtIsOneHourAfterCreation() throws Exception {
        long host = user();
        long id = room(host);
        Instant created = Instant.parse(get("/api/rooms/" + id, host).body().get("createdAt").asText());
        Instant ends = Instant.parse(get("/api/rooms/" + id, host).body().get("endsAt").asText());
        assertEquals(Duration.ofHours(1), Duration.between(created, ends));
        boolean inList = false;
        for (JsonNode n : get("/api/rooms?paged=true&page=0", host).body().get("items")) {
            if (n.get("id").asLong() == id) {
                inList = true;
                assertEquals(ends, Instant.parse(n.get("endsAt").asText()));
            }
        }
        assertTrue(inList);
    }

    @Test
    void schedulerEndsRoomWithTimeUpAndJoinIsRefused() throws Exception {
        long host = user(), guest = user(), late = user();
        long id = room(host);
        assertEquals(200, post("/api/rooms/" + id + "/join", guest, null).status());
        Socket sg = connect(guest);

        clock.now = clock.now.plus(Duration.ofMinutes(61));
        roomService.sweep();

        Map<String, Object> ended = sg.next("room.ended");
        @SuppressWarnings("unchecked") Map<String, Object> payload = (Map<String, Object>) ended.get("payload");
        assertEquals("time_up", payload.get("reason"));
        assertEquals(Room.State.ENDED, rooms.findById(id).orElseThrow().getState());
        Res j = post("/api/rooms/" + id + "/join", late, null);
        assertEquals(409, j.status());
        assertEquals("ROOM_ENDED", j.body().get("code").asText());
    }

    @Test
    void readEndsRoomPastEndsAtWithoutScheduler() throws Exception {
        long host = user(), other = user();
        long id = room(host);
        clock.now = clock.now.plus(Duration.ofMinutes(61));

        JsonNode list = get("/api/rooms?paged=true&page=0", other).body().get("items");
        for (JsonNode n : list) assertNotEquals(id, n.get("id").asLong());
        assertEquals("ENDED", get("/api/rooms/" + id, host).body().get("state").asText());
        assertEquals(409, post("/api/rooms/" + id + "/join", other, null).status());
    }

    @Test
    void readOfRoomDetailEndsItToo() throws Exception {
        long host = user();
        long id = room(host);
        clock.now = clock.now.plus(Duration.ofMinutes(60));
        assertEquals("ENDED", get("/api/rooms/" + id, host).body().get("state").asText());
        assertEquals(Room.State.ENDED, rooms.findById(id).orElseThrow().getState());
    }

    @Test
    void expiringIsPushedOnceFiveMinutesBeforeTheEnd() throws Exception {
        long host = user(), guest = user();
        long id = room(host);
        post("/api/rooms/" + id + "/join", guest, null);
        Socket sg = connect(guest);
        Instant ends = Instant.parse(get("/api/rooms/" + id, host).body().get("endsAt").asText());

        clock.now = ends.minus(Duration.ofMinutes(6));
        roomService.sweep();
        assertTrue(sg.none("room.expiring"));

        clock.now = ends.minus(Duration.ofMinutes(5));
        roomService.sweep();
        Map<String, Object> e = sg.next("room.expiring");
        @SuppressWarnings("unchecked") Map<String, Object> p = (Map<String, Object>) e.get("payload");
        assertEquals(id, ((Number) p.get("roomId")).longValue());
        assertEquals(ends, Instant.parse(String.valueOf(p.get("endsAt"))));

        clock.now = ends.minus(Duration.ofMinutes(3));
        roomService.sweep();
        assertTrue(sg.none("room.expiring"));
        assertTrue(sg.none("room.ended"));
    }

    // ---- profile

    @Test
    void followsMeAndMutualForAllFourCombinations() throws Exception {
        long me = user(), a = user(), b = user(), c = user(), d = user();
        follows.save(new Follow(me, b));
        follows.save(new Follow(c, me));
        follows.save(new Follow(me, d));
        follows.save(new Follow(d, me));

        assertProfile(me, a, false, false);
        assertProfile(me, b, false, false);
        assertProfile(me, c, true, false);
        assertProfile(me, d, true, true);
        assertTrue(get("/api/users/" + b, me).body().get("isFollowing").asBoolean());
    }

    private void assertProfile(long me, long other, boolean followsMe, boolean mutual) throws Exception {
        JsonNode p = get("/api/users/" + other, me).body();
        assertEquals(followsMe, p.get("followsMe").asBoolean());
        assertEquals(mutual, p.get("mutual").asBoolean());
    }

    @Test
    void momentCountHidesBlockedAndReportedAndShowsOnMe() throws Exception {
        long author = user(), viewer = user(), blocker = user(), reporter = user();
        for (int i = 0; i < 3; i++) {
            assertEquals(201, post("/api/moments", author, "{\"text\":\"m" + i + "\"}").status());
        }
        long first = get("/api/users/" + author + "/moments", viewer).body().get("items").get(0).get("id").asLong();

        assertEquals(3, get("/api/users/" + author, viewer).body().get("momentCount").asLong());
        assertEquals(3, get("/api/users/me", author).body().get("momentCount").asLong());

        assertEquals(204, post("/api/moments/" + first + "/report", reporter, "{\"reason\":\"spam\"}").status());
        assertEquals(2, get("/api/users/" + author, reporter).body().get("momentCount").asLong());
        assertEquals(3, get("/api/users/" + author, viewer).body().get("momentCount").asLong());

        blocks.save(new Block(blocker, author));
        assertEquals(0, get("/api/users/" + author, blocker).body().get("momentCount").asLong());
    }

    @Test
    void meKeepsFollowerAndFollowingCounts() throws Exception {
        long me = user(), a = user(), b = user();
        follows.save(new Follow(a, me));
        follows.save(new Follow(b, me));
        follows.save(new Follow(me, a));
        JsonNode p = get("/api/users/me", me).body();
        assertEquals(2, p.get("followersCount").asLong());
        assertEquals(1, p.get("followingCount").asLong());
    }
}
