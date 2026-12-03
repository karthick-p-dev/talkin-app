package com.talkin.users;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {
    Optional<Review> findByReviewerIdAndRevieweeId(Long reviewerId, Long revieweeId);
    long countByRevieweeId(Long revieweeId);
    List<Review> findByRevieweeIdOrderByCreatedAtDescIdDesc(Long revieweeId, Pageable page);

    @Query("select avg(r.stars) from Review r where r.revieweeId = :id")
    Double averageStars(@Param("id") Long id);

    @Transactional
    void deleteByReviewerIdAndRevieweeId(Long reviewerId, Long revieweeId);
}
