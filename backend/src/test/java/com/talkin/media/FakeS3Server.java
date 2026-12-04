package com.talkin.media;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/** Minimal in-memory S3 (path-style PUT, GET, DELETE on one bucket) so tests never reach Cloudflare. */
class FakeS3Server implements AutoCloseable {

    record Stored(byte[] data, String contentType, String cacheControl) {}

    final Map<String, Stored> objects = new ConcurrentHashMap<>();
    final List<String> requests = new CopyOnWriteArrayList<>();
    private final HttpServer server;

    FakeS3Server() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    URI endpoint() {
        return URI.create("http://127.0.0.1:" + server.getAddress().getPort());
    }

    private void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod();
        requests.add(method + " " + path);
        String key = path.replaceFirst("^/[^/]+/", "");
        byte[] body = ex.getRequestBody().readAllBytes();
        switch (method) {
            case "PUT" -> {
                objects.put(key, new Stored(unchunk(ex, body), ex.getRequestHeaders().getFirst("Content-Type"),
                        ex.getRequestHeaders().getFirst("Cache-Control")));
                ex.getResponseHeaders().add("ETag", "\"fake\"");
                ex.sendResponseHeaders(200, -1);
            }
            case "GET" -> {
                Stored s = objects.get(key);
                if (s == null) {
                    byte[] xml = ("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Error><Code>NoSuchKey</Code>"
                            + "<Message>missing</Message></Error>").getBytes(StandardCharsets.UTF_8);
                    ex.getResponseHeaders().add("Content-Type", "application/xml");
                    ex.sendResponseHeaders(404, xml.length);
                    ex.getResponseBody().write(xml);
                } else {
                    ex.getResponseHeaders().add("Content-Type", s.contentType());
                    ex.sendResponseHeaders(200, s.data().length);
                    ex.getResponseBody().write(s.data());
                }
            }
            case "DELETE" -> {
                objects.remove(key);
                ex.sendResponseHeaders(204, -1);
            }
            default -> ex.sendResponseHeaders(405, -1);
        }
        ex.close();
    }

    /** The SDK may send the body in aws-chunked framing; strip it when present. */
    private static byte[] unchunk(HttpExchange ex, byte[] body) {
        String sha = ex.getRequestHeaders().getFirst("x-amz-content-sha256");
        if (sha == null || !sha.startsWith("STREAMING")) return body;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int pos = 0;
        while (pos < body.length) {
            int eol = indexOf(body, pos);
            String header = new String(body, pos, eol - pos, StandardCharsets.US_ASCII);
            int size = Integer.parseInt(header.split(";")[0], 16);
            if (size == 0) break;
            out.write(body, eol + 2, size);
            pos = eol + 2 + size + 2;
        }
        return out.toByteArray();
    }

    private static int indexOf(byte[] b, int from) {
        for (int i = from; i < b.length - 1; i++) if (b[i] == '\r' && b[i + 1] == '\n') return i;
        throw new IllegalStateException("bad chunk");
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
