package com.talkin.auth;

import com.talkin.users.User;
import com.talkin.users.UserAuth;
import com.talkin.users.UserAuthRepository;
import com.talkin.users.UserRepository;
import org.springframework.transaction.annotation.Transactional;

import java.util.concurrent.ThreadLocalRandom;

/**
 * Shared find-or-create flow for OAuth providers. A subclass only names the provider
 * and supplies the verifier. Accounts are never linked by email, so a provider that
 * reports someone else's email cannot take over an existing account.
 */
public abstract class OAuthAuthProvider implements AuthProvider {

    private final OAuthTokenVerifier verifier;
    private final UserRepository userRepo;
    private final UserAuthRepository authRepo;

    protected OAuthAuthProvider(OAuthTokenVerifier verifier, UserRepository userRepo, UserAuthRepository authRepo) {
        this.verifier = verifier;
        this.userRepo = userRepo;
        this.authRepo = authRepo;
    }

    @Override
    @Transactional
    public User authenticate(String identifier, String credential) {
        OAuthIdentity identity = verifier.verify(credential);
        return authRepo.findByProviderAndProviderIdentifier(providerName(), identity.subject())
                .map(UserAuth::getUser)
                .orElseGet(() -> createUser(identity));
    }

    private User createUser(OAuthIdentity identity) {
        User user = new User(uniqueUsername(identity), identity.email());
        if (identity.name() != null) {
            user.setDisplayName(identity.name());
        }
        userRepo.save(user);
        authRepo.save(new UserAuth(user, providerName(), identity.subject(), null));
        return user;
    }

    private String uniqueUsername(OAuthIdentity identity) {
        String seed = identity.name() != null ? identity.name()
                : identity.email() != null ? identity.email().split("@")[0]
                : providerName();
        String base = seed.toLowerCase().replaceAll("[^a-z0-9_]", "");
        if (base.isEmpty()) {
            base = providerName();
        }
        if (base.length() > 30) {
            base = base.substring(0, 30);
        }
        String candidate;
        do {
            candidate = base + ThreadLocalRandom.current().nextInt(10000, 100000);
        } while (userRepo.existsByUsername(candidate));
        return candidate;
    }
}
