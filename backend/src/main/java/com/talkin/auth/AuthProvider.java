package com.talkin.auth;

import com.talkin.users.User;

/**
 * Pluggable authentication provider.
 * Each provider verifies a credential and returns the matching User,
 * creating one if this is a first-time OAuth sign-in.
 *
 * Implementations: EmailPasswordAuthProvider, GoogleAuthProvider (V2), MetaAuthProvider (V2)
 */
public interface AuthProvider {

    /** Provider name as stored in user_auth.provider e.g. "email", "google", "meta" */
    String providerName();

    /**
     * Verify the credential and return the authenticated User.
     * For "email": credential is the plaintext password; identifier is the email.
     * For "google"/"meta": credential is the ID token from the client; identifier is ignored.
     *
     * @throws InvalidCredentialsException if credential is wrong or token invalid
     */
    User authenticate(String identifier, String credential);
}
