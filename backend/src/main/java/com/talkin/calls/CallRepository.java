package com.talkin.calls;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface CallRepository extends JpaRepository<Call, Long> {

    @Query("""
            select c from Call c where (c.callerId = :u or c.calleeId = :u) and c.state <> :ended
            order by c.id desc""")
    List<Call> findNotEndedFor(@Param("u") Long userId, @Param("ended") Call.State ended);

    default List<Call> findLiveFor(Long userId) {
        return findNotEndedFor(userId, Call.State.ENDED);
    }

    List<Call> findByStateAndStartedAtLessThanEqual(Call.State state, Instant cutoff);

    List<Call> findByState(Call.State state);
}
