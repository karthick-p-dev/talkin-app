package com.talkin.chat;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class AzureTranslationProviderTest {

    private HttpServer server;
    private int status;
    private String body;
    private final AtomicReference<String> keyHeader = new AtomicReference<>();
    private final AtomicReference<String> regionHeader = new AtomicReference<>();
    private final AtomicReference<String> query = new AtomicReference<>();

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/translate", ex -> {
            keyHeader.set(ex.getRequestHeaders().getFirst("Ocp-Apim-Subscription-Key"));
            regionHeader.set(ex.getRequestHeaders().getFirst("Ocp-Apim-Subscription-Region"));
            query.set(ex.getRequestURI().getQuery());
            byte[] out = body.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(status, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        server.start();
    }

    @AfterEach
    void stop() { server.stop(0); }

    private AzureTranslationProvider provider() {
        return new AzureTranslationProvider("k", "westeurope", "http://127.0.0.1:" + server.getAddress().getPort());
    }

    @Test
    void translate_parsesResponse_andSendsKeyRegionAndLang() {
        status = 200;
        body = "[{\"translations\":[{\"text\":\"hola\",\"to\":\"es\"}]}]";
        assertEquals("hola", provider().translate("hello", "es"));
        assertEquals("k", keyHeader.get());
        assertEquals("westeurope", regionHeader.get());
        assertTrue(query.get().contains("to=es"));
    }

    @Test
    void quotaStatuses_throwQuotaException() {
        body = "{}";
        for (int code : new int[]{403, 429}) {
            status = code;
            assertThrows(TranslationQuotaExceededException.class, () -> provider().translate("hello", "es"));
        }
    }

    @Test
    void otherErrors_throwIllegalState() {
        status = 500;
        body = "{}";
        assertThrows(IllegalStateException.class, () -> provider().translate("hello", "es"));
    }
}
