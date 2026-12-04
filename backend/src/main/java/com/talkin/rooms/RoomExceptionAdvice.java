package com.talkin.rooms;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice(assignableTypes = RoomController.class)
public class RoomExceptionAdvice {

    @ExceptionHandler(RoomException.class)
    public ResponseEntity<Map<String, String>> room(RoomException ex) {
        return ResponseEntity.status(ex.getStatus()).body(Map.of("error", ex.getMessage(), "code", ex.getCode()));
    }

    @ExceptionHandler(com.talkin.users.UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> noUser(com.talkin.users.UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> unreadable(HttpMessageNotReadableException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", "Request body is not valid", "code", "INVALID_REQUEST"));
    }
}
