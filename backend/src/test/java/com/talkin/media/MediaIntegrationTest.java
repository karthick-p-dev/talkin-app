package com.talkin.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.talkin.auth.JwtUtil;
import com.talkin.users.User;
import com.talkin.users.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class MediaIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired MediaRepository media;
    @Autowired ObjectMapper json;

    private long user(String name) {
        return users.save(new User(name, name + "@example.com")).getId();
    }

    private String bearer(long id) { return "Bearer " + jwt.generate(id); }

    private static byte[] image(String fmt, int w, int h) throws Exception {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < w; x++) for (int y = 0; y < h; y++) img.setRGB(x, y, (x * 7 + y * 3) & 0xFFFFFF);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, fmt, out);
        return out.toByteArray();
    }

    private static byte[] withGpsExif(byte[] jpeg) {
        byte[] payload = "Exif\0\0GPSLatitudeRef N GPSLongitude 12.34".getBytes(StandardCharsets.ISO_8859_1);
        int len = payload.length + 2;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(jpeg, 0, 2);
        out.write(0xFF);
        out.write(0xE1);
        out.write(len >> 8);
        out.write(len & 0xFF);
        out.write(payload, 0, payload.length);
        out.write(jpeg, 2, jpeg.length - 2);
        return out.toByteArray();
    }

    private static boolean contains(byte[] data, String needle) {
        return new String(data, StandardCharsets.ISO_8859_1).contains(needle);
    }

    private MvcResult upload(long uid, String name, byte[] data, int expected) throws Exception {
        return mvc.perform(multipart("/api/media")
                        .file(new MockMultipartFile("file", name, "image/jpeg", data))
                        .header("Authorization", bearer(uid)))
                .andExpect(status().is(expected)).andReturn();
    }

    @Test
    void jpegUpload_stripsGpsExif_andServesWithoutToken() throws Exception {
        long u = user("mja");
        byte[] original = withGpsExif(image("jpg", 40, 30));
        assertTrue(contains(original, "GPSLatitude"));
        MvcResult r = upload(u, "me.jpg", original, 201);
        JsonNode body = json.readTree(r.getResponse().getContentAsString());
        String id = body.get("id").asText();
        assertTrue(id.matches("[a-f0-9]{32}"));
        assertEquals(40, body.get("width").asInt());
        assertEquals(30, body.get("height").asInt());
        assertEquals("/api/media/" + id, body.get("url").asText());

        MvcResult got = mvc.perform(get("/api/media/" + id))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/jpeg"))
                .andReturn();
        assertTrue(got.getResponse().getHeader("Cache-Control").contains("max-age=31536000"));
        assertTrue(got.getResponse().getHeader("Cache-Control").contains("public"));
        byte[] served = got.getResponse().getContentAsByteArray();
        assertFalse(contains(served, "Exif"));
        assertFalse(contains(served, "GPS"));
        assertNotNull(ImageIO.read(new ByteArrayInputStream(served)));

        Media row = media.findById(id).orElseThrow();
        assertEquals(u, row.getOwnerId());
        assertNull(row.getAttachedTo());
        assertNotNull(row.getCreatedAt());
    }

    @Test
    void pngUpload_isReencodedAsJpeg_andShrunk() throws Exception {
        long u = user("mpn");
        MvcResult r = upload(u, "big.png", image("png", 3000, 1000), 201);
        JsonNode body = json.readTree(r.getResponse().getContentAsString());
        assertEquals(2048, body.get("width").asInt());
        assertEquals(683, body.get("height").asInt());
        byte[] served = mvc.perform(get(body.get("url").asText())).andReturn().getResponse().getContentAsByteArray();
        assertEquals((byte) 0xFF, served[0]);
        assertEquals((byte) 0xD8, served[1]);
    }

    @Test
    void textFileRenamedJpg_is400() throws Exception {
        long u = user("mtx");
        MvcResult r = upload(u, "evil.jpg", "this is not an image at all".getBytes(StandardCharsets.UTF_8), 400);
        assertTrue(r.getResponse().getContentAsString().contains("UNSUPPORTED_IMAGE"));
    }

    @Test
    void brokenImageWithJpegHeader_is400() throws Exception {
        long u = user("mbr");
        byte[] junk = new byte[200];
        junk[0] = (byte) 0xFF; junk[1] = (byte) 0xD8; junk[2] = (byte) 0xFF;
        upload(u, "junk.jpg", junk, 400);
    }

    @Test
    void tinyPngClaimingHugeSize_isRefusedBeforeDecoding() throws Exception {
        long u = user("mbomb");
        byte[] png = image("png", 4, 4);
        // IHDR width and height sit at bytes 16..23; claim 20000 x 20000 (400 MP)
        java.nio.ByteBuffer.wrap(png, 16, 8).putInt(20000).putInt(20000);
        MvcResult r = upload(u, "bomb.png", png, 400);
        assertTrue(r.getResponse().getContentAsString().contains("IMAGE_TOO_BIG"));
    }

    @Test
    void largePhoto_isReadSmall_andComesOutAtMost2048() throws Exception {
        long u = user("mlarge");
        MvcResult r = upload(u, "big.jpg", image("jpg", 6000, 4000), 201);
        String body = r.getResponse().getContentAsString();
        assertTrue(body.contains("\"width\":2048"), body);
    }

    @Test
    void tooBig_is413() throws Exception {
        long u = user("mbg");
        byte[] big = new byte[9 * 1024 * 1024];
        big[0] = (byte) 0xFF; big[1] = (byte) 0xD8; big[2] = (byte) 0xFF;
        MvcResult r = mvc.perform(multipart("/api/media")
                        .file(new MockMultipartFile("file", "big.jpg", "image/jpeg", big))
                        .header("Authorization", bearer(u)))
                .andReturn();
        assertEquals(413, r.getResponse().getStatus());
    }

    @Test
    void traversalAndMalformedIds_are404() throws Exception {
        mvc.perform(get("/api/media/..%2F..%2Fapplication.properties")).andExpect(status().isNotFound());
        mvc.perform(get("/api/media/not-an-id")).andExpect(status().isNotFound());
        mvc.perform(get("/api/media/ABCDEF0123456789ABCDEF0123456789")).andExpect(status().isNotFound());
        mvc.perform(get("/api/media/00000000000000000000000000000000")).andExpect(status().isNotFound());
    }

    @Test
    void upload_needsToken() throws Exception {
        mvc.perform(multipart("/api/media").file(new MockMultipartFile("file", "a.jpg", "image/jpeg", image("jpg", 5, 5))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void thirtyFirstUploadInAnHour_is429() throws Exception {
        long u = user("mrl");
        byte[] img = image("png", 8, 8);
        for (int i = 0; i < 30; i++) upload(u, "a.png", img, 201);
        upload(u, "a.png", img, 429);
        long other = user("mrm");
        upload(other, "a.png", img, 201);
    }
}
