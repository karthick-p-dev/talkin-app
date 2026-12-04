package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class TranslateController {

    public record TranslateRequest(String text, String target, String lang) {}

    public record TranslateResponse(String translated, boolean isTranslated, String reason) {}

    public record UsageResponse(int usedToday, int limit) {}

    private final TranslationService service;

    public TranslateController(TranslationService service) {
        this.service = service;
    }

    @PostMapping("/api/translate")
    public TranslateResponse translate(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                       @RequestBody TranslateRequest req) {
        var r = service.translateText(userId, req.text(), req.target() != null ? req.target() : req.lang());
        return new TranslateResponse(r.text(), r.translated(), r.reason());
    }

    @GetMapping("/api/users/me/translation-usage")
    public UsageResponse usage(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId) {
        return new UsageResponse(service.usedToday(userId), service.dailyLimit());
    }

    @ExceptionHandler(TranslationService.InvalidLanguageException.class)
    public ResponseEntity<Map<String, String>> handleLang(TranslationService.InvalidLanguageException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_LANG"));
    }

    @ExceptionHandler(TranslationService.InvalidTextException.class)
    public ResponseEntity<Map<String, String>> handleText(TranslationService.InvalidTextException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_TEXT"));
    }
}
