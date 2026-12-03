package com.talkin.chat;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

@Component
public class InProcessChatEvents implements ChatEvents {

    private final List<Consumer<ChatEvent>> subscribers = new CopyOnWriteArrayList<>();

    private final List<Consumer<ChatEvent>> permanent = new CopyOnWriteArrayList<>();

    public void subscribe(Consumer<ChatEvent> subscriber) {
        subscribers.add(subscriber);
    }

    public void subscribePermanent(Consumer<ChatEvent> subscriber) {
        permanent.add(subscriber);
    }

    public void clearSubscribers() {
        subscribers.clear();
    }

    @Override
    public void publish(ChatEvent event) {
        List<Consumer<ChatEvent>> all = new java.util.ArrayList<>(permanent);
        all.addAll(subscribers);
        for (Consumer<ChatEvent> s : all) {
            try {
                s.accept(event);
            } catch (RuntimeException ignored) {
                // one bad subscriber must not break sending
            }
        }
    }
}
