package com.talkin.users;

public class InvalidReviewException extends RuntimeException {
    private final String code;
    public InvalidReviewException(String message, String code) { super(message); this.code = code; }
    public String getCode() { return code; }
}
