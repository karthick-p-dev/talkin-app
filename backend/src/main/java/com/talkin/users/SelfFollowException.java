package com.talkin.users;

public class SelfFollowException extends RuntimeException {
    public SelfFollowException() { super("cannot follow yourself"); }
}
