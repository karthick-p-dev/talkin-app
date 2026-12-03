package com.talkin.users;

public class FieldLockedException extends RuntimeException {
    private final String field;

    public FieldLockedException(String field) {
        super(field + " can only be changed once");
        this.field = field;
    }

    public String getField() { return field; }
}
