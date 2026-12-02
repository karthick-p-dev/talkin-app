package com.talkin.users;

public record FollowResponse(Long userId, boolean following, long followerCount) {}
