package com.talkin.auth;

import com.talkin.users.User;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AuthService {

    private final Map<String, AuthProvider> providers;
    private final JwtUtil jwtUtil;

    // Spring injects all AuthProvider beans; we index them by providerName()
    public AuthService(List<AuthProvider> providers, JwtUtil jwtUtil) {
        this.providers = providers.stream()
                .collect(Collectors.toMap(AuthProvider::providerName, Function.identity()));
        this.jwtUtil = jwtUtil;
    }

    public LoginResponse login(LoginRequest request) {
        AuthProvider provider = providers.get(request.provider());
        if (provider == null) {
            throw new UnsupportedProviderException(request.provider());
        }
        User user = provider.authenticate(request.identifier(), request.credential());
        return new LoginResponse(jwtUtil.generate(user.getId()));
    }
}
