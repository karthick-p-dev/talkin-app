package com.talkin.moments;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface MomentCommentRepository extends JpaRepository<MomentComment, Long> {

    String VISIBLE = """
            from MomentComment c, User a
            where a.id = c.authorId and c.momentId = :moment and c.deletedAt is null
              and a.hibernatedAt is null and a.deleteRequestedAt is null
              and not exists (select 1 from Block b
                              where (b.blockerId = :viewer and b.blockedId = c.authorId)
                                 or (b.blockerId = c.authorId and b.blockedId = :viewer))
              and not exists (select 1 from ItemReport r
                              where r.kind = 'COMMENT' and r.itemId = c.id and r.reporterId = :viewer)
            """;

    @Query("select c " + VISIBLE + " and c.id > :cursor order by c.id asc")
    List<MomentComment> page(@Param("moment") Long moment, @Param("viewer") Long viewer,
                             @Param("cursor") Long cursor, Pageable page);

    @Query("select count(c) " + VISIBLE)
    long countVisible(@Param("moment") Long moment, @Param("viewer") Long viewer);
}
