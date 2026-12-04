package com.talkin.users;

import java.util.List;

public record ProfileResponse(Long id, String username, String displayName, String nativeLang,
                              List<String> learningLangs, String country, String intro,
                              Avatar avatar, String detectedCountry, String detectedRegion,
                              List<String> interests, long followersCount, long followingCount,
                              long likesCount, long visitorsCount,
                              String gender, Integer birthYear,
                              boolean canChangeGender, boolean canChangeBirthYear, boolean canChangeCountry,
                              String appLanguage, String translateTo, boolean autoTranslate, Integer age,
                              String email, List<String> signInMethods,
                              boolean showReadReceipts, String lastSeenVisibility,
                              long momentCount) {}
