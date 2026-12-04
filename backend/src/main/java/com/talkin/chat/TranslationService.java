package com.talkin.chat;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HexFormat;

@Service
public class TranslationService {

    public static class MessageNotFoundException extends RuntimeException {
        public MessageNotFoundException() { super("Message not found"); }
    }

    public static class InvalidLanguageException extends RuntimeException {
        public InvalidLanguageException() { super("lang is required (e.g. es, pt-BR)"); }
    }

    public static class InvalidTextException extends RuntimeException {
        public InvalidTextException() { super("text is required (max 1000 characters)"); }
    }

    public static class TooLongException extends RuntimeException {
        public TooLongException() { super("text is too long (max 1000 characters)"); }
    }

    public static class LimitReachedException extends RuntimeException {
        private final int limit;
        private final int used;
        public LimitReachedException(int limit, int used) {
            super("Daily translation limit reached");
            this.limit = limit;
            this.used = used;
        }
        public int getLimit() { return limit; }
        public int getUsed() { return used; }
    }

    public static final int MAX_TEXT = 1000;

    private final TextTranslationCacheRepository textCache;
    private final TranslationUsageRepository usage;
    private final int dailyLimit;
    private final MessageRepository messages;
    private final ConversationParticipantRepository participants;
    private final TranslationCacheRepository cache;
    private final TranslationProvider provider;
    private final com.talkin.users.UserRepository users;

    public TranslationService(MessageRepository messages, ConversationParticipantRepository participants,
                              TranslationCacheRepository cache, TranslationProvider provider,
                              com.talkin.users.UserRepository users,
                              TextTranslationCacheRepository textCache, TranslationUsageRepository usage,
                              @Value("${talkin.translation.daily-chars:10000}") int dailyLimit) {
        this.textCache = textCache;
        this.usage = usage;
        this.dailyLimit = dailyLimit;
        this.users = users;
        this.messages = messages;
        this.participants = participants;
        this.cache = cache;
        this.provider = provider;
    }

    public record Result(String text, boolean translated, String reason) {
        public Result(String text, boolean translated) { this(text, translated, null); }
    }

    public Result translate(Long userId, Long messageId, String lang) {
        if (lang == null || lang.isBlank()) {
            lang = users.findById(userId)
                    .map(u -> u.getTranslateTo() != null && !u.getTranslateTo().isBlank() ? u.getTranslateTo() : u.getNativeLang())
                    .orElse(null);
        }
        if (lang == null || !lang.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?")) throw new InvalidLanguageException();
        Message m = messages.findById(messageId).orElseThrow(MessageNotFoundException::new);
        if (m.getBody() == null) throw new MessageNotFoundException();
        if (!participants.existsById(new ConversationParticipant.Key(m.getConversationId(), userId))) {
            throw new ChatService.NotParticipantException();
        }
        String key = lang.toLowerCase();
        var hit = cache.findById(new TranslationCache.Key(messageId, key));
        if (hit.isPresent()) return new Result(hit.get().getTranslated(), true);
        requireWithinLimit(userId, m.getBody().length());
        try {
            String t = provider.translate(m.getBody(), key);
            cache.save(new TranslationCache(messageId, key, t));
            charge(userId, m.getBody().length());
            return new Result(t, true);
        } catch (TranslationQuotaExceededException e) {
            return new Result(m.getBody(), false);
        }
    }

    public Result translateText(Long userId, String text, String lang) {
        if (text == null || text.isBlank()) throw new InvalidTextException();
        if (text.length() > MAX_TEXT) throw new TooLongException();
        if (lang == null || !lang.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?")) throw new InvalidLanguageException();
        String key = lang.toLowerCase();
        String hash = sha256(text);
        var hit = textCache.findById(new TextTranslationCache.Key(hash, key));
        if (hit.isPresent()) return new Result(hit.get().getTranslated(), true);
        requireWithinLimit(userId, text.length());
        try {
            String t = provider.translate(text, key);
            textCache.save(new TextTranslationCache(hash, key, t));
            charge(userId, text.length());
            return new Result(t, true);
        } catch (TranslationQuotaExceededException e) {
            return new Result(text, false);
        }
    }

    public int usedToday(Long userId) {
        return usage.findById(new TranslationUsage.Key(userId, today())).map(TranslationUsage::getChars).orElse(0);
    }

    public int dailyLimit() { return dailyLimit; }


    private static LocalDate today() { return LocalDate.now(ZoneOffset.UTC); }

    private void requireWithinLimit(Long userId, int chars) {
        int used = usedToday(userId);
        if (used + chars > dailyLimit) throw new LimitReachedException(dailyLimit, used);
    }

    private synchronized void charge(Long userId, int chars) {
        var key = new TranslationUsage.Key(userId, today());
        var row = usage.findById(key).orElseGet(() -> new TranslationUsage(userId, today(), 0));
        row.setChars(row.getChars() + chars);
        usage.save(row);
    }

    private static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
