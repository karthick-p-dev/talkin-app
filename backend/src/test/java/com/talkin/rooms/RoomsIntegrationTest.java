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
class RoomsIntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @LocalServerPort int port;
    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired FollowRepository follows;
    @Autowired RoomService roomService;
    @Autowired RoomRepository rooms;
    @Autowired RoomMemberRepository roomMembers;
    @Autowired RoomMessageRepository roomMessages;
    @Autowired RoomReportRepository roomReports;

    final List<WebSocketStompClient> clients = new ArrayList<>();

    @AfterEach
    void stop() {
        clients.forEach(WebSocketStompClient::stop);
    }

    private long user() {
        String n = "rm" + SEQ.incrementAndGet() + "x" + (System.nanoTime() % 100000);
        User u = new User(n, n + "@example.com");
        u.setDisplayName("Name " + n);
        return users.save(u).getId();
    }

    private long user(String nativeLang) {
        long id = user();
        User u = users.findById(id).orElseThrow();
        u.setNativeLang(nativeLang);
        users.save(u);
        return id;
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
        return room(host, "en", "EVERYONE");
    }

    private long room(long host, String lang, String policy) throws Exception {
        Res r = post("/api/rooms", host, "{\"topic\":\"Talk about food\",\"language\":\"" + lang
                + "\",\"joinPolicy\":\"" + policy + "\"}");
        assertEquals(201, r.status(), String.valueOf(r.body()));
        return r.body().get("id").asLong();
    }

    private Res join(long room, long as) throws Exception { return post("/api/rooms/" + room + "/join", as, null); }

    private String roleOf(long room, long as) throws Exception {
        JsonNode r = get("/api/rooms/" + room, as).body();
        return r.get("myRole").isNull() ? null : r.get("myRole").asText();
    }

    private Res say(long room, long as, String body) throws Exception {
        return post("/api/rooms/" + room + "/messages", as, "{\"body\":\"" + body + "\",\"clientId\":\"c" + System.nanoTime() + "\"}");
    }

    private void fillSeats(long room, int count) throws Exception {
        for (int i = 0; i < count; i++) assertEquals(200, join(room, user()).status());
    }

    @Test
    void createValidatesAndLimitsHosting() throws Exception {
        long host = user();
        assertEquals(400, post("/api/rooms", host, "{\"topic\":\"\",\"language\":\"en\",\"joinPolicy\":\"EVERYONE\"}").status());
        assertEquals(400, post("/api/rooms", host, "{\"topic\":\"" + "x".repeat(61) + "\",\"language\":\"en\"}").status());
        long id = room(host);
        Res d = get("/api/rooms/" + id, host);
        assertEquals("HOST", d.body().get("myRole").asText());
        assertEquals(1, d.body().get("seatCount").asInt());
        assertEquals(0, d.body().get("watcherCount").asInt());
        Res again = post("/api/rooms", host, "{\"topic\":\"Another\",\"language\":\"en\",\"joinPolicy\":\"EVERYONE\"}");
        assertEquals(409, again.status());
        assertEquals("ALREADY_HOSTING", again.body().get("code").asText());
    }

    @Test
    void fiveRoomsPerDay() throws Exception {
        long host = user();
        for (int i = 0; i < 5; i++) {
            long id = room(host);
            assertEquals(204, post("/api/rooms/" + id + "/end", host, null).status());
        }
        assertEquals(429, post("/api/rooms", host, "{\"topic\":\"Sixth\",\"language\":\"en\",\"joinPolicy\":\"EVERYONE\"}").status());
    }

    @Test
    void tenSeatsThenWatchersThenFull() throws Exception {
        long host = user();
        long id = room(host);
        fillSeats(id, 9);
        long w1 = user();
        Res w = join(id, w1);
        assertEquals("WATCHER", w.body().get("myRole").asText());
        assertEquals("WATCHER", join(id, w1).body().get("myRole").asText());
        for (int i = 0; i < 9; i++) assertEquals("WATCHER", join(id, user()).body().get("myRole").asText());
        Res full = join(id, user());
        assertEquals(409, full.status());
        assertEquals("ROOM_FULL", full.body().get("code").asText());
        JsonNode d = get("/api/rooms/" + id, host).body();
        assertEquals(10, d.get("seatCount").asInt());
        assertEquals(10, d.get("watcherCount").asInt());
    }

    @Test
    void followingAndInvitePolicies() throws Exception {
        long host = user(), fan = user(), guest = user();
        long following = room(host, "en", "FOLLOWING");
        Res no = join(following, fan);
        assertEquals(403, no.status());
        assertEquals("NOT_ALLOWED", no.body().get("code").asText());
        follows.save(new Follow(host, fan));
        assertEquals(200, join(following, fan).status());
        assertEquals(204, post("/api/rooms/" + following + "/end", host, null).status());

        long invite = room(host, "en", "INVITE");
        assertEquals(403, join(invite, guest).status());
        assertEquals(403, post("/api/rooms/" + invite + "/invite", guest, "{\"userId\":" + guest + "}").status());
        assertEquals(204, post("/api/rooms/" + invite + "/invite", host, "{\"userId\":" + guest + "}").status());
        assertEquals(200, join(invite, guest).status());
    }

    @Test
    void blockedPairCannotJoin() throws Exception {
        long host = user(), member = user(), blocker = user();
        long id = room(host);
        assertEquals(200, join(id, member).status());
        blocks.save(new Block(blocker, member));
        Res r = join(id, blocker);
        assertEquals(403, r.status());
        assertEquals("BLOCKED_PAIR", r.body().get("code").asText());
    }

    @Test
    void removeBansAndCohostRules() throws Exception {
        long host = user(), co1 = user(), co2 = user(), plain = user();
        long id = room(host);
        for (long u : new long[]{co1, co2, plain}) join(id, u);
        assertEquals(403, post("/api/rooms/" + id + "/members/" + co1 + "/cohost", co2, null).status());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + co1 + "/cohost", host, null).status());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + co2 + "/cohost", host, null).status());
        assertEquals(403, post("/api/rooms/" + id + "/members/" + host + "/remove", co1, null).status());
        assertEquals(403, post("/api/rooms/" + id + "/members/" + co2 + "/remove", co1, null).status());
        assertEquals(403, post("/api/rooms/" + id + "/members/" + co1 + "/remove", plain, null).status());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + plain + "/remove", co1, null).status());
        Res again = join(id, plain);
        assertEquals(403, again.status());
        assertEquals("REMOVED", again.body().get("code").asText());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + co2 + "/uncohost", host, null).status());
        assertEquals("MEMBER", roleOf(id, co2));
    }

    @Test
    void raiseHandAcceptAndNoFreeSeat() throws Exception {
        long host = user();
        long id = room(host);
        fillSeats(id, 9);
        long w = user();
        assertEquals("WATCHER", join(id, w).body().get("myRole").asText());
        assertEquals(409, post("/api/rooms/" + id + "/members/" + w + "/accept", host, null).status());
        assertEquals(204, post("/api/rooms/" + id + "/raise-hand", w, null).status());
        Res full = post("/api/rooms/" + id + "/members/" + w + "/accept", host, null);
        assertEquals(409, full.status());
        assertEquals("NO_FREE_SEAT", full.body().get("code").asText());
        assertEquals(403, post("/api/rooms/" + id + "/members/" + w + "/accept", w, null).status());

        long leaver = roomMembers.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(id).get(1).getUserId();
        assertEquals(204, post("/api/rooms/" + id + "/leave", leaver, null).status());
        assertEquals(204, post("/api/rooms/" + id + "/members/" + w + "/accept", host, null).status());
        assertEquals("MEMBER", roleOf(id, w));
        assertEquals(409, post("/api/rooms/" + id + "/raise-hand", w, null).status());
    }

    @Test
    void declineClearsHand() throws Exception {
        long host = user();
        long id = room(host);
        fillSeats(id, 9);
        long w = user();
        join(id, w);
        post("/api/rooms/" + id + "/raise-hand", w, null);
        assertEquals(204, post("/api/rooms/" + id + "/members/" + w + "/decline", host, null).status());
        assertEquals("WATCHER", roleOf(id, w));
        assertTrue(roomMembers.handsUp(id).isEmpty());
    }

    @Test
    void autoAcceptTakesFirstRaisedHandWhenSeatFrees() throws Exception {
        long host = user();
        long id = room(host);
        fillSeats(id, 9);
        long w1 = user(), w2 = user();
        join(id, w1);
        join(id, w2);
        assertEquals(204, post("/api/rooms/" + id + "/auto-accept", host, "{\"enabled\":true}").status());
        post("/api/rooms/" + id + "/raise-hand", w2, null);
        Thread.sleep(5);
        post("/api/rooms/" + id + "/raise-hand", w1, null);
        long leaver = roomMembers.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(id).get(1).getUserId();
        assertEquals(204, post("/api/rooms/" + id + "/leave", leaver, null).status());
        assertEquals("MEMBER", roleOf(id, w2));
        assertEquals("WATCHER", roleOf(id, w1));
    }

    @Test
    void hostLeavingPassesHostAndLastLeavingEnds() throws Exception {
        long host = user(), a = user(), b = user(), watcherUser = user();
        long id = room(host);
        join(id, a);
        join(id, b);
        post("/api/rooms/" + id + "/members/" + b + "/cohost", host, null);
        assertEquals(204, post("/api/rooms/" + id + "/leave", host, null).status());
        assertEquals("HOST", roleOf(id, b));
        assertEquals("MEMBER", roleOf(id, a));
        assertEquals(b, rooms.findById(id).orElseThrow().getHostId());
        assertEquals(204, post("/api/rooms/" + id + "/leave", b, null).status());
        assertEquals("HOST", roleOf(id, a));
        assertEquals(204, post("/api/rooms/" + id + "/leave", a, null).status());
        assertEquals(Room.State.ENDED, rooms.findById(id).orElseThrow().getState());
        assertEquals(200, get("/api/rooms/" + id, watcherUser).status());
        assertEquals(409, join(id, watcherUser).status());
        long host2 = b;
        assertEquals(201, post("/api/rooms", host2, "{\"topic\":\"New\",\"language\":\"en\",\"joinPolicy\":\"EVERYONE\"}").status());
    }

    @Test
    void watchersCannotWriteSeatedCanAndBlockedAreFiltered() throws Exception {
        long host = user();
        long id = room(host);
        fillSeats(id, 9);
        long w = user();
        join(id, w);
        Res denied = say(id, w, "hi");
        assertEquals(403, denied.status());
        assertEquals("WATCHER_READ_ONLY", denied.body().get("code").asText());
        assertEquals(403, say(id, user(), "hi").status());
        assertEquals(201, say(id, host, "hello").status());
        Res dup1 = post("/api/rooms/" + id + "/messages", host, "{\"body\":\"same\",\"clientId\":\"k1\"}");
        Res dup2 = post("/api/rooms/" + id + "/messages", host, "{\"body\":\"same\",\"clientId\":\"k1\"}");
        assertEquals(dup1.body().get("id").asLong(), dup2.body().get("id").asLong());
        assertEquals(400, say(id, host, "x".repeat(501)).status());

        long other = roomMembers.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(id).get(1).getUserId();
        say(id, other, "from other");
        assertEquals(3, get("/api/rooms/" + id + "/messages", w).body().get("items").size());
        blocks.save(new Block(w, other));
        JsonNode items = get("/api/rooms/" + id + "/messages", w).body().get("items");
        assertEquals(2, items.size());
        for (JsonNode m : items) assertNotEquals(other, m.get("senderId").asLong());
        JsonNode members = get("/api/rooms/" + id, w).body().get("members");
        for (JsonNode m : members) assertNotEquals(other, m.get("user").get("userId").asLong());
    }

    @Test
    void historyPages() throws Exception {
        long host = user();
        long id = room(host);
        for (int i = 0; i < 5; i++) say(id, host, "m" + i);
        JsonNode first = get("/api/rooms/" + id + "/messages?limit=2", host).body();
        assertEquals(2, first.get("items").size());
        assertEquals("m4", first.get("items").get(1).get("body").asText());
        long next = first.get("nextBefore").asLong();
        JsonNode second = get("/api/rooms/" + id + "/messages?limit=50&before=" + next, host).body();
        assertEquals(3, second.get("items").size());
        assertTrue(second.get("nextBefore").isNull());
    }

    @Test
    void listHidesBlockedAndPages() throws Exception {
        long me = user("pt");
        long hostA = user(), hostB = user(), hostC = user();
        long en = room(hostA, "en", "EVERYONE");
        long pt = room(hostB, "pt", "EVERYONE");
        long hidden = room(hostC, "en", "EVERYONE");
        blocks.save(new Block(hostC, me));
        JsonNode body = get("/api/rooms?paged=true&page=0", me).body();
        List<Long> ids = new ArrayList<>();
        for (JsonNode n : body.get("items")) ids.add(n.get("id").asLong());
        assertFalse(ids.contains(hidden));
        assertTrue(ids.indexOf(pt) < ids.indexOf(en), "my language first");
        JsonNode item = body.get("items").get(ids.indexOf(pt));
        assertEquals(1, item.get("seatCount").asInt());
        assertEquals(0, item.get("watcherCount").asInt());
        assertEquals(1, item.get("firstFaces").size());
        assertEquals(hostB, item.get("host").get("userId").asLong());

        long member = user();
        join(en, member);
        blocks.save(new Block(me, member));
        ids.clear();
        for (JsonNode n : get("/api/rooms?paged=true&page=0", me).body().get("items")) ids.add(n.get("id").asLong());
        assertFalse(ids.contains(en), "room with a blocked member is hidden");
        assertTrue(ids.contains(pt));
        assertTrue(get("/api/rooms?paged=true&page=999", me).body().get("items").isEmpty());
    }

    @Test
    void reportStoresLastFiftyMessagesAndThreeReportsHideRoom() throws Exception {
        long host = user();
        long id = room(host);
        for (int i = 0; i < 55; i++) say(id, host, "msg" + i);
        long r1 = user(), r2 = user(), r3 = user();
        for (long u : new long[]{r1, r2, r3}) join(id, u);
        assertEquals(400, post("/api/rooms/" + id + "/report", r1, "{\"reason\":\"nope\"}").status());
        assertEquals(204, post("/api/rooms/" + id + "/report", r1, "{\"reason\":\"spam\",\"memberId\":" + host + "}").status());
        assertEquals(409, post("/api/rooms/" + id + "/report", r1, "{\"reason\":\"spam\"}").status());
        RoomReport stored = roomReports.findByRoomId(id).get(0);
        JsonNode saved = json.readTree(stored.getMessagesJson());
        assertEquals(50, saved.size());
        assertEquals("msg54", saved.get(49).get("body").asText());
        assertEquals(host, stored.getMemberId());

        long viewer = user();
        assertTrue(listIds(viewer).contains(id));
        post("/api/rooms/" + id + "/report", r2, "{\"reason\":\"rude\"}");
        assertTrue(listIds(viewer).contains(id));
        post("/api/rooms/" + id + "/report", r3, "{\"reason\":\"hate\"}");
        assertFalse(listIds(viewer).contains(id));
    }

    private List<Long> listIds(long as) throws Exception {
        List<Long> ids = new ArrayList<>();
        for (JsonNode n : get("/api/rooms?paged=true&page=0", as).body().get("items")) ids.add(n.get("id").asLong());
        return ids;
    }

    @Test
    void purgeRemovesHostedRoomsSeatsAndMessages() throws Exception {
        long host = user(), guest = user();
        long hosted = room(host);
        join(hosted, guest);
        long other = room(user());
        join(other, guest);
        say(other, guest, "bye");
        roomService.purgeUser(guest);
        assertEquals(0, roomMembers.findByUserId(guest).size());
        assertEquals(0, roomMessages.findAll().stream().filter(m -> m.getSenderId().equals(guest)).count());
        roomService.purgeUser(host);
        assertTrue(rooms.findById(hosted).isEmpty());
    }

    // ---- live events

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
    void eventsReachOnlyPeopleInTheRoom() throws Exception {
        long host = user(), member = user(), watcher = user(), outsider = user();
        long id = room(host);
        Socket sh = connect(host), sm = connect(member), sw = connect(watcher), so = connect(outsider);

        join(id, member);
        Map<String, Object> joined = sh.next("room.member_joined");
        assertEquals(id, ((Number) joined.get("roomId")).longValue());

        assertEquals(201, say(id, host, "hello room").status());
        assertEquals("hello room", ((Map<?, ?>) ((Map<?, ?>) sm.next("room.message").get("payload")).get("message")).get("body"));
        sh.next("room.message");

        assertEquals(204, post("/api/rooms/" + id + "/members/" + member + "/cohost", host, null).status());
        sm.next("room.role_changed");

        fillSeats(id, 8);
        join(id, watcher);
        sh.next("room.member_joined");
        assertEquals(204, post("/api/rooms/" + id + "/raise-hand", watcher, null).status());
        sh.next("room.hand_raised");
        sm.next("room.hand_raised");

        assertEquals(204, post("/api/rooms/" + id + "/leave", roomMembers.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(id)
                .get(3).getUserId(), null).status());
        sh.next("room.seat_free");
        sm.next("room.seat_free");
        assertTrue(sw.none("room.seat_free"));

        assertEquals(204, post("/api/rooms/" + id + "/members/" + watcher + "/accept", host, null).status());
        sw.next("room.role_changed");

        assertEquals(204, post("/api/rooms/" + id + "/members/" + watcher + "/remove", host, null).status());
        sw.next("room.removed");
        assertEquals(204, post("/api/rooms/" + id + "/end", host, null).status());
        sm.next("room.ended");

        assertTrue(so.none("room.message"));
        assertTrue(so.none("room.member_joined"));
        assertTrue(so.none("room.ended"));
        assertTrue(so.events.isEmpty());
    }

    @Test
    void watchersGetEndedWhenLastSeatedLeaves() throws Exception {
        long host = user(), watcher = user();
        long id = room(host);
        fillSeats(id, 9);
        join(id, watcher);
        Socket sw = connect(watcher);
        List<RoomMember> seated = roomMembers.findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(id);
        for (RoomMember m : seated) {
            if (m.getRole() != RoomMember.Role.WATCHER) assertEquals(204, post("/api/rooms/" + id + "/leave", m.getUserId(), null).status());
        }
        sw.next("room.ended");
        assertEquals(Room.State.ENDED, rooms.findById(id).orElseThrow().getState());
    }
}
