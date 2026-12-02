package com.talkin.auth;

import com.talkin.users.User;
import com.talkin.users.UserAuth;
import com.talkin.users.UserAuthRepository;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class EmailPasswordAuthProvider implements AuthProvider {

    private final UserAuthRepository authRepo;
    private final BCryptPasswordEncoder encoder;

    public EmailPasswordAuthProvider(UserAuthRepository authRepo) {
        this.authRepo = authRepo;
        this.encoder  = new BCryptPasswordEncoder(12);
    }

    @Override
    public String providerName() {
        return "email";
    }

    @Override
    public User authenticate(String email, String password) {
        return authRepo.findByProviderAndProviderIdentifier("email", email)
                .filter(ua -> encoder.matches(password, ua.getSecretHash()))
                .map(UserAuth::getUser)
                .orElseThrow(InvalidCredentialsException::new);
    }
}
