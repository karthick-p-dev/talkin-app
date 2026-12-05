package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import com.talkin.users.UserNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/conversations/{conversationId}/messages")
public class ChatController {

    public record SendRequest(String body, Long replyToId, String clientId, String voiceId, String imageId,
                              String originalBody, String originalLang) {}

    private final ChatService service;
    private final MessageMapper mapper;

    public ChatController(ChatService service, MessageMapper mapper) {
        this.service = service;
        this.mapper = mapper;
    }

    @PostMapping
    public ResponseEntity<MessageMapper.MessageResponse> send(
            @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
            @PathVariable Long conversationId,
            @RequestBody SendRequest request) {
        var result = service.send(userId, conversationId, request.body(), request.replyToId(), request.clientId(), request.voiceId(),
                request.imageId(), request.originalBody(), request.originalLang());
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(mapper.map(userId, List.of(result.message())).get(0));
    }

    @GetMapping
    public List<MessageMapper.MessageResponse> list(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                                    @PathVariable Long conversationId,
                                                    @RequestParam(required = false) Long after,
                                                    @RequestParam(required = false) Long before,
                                                    @RequestParam(required = false) Integer limit) {
        return mapper.map(userId, service.list(userId, conversationId, after, before, limit));
    }

    @ExceptionHandler(ChatService.NotParticipantException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(ChatService.NotParticipantException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "NOT_PARTICIPANT"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleGone(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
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
