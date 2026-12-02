package com.talkin.users;

import org.springframework.data.jpa.repository.JpaRepository;

public interface BlockRepository extends JpaRepository<Block, Block.Key> {
    boolean existsByBlockerIdAndBlockedId(Long blockerId, Long blockedId);
}
