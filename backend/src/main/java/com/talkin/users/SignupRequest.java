package com.talkin.users;

/**
 * Email/password sign-up. OAuth sign-up goes through /api/auth/login
 * with provider=google or provider=meta (find-or-create).
 */
public record SignupRequest(String username, String email, String password) {}
