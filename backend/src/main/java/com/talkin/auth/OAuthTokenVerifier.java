package com.talkin.auth;

/** Checks a token from a provider's client SDK and returns who it belongs to. */
public interface OAuthTokenVerifier {

    /** @throws InvalidCredentialsException if the token is invalid, expired or for another app */
    OAuthIdentity verify(String token);
}
