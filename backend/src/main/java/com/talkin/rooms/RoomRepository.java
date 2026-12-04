package com.talkin.rooms;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface RoomRepository extends JpaRepository<Room, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Room r where r.id = :id")
    Optional<Room> findForUpdate(@Param("id") Long id);

    boolean existsByHostIdAndState(Long hostId, Room.State state);

    long countByHostIdAndCreatedAtAfter(Long hostId, Instant since);

    List<Room> findByState(Room.State state);

    List<Room> findByHostId(Long hostId);
}
