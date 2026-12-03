package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/conversations")
public class ConversationListController {

    private final ConversationListService service;
    private final ChatService chat;

    public ConversationListController(ConversationListService service, ChatService chat) {
        this.service = service;
        this.chat = chat;
    }

    @GetMapping
    public Object list(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                       @RequestParam(defaultValue = "false") boolean hidden,
                       @RequestParam(defaultValue = "false") boolean paged,
                       @RequestParam(required = false) Integer limit,
                       @RequestParam(required = false) java.time.Instant before,
                       @RequestParam(required = false) Long beforeId) {
        if (!paged && limit == null && before == null) return service.list(userId, hidden);
        return service.page(userId, hidden, limit, before, beforeId, paged);
    }

    @GetMapping("/{conversationId}")
    public ConversationListService.ConversationSummary one(
            @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId, @PathVariable Long conversationId) {
        return service.get(userId, conversationId);
    }

    @PostMapping("/{conversationId}/hide")
    public ResponseEntity<Void> hide(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                     @PathVariable Long conversationId) {
        chat.setHidden(userId, conversationId, true);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{conversationId}/unhide")
    public ResponseEntity<Void> unhide(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                       @PathVariable Long conversationId) {
        chat.setHidden(userId, conversationId, false);
        return ResponseEntity.noContent().build();
    }

    public record UpToRequest(Long upToId) {}
    public record TypingRequest(boolean typing) {}

    @PostMapping("/{conversationId}/read")
    public ResponseEntity<Void> read(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                     @PathVariable Long conversationId,
                                     @RequestBody(required = false) UpToRequest body) {
        chat.markRead(userId, conversationId, body == null ? null : body.upToId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{conversationId}/delivered")
    public ResponseEntity<Void> delivered(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                          @PathVariable Long conversationId,
                                          @RequestBody UpToRequest body) {
        chat.markDelivered(userId, conversationId, body.upToId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{conversationId}/typing")
    public ResponseEntity<Void> typing(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                       @PathVariable Long conversationId,
                                       @RequestBody TypingRequest body) {
        chat.typing(userId, conversationId, body.typing());
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ChatService.NotParticipantException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(ChatService.NotParticipantException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "NOT_PARTICIPANT"));
    }
}
