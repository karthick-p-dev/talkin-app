package com.talkin.auth;

import com.talkin.users.UserAuthRepository;
import com.talkin.users.UserRepository;
import org.springframework.stereotype.Component;

@Component
public class GoogleAuthProvider extends OAuthAuthProvider {

    public GoogleAuthProvider(GoogleTokenVerifier verifier, UserRepository userRepo, UserAuthRepository authRepo) {
        super(verifier, userRepo, authRepo);
    }

    @Override
    public String providerName() {
        return "google";
    }
}
