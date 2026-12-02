package com.talkin.users;

import org.springframework.stereotype.Component;

@Component
public class InitialsAvatarProvider implements AvatarProvider {

    private static final String[] PALETTE = {
            "#E57373", "#F06292", "#BA68C8", "#7986CB", "#4FC3F7",
            "#4DB6AC", "#81C784", "#FFB74D", "#A1887F", "#90A4AE"
    };

    @Override
    public Avatar avatarFor(User user) {
        String name = user.getDisplayName() == null || user.getDisplayName().isBlank()
                ? user.getUsername() : user.getDisplayName();
        StringBuilder sb = new StringBuilder();
        for (String word : name.trim().split("\\s+")) {
            if (sb.length() == 2) break;
            sb.appendCodePoint(word.codePointAt(0));
        }
        long id = user.getId() == null ? 0 : user.getId();
        return new Avatar(sb.toString().toUpperCase(), PALETTE[(int) Math.floorMod(id, (long) PALETTE.length)]);
    }
}
