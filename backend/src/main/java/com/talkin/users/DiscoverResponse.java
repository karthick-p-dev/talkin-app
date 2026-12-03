package com.talkin.users;

import java.util.List;

public record DiscoverResponse(Long id, String displayName, String username, Avatar avatar, String country,
                               String nativeLang, List<String> learningLangs, String intro, Integer age, String gender,
                               boolean online, boolean recentActive, List<String> sharedInterests,
                               List<String> coverPhotos, int coverPhotoTotal) {}
