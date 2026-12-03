package com.talkin.users;

import java.util.List;

public record ProfileRequest(String displayName, String nativeLang, List<String> learningLangs,
                             String country, String intro, List<String> interests,
                             String gender, Integer birthYear, String appLanguage,
                             String translateTo, Boolean autoTranslate,
                             Boolean showReadReceipts, String lastSeenVisibility) {}
