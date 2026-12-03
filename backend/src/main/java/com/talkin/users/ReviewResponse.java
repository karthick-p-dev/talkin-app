package com.talkin.users;

import java.time.Instant;

public record ReviewResponse(Long id, Long reviewerId, String reviewerName, Avatar reviewerAvatar,
                             int stars, String text, Instant createdAt, Instant updatedAt,
                             Boolean hidden) {}
