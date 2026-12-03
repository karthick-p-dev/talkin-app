package com.talkin.users;

import java.time.Instant;

public record TimedUser(Long id, String username, String displayName, Avatar avatar, String country, Instant at, String gender, Integer age) {}
