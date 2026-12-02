package com.talkin.auth;

import com.talkin.users.UserAuthRepository;
import com.talkin.users.UserRepository;
import org.springframework.stereotype.Component;

@Component
public class MetaAuthProvider extends OAuthAuthProvider {

    public MetaAuthProvider(MetaTokenVerifier verifier, UserRepository userRepo, UserAuthRepository authRepo) {
        super(verifier, userRepo, authRepo);
    }

    @Override
    public String providerName() {
        return "meta";
    }
}
