package com.talkin.chat;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

@Component
public class InProcessChatEvents implements ChatEvents {

    private final List<Consumer<ChatEvent>> subscribers = new CopyOnWriteArrayList<>();

    public void subscribe(Consumer<ChatEvent> subscriber) {
        subscribers.add(subscriber);
    }

    public void clearSubscribers() {
        subscribers.clear();
    }

    @Override
    public void publish(ChatEvent event) {
        for (Consumer<ChatEvent> s : subscribers) {
            try {
                s.accept(event);
            } catch (RuntimeException ignored) {
                // one bad subscriber must not break sending
            }
        }
    }
}
