package com.talkin.chat;

import jakarta.persistence.*;

import java.io.Serializable;
import java.util.Objects;

@Entity
@Table(name = "translation_cache")
@IdClass(TranslationCache.Key.class)
public class TranslationCache {

    public static class Key implements Serializable {
        private Long messageId;
        private String lang;

        public Key() {}
        public Key(Long messageId, String lang) { this.messageId = messageId; this.lang = lang; }

        @Override public boolean equals(Object o) {
            return o instanceof Key k && Objects.equals(messageId, k.messageId) && Objects.equals(lang, k.lang);
        }
        @Override public int hashCode() { return Objects.hash(messageId, lang); }
    }

    @Id
    @Column(name = "message_id")
    private Long messageId;

    @Id
    @Column(length = 10)
    private String lang;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String translated;

    protected TranslationCache() {}

    public TranslationCache(Long messageId, String lang, String translated) {
        this.messageId = messageId;
        this.lang = lang;
        this.translated = translated;
    }

    public String getTranslated() { return translated; }
}
