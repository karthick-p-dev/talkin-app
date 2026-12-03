package com.talkin.chat;

import jakarta.persistence.*;

import java.io.Serializable;
import java.util.Objects;

@Entity
@Table(name = "text_translation_cache")
@IdClass(TextTranslationCache.Key.class)
public class TextTranslationCache {

    public static class Key implements Serializable {
        private String textHash;
        private String lang;

        public Key() {}
        public Key(String textHash, String lang) { this.textHash = textHash; this.lang = lang; }

        @Override public boolean equals(Object o) {
            return o instanceof Key k && Objects.equals(textHash, k.textHash) && Objects.equals(lang, k.lang);
        }
        @Override public int hashCode() { return Objects.hash(textHash, lang); }
    }

    @Id
    @Column(name = "text_hash", length = 64)
    private String textHash;

    @Id
    @Column(length = 10)
    private String lang;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String translated;

    protected TextTranslationCache() {}

    public TextTranslationCache(String textHash, String lang, String translated) {
        this.textHash = textHash;
        this.lang = lang;
        this.translated = translated;
    }

    public String getTranslated() { return translated; }
}
