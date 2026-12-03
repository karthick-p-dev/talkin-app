package com.talkin.media;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;

public interface MediaRepository extends JpaRepository<Media, String> {
    long countByOwnerIdAndCreatedAtAfter(Long ownerId, Instant after);
}
