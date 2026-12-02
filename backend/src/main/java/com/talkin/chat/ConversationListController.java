package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/conversations")
public class ConversationListController {

    private final ConversationListService service;

    public ConversationListController(ConversationListService service) {
        this.service = service;
    }

    @GetMapping
    public List<ConversationListService.ConversationSummary> list(
            @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId) {
        return service.list(userId);
    }
}
