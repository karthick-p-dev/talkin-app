package com.talkin.users;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;

@Service
public class DiscoverService {

    private static final int LIMIT = 20;

    private final UserRepository users;
    private final AvatarProvider avatars;

    public DiscoverService(UserRepository users, AvatarProvider avatars) {
        this.users = users;
        this.avatars = avatars;
    }

    @Transactional(readOnly = true)
    public List<DiscoverResponse> discover(Long userId) {
        User me = users.findById(userId).orElseThrow(() -> new UserNotFoundException(userId));
        List<String> wanted = split(me.getLearningLangs());
        if (wanted.isEmpty()) return List.of();
        return users.discover(userId, wanted, PageRequest.of(0, LIMIT)).stream()
                .map(u -> new DiscoverResponse(u.getId(), u.getDisplayName(), u.getUsername(), avatars.avatarFor(u),
                        u.getCountry(), u.getNativeLang(), split(u.getLearningLangs()), u.getIntro(),
                        ProfileService.ageOf(u.getBirthYear()), u.getGender()))
                .toList();
    }

    private static List<String> split(String csv) {
        return csv == null || csv.isBlank() ? List.of() : Arrays.stream(csv.split(",")).map(String::trim).toList();
    }
}
