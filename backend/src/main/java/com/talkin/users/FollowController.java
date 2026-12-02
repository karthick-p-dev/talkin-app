package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/users/{id}/follow")
public class FollowController {

    private final FollowService service;

    public FollowController(FollowService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<?> follow(@PathVariable Long id,
                                    @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return ResponseEntity.ok(service.follow(me, id));
    }

    @DeleteMapping
    public ResponseEntity<?> unfollow(@PathVariable Long id,
                                      @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return ResponseEntity.ok(service.unfollow(me, id));
    }

    @ExceptionHandler(SelfFollowException.class)
    public ResponseEntity<Map<String, String>> handleSelf(SelfFollowException ex) {
        return ResponseEntity.badRequest()
                .body(Map.of("error", ex.getMessage(), "code", "SELF_FOLLOW"));
    }
}
