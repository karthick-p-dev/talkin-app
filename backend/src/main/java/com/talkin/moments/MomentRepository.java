package com.talkin.moments;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface MomentRepository extends JpaRepository<Moment, Long> {

    /** Moments the viewer may see: not deleted, author active, no block either way, not reported by the viewer. */
    String VISIBLE = """
            select m from Moment m, User a
            where a.id = m.authorId and m.deletedAt is null
              and a.hibernatedAt is null and a.deleteRequestedAt is null
              and m.id < :cursor
              and not exists (select 1 from Block b
                              where (b.blockerId = :viewer and b.blockedId = m.authorId)
                                 or (b.blockerId = m.authorId and b.blockedId = :viewer))
              and not exists (select 1 from ItemReport r
                              where r.kind = 'MOMENT' and r.itemId = m.id and r.reporterId = :viewer)
            """;

    @Query(VISIBLE + " order by m.id desc")
    List<Moment> visible(@Param("viewer") Long viewer, @Param("cursor") Long cursor, Pageable page);

    @Query(VISIBLE + """
              and (m.authorId = :viewer
                   or exists (select 1 from Follow f where f.followerId = :viewer and f.followedId = m.authorId))
            order by m.id desc""")
    List<Moment> following(@Param("viewer") Long viewer, @Param("cursor") Long cursor, Pageable page);

    @Query(VISIBLE + " and m.lang in :langs order by m.id desc")
    List<Moment> inLangs(@Param("viewer") Long viewer, @Param("cursor") Long cursor,
                         @Param("langs") java.util.Collection<String> langs, Pageable page);

    @Query(VISIBLE + " and m.authorId = :author order by m.id desc")
    List<Moment> byAuthor(@Param("viewer") Long viewer, @Param("cursor") Long cursor,
                          @Param("author") Long author, Pageable page);

    @Query("select count(m) from Moment m, User a "
            + "where a.id = m.authorId and m.deletedAt is null and a.hibernatedAt is null and a.deleteRequestedAt is null "
            + "and m.authorId = :author "
            + "and not exists (select 1 from Block b where (b.blockerId = :viewer and b.blockedId = m.authorId) "
            + "or (b.blockerId = m.authorId and b.blockedId = :viewer)) "
            + "and not exists (select 1 from ItemReport r where r.kind = 'MOMENT' and r.itemId = m.id and r.reporterId = :viewer)")
    long countVisible(@Param("viewer") Long viewer, @Param("author") Long author);
}
