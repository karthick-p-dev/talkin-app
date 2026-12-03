package com.talkin.users;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BlockRepository extends JpaRepository<Block, Block.Key> {
    java.util.List<Block> findByBlockerIdOrderByCreatedAtDesc(Long blockerId);
    boolean existsByBlockerIdAndBlockedId(Long blockerId, Long blockedId);

    @Modifying
    @Query("delete from Block b where b.blockerId = :id or b.blockedId = :id")
    void deleteAllInvolving(@Param("id") Long id);
}
