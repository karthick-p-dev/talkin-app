package com.talkin.rooms;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;

/** Pushes room events to /user/queue/rooms, after the surrounding transaction commits. */
@Component
public class RoomEvents {

    public static final String MESSAGE = "room.message";
    public static final String MEMBER_JOINED = "room.member_joined";
    public static final String MEMBER_LEFT = "room.member_left";
    public static final String ROLE_CHANGED = "room.role_changed";
    public static final String HAND_RAISED = "room.hand_raised";
    public static final String HAND_LOWERED = "room.hand_lowered";
    public static final String SEAT_FREE = "room.seat_free";
    public static final String UPDATED = "room.updated";
    public static final String ENDED = "room.ended";
    public static final String EXPIRING = "room.expiring";
    public static final String REMOVED = "room.removed";
    public static final String MIC = "room.mic";
    public static final String SIGNAL = "room.signal";

    private final SimpMessagingTemplate template;

    public RoomEvents(SimpMessagingTemplate template) {
        this.template = template;
    }

    public void send(String type, Long roomId, Map<String, Object> payload, Collection<Long> recipients) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", type);
        body.put("roomId", roomId);
        body.put("payload", payload);
        Runnable deliver = () -> {
            for (Long id : recipients) {
                try {
                    template.convertAndSendToUser(String.valueOf(id), "/queue/rooms", body);
                } catch (RuntimeException ignored) {
                    // one broken socket must not break the others
                }
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { deliver.run(); }
            });
        } else {
            deliver.run();
        }
    }
}
