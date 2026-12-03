package com.talkin.users;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserAuthRepository extends JpaRepository<UserAuth, Long> {
    Optional<UserAuth> findByProviderAndProviderIdentifier(String provider, String providerIdentifier);
    boolean existsByProviderAndProviderIdentifier(String provider, String providerIdentifier);

    @Modifying
    @Query("delete from UserAuth a where a.user.id = :id")
    void deleteAllByUser(@Param("id") Long id);
}
