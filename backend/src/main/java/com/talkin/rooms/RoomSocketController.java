package com.talkin.rooms;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/** Of two seated people, the one with the later joinedAt (tie: higher userId) sends the offer. */
@Controller
public class RoomSocketController {

    public record SignalMessage(Long roomId, Long to, String kind, JsonNode data) {}

    private final RoomService service;

    public RoomSocketController(RoomService service) {
        this.service = service;
    }

    @MessageMapping("/room.signal")
    public void signal(Principal user, SignalMessage msg) {
        service.relay(Long.valueOf(user.getName()), msg.roomId(), msg.to(), msg.kind(), msg.data());
    }
}
