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
import org.springframework.boot.test.web.server.LocalServerPort;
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
class RoomVoiceIntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @LocalServerPort int port;
    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired FollowRepository follows;

    final List<WebSocketStompClient> clients = new ArrayList<>();

    @AfterEach
    void stop() {
        clients.forEach(WebSocketStompClient::stop);
    }

    private long user() {
        String n = "vr" + SEQ.incrementAndGet() + "x" + (System.nanoTime() % 100000);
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

    private long voiceRoom(long host, String policy) throws Exception {
        Res r = post("/api/rooms", host, "{\"topic\":\"Speak\",\"language\":\"en\",\"joinPolicy\":\"" + policy + "\",\"voice\":true}");
        assertEquals(201, r.status(), String.valueOf(r.body()));
        return r.body().get("id").asLong();
    }

    private long invitedRoom(long host, long... invited) throws Exception {
        long id = voiceRoom(host, "INVITE");
        for (long u : invited) assertEquals(204, post("/api/rooms/" + id + "/invite", host, "{\"userId\":" + u + "}").status());
        return id;
    }

    private long chatRoom(long host) throws Exception {
        Res r = post("/api/rooms", host, "{\"topic\":\"Chat\",\"language\":\"en\",\"joinPolicy\":\"EVERYONE\"}");
        assertEquals(201, r.status());
        return r.body().get("id").asLong();
    }

    private Res join(long room, long as) throws Exception { return post("/api/rooms/" + room + "/join", as, null); }

    private String roleOf(long room, long as) throws Exception {
        JsonNode r = get("/api/rooms/" + room, as).body();
        return r.get("myRole").isNull() ? null : r.get("myRole").asText();
    }

    private void seat(long room, long host, long user) throws Exception {
        assertEquals(204, post("/api/rooms/" + room + "/members/" + user + "/accept", host, null).status());
    }

    private Res say(long room, long as) throws Exception {
        return post("/api/rooms/" + room + "/messages", as, "{\"body\":\"hi\",\"clientId\":\"c" + System.nanoTime() + "\"}");
    }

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
            long end = System.currentTimeMillis() + 800;
            while (System.currentTimeMillis() < end) {
                Map<String, Object> e = events.poll(end - System.currentTimeMillis(), TimeUnit.MILLISECONDS);
                if (e != null && type.equals(e.get("type"))) return false;
            }
            return true;
        }

        void signal(long room, long to, String kind, Object data) {
            session.send("/app/room.signal", Map.of("roomId", room, "to", to, "kind", kind, "data", data));
        }
    }

    private Socket connect(long userId) throws Exception {
        jakarta.websocket.WebSocketContainer container = jakarta.websocket.ContainerProvider.getWebSocketContainer();
        container.setDefaultMaxTextMessageBufferSize(64 * 1024);
        WebSocketStompClient c = new WebSocketStompClient(new StandardWebSocketClient(container));
        MappingJackson2MessageConverter conv = new MappingJackson2MessageConverter();
        conv.setObjectMapper(json);
        c.setMessageConverter(conv);
        clients.add(c);
        Socket s = new Socket();
        StompHeaders h = new StompHeaders();
        h.add("Authorization", "Bearer " + jwt.generate(userId));
        s.session = c.connectAsync("ws://localhost:" + port + "/ws",
                new org.springframework.web.socket.WebSocketHttpHeaders(), h,
                new StompSessionHandlerAdapter() {}).get(5, TimeUnit.SECONDS);
        s.session.subscribe("/user/queue/rooms", new StompFrameHandler() {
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

    @Test
    void voiceRoomForEveryoneWaitsForTheHostAndNeverAutoAccepts() throws Exception {
        long host = user(), stranger = user();
        Res r = post("/api/rooms", host, "{\"topic\":\"Speak\",\"language\":\"en\",\"joinPolicy\":\"EVERYONE\",\"voice\":true}");
        assertEquals(201, r.status());
        long id = r.body().get("id").asLong();
        assertTrue(get("/api/rooms/" + id, host).body().get("voice").asBoolean());
        // a stranger may join, but only waits: no seat, so no voice link to anyone
        assertEquals("WATCHER", join(id, stranger).body().get("myRole").asText());
        // auto-accept cannot be switched on for a voice room open to everyone
        Res auto = post("/api/rooms/" + id + "/auto-accept", host, "{\"enabled\":true}");
        assertEquals(400, auto.status());
        assertEquals("AUTO_ACCEPT_NEEDS_PRIVATE_ROOM", auto.body().get("code").asText());
        assertEquals("WATCHER", roleOf(id, stranger));
        seat(id, host, stranger);
        assertEquals("MEMBER", roleOf(id, stranger));
        // a voice room with no policy also defaults to everyone
        assertEquals(201, post("/api/rooms", user(), "{\"topic\":\"Speak\",\"language\":\"en\",\"voice\":true}").status());
        // switching a private voice room with auto-accept on to everyone turns auto-accept off
        long host2 = user();
        long priv = voiceRoom(host2, "FOLLOWING");
        assertEquals(204, post("/api/rooms/" + priv + "/auto-accept", host2, "{\"enabled\":true}").status());
        assertTrue(get("/api/rooms/" + priv, host2).body().get("autoAccept").asBoolean());
        assertEquals(200, call(HttpMethod.PUT, "/api/rooms/" + priv, host2, "{\"joinPolicy\":\"EVERYONE\"}").status());
        assertFalse(get("/api/rooms/" + priv, host2).body().get("autoAccept").asBoolean());
        assertFalse(get("/api/rooms/" + chatRoom(user()), host).body().get("voice").asBoolean());
    }

    @Test
    void joiningWaitsByDefaultAndAcceptSeats() throws Exception {
        long host = user(), a = user(), b = user();
        long id = invitedRoom(host, a, b);
        Socket sh = connect(host);
        Res j = join(id, a);
        assertEquals(200, j.status());
        assertEquals("WATCHER", j.body().get("myRole").asText());
        assertEquals(1, j.body().get("iceServers").size());
        assertEquals("WATCHER", roleOf(id, a));
        Map<String, Object> hand = payload(sh.next("room.hand_raised"));
        assertEquals(a, ((Number) hand.get("userId")).longValue());
        join(id, b);
        JsonNode d = get("/api/rooms/" + id, host).body();
        assertEquals(2, d.get("waiting").size());
        assertEquals(a, d.get("waiting").get(0).get("user").get("userId").asLong());
        assertEquals(b, d.get("waiting").get(1).get("user").get("userId").asLong());
        assertEquals(1, d.get("seated").size());
        seat(id, host, a);
        assertEquals("MEMBER", roleOf(id, a));
        assertEquals(2, get("/api/rooms/" + id, host).body().get("seated").size());
        assertEquals(1, get("/api/rooms/" + id, host).body().get("waiting").size());
    }

    @Test
    void autoAcceptSeatsAtOnceAndAllTenCanSit() throws Exception {
        long host = user();
        long id = voiceRoom(host, "FOLLOWING");
        assertEquals(204, post("/api/rooms/" + id + "/auto-accept", host, "{\"enabled\":true}").status());
        for (int i = 0; i < 9; i++) {
            long u = user();
            follows.save(new Follow(host, u));
            assertEquals("MEMBER", join(id, u).body().get("myRole").asText());
        }
        long eleventh = user();
        follows.save(new Follow(host, eleventh));
        assertEquals("WATCHER", join(id, eleventh).body().get("myRole").asText());
        assertEquals(10, get("/api/rooms/" + id, host).body().get("seatCount").asInt());
    }

    @Test
    void declinedWaiterIsOutAndEveryoneHearsMemberLeft() throws Exception {
        long host = user(), a = user();
        long id = invitedRoom(host, a);
        join(id, a);
        Socket sh = connect(host);
        Socket sa = connect(a);
        assertEquals(204, post("/api/rooms/" + id + "/members/" + a + "/decline", host, null).status());
        assertEquals(a, ((Number) payload(sh.next("room.member_left")).get("userId")).longValue());
        assertTrue(Boolean.TRUE.equals(payload(sa.next("room.removed")).get("declined")));
        assertNull(roleOf(id, a));
    }

    @Test
    void leaveAndRemoveFireMemberLeft() throws Exception {
        long host = user(), a = user(), b = user();
        long id = invitedRoom(host, a, b);
        join(id, a);
        join(id, b);
        seat(id, host, a);
        seat(id, host, b);
        Socket sh = connect(host);
        assertEquals(204, post("/api/rooms/" + id + "/leave", a, null).status());
        assertEquals(a, ((Number) payload(sh.next("room.member_left")).get("userId")).longValue());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + b + "/remove", host, null).status());
        assertEquals(b, ((Number) payload(sh.next("room.member_left")).get("userId")).longValue());
    }

    @Test
    void signalIsRelayedOnlyToTargetAndOnlyBetweenSeatedPeople() throws Exception {
        long host = user(), a = user(), b = user(), w = user();
        long id = invitedRoom(host, a, b, w);
        join(id, a);
        join(id, b);
        join(id, w);
        seat(id, host, a);
        seat(id, host, b);
        Socket sh = connect(host), sa = connect(a), sb = connect(b), sw = connect(w);
        sa.signal(id, b, "offer", Map.of("sdp", "v=0"));
        Map<String, Object> got = sb.next("room.signal");
        assertEquals(id, ((Number) got.get("roomId")).longValue());
        assertEquals(a, ((Number) payload(got).get("from")).longValue());
        assertEquals("offer", payload(got).get("kind"));
        assertEquals("v=0", ((Map<?, ?>) payload(got).get("data")).get("sdp"));
        assertTrue(sh.none("room.signal"));
        assertTrue(sa.none("room.signal"));
        assertTrue(sw.none("room.signal"));

        sw.signal(id, b, "offer", Map.of("sdp", "x"));
        assertTrue(sb.none("room.signal"), "watcher cannot send");
        sa.signal(id, w, "offer", Map.of("sdp", "x"));
        assertTrue(sw.none("room.signal"), "watcher cannot receive");
        sa.signal(id, b, "bogus", Map.of("sdp", "x"));
        assertTrue(sb.none("room.signal"));
    }

    @Test
    void signalToSomeoneInAnotherRoomOrTooBigIsDropped() throws Exception {
        long host = user(), a = user(), otherHost = user(), c = user();
        long id = invitedRoom(host, a);
        join(id, a);
        seat(id, host, a);
        long other = invitedRoom(otherHost, c);
        join(other, c);
        seat(other, otherHost, c);
        Socket sa = connect(a), sc = connect(c), sh = connect(host);
        sa.signal(id, c, "offer", Map.of("sdp", "x"));
        assertTrue(sc.none("room.signal"));
        sa.signal(other, c, "offer", Map.of("sdp", "x"));
        assertTrue(sc.none("room.signal"), "sender is not in that room");
        sa.signal(id, host, "ice", Map.of("blob", "x".repeat(20 * 1024)));
        assertTrue(sh.none("room.signal"));
        sa.signal(id, host, "ice", Map.of("blob", "x".repeat(8 * 1024)));
        assertEquals("ice", payload(sh.next("room.signal")).get("kind"));
    }

    @Test
    void chatOnlyRoomsDoNotRelaySignals() throws Exception {
        long host = user(), a = user();
        long id = chatRoom(host);
        join(id, a);
        Socket sh = connect(host), sa = connect(a);
        sa.signal(id, host, "offer", Map.of("sdp", "x"));
        assertTrue(sh.none("room.signal"));
    }

    @Test
    void removedUserCannotSendOrReceive() throws Exception {
        long host = user(), a = user(), b = user();
        long id = invitedRoom(host, a, b);
        join(id, a);
        join(id, b);
        seat(id, host, a);
        seat(id, host, b);
        assertEquals(204, post("/api/rooms/" + id + "/members/" + a + "/remove", host, null).status());
        Socket sa = connect(a), sb = connect(b);
        sa.signal(id, b, "offer", Map.of("sdp", "x"));
        assertTrue(sb.none("room.signal"));
        sb.signal(id, a, "offer", Map.of("sdp", "x"));
        assertTrue(sa.none("room.signal"));
    }

    @Test
    void hostMuteLockUnmuteAndCohostLimits() throws Exception {
        long host = user(), co = user(), co2 = user(), m = user();
        long id = invitedRoom(host, co, co2, m);
        for (long u : new long[]{co, co2, m}) { join(id, u); seat(id, host, u); }
        assertEquals(204, post("/api/rooms/" + id + "/members/" + co + "/cohost", host, null).status());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + co2 + "/cohost", host, null).status());
        Socket sh = connect(host), sm = connect(m), sout = connect(user());

        assertEquals(204, post("/api/rooms/" + id + "/members/" + m + "/mute", host, "{\"lock\":true}").status());
        Map<String, Object> mic = payload(sm.next("room.mic"));
        assertEquals(m, ((Number) mic.get("userId")).longValue());
        assertEquals(true, mic.get("muted"));
        assertEquals(true, mic.get("locked"));
        assertEquals(host, ((Number) mic.get("byUserId")).longValue());
        sh.next("room.mic");
        assertTrue(sout.none("room.mic"), "outsiders get no mic events");
        JsonNode view = get("/api/rooms/" + id, host).body();
        boolean found = false;
        for (JsonNode mv : view.get("members")) {
            if (mv.get("user").get("userId").asLong() == m) {
                found = true;
                assertTrue(mv.get("muted").asBoolean());
                assertTrue(mv.get("muteLocked").asBoolean());
            }
        }
        assertTrue(found);

        Res self = post("/api/rooms/" + id + "/me/unmute", m, null);
        assertEquals(403, self.status());
        assertEquals("MUTE_LOCKED", self.body().get("code").asText());

        assertEquals(204, post("/api/rooms/" + id + "/members/" + m + "/unmute", co, null).status());
        assertEquals(false, payload(sm.next("room.mic")).get("muted"));
        assertEquals(204, post("/api/rooms/" + id + "/members/" + m + "/mute", co, "{\"lock\":false}").status());
        assertEquals(204, post("/api/rooms/" + id + "/me/unmute", m, null).status());
        assertEquals(204, post("/api/rooms/" + id + "/me/mute", m, null).status());

        assertEquals(403, post("/api/rooms/" + id + "/members/" + host + "/mute", co, "{\"lock\":false}").status());
        assertEquals(403, post("/api/rooms/" + id + "/members/" + co2 + "/mute", co, "{\"lock\":false}").status());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + co2 + "/mute", host, "{\"lock\":false}").status());
        assertEquals(403, post("/api/rooms/" + id + "/members/" + co + "/mute", m, "{\"lock\":false}").status());
    }

    @Test
    void watcherCannotMuteSelfAndPlainMemberCannotMuteOthers() throws Exception {
        long host = user(), a = user(), b = user();
        long id = invitedRoom(host, a, b);
        join(id, a);
        seat(id, host, a);
        join(id, b);
        assertEquals(409, post("/api/rooms/" + id + "/me/mute", b, null).status());
        assertEquals(403, post("/api/rooms/" + id + "/members/" + host + "/mute", a, null).status());
    }

    @Test
    void chatOnlyMuteBlocksTypingButVoiceMuteDoesNot() throws Exception {
        long host = user(), a = user();
        long chat = chatRoom(host);
        join(chat, a);
        assertEquals(201, say(chat, a).status());
        assertEquals(204, post("/api/rooms/" + chat + "/members/" + a + "/mute", host, "{\"lock\":false}").status());
        Res blocked = say(chat, a);
        assertEquals(403, blocked.status());
        assertEquals("MUTED", blocked.body().get("code").asText());
        assertEquals(204, post("/api/rooms/" + chat + "/me/unmute", a, null).status());
        assertEquals(201, say(chat, a).status());

        long host2 = user(), b = user();
        long voice = invitedRoom(host2, b);
        join(voice, b);
        seat(voice, host2, b);
        assertEquals(204, post("/api/rooms/" + voice + "/members/" + b + "/mute", host2, "{\"lock\":true}").status());
        assertEquals(201, say(voice, b).status());
    }

    @Test
    void laterJoinerIsTheOfferer() throws Exception {
        long host = user(), a = user();
        long id = invitedRoom(host, a);
        join(id, a);
        seat(id, host, a);
        JsonNode seated = get("/api/rooms/" + id, a).body().get("seated");
        assertEquals(2, seated.size());
        JsonNode first = seated.get(0), second = seated.get(1);
        assertEquals(host, first.get("userId").asLong());
        assertEquals(a, second.get("userId").asLong());
        assertTrue(java.time.Instant.parse(second.get("joinedAt").asText())
                .isAfter(java.time.Instant.parse(first.get("joinedAt").asText())));
    }
}
