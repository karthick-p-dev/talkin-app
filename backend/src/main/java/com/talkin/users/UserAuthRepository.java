package com.talkin.users;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserAuthRepository extends JpaRepository<UserAuth, Long> {
    Optional<UserAuth> findByProviderAndProviderIdentifier(String provider, String providerIdentifier);
    boolean existsByProviderAndProviderIdentifier(String provider, String providerIdentifier);
}
