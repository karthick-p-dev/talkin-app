package com.talkin.rooms;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface RoomMessageRepository extends JpaRepository<RoomMessage, Long> {

    Optional<RoomMessage> findFirstByRoomIdAndSenderIdAndClientId(Long roomId, Long senderId, String clientId);

    @Query("select m from RoomMessage m where m.roomId = :room and (:before is null or m.id < :before) order by m.id desc")
    List<RoomMessage> page(@Param("room") Long room, @Param("before") Long before, Pageable page);

    void deleteByRoomId(Long roomId);

    void deleteBySenderId(Long senderId);
}
