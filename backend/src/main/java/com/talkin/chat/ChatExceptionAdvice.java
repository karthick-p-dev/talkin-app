package com.talkin.chat;

import com.talkin.users.UserNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice(assignableTypes = {MessageController.class, PresenceController.class,
        ChatController.class, ConversationListController.class, ReactionController.class})
public class ChatExceptionAdvice {

    @ExceptionHandler(ChatService.ApiException.class)
    public ResponseEntity<Map<String, String>> api(ChatService.ApiException ex) {
        return ResponseEntity.status(ex.getStatus()).body(Map.of("error", ex.getMessage(), "code", ex.getCode()));
    }

    @ExceptionHandler(ChatService.WaitingForReplyException.class)
    public ResponseEntity<Map<String, Object>> waiting(ChatService.WaitingForReplyException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "WAITING_FOR_REPLY", "limit", ex.getLimit()));
    }

    @ExceptionHandler(ChatService.NotParticipantException.class)
    public ResponseEntity<Map<String, String>> notParticipant(ChatService.NotParticipantException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", ex.getMessage(), "code", "NOT_PARTICIPANT"));
    }

    @ExceptionHandler(ChatService.BlockedException.class)
    public ResponseEntity<Map<String, String>> blocked(ChatService.BlockedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", ex.getMessage(), "code", "BLOCKED"));
    }

    @ExceptionHandler(ChatService.InvalidMessageException.class)
    public ResponseEntity<Map<String, String>> invalid(ChatService.InvalidMessageException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", ex.getMessage(), "code", "INVALID_MESSAGE"));
    }

    @ExceptionHandler(TranslationService.MessageNotFoundException.class)
    public ResponseEntity<Map<String, String>> missing(TranslationService.MessageNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage(), "code", "MESSAGE_NOT_FOUND"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> noUser(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }
}
