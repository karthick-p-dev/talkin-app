package com.talkin.rooms;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RoomMemberRepository extends JpaRepository<RoomMember, Long> {

    Optional<RoomMember> findByRoomIdAndUserId(Long roomId, Long userId);

    List<RoomMember> findByUserId(Long userId);

    List<RoomMember> findByRoomIdAndBannedFalseOrderByJoinedAtAscIdAsc(Long roomId);

    List<RoomMember> findByRoomIdInAndBannedFalse(Collection<Long> roomIds);

    @Query("select count(m) from RoomMember m where m.roomId = :room and m.banned = false and m.role <> 'WATCHER'")
    long countSeats(@Param("room") Long room);

    @Query("select count(m) from RoomMember m where m.roomId = :room and m.banned = false and m.role = 'WATCHER'")
    long countWatchers(@Param("room") Long room);

    @Query("""
            select m from RoomMember m where m.roomId = :room and m.banned = false
              and m.role = 'WATCHER' and m.handRaisedAt is not null order by m.handRaisedAt asc, m.id asc
            """)
    List<RoomMember> handsUp(@Param("room") Long room);

    void deleteByRoomId(Long roomId);
}
