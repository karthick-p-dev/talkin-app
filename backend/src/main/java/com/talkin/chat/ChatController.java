package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import com.talkin.users.UserNotFoundException;
import com.talkin.users.UserRepository;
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
    public record ReactionView(Long userId, String kind) {}
    public record MessageResponse(Long id, String body, Long senderId, Instant sentAt, String senderName,
                                  List<ReactionView> reactions) {}

    private final ChatService service;
    private final UserRepository users;

    public ChatController(ChatService service, UserRepository users) {
        this.service = service;
        this.users = users;
    }

    private MessageResponse of(Message m, List<MessageReaction> rs) {
        String name = users.findById(m.getSenderId())
                .map(u -> u.getDisplayName() == null || u.getDisplayName().isBlank() ? u.getUsername() : u.getDisplayName())
                .orElse("Deleted user");
        return new MessageResponse(m.getId(), m.getBody(), m.getSenderId(), m.getSentAt(), name,
                rs.stream().map(r -> new ReactionView(r.getUserId(), r.getKind())).toList());
    }

    @PostMapping
    public ResponseEntity<MessageResponse> send(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                                @PathVariable Long conversationId,
                                                @RequestBody SendRequest request) {
        Message m = service.send(userId, conversationId, request.body());
        return ResponseEntity.status(HttpStatus.CREATED).body(of(m, List.of()));
    }

    @GetMapping
    public List<MessageResponse> list(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                      @PathVariable Long conversationId,
                                      @RequestParam(required = false) Long after) {
        List<Message> msgs = service.list(userId, conversationId, after);
        var rs = service.reactionsFor(msgs);
        return msgs.stream().map(m -> of(m, rs.getOrDefault(m.getId(), List.of()))).toList();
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
