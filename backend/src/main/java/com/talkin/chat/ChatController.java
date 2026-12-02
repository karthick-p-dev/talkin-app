package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/conversations/{conversationId}/messages")
public class ChatController {

    public record SendRequest(String body) {}
    public record MessageResponse(Long id, String body, Long senderId, Instant sentAt) {
        static MessageResponse of(Message m) {
            return new MessageResponse(m.getId(), m.getBody(), m.getSenderId(), m.getSentAt());
        }
    }

    private final ChatService service;

    public ChatController(ChatService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<MessageResponse> send(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                                @PathVariable Long conversationId,
                                                @RequestBody SendRequest request) {
        Message m = service.send(userId, conversationId, request.body());
        return ResponseEntity.status(HttpStatus.CREATED).body(MessageResponse.of(m));
    }

    @GetMapping
    public List<MessageResponse> list(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                      @PathVariable Long conversationId) {
        return service.list(userId, conversationId).stream().map(MessageResponse::of).toList();
    }

    @ExceptionHandler(ChatService.NotParticipantException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(ChatService.NotParticipantException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "NOT_PARTICIPANT"));
    }

    @ExceptionHandler(ChatService.BlockedException.class)
    public ResponseEntity<Map<String, String>> handleBlocked(ChatService.BlockedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "BLOCKED"));
    }

    @ExceptionHandler(ChatService.InvalidMessageException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(ChatService.InvalidMessageException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_MESSAGE"));
    }
}
