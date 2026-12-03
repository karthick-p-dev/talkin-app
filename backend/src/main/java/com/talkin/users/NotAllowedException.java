package com.talkin.users;

public class NotAllowedException extends RuntimeException {
    public NotAllowedException(String message) { super(message); }
}
