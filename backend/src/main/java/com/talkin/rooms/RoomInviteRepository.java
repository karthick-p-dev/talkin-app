package com.talkin.rooms;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomInviteRepository extends JpaRepository<RoomInvite, Long> {

    boolean existsByRoomIdAndUserId(Long roomId, Long userId);

    void deleteByRoomId(Long roomId);

    void deleteByUserId(Long userId);
}
