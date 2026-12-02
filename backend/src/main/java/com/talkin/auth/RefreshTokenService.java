package com.talkin.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class RefreshTokenService {

    private final SecureRandom random = new SecureRandom();
    private final RefreshTokenRepository repo;
    private final JwtUtil jwtUtil;
    private final Duration ttl;

    public RefreshTokenService(RefreshTokenRepository repo, JwtUtil jwtUtil,
                               @Value("${talkin.jwt.refresh-expiry-days:30}") long days) {
        this.repo = repo;
        this.jwtUtil = jwtUtil;
        this.ttl = Duration.ofDays(days);
    }

    @Transactional
    public LoginResponse issue(Long userId) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        repo.save(new RefreshToken(userId, hash(raw), Instant.now().plus(ttl)));
        return new LoginResponse(jwtUtil.generate(userId), raw);
    }

    @Transactional
    public LoginResponse rotate(String raw) {
        RefreshToken stored = find(raw);
        stored.revoke();
        return issue(stored.getUserId());
    }

    @Transactional
    public void revoke(String raw) {
        if (raw == null) return;
        repo.findByTokenHash(hash(raw)).ifPresent(RefreshToken::revoke);
    }

    private RefreshToken find(String raw) {
        if (raw == null) throw new InvalidCredentialsException();
        RefreshToken stored = repo.findByTokenHash(hash(raw))
                .orElseThrow(() -> new InvalidCredentialsException());
        if (stored.isRevoked() || stored.getExpiresAt().isBefore(Instant.now())) {
            throw new InvalidCredentialsException();
        }
        return stored;
    }

    private static String hash(String raw) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
