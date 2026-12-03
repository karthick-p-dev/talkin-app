package com.talkin.users;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

public interface ProfileLikeRepository extends JpaRepository<ProfileLike, ProfileLike.Key> {
    boolean existsByLikerIdAndLikedId(Long likerId, Long likedId);
    long countByLikedId(Long likedId);
    @Transactional
    void deleteByLikerIdAndLikedId(Long likerId, Long likedId);

    @Query("select l from ProfileLike l where l.likedId = :me and not exists (select 1 from Block b "
            + "where (b.blockerId = :me and b.blockedId = l.likerId) or (b.blockerId = l.likerId and b.blockedId = :me)) "
            + "order by l.createdAt desc, l.likerId desc")
    List<ProfileLike> findVisibleLikes(@Param("me") Long me, Pageable page);

    @Modifying
    @Query("delete from ProfileLike l where l.likerId = :id or l.likedId = :id")
    void deleteAllInvolving(@Param("id") Long id);
}
