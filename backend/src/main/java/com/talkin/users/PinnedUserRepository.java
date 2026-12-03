package com.talkin.users;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PinnedUserRepository extends JpaRepository<PinnedUser, PinnedUser.Key> {
    List<PinnedUser> findByOwnerIdOrderByPositionAscUserIdAsc(Long ownerId);
    boolean existsByOwnerIdAndUserId(Long ownerId, Long userId);
    long countByOwnerId(Long ownerId);

    @Query("select coalesce(max(p.position), 0) from PinnedUser p where p.ownerId = :owner")
    int maxPosition(@Param("owner") Long owner);

    @Modifying
    @Query("delete from PinnedUser p where p.ownerId = :owner and p.userId = :user")
    void deletePin(@Param("owner") Long owner, @Param("user") Long user);

    @Modifying
    @Query("delete from PinnedUser p where p.ownerId = :id or p.userId = :id")
    void deleteAllInvolving(@Param("id") Long id);
}
