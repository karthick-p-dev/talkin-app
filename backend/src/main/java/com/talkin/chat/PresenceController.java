package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.web.bind.annotation.*;

@RestController
public class PresenceController {

    private final PresenceService presence;

    public PresenceController(PresenceService presence) {
        this.presence = presence;
    }

    @GetMapping("/api/users/presence")
    public java.util.Map<Long, Boolean> bulk(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long viewerId,
                                              @RequestParam String ids) {
        java.util.Set<Long> parsed = new java.util.LinkedHashSet<>();
        try {
            for (String s : ids.split(",")) if (!s.isBlank()) parsed.add(Long.parseLong(s.trim()));
        } catch (NumberFormatException e) {
            throw new ChatService.ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "INVALID_IDS", "ids must be numbers");
        }
        if (parsed.size() > 100) {
            throw new ChatService.ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "TOO_MANY_IDS", "At most 100 ids");
        }
        return presence.bulkOnline(viewerId, parsed);
    }

    @GetMapping("/api/users/{userId}/presence")
    public PresenceService.Presence get(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long viewerId,
                                         @PathVariable Long userId) {
        return presence.view(viewerId, userId);
    }
}
