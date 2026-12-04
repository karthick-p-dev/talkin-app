package com.talkin.media;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import software.amazon.awssdk.services.s3.S3Client;

import static org.junit.jupiter.api.Assertions.*;

class R2MediaStoreTest {

    static FakeS3Server fake;
    static final String ID = "0123456789abcdef0123456789abcdef";

    @BeforeAll
    static void start() throws Exception { fake = new FakeS3Server(); }

    @AfterAll
    static void stop() { fake.close(); }

    static R2MediaStore store(String publicBase) {
        S3Client c = R2MediaStore.buildClient("acct", "key-id", "key-secret", "bucket", fake.endpoint(), true);
        return new R2MediaStore(c, "bucket", publicBase);
    }

    @Test
    void savesLoadsAndDeletesWithCacheHeaders() throws Exception {
        R2MediaStore s = store("");
        byte[] data = {1, 2, 3, 4, 5};
        s.save(ID, data);

        FakeS3Server.Stored stored = fake.objects.get(ID + ".jpg");
        assertNotNull(stored);
        assertArrayEquals(data, stored.data());
        assertEquals("image/jpeg", stored.contentType());
        assertEquals("public, max-age=31536000, immutable", stored.cacheControl());

        assertArrayEquals(data, s.load(ID).orElseThrow());
        s.delete(ID);
        assertTrue(s.load(ID).isEmpty());
        assertNull(fake.objects.get(ID + ".jpg"));
    }

    @Test
    void missingObjectIsEmpty() throws Exception {
        assertTrue(store("").load("ffffffffffffffffffffffffffffffff").isEmpty());
    }

    @Test
    void publicUrlOnlyWhenBaseIsSet() {
        assertTrue(store("").publicUrl(ID).isEmpty());
        assertEquals("https://img.example.com/" + ID + ".jpg", store("https://img.example.com/").publicUrl(ID).orElseThrow());
    }

    @Test
    void rejectsBadIds() {
        assertThrows(IllegalArgumentException.class, () -> store("").save("../x", new byte[]{1}));
    }

    @Test
    void startupFailsWithClearMessageWhenVariablesMissing() {
        new ApplicationContextRunner()
                .withUserConfiguration(R2MediaStore.class)
                .withPropertyValues("talkin.media.store=r2", "talkin.r2.access-key-id=abc")
                .run(ctx -> {
                    assertNotNull(ctx.getStartupFailure());
                    String msg = rootMessage(ctx.getStartupFailure());
                    assertTrue(msg.contains("TALKIN_R2_ACCOUNT_ID"), msg);
                    assertTrue(msg.contains("TALKIN_R2_SECRET_ACCESS_KEY"), msg);
                    assertTrue(msg.contains("TALKIN_R2_BUCKET"), msg);
                    assertFalse(msg.contains("TALKIN_R2_ACCESS_KEY_ID"), msg);
                    assertFalse(msg.contains("abc"), msg);
                });
    }

    @Test
    void notCreatedWhenStoreIsLocal() {
        new ApplicationContextRunner()
                .withUserConfiguration(R2MediaStore.class)
                .withPropertyValues("talkin.media.store=local")
                .run(ctx -> assertEquals(0, ctx.getBeansOfType(R2MediaStore.class).size()));
    }

    private static String rootMessage(Throwable t) {
        while (t.getCause() != null) t = t.getCause();
        return String.valueOf(t.getMessage());
    }
}
