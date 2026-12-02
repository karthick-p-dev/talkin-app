package com.talkin.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Component
@ConditionalOnExpression("'${talkin.translation.provider:}' == 'azure' && !'${talkin.azure.translator.key:}'.isEmpty()")
public class AzureTranslationProvider implements TranslationProvider {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final String key;
    private final String region;
    private final String endpoint;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public AzureTranslationProvider(@Value("${talkin.azure.translator.key}") String key,
                                    @Value("${talkin.azure.translator.region:}") String region,
                                    @Value("${talkin.azure.translator.endpoint:https://api.cognitive.microsofttranslator.com}") String endpoint) {
        this.key = key;
        this.region = region;
        this.endpoint = endpoint.replaceAll("/+$", "");
    }

    @Override
    public String translate(String text, String targetLang) {
        try {
            URI uri = URI.create(endpoint + "/translate?api-version=3.0&to="
                    + URLEncoder.encode(targetLang, StandardCharsets.UTF_8));
            HttpRequest.Builder req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json; charset=UTF-8")
                    .header("Ocp-Apim-Subscription-Key", key)
                    .POST(HttpRequest.BodyPublishers.ofString(
                            JSON.writeValueAsString(List.of(Map.of("Text", text))), StandardCharsets.UTF_8));
            if (!region.isEmpty()) req.header("Ocp-Apim-Subscription-Region", region);
            HttpResponse<String> res = http.send(req.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int code = res.statusCode();
            if (code == 403 || code == 429) throw new TranslationQuotaExceededException("Azure quota exceeded");
            if (code != 200) throw new IllegalStateException("Azure Translator returned HTTP " + code);
            JsonNode t = JSON.readTree(res.body()).path(0).path("translations").path(0).path("text");
            if (!t.isTextual()) throw new IllegalStateException("Unexpected Azure Translator response");
            return t.asText();
        } catch (IOException e) {
            throw new IllegalStateException("Azure Translator call failed", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Azure Translator call interrupted", e);
        }
    }
}
