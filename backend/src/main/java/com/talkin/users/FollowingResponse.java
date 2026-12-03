package com.talkin.users;

public record FollowingResponse(Long id, String username, String displayName, Avatar avatar, boolean online,
                                String country, String gender, Integer age) {}
