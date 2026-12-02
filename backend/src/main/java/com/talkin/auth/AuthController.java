package com.talkin.auth;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService service;

    public AuthController(AuthService service) {
        this.service = service;
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@RequestBody LoginRequest request) {
        return ResponseEntity.ok(service.login(request));
    }

    @PostMapping("/refresh")
    public ResponseEntity<LoginResponse> refresh(@RequestBody RefreshRequest request) {
        return ResponseEntity.ok(service.refresh(request.refreshToken()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestBody RefreshRequest request) {
        service.logout(request.refreshToken());
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(InvalidCredentialsException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(InvalidCredentialsException ex) {
        return ResponseEntity.status(401)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_CREDENTIALS"));
    }

    @ExceptionHandler(UnsupportedProviderException.class)
    public ResponseEntity<Map<String, String>> handleUnsupported(UnsupportedProviderException ex) {
        return ResponseEntity.status(400)
                .body(Map.of("error", ex.getMessage(), "code", "UNSUPPORTED_PROVIDER"));
    }
}
