package com.talkin.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Map;

@Component
public class GoogleTokenVerifier implements OAuthTokenVerifier {

    private static final ParameterizedTypeReference<Map<String, Object>> MAP = new ParameterizedTypeReference<>() {};

    private final RestClient http;
    private final String clientId;
    private final String tokenInfoUrl;

    public GoogleTokenVerifier(
            RestClient.Builder builder,
            @Value("${talkin.oauth.google.client-id:}") String clientId,
            @Value("${talkin.oauth.google.tokeninfo-url:https://oauth2.googleapis.com/tokeninfo}") String tokenInfoUrl) {
        this.http         = builder.build();
        this.clientId     = clientId;
        this.tokenInfoUrl = tokenInfoUrl;
    }

    @Override
    public OAuthIdentity verify(String idToken) {
        if (clientId.isBlank() || idToken == null || idToken.isBlank()) {
            throw new InvalidCredentialsException();
        }
        Map<String, Object> body;
        try {
            body = http.get().uri(tokenInfoUrl + "?id_token={t}", idToken).retrieve().body(MAP);
        } catch (RestClientException e) {
            throw new InvalidCredentialsException();
        }
        // aud must be our own client id, otherwise a token minted for another app would be accepted
        if (body == null || !clientId.equals(body.get("aud")) || body.get("sub") == null) {
            throw new InvalidCredentialsException();
        }
        boolean verified = "true".equals(String.valueOf(body.get("email_verified")));
        String email = verified ? (String) body.get("email") : null;
        return new OAuthIdentity(String.valueOf(body.get("sub")), email, (String) body.get("name"));
    }
}
