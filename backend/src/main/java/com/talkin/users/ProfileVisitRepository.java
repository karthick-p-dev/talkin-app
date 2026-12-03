package com.talkin.users;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ProfileVisitRepository extends JpaRepository<ProfileVisit, Long> {
    Optional<ProfileVisit> findByVisitorIdAndVisitedIdAndVisitDay(Long visitorId, Long visitedId, LocalDate day);

    @Query("select count(distinct v.visitorId) from ProfileVisit v where v.visitedId = :me and v.visitedAt >= :since")
    long countDistinctVisitors(@Param("me") Long me, @Param("since") Instant since);

    @Query("select v from ProfileVisit v where v.visitedId = :me and not exists (select 1 from Block b "
            + "where (b.blockerId = :me and b.blockedId = v.visitorId) or (b.blockerId = v.visitorId and b.blockedId = :me)) "
            + "order by v.visitedAt desc, v.id desc")
    List<ProfileVisit> findVisitors(@Param("me") Long me, Pageable page);

    @Query("select v from ProfileVisit v where v.visitorId = :me and not exists (select 1 from Block b "
            + "where (b.blockerId = :me and b.blockedId = v.visitedId) or (b.blockerId = v.visitedId and b.blockedId = :me)) "
            + "order by v.visitedAt desc, v.id desc")
    List<ProfileVisit> findVisited(@Param("me") Long me, Pageable page);

    @Modifying
    @Query("delete from ProfileVisit v where v.visitorId = :id or v.visitedId = :id")
    void deleteAllInvolving(@Param("id") Long id);
}
