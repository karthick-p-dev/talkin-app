package com.talkin.users;

import java.util.List;

public record OtherProfileResponse(Long id, String username, String displayName, Avatar avatar, String country,
                                   String nativeLang, List<String> learningLangs, List<String> interests,
                                   String intro, long followersCount, long followingCount,
                                   boolean isFollowing, boolean isBlockedByMe,
                                   long reviewCount, Double averageStars, boolean canReview,
                                   ReviewResponse myReview, long likesCount, boolean isLikedByMe,
                                   String gender, Integer age, boolean canCall,
                                   boolean followsMe, boolean mutual, long momentCount) {}
