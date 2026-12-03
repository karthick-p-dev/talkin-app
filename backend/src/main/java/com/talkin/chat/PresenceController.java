package com.talkin.chat;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.web.bind.annotation.*;

@RestController
public class PresenceController {

    private final PresenceService presence;

    public PresenceController(PresenceService presence) {
        this.presence = presence;
    }

    @GetMapping("/api/users/{userId}/presence")
    public PresenceService.Presence get(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long viewerId,
                                         @PathVariable Long userId) {
        return presence.view(viewerId, userId);
    }
}
