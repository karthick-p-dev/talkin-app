package com.talkin.users;

import com.talkin.auth.JwtUtil;
import io.jsonwebtoken.JwtException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/users/{id}/follow")
public class FollowController {

    private final FollowService service;
    private final JwtUtil jwt;

    public FollowController(FollowService service, JwtUtil jwt) {
        this.service = service;
        this.jwt = jwt;
    }

    @PostMapping
    public ResponseEntity<?> follow(@PathVariable Long id,
                                    @RequestHeader(value = "Authorization", required = false) String auth) {
        Long me = caller(auth);
        if (me == null) return unauthorized();
        return ResponseEntity.ok(service.follow(me, id));
    }

    @DeleteMapping
    public ResponseEntity<?> unfollow(@PathVariable Long id,
                                      @RequestHeader(value = "Authorization", required = false) String auth) {
        Long me = caller(auth);
        if (me == null) return unauthorized();
        return ResponseEntity.ok(service.unfollow(me, id));
    }

    private Long caller(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) return null;
        try {
            return jwt.verify(auth.substring(7));
        } catch (JwtException | IllegalArgumentException e) {
            return null;
        }
    }

    private ResponseEntity<Map<String, String>> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "missing or invalid token", "code", "UNAUTHORIZED"));
    }

    @ExceptionHandler(SelfFollowException.class)
    public ResponseEntity<Map<String, String>> handleSelf(SelfFollowException ex) {
        return ResponseEntity.badRequest()
                .body(Map.of("error", ex.getMessage(), "code", "SELF_FOLLOW"));
    }
}
