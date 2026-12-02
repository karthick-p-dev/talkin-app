package com.talkin.auth;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TokenVerifierTest {

    private static final String G_URL = "https://google.test/tokeninfo";
    private static final String M_URL = "https://meta.test/v1";

    private GoogleTokenVerifier google(RestClient.Builder b, String clientId) {
        return new GoogleTokenVerifier(b, clientId, G_URL);
    }

    private MetaTokenVerifier meta(RestClient.Builder b, String appId, String secret) {
        return new MetaTokenVerifier(b, appId, secret, M_URL);
    }

    @Test
    void google_matchingAudience_returnsIdentity() {
        RestClient.Builder b = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(b).build();
        server.expect(requestTo(G_URL + "?id_token=tok")).andRespond(withSuccess(
                "{\"aud\":\"my-client\",\"sub\":\"123\",\"email\":\"a@b.com\",\"email_verified\":\"true\",\"name\":\"Ann\"}",
                MediaType.APPLICATION_JSON));

        OAuthIdentity id = google(b, "my-client").verify("tok");

        assertEquals("123", id.subject());
        assertEquals("a@b.com", id.email());
    }

    @Test
    void google_tokenForAnotherApp_isRejected() {
        RestClient.Builder b = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(b).build();
        server.expect(requestTo(G_URL + "?id_token=tok")).andRespond(withSuccess(
                "{\"aud\":\"other-app\",\"sub\":\"123\"}", MediaType.APPLICATION_JSON));

        assertThrows(InvalidCredentialsException.class, () -> google(b, "my-client").verify("tok"));
    }

    @Test
    void google_unverifiedEmail_isDropped() {
        RestClient.Builder b = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(b).build();
        server.expect(requestTo(G_URL + "?id_token=tok")).andRespond(withSuccess(
                "{\"aud\":\"my-client\",\"sub\":\"123\",\"email\":\"a@b.com\",\"email_verified\":\"false\"}",
                MediaType.APPLICATION_JSON));

        assertNull(google(b, "my-client").verify("tok").email());
    }

    @Test
    void google_rejectedByGoogle_isRejected() {
        RestClient.Builder b = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(b).build();
        server.expect(requestTo(G_URL + "?id_token=tok")).andRespond(withStatus(org.springframework.http.HttpStatus.BAD_REQUEST));

        assertThrows(InvalidCredentialsException.class, () -> google(b, "my-client").verify("tok"));
    }

    @Test
    void google_notConfigured_isRejected() {
        assertThrows(InvalidCredentialsException.class, () -> google(RestClient.builder(), "").verify("tok"));
    }

    @Test
    void meta_validTokenForOurApp_returnsIdentity() {
        RestClient.Builder b = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(b).build();
        server.expect(requestTo(M_URL + "/debug_token?input_token=tok&access_token=app1%7Csecret"))
                .andRespond(withSuccess("{\"data\":{\"app_id\":\"app1\",\"is_valid\":true,\"user_id\":\"u9\"}}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo(M_URL + "/me?fields=name,email&access_token=tok"))
                .andRespond(withSuccess("{\"name\":\"Ann\",\"email\":\"a@b.com\"}", MediaType.APPLICATION_JSON));

        OAuthIdentity id = meta(b, "app1", "secret").verify("tok");

        assertEquals("u9", id.subject());
        assertEquals("Ann", id.name());
    }

    @Test
    void meta_tokenForAnotherApp_isRejected() {
        RestClient.Builder b = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(b).build();
        server.expect(requestTo(M_URL + "/debug_token?input_token=tok&access_token=app1%7Csecret"))
                .andRespond(withSuccess("{\"data\":{\"app_id\":\"other\",\"is_valid\":true,\"user_id\":\"u9\"}}",
                        MediaType.APPLICATION_JSON));

        assertThrows(InvalidCredentialsException.class, () -> meta(b, "app1", "secret").verify("tok"));
    }

    @Test
    void meta_invalidToken_isRejected() {
        RestClient.Builder b = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(b).build();
        server.expect(requestTo(M_URL + "/debug_token?input_token=tok&access_token=app1%7Csecret"))
                .andRespond(withSuccess("{\"data\":{\"app_id\":\"app1\",\"is_valid\":false}}", MediaType.APPLICATION_JSON));

        assertThrows(InvalidCredentialsException.class, () -> meta(b, "app1", "secret").verify("tok"));
    }

    @Test
    void meta_notConfigured_isRejected() {
        assertThrows(InvalidCredentialsException.class, () -> meta(RestClient.builder(), "", "").verify("tok"));
    }
}
