package com.talkin.chat;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice(assignableTypes = {TranslateController.class, TranslationController.class})
public class TranslationAdvice {

    @ExceptionHandler(TranslationUnavailableException.class)
    public ResponseEntity<Map<String, Object>> unavailable(TranslationUnavailableException ex) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("error", "Translation is not available right now", "code", "TRANSLATE_UNAVAILABLE"));
    }

    @ExceptionHandler(TranslationService.LimitReachedException.class)
    public ResponseEntity<Map<String, Object>> limit(TranslationService.LimitReachedException ex) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .body(Map.of("error", "Daily translation limit reached", "code", "TRANSLATE_LIMIT",
                        "limit", ex.getLimit(), "used", ex.getUsed()));
    }

    @ExceptionHandler(TranslationService.TooLongException.class)
    public ResponseEntity<Map<String, Object>> tooLong(TranslationService.TooLongException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "TOO_LONG"));
    }
}
