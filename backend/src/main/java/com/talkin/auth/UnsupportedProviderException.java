package com.talkin.auth;

public class UnsupportedProviderException extends RuntimeException {
    public UnsupportedProviderException(String provider) {
        super("Auth provider not supported: " + provider);
    }
}
