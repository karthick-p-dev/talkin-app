package com.talkin.calls;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Controller
public class CallSocketController {

    public record SignalMessage(Long callId, String kind, JsonNode data) {}

    private final CallService service;

    public CallSocketController(CallService service) {
        this.service = service;
    }

    @MessageMapping("/call.signal")
    public void signal(Principal user, SignalMessage msg) {
        service.relay(Long.valueOf(user.getName()), msg.callId(), msg.kind(), msg.data());
    }
}
