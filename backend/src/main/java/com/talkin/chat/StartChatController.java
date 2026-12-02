package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import com.talkin.users.UserNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/conversations")
public class StartChatController {

    public record StartRequest(Long userId) {}
    public record StartResponse(Long id) {}

    private final StartChatService service;

    public StartChatController(StartChatService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<StartResponse> start(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                               @RequestBody StartRequest request) {
        StartChatService.Started s = service.start(me, request.userId());
        return ResponseEntity.status(s.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(new StartResponse(s.conversationId()));
    }

    @ExceptionHandler(StartChatService.SelfChatException.class)
    public ResponseEntity<Map<String, String>> handleSelf(StartChatService.SelfChatException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage(), "code", "SELF_CHAT"));
    }

    @ExceptionHandler(ChatService.BlockedException.class)
    public ResponseEntity<Map<String, String>> handleBlocked(ChatService.BlockedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "BLOCKED"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }
}
