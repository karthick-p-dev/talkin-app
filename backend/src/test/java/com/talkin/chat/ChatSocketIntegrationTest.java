package com.talkin.chat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ChatSocketIntegrationTest {

    static final AtomicInteger SEQ = new AtomicInteger();

    @LocalServerPort int port;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired ChatService chat;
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
    }

    @AfterEach
    void stop() {
        clients.forEach(WebSocketStompClient::stop);
    }

    private WebSocketStompClient client() {
        WebSocketStompClient c = new WebSocketStompClient(new StandardWebSocketClient());
        MappingJackson2MessageConverter conv = new MappingJackson2MessageConverter();
        conv.setObjectMapper(mapper);
        c.setMessageConverter(conv);
        clients.add(c);
        return c;
    }

    private Socket connect(long userId) throws Exception {
        Socket s = new Socket();
        StompHeaders h = new StompHeaders();
        h.add("Authorization", "Bearer " + jwt.generate(userId));
        s.session = client().connectAsync("ws://localhost:" + port + "/ws",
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

    private long user() {
        String n = "ws" + SEQ.incrementAndGet() + "x" + (System.nanoTime() % 100000);
        return users.save(new User(n, n + "@example.com")).getId();
    }

    private long convo(long a, long b) {
        long id = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(id, a));
        participants.save(new ConversationParticipant(id, b));
        return id;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> payload(Map<String, Object> e) {
        return (Map<String, Object>) e.get("payload");
    }

    @Test
    void messageEditDeleteReachOtherUserButNotStranger() throws Exception {
        long a = user(), b = user(), x = user(), c = convo(a, b);
        Socket sb = connect(b), sx = connect(x), sa = connect(a);

        long id = chat.send(a, c, "hello").getId();
        Map<String, Object> created = sb.next("message.new");
        assertEquals(c, ((Number) created.get("conversationId")).longValue());
        assertEquals(id, ((Number) payload(created).get("messageId")).longValue());

        chat.edit(a, id, "hello again");
        assertEquals(id, ((Number) payload(sb.next("message.edited")).get("messageId")).longValue());

        chat.delete(a, id, "everyone");
        assertEquals(id, ((Number) payload(sb.next("message.deleted")).get("messageId")).longValue());

        assertNull(sx.events.poll(1, TimeUnit.SECONDS), "stranger must receive nothing");
        assertTrue(sa.events.stream().noneMatch(e -> e.get("type").toString().startsWith("message.")),
                "sender does not get own message events");
    }

    @Test
    void typingReachesOtherUserAndExpiresAfterFiveSeconds() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        Socket sb = connect(b);
        long start = System.currentTimeMillis();
        chat.typing(a, c, true);
        assertEquals(true, payload(sb.next("typing")).get("typing"));
        Map<String, Object> stop = null;
        while (System.currentTimeMillis() - start < 8000 && stop == null) {
            Map<String, Object> e = sb.events.poll(500, TimeUnit.MILLISECONDS);
            if (e != null && "typing".equals(e.get("type"))) stop = e;
        }
        assertNotNull(stop, "typing must stop by itself");
        assertEquals(false, payload(stop).get("typing"));
        assertTrue(System.currentTimeMillis() - start >= 4900, "not before 5 s");
    }

    @Test
    void typingFromSocketReachesOtherUser() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        Socket sa = connect(a), sb = connect(b);
        sa.session.send("/app/typing", Map.of("conversationId", c, "typing", true));
        assertEquals(true, payload(sb.next("typing")).get("typing"));
    }

    @Test
    void presenceFollowsOpenSocketsAndWritesLastSeenOnLastClose() throws Exception {
        long a = user(), b = user();
        convo(a, b);
        Socket sb = connect(b);
        Socket a1 = connect(a);
        Map<String, Object> on = sb.next("presence");
        assertEquals(true, payload(on).get("online"));
        Socket a2 = connect(a);
        a1.session.disconnect();
        Thread.sleep(500);
        assertNull(users.findById(a).orElseThrow().getLastSeenAt());
        a2.session.disconnect();
        Map<String, Object> off = sb.next("presence");
        assertEquals(false, payload(off).get("online"));
        assertNotNull(users.findById(a).orElseThrow().getLastSeenAt());
    }

    @Test
    void presenceHiddenWhenLastSeenIsNobody() throws Exception {
        long a = user(), b = user();
        convo(a, b);
        User ua = users.findById(a).orElseThrow();
        ua.setLastSeenVisibility("nobody");
        users.save(ua);
        Socket sb = connect(b);
        Socket sa = connect(a);
        sa.session.disconnect();
        assertNull(sb.events.poll(1, TimeUnit.SECONDS));
    }

    @Test
    void badOrMissingTokenIsRefused() throws Exception {
        for (String header : new String[]{"Bearer not-a-token", null}) {
            CountDownLatch connected = new CountDownLatch(1);
            CountDownLatch refused = new CountDownLatch(1);
            StompHeaders h = new StompHeaders();
            if (header != null) h.add("Authorization", header);
            client().connectAsync("ws://localhost:" + port + "/ws",
                    new org.springframework.web.socket.WebSocketHttpHeaders(), h,
                    new StompSessionHandlerAdapter() {
                        @Override public void afterConnected(StompSession s, StompHeaders hh) { connected.countDown(); }
                        @Override public void handleFrame(StompHeaders hh, Object p) { refused.countDown(); }
                        @Override public void handleTransportError(StompSession s, Throwable t) { refused.countDown(); }
                    });
            assertTrue(refused.await(5, TimeUnit.SECONDS), "socket must be refused");
            assertEquals(1, connected.getCount());
        }
    }

    @Test
    void cannotSubscribeToOtherDestinations() throws Exception {
        long a = user();
        Socket s = connect(a);
        s.session.subscribe("/queue/events", new StompFrameHandler() {
            @Override public Type getPayloadType(StompHeaders headers) { return Map.class; }
            @Override public void handleFrame(StompHeaders headers, Object payload) {}
        });
        Thread.sleep(1000);
        assertFalse(s.session.isConnected(), "bad subscribe closes the socket");
    }
}
