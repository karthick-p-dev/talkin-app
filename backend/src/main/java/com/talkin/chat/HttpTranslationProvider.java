package com.talkin.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

@Component
@ConditionalOnProperty(name = "talkin.translation.provider", havingValue = "http")
public class HttpTranslationProvider implements TranslationProvider {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final URI endpoint;
    private final String token;
    private final Duration timeout;
    private final HttpClient http;

    public HttpTranslationProvider(@Value("${talkin.translation.url:}") String url,
                                   @Value("${talkin.translation.token:}") String token,
                                   @Value("${talkin.translation.http-timeout-ms:10000}") long timeoutMs) {
        if (url == null || url.isBlank()) {
            throw new IllegalStateException(
                    "talkin.translation.provider=http needs TALKIN_TRANSLATION_URL (base URL of the translation service)");
        }
        this.endpoint = URI.create(url.trim().replaceAll("/+$", "") + "/translate");
        this.token = token == null ? "" : token.trim();
        this.timeout = Duration.ofMillis(timeoutMs);
        this.http = HttpClient.newBuilder().connectTimeout(timeout).build();
    }

    @Override
    public String translate(String text, String targetLang) {
        try {
            Map<String, Object> body = new HashMap<>();
            body.put("text", text);
            body.put("target", targetLang);
            body.put("source", null);
            HttpRequest.Builder req = HttpRequest.newBuilder(endpoint)
                    .timeout(timeout)
                    .header("Content-Type", "application/json; charset=UTF-8")
                    .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body), StandardCharsets.UTF_8));
            if (!token.isEmpty()) req.header("Authorization", "Bearer " + token);
            HttpResponse<String> res = http.send(req.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (res.statusCode() != 200) {
                throw new TranslationUnavailableException("Translation service returned HTTP " + res.statusCode());
            }
            JsonNode t = JSON.readTree(res.body()).path("translated");
            if (!t.isTextual()) throw new TranslationUnavailableException("Unexpected translation service response");
            return t.asText();
        } catch (IOException e) {
            throw new TranslationUnavailableException("Translation service call failed", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new TranslationUnavailableException("Translation service call interrupted", e);
        }
    }
}
