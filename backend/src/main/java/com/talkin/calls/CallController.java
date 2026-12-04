package com.talkin.calls;

import com.talkin.auth.JwtAuthFilter;
import com.talkin.chat.ChatService;
import com.talkin.users.UserNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/calls")
public class CallController {

    public record StartRequest(Long userId) {}
    public record StartResponse(Long callId, Long conversationId, List<CallService.IceServer> iceServers) {}

    private final CallService service;

    public CallController(CallService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<?> start(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                   @RequestBody StartRequest request) {
        CallService.Started s = service.start(me, request.userId());
        Call c = s.call();
        if (s.calleeBusy()) {
            Map<String, Object> body = new HashMap<>();
            body.put("error", "The other person is in another call");
            body.put("code", "CALLEE_BUSY");
            body.put("callId", c.getId());
            body.put("conversationId", c.getConversationId());
            return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new StartResponse(c.getId(), c.getConversationId(), service.iceServers()));
    }

    @GetMapping("/active")
    public ResponseEntity<CallService.CallView> active(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return service.active(me).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping("/{id}/accept")
    public CallService.CallView accept(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.view(service.accept(me, id));
    }

    @PostMapping("/{id}/decline")
    public CallService.CallView decline(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.view(service.decline(me, id));
    }

    @PostMapping("/{id}/cancel")
    public CallService.CallView cancel(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.view(service.cancel(me, id));
    }

    @PostMapping("/{id}/end")
    public CallService.CallView end(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.view(service.end(me, id));
    }

    @PostMapping("/{id}/failed")
    public CallService.CallView failed(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.view(service.failed(me, id));
    }

    @ExceptionHandler(ChatService.ApiException.class)
    public ResponseEntity<Map<String, String>> api(ChatService.ApiException ex) {
        return ResponseEntity.status(ex.getStatus()).body(Map.of("error", ex.getMessage(), "code", ex.getCode()));
    }

    @ExceptionHandler(ChatService.BlockedException.class)
    public ResponseEntity<Map<String, String>> blocked(ChatService.BlockedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", ex.getMessage(), "code", "BLOCKED"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> noUser(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }
}
