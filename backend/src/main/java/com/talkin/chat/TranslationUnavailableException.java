package com.talkin.chat;

public class TranslationUnavailableException extends RuntimeException {
    public TranslationUnavailableException(String message, Throwable cause) { super(message, cause); }
    public TranslationUnavailableException(String message) { super(message); }
}
