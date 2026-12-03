package com.talkin.moments;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.users.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

@SpringBootTest
@AutoConfigureMockMvc
class MomentsIntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired BlockRepository blocks;
    @Autowired FollowRepository follows;

    private long user() {
        String n = "mo" + SEQ.incrementAndGet() + "x" + (System.nanoTime() % 100000);
        User u = new User(n, n + "@example.com");
        u.setDisplayName("Name " + n);
        return users.save(u).getId();
    }

    private long user(String nativeLang, String learning, String interests) {
        long id = user();
        User u = users.findById(id).orElseThrow();
        u.setNativeLang(nativeLang);
        u.setLearningLangs(learning);
        u.setInterests(interests);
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

    private String upload(long owner) throws Exception {
        BufferedImage img = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        MvcResult r = mvc.perform(multipart("/api/media")
                .file(new MockMultipartFile("file", "a.png", "image/png", out.toByteArray()))
                .header("Authorization", "Bearer " + jwt.generate(owner))).andReturn();
        assertEquals(201, r.getResponse().getStatus());
        return json.readTree(r.getResponse().getContentAsString()).get("id").asText();
    }

    private long moment(long as, String text) throws Exception {
        Res r = post("/api/moments", as, "{\"text\":\"" + text + "\"}");
        assertEquals(201, r.status());
        return r.body().get("id").asLong();
    }

    private long comment(long as, long moment, String text) throws Exception {
        Res r = post("/api/moments/" + moment + "/comments", as, "{\"text\":\"" + text + "\"}");
        assertEquals(201, r.status());
        return r.body().get("id").asLong();
    }

    private static List<Long> ids(JsonNode items) {
        List<Long> out = new ArrayList<>();
        items.forEach(n -> out.add(n.get("id").asLong()));
        return out;
    }

    @Test
    void create_validatesTextAndShape() throws Exception {
        long a = user("en", null, null);
        Res ok = post("/api/moments", a, "{\"text\":\"  hello  \"}");
        assertEquals(201, ok.status());
        JsonNode m = ok.body();
        assertEquals("hello", m.get("text").asText());
        assertEquals("en", m.get("lang").asText());
        assertTrue(m.get("mine").asBoolean());
        assertFalse(m.get("likedByMe").asBoolean());
        assertEquals(0, m.get("likeCount").asInt());
        assertEquals(0, m.get("commentCount").asInt());
        assertFalse(m.get("commentsOff").asBoolean());
        assertEquals(0, m.get("photos").size());
        assertEquals(a, m.get("author").get("id").asLong());
        for (String f : List.of("displayName", "username", "avatar", "country", "gender", "age", "online")) {
            assertTrue(m.get("author").has(f), f);
        }
        assertNotNull(Instant.parse(m.get("createdAt").asText()));

        assertEquals(400, post("/api/moments", a, "{\"text\":\"   \"}").status());
        assertEquals(400, post("/api/moments", a, "{}").status());
        assertEquals(400, post("/api/moments", a, "{\"text\":\"" + "x".repeat(501) + "\"}").status());
        assertEquals(201, post("/api/moments", a, "{\"text\":\"" + "x".repeat(500) + "\"}").status());
    }

    @Test
    void photos_attachRules() throws Exception {
        long a = user(), b = user();
        String p1 = upload(a), p2 = upload(a);

        Res photoOnly = post("/api/moments", a, "{\"text\":\"\",\"mediaIds\":[\"" + p1 + "\"]}");
        assertEquals(201, photoOnly.status());
        JsonNode photo = photoOnly.body().get("photos").get(0);
        assertEquals(p1, photo.get("id").asText());
        assertEquals("/api/media/" + p1, photo.get("url").asText());
        assertEquals(40, photo.get("width").asInt());
        assertEquals(30, photo.get("height").asInt());

        assertEquals(400, post("/api/moments", a, "{\"text\":\"again\",\"mediaIds\":[\"" + p1 + "\"]}").status());
        assertEquals(400, post("/api/moments", b, "{\"text\":\"mine?\",\"mediaIds\":[\"" + p2 + "\"]}").status());
        assertEquals(400, post("/api/moments", a, "{\"text\":\"x\",\"mediaIds\":[\"" + "0".repeat(32) + "\"]}").status());
        assertEquals(400, post("/api/moments", a, "{\"text\":\"x\",\"mediaIds\":[\"" + p2 + "\",\"" + p2 + "\"]}").status());
        // a failed post must not use up the upload
        assertEquals(201, post("/api/moments", a, "{\"text\":\"ok\",\"mediaIds\":[\"" + p2 + "\"]}").status());

        List<String> five = new ArrayList<>();
        for (int i = 0; i < 5; i++) five.add("\"" + upload(a) + "\"");
        assertEquals(400, post("/api/moments", a, "{\"text\":\"x\",\"mediaIds\":[" + String.join(",", five) + "]}").status());
        assertEquals(201, post("/api/moments", a, "{\"text\":\"x\",\"mediaIds\":[" + String.join(",", five.subList(0, 4)) + "]}").status());
    }

    @Test
    void getDeletePatch_authorOnly_softDelete() throws Exception {
        long a = user(), b = user();
        long m = moment(a, "mine");
        assertEquals(200, get("/api/moments/" + m, b).status());
        assertFalse(get("/api/moments/" + m, b).body().get("mine").asBoolean());

        assertEquals(403, call(HttpMethod.PATCH, "/api/moments/" + m, b, "{\"commentsOff\":true}").status());
        assertEquals(403, call(HttpMethod.DELETE, "/api/moments/" + m, b, null).status());
        Res patched = call(HttpMethod.PATCH, "/api/moments/" + m, a, "{\"commentsOff\":true}");
        assertEquals(200, patched.status());
        assertTrue(patched.body().get("commentsOff").asBoolean());
        assertEquals(400, call(HttpMethod.PATCH, "/api/moments/" + m, a, "{}").status());

        assertEquals(204, call(HttpMethod.DELETE, "/api/moments/" + m, a, null).status());
        assertEquals(404, get("/api/moments/" + m, a).status());
        assertEquals(404, get("/api/moments/" + m, b).status());
        assertEquals(0, get("/api/users/" + a + "/moments", b).body().get("items").size());
        assertEquals(404, get("/api/moments/999999", a).status());
    }

    @Test
    void likes_toggleAndCount() throws Exception {
        long a = user(), b = user();
        long m = moment(a, "like me");
        Res l = post("/api/moments/" + m + "/like", b, null);
        assertEquals(200, l.status());
        assertEquals(1, l.body().get("likeCount").asInt());
        assertTrue(l.body().get("likedByMe").asBoolean());
        assertEquals(1, post("/api/moments/" + m + "/like", b, null).body().get("likeCount").asInt());
        post("/api/moments/" + m + "/like", a, null);

        JsonNode seen = get("/api/moments/" + m, b).body();
        assertEquals(2, seen.get("likeCount").asInt());
        assertTrue(seen.get("likedByMe").asBoolean());

        Res un = call(HttpMethod.DELETE, "/api/moments/" + m + "/like", b, null);
        assertEquals(1, un.body().get("likeCount").asInt());
        assertFalse(un.body().get("likedByMe").asBoolean());
        assertEquals(404, post("/api/moments/999999/like", b, null).status());
    }

    @Test
    void comments_createReplyPagingAndCounts() throws Exception {
        long a = user(), b = user();
        long m = moment(a, "talk");
        long c1 = comment(b, m, "first");
        Res reply = post("/api/moments/" + m + "/comments", a, "{\"text\":\"  re  \",\"replyToId\":" + c1 + "}");
        assertEquals(201, reply.status());
        assertEquals("re", reply.body().get("text").asText());
        assertEquals(c1, reply.body().get("replyTo").get("id").asLong());
        assertTrue(reply.body().get("replyTo").get("authorName").asText().startsWith("Name "));
        assertTrue(reply.body().get("mine").asBoolean());
        assertTrue(reply.body().get("canDelete").asBoolean());
        assertTrue(post("/api/moments/" + m + "/comments", a, "{\"text\":\"x\"}").body().get("replyTo").isNull());

        assertEquals(400, post("/api/moments/" + m + "/comments", b, "{\"text\":\"  \"}").status());
        assertEquals(400, post("/api/moments/" + m + "/comments", b, "{\"text\":\"" + "x".repeat(301) + "\"}").status());
        assertEquals(400, post("/api/moments/" + m + "/comments", b, "{\"text\":\"x\",\"replyToId\":99999}").status());
        long other = moment(a, "other");
        assertEquals(400, post("/api/moments/" + other + "/comments", b, "{\"text\":\"x\",\"replyToId\":" + c1 + "}").status());

        for (int i = 0; i < 30; i++) comment(b, m, "c" + i);
        assertEquals(33, get("/api/moments/" + m, b).body().get("commentCount").asInt());

        Res p1 = get("/api/moments/" + m + "/comments", b);
        assertEquals(30, p1.body().get("items").size());
        assertEquals(c1, p1.body().get("items").get(0).get("id").asLong());
        String next = p1.body().get("nextCursor").asText();
        Res p2 = get("/api/moments/" + m + "/comments?cursor=" + next, b);
        assertEquals(3, p2.body().get("items").size());
        assertTrue(p2.body().get("nextCursor").isNull());
        assertTrue(ids(p1.body().get("items")).get(29) < ids(p2.body().get("items")).get(0));
    }

    @Test
    void commentsOff_blocksNewComments() throws Exception {
        long a = user(), b = user();
        long m = moment(a, "quiet");
        long c = comment(b, m, "before");
        call(HttpMethod.PATCH, "/api/moments/" + m, a, "{\"commentsOff\":true}");
        Res r = post("/api/moments/" + m + "/comments", b, "{\"text\":\"after\"}");
        assertEquals(403, r.status());
        assertEquals("COMMENTS_OFF", r.body().get("code").asText());
        assertEquals(403, post("/api/moments/" + m + "/comments", a, "{\"text\":\"me too\"}").status());
        assertEquals(1, get("/api/moments/" + m + "/comments", b).body().get("items").size());
        call(HttpMethod.PATCH, "/api/moments/" + m, a, "{\"commentsOff\":false}");
        assertEquals(201, post("/api/moments/" + m + "/comments", b, "{\"text\":\"back\"}").status());
        assertTrue(c > 0);
    }

    @Test
    void deleteComment_authorOrMomentOwnerOnly() throws Exception {
        long owner = user(), b = user(), c = user();
        long m = moment(owner, "post");
        long cb = comment(b, m, "from b");
        long cc = comment(c, m, "from c");

        JsonNode seenByC = get("/api/moments/" + m + "/comments", c).body().get("items");
        assertFalse(seenByC.get(0).get("canDelete").asBoolean());
        assertTrue(seenByC.get(1).get("canDelete").asBoolean());
        assertTrue(get("/api/moments/" + m + "/comments", owner).body().get("items").get(0).get("canDelete").asBoolean());

        assertEquals(403, call(HttpMethod.DELETE, "/api/comments/" + cb, c, null).status());
        assertEquals(204, call(HttpMethod.DELETE, "/api/comments/" + cb, owner, null).status());
        assertEquals(204, call(HttpMethod.DELETE, "/api/comments/" + cc, c, null).status());
        assertEquals(0, get("/api/moments/" + m + "/comments", owner).body().get("items").size());
        assertEquals(0, get("/api/moments/" + m, owner).body().get("commentCount").asInt());
        assertEquals(404, call(HttpMethod.DELETE, "/api/comments/" + cb, owner, null).status());
    }

    @Test
    void commentLikes() throws Exception {
        long a = user(), b = user();
        long m = moment(a, "post");
        long c = comment(a, m, "hi");
        Res l = post("/api/comments/" + c + "/like", b, null);
        assertEquals(1, l.body().get("likeCount").asInt());
        assertTrue(l.body().get("likedByMe").asBoolean());
        post("/api/comments/" + c + "/like", b, null);
        JsonNode item = get("/api/moments/" + m + "/comments", b).body().get("items").get(0);
        assertEquals(1, item.get("likeCount").asInt());
        assertTrue(item.get("likedByMe").asBoolean());
        Res un = call(HttpMethod.DELETE, "/api/comments/" + c + "/like", b, null);
        assertEquals(0, un.body().get("likeCount").asInt());
    }

    @Test
    void blocks_hideBothWays_andRefuseActions() throws Exception {
        long a = user(), b = user(), c = user();
        long ma = moment(a, "from a"), mb = moment(b, "from b");
        long cc = comment(c, ma, "c on a");
        long cb = comment(b, ma, "b on a");
        follows.save(new Follow(a, b));
        follows.save(new Follow(b, a));
        blocks.save(new Block(a, b));

        for (long[] pair : new long[][]{{a, mb}, {b, ma}}) {
            assertEquals(404, get("/api/moments/" + pair[1], pair[0]).status());
            assertEquals(403, post("/api/moments/" + pair[1] + "/like", pair[0], null).status());
            assertEquals(403, post("/api/moments/" + pair[1] + "/comments", pair[0], "{\"text\":\"hi\"}").status());
        }
        assertEquals(403, get("/api/users/" + b + "/moments", a).status());
        assertEquals(403, get("/api/users/" + a + "/moments", b).status());
        assertFalse(ids(get("/api/moments?tab=following", a).body().get("items")).contains(mb));
        assertFalse(ids(get("/api/moments?tab=following", b).body().get("items")).contains(ma));
        assertFalse(ids(get("/api/moments?tab=for_you", b).body().get("items")).contains(ma));

        // a sees c's comment but not b's; c still sees both; counts follow the viewer
        assertEquals(List.of(cc), ids(get("/api/moments/" + ma + "/comments", a).body().get("items")));
        assertEquals(List.of(cc, cb), ids(get("/api/moments/" + ma + "/comments", c).body().get("items")));
        assertEquals(1, get("/api/moments/" + ma, a).body().get("commentCount").asInt());
        assertEquals(2, get("/api/moments/" + ma, c).body().get("commentCount").asInt());

        // c cannot like or reply to b's comment while c blocks b; a's reply target b is refused too
        blocks.save(new Block(c, b));
        assertEquals(403, post("/api/comments/" + cb + "/like", c, null).status());
        assertEquals(403, post("/api/moments/" + ma + "/comments", c, "{\"text\":\"re\",\"replyToId\":" + cb + "}").status());
    }

    @Test
    void reports_hideForReporterOnly() throws Exception {
        long a = user(), b = user(), c = user();
        long m = moment(a, "bad post");
        long cm = comment(a, m, "bad comment");

        assertEquals(400, post("/api/moments/" + m + "/report", b, "{\"reason\":\"meh\"}").status());
        assertEquals(400, post("/api/moments/" + m + "/report", a, "{\"reason\":\"spam\"}").status());
        assertEquals(204, post("/api/moments/" + m + "/report", b, "{\"reason\":\"spam\"}").status());
        assertEquals(409, post("/api/moments/" + m + "/report", b, "{\"reason\":\"rude\"}").status());
        assertEquals(404, get("/api/moments/" + m, b).status());
        assertEquals(200, get("/api/moments/" + m, c).status());
        assertEquals(200, get("/api/moments/" + m, a).status());
        assertFalse(ids(get("/api/users/" + a + "/moments", b).body().get("items")).contains(m));
        assertTrue(ids(get("/api/users/" + a + "/moments", c).body().get("items")).contains(m));
        assertFalse(ids(get("/api/moments?tab=for_you", b).body().get("items")).contains(m));

        long m2 = moment(a, "fine post");
        assertEquals(204, post("/api/comments/" + comment(a, m2, "x") + "/report", b, "{\"reason\":\"hate\"}").status());
        long cm2 = comment(a, m2, "y");
        assertEquals(204, post("/api/comments/" + cm2 + "/report", b, "{\"reason\":\"other\"}").status());
        assertEquals(409, post("/api/comments/" + cm2 + "/report", b, "{\"reason\":\"other\"}").status());
        assertEquals(0, get("/api/moments/" + m2 + "/comments", b).body().get("items").size());
        assertEquals(2, get("/api/moments/" + m2 + "/comments", c).body().get("items").size());
        assertEquals(400, post("/api/comments/" + cm2 + "/report", a, "{\"reason\":\"spam\"}").status());
        assertTrue(cm > 0);
    }

    @Test
    void feeds_followingLangAndPaging() throws Exception {
        long me = user("en", "zz1", null);
        long f = user("fr", null, null), s = user("zz1", null, null);
        follows.save(new Follow(me, f));
        long mf1 = moment(f, "f1"), ms = moment(s, "s"), mf2 = moment(f, "f2");

        assertEquals(List.of(mf2, mf1), ids(get("/api/moments?tab=following", me).body().get("items")));
        // my own moments show in Following too
        long own = moment(me, "own");
        assertEquals(List.of(own, mf2, mf1), ids(get("/api/moments?tab=following", me).body().get("items")));
        call(HttpMethod.DELETE, "/api/moments/" + own, me, null);
        assertEquals(List.of(ms), ids(get("/api/moments?tab=lang", me).body().get("items")));
        assertEquals(400, get("/api/moments?tab=nope", me).status());
        assertEquals(0, get("/api/moments?tab=lang", user()).body().get("items").size());

        List<Long> all = new ArrayList<>(List.of(mf2, mf1));
        for (int i = 0; i < 23; i++) all.add(0, moment(f, "p" + i));
        Res p1 = get("/api/moments?tab=following", me);
        assertEquals(20, p1.body().get("items").size());
        assertEquals(all.subList(0, 20), ids(p1.body().get("items")));
        Res p2 = get("/api/moments?tab=following&cursor=" + p1.body().get("nextCursor").asText(), me);
        assertEquals(all.subList(20, 25), ids(p2.body().get("items")));
        assertTrue(p2.body().get("nextCursor").isNull());

        Res mine = get("/api/users/" + f + "/moments", me);
        assertEquals(20, mine.body().get("items").size());
        assertEquals(400, get("/api/moments?tab=following&cursor=abc", me).status());
        assertEquals(404, get("/api/users/999999/moments", me).status());
    }

    @Test
    void forYou_boostsSharedInterestsAndLanguage_steadyWithSeed() throws Exception {
        long me = user("en", "yy7", "chess,hiking");
        long match = user("yy7", "en", "chess,hiking");
        long plain = user("qq9", null, null);
        long old = moment(match, "old but matching");
        long newer = moment(plain, "newer plain");
        long newest = moment(plain, "newest plain");

        List<Long> first = ids(get("/api/moments?tab=for_you&seed=5", me).body().get("items"));
        assertEquals(first, ids(get("/api/moments?tab=for_you&seed=5", me).body().get("items")));
        assertTrue(first.indexOf(old) < first.indexOf(newer), "matching moment should be lifted above newer plain ones");
        assertTrue(first.contains(newest));
    }

    @Test
    void inactiveAuthors_areHidden() throws Exception {
        long a = user(), b = user(), c = user();
        long ma = moment(a, "gone soon"), mc = moment(c, "also gone");
        long bPost = moment(b, "b post");
        comment(a, bPost, "from a");
        comment(b, bPost, "from b");
        User ua = users.findById(a).orElseThrow();
        ua.setHibernatedAt(Instant.now());
        users.save(ua);
        User uc = users.findById(c).orElseThrow();
        uc.setDeleteRequestedAt(Instant.now());
        users.save(uc);

        assertEquals(404, get("/api/moments/" + ma, b).status());
        assertEquals(404, get("/api/moments/" + mc, b).status());
        assertEquals(404, get("/api/users/" + a + "/moments", b).status());
        assertFalse(ids(get("/api/moments?tab=for_you", b).body().get("items")).contains(ma));
        assertFalse(ids(get("/api/moments?tab=for_you", b).body().get("items")).contains(mc));
        assertEquals(1, get("/api/moments/" + bPost + "/comments", b).body().get("items").size());
        assertEquals(1, get("/api/moments/" + bPost, b).body().get("commentCount").asInt());
    }

    @Autowired AccountCleanupService cleanup;
    @Autowired com.talkin.media.MediaRepository mediaRows;

    @Test
    void purgedAccount_losesMomentsCommentsLikesReportsAndPhotos() throws Exception {
        long gone = user(), stay = user();
        String photo = upload(gone);
        Res made = post("/api/moments", gone, "{\"text\":\"bye\",\"mediaIds\":[\"" + photo + "\"]}");
        assertEquals(201, made.status());
        long goneMoment = made.body().get("id").asLong();
        long stayMoment = moment(stay, "still here");
        long goneComment = comment(gone, stayMoment, "my comment");
        comment(stay, goneMoment, "reply on the gone post");
        assertEquals(200, post("/api/moments/" + stayMoment + "/like", gone, null).status() / 100 * 100);
        post("/api/comments/" + goneComment + "/like", stay, null);
        User u = users.findById(gone).orElseThrow();
        u.setDeleteRequestedAt(Instant.now().minus(java.time.Duration.ofDays(400)));
        users.save(u);

        cleanup.purgeExpired();

        assertTrue(users.findById(gone).isEmpty());
        assertEquals(404, get("/api/moments/" + goneMoment, stay).status());
        Res s = get("/api/moments/" + stayMoment, stay);
        assertEquals(0, s.body().get("commentCount").asInt());
        assertEquals(0, s.body().get("likeCount").asInt());
        assertTrue(mediaRows.findById(photo).isEmpty());
        mvc.perform(request(HttpMethod.GET, "/api/media/" + photo))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isNotFound());
    }
}
