package com.talkin.users;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BlockRepository extends JpaRepository<Block, Block.Key> {
    java.util.List<Block> findByBlockerIdOrderByCreatedAtDesc(Long blockerId);
    boolean existsByBlockerIdAndBlockedId(Long blockerId, Long blockedId);

    @Query("select b.blockerId from Block b where b.blockedId = :id")
    java.util.List<Long> blockerIdsOf(@Param("id") Long id);

    @Query("select b.blockedId from Block b where b.blockerId = :id")
    java.util.List<Long> blockedIdsOf(@Param("id") Long id);

    @Modifying
    @Query("delete from Block b where b.blockerId = :id or b.blockedId = :id")
    void deleteAllInvolving(@Param("id") Long id);
}
