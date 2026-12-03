package com.talkin.users;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository     userRepo;
    private final UserAuthRepository authRepo;
    private final BCryptPasswordEncoder encoder;

    public UserService(UserRepository userRepo, UserAuthRepository authRepo) {
        this.userRepo  = userRepo;
        this.authRepo  = authRepo;
        this.encoder   = new BCryptPasswordEncoder(12); // cost factor 12
    }

    @Transactional
    public SignupResponse signup(SignupRequest request) {
        if (userRepo.existsByUsername(request.username())) {
            throw new DuplicateUsernameException(request.username());
        }
        if (authRepo.existsByProviderAndProviderIdentifier("email", request.email())) {
            throw new DuplicateEmailException(request.email());
        }
        User user = userRepo.save(new User(request.username(), request.email()));
        authRepo.save(new UserAuth(user, "email", request.email(), encoder.encode(request.password())));
        return new SignupResponse(user.getId(), user.getUsername(), user.getEmail());
    }

    @Transactional(readOnly = true)
    public java.util.List<UserSummary> search(String q) {
        String prefix = q.trim();
        if (prefix.isEmpty()) return java.util.List.of();
        return userRepo.findTop20ByUsernameStartingWithIgnoreCaseAndHibernatedAtIsNullAndDeleteRequestedAtIsNullOrderByUsernameAsc(prefix).stream()
                .map(u -> new UserSummary(u.getId(), u.getUsername(), u.getDisplayName(),
                        u.getGender(), ProfileService.ageOf(u.getBirthYear())))
                .toList();
    }
}
