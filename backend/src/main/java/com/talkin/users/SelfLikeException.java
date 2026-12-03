package com.talkin.users;

public class SelfLikeException extends RuntimeException {
    public SelfLikeException() { super("cannot like yourself"); }
}
