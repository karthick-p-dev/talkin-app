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
    public List<ConversationListService.ConversationSummary> list(
            @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId) {
        return service.list(userId);
    }

    @PostMapping("/{conversationId}/read")
    public ResponseEntity<Void> read(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                     @PathVariable Long conversationId) {
        chat.markRead(userId, conversationId);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ChatService.NotParticipantException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(ChatService.NotParticipantException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "NOT_PARTICIPANT"));
    }
}
