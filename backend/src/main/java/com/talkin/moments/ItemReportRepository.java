package com.talkin.moments;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ItemReportRepository extends JpaRepository<ItemReport, Long> {

    @Query("select count(r) > 0 from ItemReport r where r.kind = :kind and r.itemId = :item and r.reporterId = :user")
    boolean exists(@Param("kind") String kind, @Param("item") Long item, @Param("user") Long user);
}
