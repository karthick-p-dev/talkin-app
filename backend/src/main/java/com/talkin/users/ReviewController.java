package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/users/{id}")
public class ReviewController {

    private final ReviewService service;

    public ReviewController(ReviewService service) {
        this.service = service;
    }

    @PutMapping("/review")
    public ReviewResponse put(@PathVariable Long id,
                              @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                              @RequestBody ReviewRequest body) {
        return service.put(me, id, body);
    }

    @DeleteMapping("/review")
    public ResponseEntity<Void> delete(@PathVariable Long id,
                                       @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        service.delete(me, id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/reviews")
    public List<ReviewResponse> list(@PathVariable Long id,
                                     @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                     @RequestParam(defaultValue = "0") int page,
                                     @RequestParam(defaultValue = "20") int size) {
        return service.list(me, id, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    @ExceptionHandler(InvalidReviewException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(InvalidReviewException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage(), "code", ex.getCode()));
    }

    @ExceptionHandler(NotAllowedException.class)
    public ResponseEntity<Map<String, String>> handleNotAllowed(NotAllowedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "NOT_ALLOWED"));
    }

    @ExceptionHandler(BlockedException.class)
    public ResponseEntity<Map<String, String>> handleBlocked(BlockedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "BLOCKED"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }
}
