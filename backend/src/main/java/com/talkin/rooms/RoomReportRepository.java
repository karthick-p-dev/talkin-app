package com.talkin.rooms;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface RoomReportRepository extends JpaRepository<RoomReport, Long> {

    boolean existsByRoomIdAndReporterId(Long roomId, Long reporterId);

    List<RoomReport> findByRoomId(Long roomId);

    @Query("select r.roomId from RoomReport r group by r.roomId having count(r) >= 3")
    List<Long> hiddenRoomIds();

    void deleteByRoomId(Long roomId);

    void deleteByReporterId(Long reporterId);
}
