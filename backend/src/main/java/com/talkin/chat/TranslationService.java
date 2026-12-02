package com.talkin.chat;

import org.springframework.stereotype.Service;

@Service
public class TranslationService {

    public static class MessageNotFoundException extends RuntimeException {
        public MessageNotFoundException() { super("Message not found"); }
    }

    public static class InvalidLanguageException extends RuntimeException {
        public InvalidLanguageException() { super("lang is required (e.g. es, pt-BR)"); }
    }

    private final MessageRepository messages;
    private final ConversationParticipantRepository participants;
    private final TranslationCacheRepository cache;
    private final TranslationProvider provider;

    public TranslationService(MessageRepository messages, ConversationParticipantRepository participants,
                              TranslationCacheRepository cache, TranslationProvider provider) {
        this.messages = messages;
        this.participants = participants;
        this.cache = cache;
        this.provider = provider;
    }

    public String translate(Long userId, Long messageId, String lang) {
        if (lang == null || !lang.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?")) throw new InvalidLanguageException();
        Message m = messages.findById(messageId).orElseThrow(MessageNotFoundException::new);
        if (!participants.existsById(new ConversationParticipant.Key(m.getConversationId(), userId))) {
            throw new ChatService.NotParticipantException();
        }
        String key = lang.toLowerCase();
        return cache.findById(new TranslationCache.Key(messageId, key))
                .map(TranslationCache::getTranslated)
                .orElseGet(() -> {
                    String t = provider.translate(m.getBody(), key);
                    cache.save(new TranslationCache(messageId, key, t));
                    return t;
                });
    }
}
