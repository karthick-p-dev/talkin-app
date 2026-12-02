package com.talkin.chat;

public class TranslationQuotaExceededException extends RuntimeException {
    public TranslationQuotaExceededException(String message) { super(message); }
}
