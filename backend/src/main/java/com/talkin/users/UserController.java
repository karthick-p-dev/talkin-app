package com.talkin.users;

import com.talkin.auth.JwtUtil;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService service;
    private final ProfileService profiles;
    private final JwtUtil jwt;

    public UserController(UserService service, ProfileService profiles, JwtUtil jwt) {
        this.service = service;
        this.profiles = profiles;
        this.jwt = jwt;
    }

    // getRemoteAddr is rewritten only by the container's trusted-proxy valve; never read X-Forwarded-For here
    @GetMapping("/me")
    public ProfileResponse me(@RequestHeader(value = "Authorization", required = false) String auth,
                              HttpServletRequest request) {
        return profiles.get(userId(auth), request.getRemoteAddr());
    }

    @PutMapping("/me")
    public ProfileResponse updateMe(@RequestHeader(value = "Authorization", required = false) String auth,
                                    @RequestBody ProfileRequest body) {
        return profiles.update(userId(auth), body);
    }

    private Long userId(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) {
            throw new UnauthorizedException();
        }
        try {
            return jwt.verify(auth.substring(7));
        } catch (RuntimeException e) {
            throw new UnauthorizedException();
        }
    }

    @PostMapping("/signup")
    public ResponseEntity<SignupResponse> signup(@RequestBody SignupRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.signup(request));
    }

    @ExceptionHandler(DuplicateUsernameException.class)
    public ResponseEntity<Map<String, String>> handleDuplicateUsername(DuplicateUsernameException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", ex.getMessage(), "code", "DUPLICATE_USERNAME"));
    }

    @ExceptionHandler(DuplicateEmailException.class)
    public ResponseEntity<Map<String, String>> handleDuplicateEmail(DuplicateEmailException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", ex.getMessage(), "code", "DUPLICATE_EMAIL"));
    }

    @ExceptionHandler(UnauthorizedException.class)
    public ResponseEntity<Map<String, String>> handleUnauthorized(UnauthorizedException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "Missing or invalid token", "code", "UNAUTHORIZED"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }

    @ExceptionHandler(InvalidProfileException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(InvalidProfileException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_PROFILE"));
    }
}
