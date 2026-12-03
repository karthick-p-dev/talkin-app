package com.talkin.users;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface FollowRepository extends JpaRepository<Follow, Follow.Key> {
    boolean existsByFollowerIdAndFollowedId(Long followerId, Long followedId);
    long countByFollowedId(Long followedId);
    long countByFollowerId(Long followerId);
    @Transactional
    void deleteByFollowerIdAndFollowedId(Long followerId, Long followedId);

    @Modifying
    @Query("delete from Follow f where f.followerId = :id or f.followedId = :id")
    void deleteAllInvolving(@Param("id") Long id);
}
