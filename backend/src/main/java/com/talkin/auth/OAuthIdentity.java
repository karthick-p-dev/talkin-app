package com.talkin.auth;

/** Verified identity from an OAuth provider. email and name may be null. */
public record OAuthIdentity(String subject, String email, String name) {}
