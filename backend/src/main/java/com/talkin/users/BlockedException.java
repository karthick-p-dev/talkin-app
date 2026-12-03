package com.talkin.users;

public class BlockedException extends RuntimeException {
    public BlockedException() { super("You cannot view this profile"); }
}
