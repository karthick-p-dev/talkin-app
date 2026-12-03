package com.talkin.auth;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record LoginResponse(String token, String refreshToken, String reactivated) {
    public LoginResponse(String token, String refreshToken) { this(token, refreshToken, null); }
}
