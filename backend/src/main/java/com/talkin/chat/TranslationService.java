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
    private final com.talkin.users.UserRepository users;

    public TranslationService(MessageRepository messages, ConversationParticipantRepository participants,
                              TranslationCacheRepository cache, TranslationProvider provider,
                              com.talkin.users.UserRepository users) {
        this.users = users;
        this.messages = messages;
        this.participants = participants;
        this.cache = cache;
        this.provider = provider;
    }

    public record Result(String text, boolean translated) {}

    public Result translate(Long userId, Long messageId, String lang) {
        if (lang == null || lang.isBlank()) {
            lang = users.findById(userId)
                    .map(u -> u.getTranslateTo() != null && !u.getTranslateTo().isBlank() ? u.getTranslateTo() : u.getNativeLang())
                    .orElse(null);
        }
        if (lang == null || !lang.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?")) throw new InvalidLanguageException();
        Message m = messages.findById(messageId).orElseThrow(MessageNotFoundException::new);
        if (!participants.existsById(new ConversationParticipant.Key(m.getConversationId(), userId))) {
            throw new ChatService.NotParticipantException();
        }
        String key = lang.toLowerCase();
        var hit = cache.findById(new TranslationCache.Key(messageId, key));
        if (hit.isPresent()) return new Result(hit.get().getTranslated(), true);
        try {
            String t = provider.translate(m.getBody(), key);
            cache.save(new TranslationCache(messageId, key, t));
            return new Result(t, true);
        } catch (TranslationQuotaExceededException e) {
            return new Result(m.getBody(), false);
        }
    }
}
