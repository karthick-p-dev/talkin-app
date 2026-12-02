package com.talkin.auth;

/**
 * provider   = "email", "google", "meta"
 * identifier = email address (for "email"); ignored for OAuth providers
 * credential = password (for "email"); ID token from Google/Meta SDK (for OAuth)
 */
public record LoginRequest(String provider, String identifier, String credential) {}
