package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/messages/{messageId}/reaction")
public class ReactionController {

    public record ReactionRequest(String kind) {}

    private final ChatService service;

    public ReactionController(ChatService service) {
        this.service = service;
    }

    @PutMapping
    public ResponseEntity<Void> set(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                    @PathVariable Long messageId,
                                    @RequestBody ReactionRequest request) {
        service.react(userId, messageId, request.kind());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    public ResponseEntity<Void> remove(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                       @PathVariable Long messageId) {
        service.unreact(userId, messageId);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ChatService.NotParticipantException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(ChatService.NotParticipantException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "NOT_PARTICIPANT"));
    }

    @ExceptionHandler(TranslationService.MessageNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(TranslationService.MessageNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", ex.getMessage(), "code", "MESSAGE_NOT_FOUND"));
    }

    @ExceptionHandler(ChatService.InvalidMessageException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(ChatService.InvalidMessageException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_REACTION"));
    }
}
