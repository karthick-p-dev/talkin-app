package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class LikeVisitController {

    private final LikeVisitService service;

    public LikeVisitController(LikeVisitService service) {
        this.service = service;
    }

    @PutMapping("/{id}/like")
    public Map<String, Object> like(@PathVariable Long id, @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return service.like(me, id);
    }

    @DeleteMapping("/{id}/like")
    public Map<String, Object> unlike(@PathVariable Long id, @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return service.unlike(me, id);
    }

    @GetMapping("/me/likes")
    public List<TimedUser> likes(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                 @RequestParam(defaultValue = "0") int page,
                                 @RequestParam(defaultValue = "20") int size) {
        return service.likers(me, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    @GetMapping("/me/visitors")
    public List<TimedUser> visitors(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                    @RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "20") int size) {
        return service.visitors(me, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    @GetMapping("/me/visited")
    public List<TimedUser> visited(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                   @RequestParam(defaultValue = "0") int page,
                                   @RequestParam(defaultValue = "20") int size) {
        return service.visited(me, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    @ExceptionHandler(SelfLikeException.class)
    public ResponseEntity<Map<String, String>> handleSelf(SelfLikeException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage(), "code", "SELF_LIKE"));
    }

    @ExceptionHandler(BlockedException.class)
    public ResponseEntity<Map<String, String>> handleBlocked(BlockedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", ex.getMessage(), "code", "BLOCKED"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }
}
