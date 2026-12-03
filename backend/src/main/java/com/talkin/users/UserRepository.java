package com.talkin.users;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);
    boolean existsByUsername(String username);
    List<User> findTop20ByUsernameStartingWithIgnoreCaseAndHibernatedAtIsNullAndDeleteRequestedAtIsNullOrderByUsernameAsc(String prefix);

    @Query("select count(u) > 0 from User u where u.id = :id and u.hibernatedAt is null and u.deleteRequestedAt is null")
    boolean existsActiveById(@Param("id") Long id);

    List<User> findByDeleteRequestedAtBefore(java.time.Instant cutoff);

    @Query("""
            select u from User u
            where u.id <> :me and u.nativeLang in :langs
              and u.hibernatedAt is null and u.deleteRequestedAt is null
              and not exists (select 1 from Block b
                  where (b.blockerId = :me and b.blockedId = u.id)
                     or (b.blockerId = u.id and b.blockedId = :me))
            order by u.id desc
            """)
    List<User> discover(@Param("me") Long me, @Param("langs") Collection<String> langs, Pageable page);

    /** Discover candidates with optional single-value filters; null means "any". Sorting and activity are done by the caller. */
    @Query("""
            select u from User u
            where u.id <> :me
              and u.hibernatedAt is null and u.deleteRequestedAt is null
              and (:gender is null or u.gender = :gender)
              and (:country is null or u.country = :country)
              and (:lang is null or u.nativeLang = :lang
                   or concat(',', replace(coalesce(u.learningLangs, ''), ' ', ''), ',') like concat('%,', :lang, ',%'))
              and not exists (select 1 from Block b
                  where (b.blockerId = :me and b.blockedId = u.id)
                     or (b.blockerId = u.id and b.blockedId = :me))
            order by u.id desc
            """)
    List<User> discoverFiltered(@Param("me") Long me, @Param("gender") String gender, @Param("country") String country,
                                @Param("lang") String lang, Pageable page);

    @Query("""
            select u from User u, Follow f
            where f.followerId = :me and f.followedId = u.id
              and u.hibernatedAt is null and u.deleteRequestedAt is null
            order by f.createdAt desc, f.followedId desc
            """)
    List<User> findFollowing(@Param("me") Long me);

    @Query("""
            select u from User u, Follow f
            where f.followedId = :id and f.followerId = u.id
              and u.hibernatedAt is null and u.deleteRequestedAt is null
            order by f.createdAt desc, f.followerId desc
            """)
    List<User> findFollowers(@Param("id") Long id, Pageable page);

    @Query("""
            select u from User u, Follow f
            where f.followerId = :id and f.followedId = u.id
              and u.hibernatedAt is null and u.deleteRequestedAt is null
            order by f.createdAt desc, f.followedId desc
            """)
    List<User> findFollowingPage(@Param("id") Long id, Pageable page);
}
