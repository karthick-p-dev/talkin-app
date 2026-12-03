package com.talkin.moments;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ItemLikeRepository extends JpaRepository<ItemLike, Long> {

    @Query("select count(l) from ItemLike l where l.kind = :kind and l.itemId = :item")
    long countFor(@Param("kind") String kind, @Param("item") Long item);

    @Query("select count(l) > 0 from ItemLike l where l.kind = :kind and l.itemId = :item and l.userId = :user")
    boolean exists(@Param("kind") String kind, @Param("item") Long item, @Param("user") Long user);

    @Modifying
    @Query("delete from ItemLike l where l.kind = :kind and l.itemId = :item and l.userId = :user")
    void remove(@Param("kind") String kind, @Param("item") Long item, @Param("user") Long user);
}
