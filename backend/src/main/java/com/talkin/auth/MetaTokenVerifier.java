package com.talkin.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Map;

@Component
public class MetaTokenVerifier implements OAuthTokenVerifier {

    private static final ParameterizedTypeReference<Map<String, Object>> MAP = new ParameterizedTypeReference<>() {};

    private final RestClient http;
    private final String appId;
    private final String appSecret;
    private final String graphUrl;

    public MetaTokenVerifier(
            RestClient.Builder builder,
            @Value("${talkin.oauth.meta.app-id:}") String appId,
            @Value("${talkin.oauth.meta.app-secret:}") String appSecret,
            @Value("${talkin.oauth.meta.graph-url:https://graph.facebook.com/v21.0}") String graphUrl) {
        this.http      = builder.build();
        this.appId     = appId;
        this.appSecret = appSecret;
        this.graphUrl  = graphUrl;
    }

    @Override
    @SuppressWarnings("unchecked")
    public OAuthIdentity verify(String accessToken) {
        if (appId.isBlank() || appSecret.isBlank() || accessToken == null || accessToken.isBlank()) {
            throw new InvalidCredentialsException();
        }
        Map<String, Object> debug;
        try {
            debug = http.get()
                    .uri(graphUrl + "/debug_token?input_token={t}&access_token={app}",
                            accessToken, appId + "|" + appSecret)
                    .retrieve().body(MAP);
        } catch (RestClientException e) {
            throw new InvalidCredentialsException();
        }
        Map<String, Object> data = debug == null ? null : (Map<String, Object>) debug.get("data");
        // app_id must be ours, otherwise a token issued to another app would be accepted
        if (data == null
                || !Boolean.TRUE.equals(data.get("is_valid"))
                || !appId.equals(String.valueOf(data.get("app_id")))
                || data.get("user_id") == null) {
            throw new InvalidCredentialsException();
        }
        String email = null;
        String name  = null;
        try {
            Map<String, Object> me = http.get()
                    .uri(graphUrl + "/me?fields=name,email&access_token={t}", accessToken)
                    .retrieve().body(MAP);
            if (me != null) {
                email = (String) me.get("email");
                name  = (String) me.get("name");
            }
        } catch (RestClientException ignored) {
            // profile details are optional; the token itself is already verified
        }
        return new OAuthIdentity(String.valueOf(data.get("user_id")), email, name);
    }
}
