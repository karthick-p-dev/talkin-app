package com.talkin.auth;

import com.talkin.users.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AuthService {

    private final Map<String, AuthProvider> providers;
    private final RefreshTokenService refreshTokens;

    // Spring injects all AuthProvider beans; we index them by providerName()
    public AuthService(List<AuthProvider> providers, RefreshTokenService refreshTokens) {
        this.providers = providers.stream()
                .collect(Collectors.toMap(AuthProvider::providerName, Function.identity()));
        this.refreshTokens = refreshTokens;
    }

    @Transactional
    public LoginResponse login(LoginRequest request) {
        AuthProvider provider = providers.get(request.provider());
        if (provider == null) {
            throw new UnsupportedProviderException(request.provider());
        }
        User user = provider.authenticate(request.identifier(), request.credential());
        String reactivated = null;
        if (user.getDeleteRequestedAt() != null) reactivated = "delete";
        else if (user.getHibernatedAt() != null) reactivated = "hibernate";
        user.setDeleteRequestedAt(null);
        user.setHibernatedAt(null);
        LoginResponse tokens = refreshTokens.issue(user.getId());
        return new LoginResponse(tokens.token(), tokens.refreshToken(), reactivated);
    }

    public LoginResponse refresh(String refreshToken) {
        return refreshTokens.rotate(refreshToken);
    }

    public void logout(String refreshToken) {
        refreshTokens.revoke(refreshToken);
    }
}
