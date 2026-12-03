package com.talkin.chat;

import jakarta.persistence.*;

import java.io.Serializable;
import java.time.LocalDate;
import java.util.Objects;

@Entity
@Table(name = "translation_usage")
@IdClass(TranslationUsage.Key.class)
public class TranslationUsage {

    public static class Key implements Serializable {
        private Long userId;
        private LocalDate day;

        public Key() {}
        public Key(Long userId, LocalDate day) { this.userId = userId; this.day = day; }

        @Override public boolean equals(Object o) {
            return o instanceof Key k && Objects.equals(userId, k.userId) && Objects.equals(day, k.day);
        }
        @Override public int hashCode() { return Objects.hash(userId, day); }
    }

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Id
    @Column(name = "usage_day")
    private LocalDate day;

    @Column(nullable = false)
    private int chars;

    protected TranslationUsage() {}

    public TranslationUsage(Long userId, LocalDate day, int chars) {
        this.userId = userId;
        this.day = day;
        this.chars = chars;
    }

    public int getChars() { return chars; }
    public void setChars(int chars) { this.chars = chars; }
}
