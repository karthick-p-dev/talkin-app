package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/messages/{messageId}")
public class MessageController {

    public record EditRequest(String body) {}

    private final ChatService service;
    private final MessageMapper mapper;

    public MessageController(ChatService service, MessageMapper mapper) {
        this.service = service;
        this.mapper = mapper;
    }

    @PatchMapping
    public MessageMapper.MessageResponse edit(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                              @PathVariable Long messageId,
                                              @RequestBody EditRequest request) {
        Message m = service.edit(userId, messageId, request.body());
        return mapper.map(userId, List.of(m)).get(0);
    }

    @DeleteMapping
    public ResponseEntity<Void> delete(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                       @PathVariable Long messageId,
                                       @RequestParam(name = "for", required = false) String scope) {
        service.delete(userId, messageId, scope);
        return ResponseEntity.noContent().build();
    }
}
