package com.talkin.chat;

import java.util.List;
import java.util.Map;

public record ChatEvent(String type, Long conversationId, Long actorId, List<Long> recipientIds,
                        Map<String, Object> data) {

    public static final String MESSAGE_NEW = "message.new";
    public static final String MESSAGE_EDITED = "message.edited";
    public static final String MESSAGE_DELETED = "message.deleted";
    public static final String REACTION_CHANGED = "reaction.changed";
    public static final String RECEIPT_DELIVERED = "receipt.delivered";
    public static final String RECEIPT_READ = "receipt.read";
    public static final String TYPING = "typing";
    public static final String PRESENCE = "presence";
    public static final String CALL_INCOMING = "call.incoming";
    public static final String CALL_STATE = "call.state";
    public static final String CALL_SIGNAL = "call.signal";
}
