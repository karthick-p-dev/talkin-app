package com.talkin.chat;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.security.Principal;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;

@Controller
public class ChatSocketBridge {

    public record TypingMessage(Long conversationId, boolean typing) {}

    private final InProcessChatEvents events;
    private final SimpMessagingTemplate template;
    private final PresenceService presence;
    private final ChatService chat;
    private final ThreadPoolTaskScheduler scheduler;
    private final long typingExpiryMs;

    private final Set<String> sessions = ConcurrentHashMap.newKeySet();
    private final Map<String, ScheduledFuture<?>> typingTimers = new ConcurrentHashMap<>();

    public ChatSocketBridge(InProcessChatEvents events, SimpMessagingTemplate template, PresenceService presence,
                            ChatService chat,
                            @org.springframework.beans.factory.annotation.Qualifier("wsScheduler") ThreadPoolTaskScheduler scheduler,
                            @Value("${talkin.ws.typing-expiry-ms:5000}") long typingExpiryMs) {
        this.events = events;
        this.template = template;
        this.presence = presence;
        this.chat = chat;
        this.scheduler = scheduler;
        this.typingExpiryMs = typingExpiryMs;
    }

    @PostConstruct
    void register() {
        events.subscribePermanent(this::onEvent);
    }

    @MessageMapping("/typing")
    public void typing(Principal user, TypingMessage msg) {
        chat.typing(Long.valueOf(user.getName()), msg.conversationId(), msg.typing());
    }

    @EventListener
    public void onConnected(SessionConnectedEvent e) {
        Long userId = userOf(e.getUser());
        String sid = StompHeaderAccessor.wrap(e.getMessage()).getSessionId();
        if (userId != null && sid != null && sessions.add(sid)) presence.connected(userId);
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent e) {
        Long userId = userOf(e.getUser());
        if (userId != null && sessions.remove(e.getSessionId())) presence.disconnected(userId);
    }

    private static Long userOf(Principal p) {
        return p == null ? null : Long.valueOf(p.getName());
    }

    void onEvent(ChatEvent event) {
        if (ChatEvent.TYPING.equals(event.type())) trackTyping(event);
        Runnable deliver = () -> deliver(event);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { deliver.run(); }
            });
        } else {
            deliver.run();
        }
    }

    private void deliver(ChatEvent event) {
        Map<String, Object> body = new HashMap<>();
        body.put("type", event.type());
        body.put("conversationId", event.conversationId());
        body.put("payload", event.data());
        for (Long id : event.recipientIds()) {
            template.convertAndSendToUser(String.valueOf(id), "/queue/events", body);
        }
    }

    private void trackTyping(ChatEvent event) {
        String key = event.conversationId() + ":" + event.actorId();
        ScheduledFuture<?> old = typingTimers.remove(key);
        if (old != null) old.cancel(false);
        if (!Boolean.TRUE.equals(event.data().get("typing"))) return;
        ChatEvent stop = new ChatEvent(ChatEvent.TYPING, event.conversationId(), event.actorId(),
                event.recipientIds(), Map.of("userId", event.actorId(), "typing", false));
        typingTimers.put(key, scheduler.schedule(() -> {
            typingTimers.remove(key);
            events.publish(stop);
        }, java.time.Instant.now().plus(Duration.ofMillis(typingExpiryMs))));
    }
}
