package com.talkin.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ChatV2IntegrationTest {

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

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ConversationRepository conversations;
    @Autowired ConversationParticipantRepository participants;
    @Autowired MutableClock clock;
    @Autowired InProcessChatEvents events;
    @Autowired TranslationCacheRepository translations;
    @Autowired PresenceService presence;
    @Autowired com.talkin.users.FollowRepository follows;

    final List<ChatEvent> seen = new ArrayList<>();

    @BeforeEach
    void setUp() {
        events.clearSubscribers();
        seen.clear();
        events.subscribe(seen::add);
        clock.now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MILLIS);
    }

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private long user() {
        String n = "v2u" + SEQ.incrementAndGet();
        return users.save(new User(n, n + "@example.com")).getId();
    }

    private long convo(long a, long b) {
        long id = conversations.save(new Conversation()).getId();
        participants.save(new ConversationParticipant(id, a));
        participants.save(new ConversationParticipant(id, b));
        return id;
    }

    private ResultActions postJson(String url, long as, String body) throws Exception {
        return mvc.perform(post(url).header("Authorization", bearer(as))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private JsonNode body(ResultActions r) throws Exception {
        return JSON.readTree(r.andReturn().getResponse().getContentAsString());
    }

    private long send(long c, long as, String text) throws Exception {
        return body(postJson("/api/conversations/" + c + "/messages", as,
                "{\"body\":\"" + text + "\",\"clientId\":\"" + java.util.UUID.randomUUID() + "\"}")
                .andExpect(status().isCreated())).get("id").asLong();
    }

    private ResultActions list(long c, long as, String query) throws Exception {
        return mvc.perform(get("/api/conversations/" + c + "/messages" + query).header("Authorization", bearer(as)));
    }

    private ResultActions patchJson(long m, long as, String text) throws Exception {
        return mvc.perform(patch("/api/messages/" + m).header("Authorization", bearer(as))
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"" + text + "\"}"));
    }

    private ResultActions del(long m, long as, String scope) throws Exception {
        return mvc.perform(delete("/api/messages/" + m + "?for=" + scope).header("Authorization", bearer(as)));
    }

    private ResultActions presenceOf(long target, long viewer) throws Exception {
        return mvc.perform(get("/api/users/" + target + "/presence").header("Authorization", bearer(viewer)));
    }

    private void block(long by, long target) throws Exception {
        mvc.perform(post("/api/users/" + target + "/block").header("Authorization", bearer(by)))
                .andExpect(status().is2xxSuccessful());
    }

    private void setProfile(long id, String json) throws Exception {
        mvc.perform(put("/api/users/me").header("Authorization", bearer(id))
                .contentType(MediaType.APPLICATION_JSON).content(json)).andExpect(status().isOk());
    }

    private List<String> types() { return seen.stream().map(ChatEvent::type).toList(); }

    @Test
    void replyCarriesQuoteAndRejectsForeignOrMissingTargets() throws Exception {
        long a = user(), b = user(), c = convo(a, b), other = convo(a, user());
        long first = send(c, a, "hello");
        long foreign = send(other, a, "elsewhere");
        postJson("/api/conversations/" + c + "/messages", b, "{\"body\":\"hi\",\"replyToId\":" + first + ",\"clientId\":\"r1\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.replyTo.id").value(first))
                .andExpect(jsonPath("$.replyTo.senderId").value(a))
                .andExpect(jsonPath("$.replyTo.body").value("hello"))
                .andExpect(jsonPath("$.replyTo.deleted").value(false));
        postJson("/api/conversations/" + c + "/messages", b, "{\"body\":\"x\",\"replyToId\":" + foreign + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REPLY"));
        postJson("/api/conversations/" + c + "/messages", b, "{\"body\":\"x\",\"replyToId\":99999}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REPLY"));
    }

    @Test
    void replyQuoteIsTruncatedAndShowsDeletedTarget() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long first = send(c, a, "x".repeat(150));
        long replyId = body(postJson("/api/conversations/" + c + "/messages", b,
                "{\"body\":\"re2\",\"replyToId\":" + first + ",\"clientId\":\"q\"}")).get("id").asLong();
        list(c, b, "").andExpect(jsonPath("$[1].replyTo.body").value("x".repeat(100)));
        del(first, a, "everyone").andExpect(status().isNoContent());
        list(c, b, "").andExpect(jsonPath("$[1].replyTo.deleted").value(true))
                .andExpect(jsonPath("$[1].replyTo.body").value((Object) null));
        postJson("/api/conversations/" + c + "/messages", b, "{\"body\":\"again\",\"replyToId\":" + first + "}")
                .andExpect(status().isCreated());
    }

    @Test
    void replyToMessageHiddenForMeIsRejected() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "hello");
        del(m, b, "me").andExpect(status().isNoContent());
        postJson("/api/conversations/" + c + "/messages", b, "{\"body\":\"x\",\"replyToId\":" + m + "}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REPLY"));
        postJson("/api/conversations/" + c + "/messages", a, "{\"body\":\"x\",\"replyToId\":" + m + "}")
                .andExpect(status().isCreated());
    }

    @Test
    void duplicateClientIdReturnsFirstMessage() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long first = body(postJson("/api/conversations/" + c + "/messages", a, "{\"body\":\"one\",\"clientId\":\"same\"}")
                .andExpect(status().isCreated())).get("id").asLong();
        postJson("/api/conversations/" + c + "/messages", a, "{\"body\":\"two\",\"clientId\":\"same\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(first))
                .andExpect(jsonPath("$.body").value("one"));
        list(c, b, "").andExpect(jsonPath("$.length()").value(1));
        assertEquals(1, types().stream().filter("message.new"::equals).count());
        long second = body(postJson("/api/conversations/" + c + "/messages", b, "{\"body\":\"theirs\",\"clientId\":\"same\"}")
                .andExpect(status().isCreated())).get("id").asLong();
        assertNotEquals(first, second);
    }

    @Test
    void editWorksInsideWindowAndMarksEdited() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "helo");
        clock.now = clock.now.plus(Duration.ofMinutes(3));
        patchJson(m, a, "hello").andExpect(status().isOk())
                .andExpect(jsonPath("$.body").value("hello"))
                .andExpect(jsonPath("$.editedAt").isNotEmpty());
        list(c, b, "").andExpect(jsonPath("$[0].body").value("hello"))
                .andExpect(jsonPath("$[0].editedAt").isNotEmpty());
        assertTrue(types().contains("message.edited"));
    }

    @Test
    void editAfterWindowIsRefused() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "helo");
        clock.now = clock.now.plus(Duration.ofMinutes(3)).plusSeconds(1);
        patchJson(m, a, "hello").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EDIT_WINDOW_CLOSED"));
        list(c, a, "").andExpect(jsonPath("$[0].canEdit").value(false))
                .andExpect(jsonPath("$[0].canDelete").value(false));
    }

    @Test
    void canEditAndCanDeleteFlagsFollowSender() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        send(c, a, "mine");
        list(c, a, "").andExpect(jsonPath("$[0].canEdit").value(true)).andExpect(jsonPath("$[0].canDelete").value(true));
        list(c, b, "").andExpect(jsonPath("$[0].canEdit").value(false)).andExpect(jsonPath("$[0].canDelete").value(false));
    }

    @Test
    void onlySenderCanEditOrDeleteForEveryone() throws Exception {
        long a = user(), b = user(), x = user(), c = convo(a, b);
        long m = send(c, a, "mine");
        patchJson(m, b, "stolen").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_SENDER"));
        del(m, b, "everyone").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_SENDER"));
        patchJson(m, x, "outsider").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_PARTICIPANT"));
        del(m, x, "me").andExpect(status().isForbidden());
        patchJson(99999, a, "nothing").andExpect(status().isNotFound());
    }

    @Test
    void editValidatesBodyAndRefusesDeletedMessage() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "text");
        patchJson(m, a, " ").andExpect(status().isBadRequest());
        patchJson(m, a, "y".repeat(2001)).andExpect(status().isBadRequest());
        del(m, a, "everyone").andExpect(status().isNoContent());
        patchJson(m, a, "again").andExpect(status().isBadRequest());
    }

    @Test
    void editClearsCachedTranslations() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "hello");
        translations.save(new TranslationCache(m, "es", "hola"));
        assertTrue(translations.findById(new TranslationCache.Key(m, "es")).isPresent());
        patchJson(m, a, "hello again").andExpect(status().isOk());
        assertTrue(translations.findById(new TranslationCache.Key(m, "es")).isEmpty());
    }

    @Test
    void deleteForEveryoneClearsBodyForBothSides() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "secret");
        del(m, a, "everyone").andExpect(status().isNoContent());
        for (long who : new long[]{a, b}) {
            list(c, who, "").andExpect(jsonPath("$[0].deleted").value(true))
                    .andExpect(jsonPath("$[0].body").value((Object) null))
                    .andExpect(jsonPath("$[0].canDelete").value(false));
        }
        assertTrue(types().contains("message.deleted"));
    }

    @Test
    void deleteForEveryoneAfterWindowIsRefusedButDeleteForMeStillWorks() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "old");
        clock.now = clock.now.plus(Duration.ofMinutes(3)).plusSeconds(1);
        del(m, a, "everyone").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("DELETE_WINDOW_CLOSED"));
        del(m, a, "me").andExpect(status().isNoContent());
        list(c, a, "").andExpect(jsonPath("$.length()").value(0));
        list(c, b, "").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void deleteForMeWorksForReceiverAndNeedsValidScope() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "hi");
        del(m, b, "me").andExpect(status().isNoContent());
        del(m, b, "me").andExpect(status().isNoContent());
        list(c, b, "").andExpect(jsonPath("$.length()").value(0));
        list(c, a, "").andExpect(jsonPath("$.length()").value(1));
        del(m, a, "nobody").andExpect(status().isBadRequest());
        mvc.perform(delete("/api/messages/" + m).header("Authorization", bearer(a))).andExpect(status().isBadRequest());
    }

    @Test
    void pagingDefaultsToLatest30AndSupportsBeforeAfterAndLimit() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        follows.save(new com.talkin.users.Follow(b, a));
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < 35; i++) ids.add(send(c, a, "m" + i));
        list(c, b, "").andExpect(jsonPath("$.length()").value(30))
                .andExpect(jsonPath("$[0].body").value("m5")).andExpect(jsonPath("$[29].body").value("m34"));
        list(c, b, "?limit=5").andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$[0].body").value("m30")).andExpect(jsonPath("$[4].body").value("m34"));
        list(c, b, "?before=" + ids.get(5)).andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$[0].body").value("m0")).andExpect(jsonPath("$[4].body").value("m4"));
        list(c, b, "?before=" + ids.get(20) + "&limit=3").andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].body").value("m17")).andExpect(jsonPath("$[2].body").value("m19"));
        list(c, b, "?after=" + ids.get(30)).andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].body").value("m31"));
        list(c, b, "?after=" + ids.get(0) + "&limit=2").andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].body").value("m1"));
        list(c, b, "?limit=0").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void pagingCapsLimitAt100AndSkipsHiddenMessages() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        follows.save(new com.talkin.users.Follow(b, a));
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < 103; i++) ids.add(send(c, a, "n" + i));
        list(c, b, "?limit=500").andExpect(jsonPath("$.length()").value(100));
        del(ids.get(102), b, "me").andExpect(status().isNoContent());
        list(c, b, "?limit=2").andExpect(jsonPath("$[1].body").value("n101"));
        list(c, b, "?after=" + ids.get(100)).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].body").value("n101"));
    }

    @Test
    void ticksGoSentDeliveredRead() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "tick");
        list(c, a, "").andExpect(jsonPath("$[0].status").value("sent"));
        list(c, b, "").andExpect(jsonPath("$[0].status").value((Object) null));
        postJson("/api/conversations/" + c + "/delivered", b, "{\"upToId\":" + m + "}").andExpect(status().isNoContent());
        list(c, a, "").andExpect(jsonPath("$[0].status").value("delivered"));
        postJson("/api/conversations/" + c + "/read", b, "{\"upToId\":" + m + "}").andExpect(status().isNoContent());
        list(c, a, "").andExpect(jsonPath("$[0].status").value("read"));
        assertTrue(types().containsAll(List.of("receipt.delivered", "receipt.read", "message.new")));
    }

    @Test
    void receiptsCoverOnlyUpToTheGivenId() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m1 = send(c, a, "one"), m2 = send(c, a, "two");
        postJson("/api/conversations/" + c + "/read", b, "{\"upToId\":" + m1 + "}").andExpect(status().isNoContent());
        list(c, a, "").andExpect(jsonPath("$[0].status").value("read")).andExpect(jsonPath("$[1].status").value("sent"));
        postJson("/api/conversations/" + c + "/delivered", b, "{\"upToId\":" + m2 + "}").andExpect(status().isNoContent());
        postJson("/api/conversations/" + c + "/delivered", b, "{\"upToId\":" + m1 + "}").andExpect(status().isNoContent());
        list(c, a, "").andExpect(jsonPath("$[0].status").value("read")).andExpect(jsonPath("$[1].status").value("delivered"));
    }

    @Test
    void receiptsRejectBadInput() throws Exception {
        long a = user(), b = user(), x = user(), c = convo(a, b), other = convo(a, user());
        long foreign = send(other, a, "elsewhere");
        postJson("/api/conversations/" + c + "/delivered", b, "{}").andExpect(status().isBadRequest());
        postJson("/api/conversations/" + c + "/delivered", b, "{\"upToId\":" + foreign + "}").andExpect(status().isBadRequest());
        postJson("/api/conversations/" + c + "/read", b, "{\"upToId\":" + foreign + "}").andExpect(status().isBadRequest());
        postJson("/api/conversations/" + c + "/read", x, "{\"upToId\":1}").andExpect(status().isForbidden());
        postJson("/api/conversations/" + c + "/delivered", x, "{\"upToId\":1}").andExpect(status().isForbidden());
    }

    @Test
    void readReceiptsOffOnEitherSideHidesBlueTicks() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "private");
        setProfile(b, "{\"showReadReceipts\":false}");
        postJson("/api/conversations/" + c + "/read", b, "{\"upToId\":" + m + "}").andExpect(status().isNoContent());
        list(c, a, "").andExpect(jsonPath("$[0].status").value("delivered"));
        assertFalse(types().contains("receipt.read"));
        setProfile(b, "{\"showReadReceipts\":true}");
        list(c, a, "").andExpect(jsonPath("$[0].status").value("read"));
        setProfile(a, "{\"showReadReceipts\":false}");
        list(c, a, "").andExpect(jsonPath("$[0].status").value("delivered"));
    }

    @Test
    void readWithoutBodyStillWorksAndKeepsUnreadBadge() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        send(c, a, "one");
        send(c, a, "two");
        mvc.perform(get("/api/conversations").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].unreadCount").value(2));
        mvc.perform(post("/api/conversations/" + c + "/read").header("Authorization", bearer(b)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].unreadCount").value(0));
        list(c, a, "").andExpect(jsonPath("$[1].status").value("read"));
    }

    @Test
    void readWithUpToIdKeepsLaterMessagesUnread() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m1 = send(c, a, "one");
        clock.now = clock.now.plusSeconds(10);
        send(c, a, "two");
        postJson("/api/conversations/" + c + "/read", b, "{\"upToId\":" + m1 + "}").andExpect(status().isNoContent());
        mvc.perform(get("/api/conversations").header("Authorization", bearer(b)))
                .andExpect(jsonPath("$[0].unreadCount").value(1));
    }

    @Test
    void blockedUserCannotSendEditReactOrType() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long before = send(c, b, "before block");
        long theirs = send(c, a, "theirs");
        block(a, b);
        postJson("/api/conversations/" + c + "/messages", b, "{\"body\":\"hi\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
        patchJson(before, b, "edited").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
        mvc.perform(put("/api/messages/" + theirs + "/reaction").header("Authorization", bearer(b))
                .contentType(MediaType.APPLICATION_JSON).content("{\"kind\":\"heart\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
        postJson("/api/conversations/" + c + "/typing", b, "{\"typing\":true}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("BLOCKED"));
        postJson("/api/conversations/" + c + "/typing", a, "{\"typing\":true}").andExpect(status().isNoContent());
    }

    @Test
    void typingPublishesEventToTheOtherPerson() throws Exception {
        long a = user(), b = user(), x = user(), c = convo(a, b);
        postJson("/api/conversations/" + c + "/typing", a, "{\"typing\":true}").andExpect(status().isNoContent());
        ChatEvent e = seen.stream().filter(v -> v.type().equals("typing")).findFirst().orElseThrow();
        assertEquals(List.of(b), e.recipientIds());
        assertEquals(true, e.data().get("typing"));
        postJson("/api/conversations/" + c + "/typing", x, "{\"typing\":true}").andExpect(status().isForbidden());
    }

    @Test
    void reactionsPublishEvents() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "react to me");
        mvc.perform(put("/api/messages/" + m + "/reaction").header("Authorization", bearer(b))
                .contentType(MediaType.APPLICATION_JSON).content("{\"kind\":\"heart\"}")).andExpect(status().isNoContent());
        mvc.perform(delete("/api/messages/" + m + "/reaction").header("Authorization", bearer(b)))
                .andExpect(status().isNoContent());
        assertEquals(2, types().stream().filter("reaction.changed"::equals).count());
    }

    @Test
    void messageNewEventGoesOnlyToTheOtherParticipant() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        long m = send(c, a, "event");
        ChatEvent e = seen.get(0);
        assertEquals("message.new", e.type());
        assertEquals(List.of(b), e.recipientIds());
        assertEquals(m, e.data().get("messageId"));
    }

    @Test
    void lastSeenVisibilityEveryoneFollowingNobody() throws Exception {
        long owner = user(), friend = user(), stranger = user();
        long c = convo(owner, friend);
        send(c, owner, "seen");
        presenceOf(owner, stranger).andExpect(status().isOk()).andExpect(jsonPath("$.lastSeenAt").isNotEmpty());

        setProfile(owner, "{\"lastSeenVisibility\":\"following\"}");
        mvc.perform(post("/api/users/" + friend + "/follow").header("Authorization", bearer(owner)))
                .andExpect(status().is2xxSuccessful());
        presenceOf(owner, friend).andExpect(jsonPath("$.lastSeenAt").isNotEmpty());
        presenceOf(owner, stranger).andExpect(jsonPath("$.online").value(false))
                .andExpect(jsonPath("$.lastSeenAt").value((Object) null));

        setProfile(owner, "{\"lastSeenVisibility\":\"nobody\"}");
        presenceOf(owner, friend).andExpect(jsonPath("$.online").value(false))
                .andExpect(jsonPath("$.lastSeenAt").value((Object) null));
        presenceOf(owner, owner).andExpect(jsonPath("$.lastSeenAt").isNotEmpty());
    }

    @Test
    void lastSeenSettingIsValidatedAndDefaultsAreSet() throws Exception {
        long u = user();
        mvc.perform(get("/api/users/me").header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.showReadReceipts").value(true))
                .andExpect(jsonPath("$.lastSeenVisibility").value("everyone"));
        mvc.perform(put("/api/users/me").header("Authorization", bearer(u))
                .contentType(MediaType.APPLICATION_JSON).content("{\"lastSeenVisibility\":\"friends\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void presenceIsOnlineForRecentActivityThenShowsLastSeen() throws Exception {
        long a = user(), b = user(), c = convo(a, b);
        presenceOf(a, b).andExpect(jsonPath("$.online").value(false))
                .andExpect(jsonPath("$.lastSeenAt").value((Object) null));
        send(c, a, "active");
        presenceOf(a, b).andExpect(jsonPath("$.online").value(true));
        clock.now = clock.now.plusSeconds(31);
        presenceOf(a, b).andExpect(jsonPath("$.online").value(false)).andExpect(jsonPath("$.lastSeenAt").isNotEmpty());
        presenceOf(99999, b).andExpect(status().isNotFound());
    }

    @Test
    void presenceEventsFollowVisibilityOnConnectAndDisconnect() throws Exception {
        long a = user(), b = user();
        convo(a, b);
        presence.connected(a);
        presenceOf(a, b).andExpect(jsonPath("$.online").value(true));
        ChatEvent e = seen.stream().filter(v -> v.type().equals("presence")).findFirst().orElseThrow();
        assertEquals(List.of(b), e.recipientIds());
        assertEquals(true, e.data().get("online"));
        seen.clear();
        setProfile(a, "{\"lastSeenVisibility\":\"nobody\"}");
        presence.disconnected(a);
        assertTrue(seen.isEmpty());
    }

    @Test
    void outsiderCannotListOrSend() throws Exception {
        long a = user(), b = user(), x = user(), c = convo(a, b);
        list(c, x, "").andExpect(status().isForbidden());
        postJson("/api/conversations/" + c + "/messages", x, "{\"body\":\"hi\"}").andExpect(status().isForbidden());
    }
}
