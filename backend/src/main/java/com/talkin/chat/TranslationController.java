package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/messages/{messageId}/translation")
public class TranslationController {

    public record TranslationResponse(String translated, boolean isTranslated, String reason) {}

    private final TranslationService service;

    public TranslationController(TranslationService service) {
        this.service = service;
    }

    @GetMapping
    public TranslationResponse get(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                   @PathVariable Long messageId,
                                   @RequestParam(required = false) String lang,
                                   @RequestParam(required = false) String target) {
        var r = service.translate(userId, messageId, lang != null ? lang : target);
        return new TranslationResponse(r.text(), r.translated(), r.reason());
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

    @ExceptionHandler(TranslationService.InvalidLanguageException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(TranslationService.InvalidLanguageException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_LANG"));
    }
}
