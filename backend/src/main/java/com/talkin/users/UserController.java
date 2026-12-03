package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService service;
    private final ProfileService profiles;
    private final DiscoverService discover;
    private final UserRepository userRepo;
    private final AvatarProvider avatars;

    public UserController(UserService service, ProfileService profiles, DiscoverService discover,
                          UserRepository userRepo, AvatarProvider avatars) {
        this.userRepo = userRepo;
        this.avatars = avatars;
        this.discover = discover;
        this.service = service;
        this.profiles = profiles;
    }

    // getRemoteAddr is rewritten only by the container's trusted-proxy valve; never read X-Forwarded-For here
    @GetMapping("/me")
    public ProfileResponse me(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                              HttpServletRequest request) {
        return profiles.get(userId, request.getRemoteAddr());
    }

    @PutMapping("/me")
    public ProfileResponse updateMe(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                    @RequestBody ProfileRequest body) {
        return profiles.update(userId, body);
    }

    @PostMapping("/me/hibernate")
    public Map<String, Object> hibernate(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId) {
        return profiles.hibernate(userId);
    }

    @DeleteMapping("/me")
    public Map<String, Object> deleteMe(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId) {
        return profiles.requestDelete(userId);
    }

    @GetMapping("/{id}")
    public OtherProfileResponse view(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                     @PathVariable Long id) {
        return profiles.view(userId, id);
    }

    @GetMapping("/me/blocked")
    public List<UserSummary> blocked(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId) {
        return profiles.blocked(userId);
    }

    @GetMapping("/discover")
    public List<DiscoverResponse> discover(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                           @RequestParam(required = false) String gender,
                                           @RequestParam(required = false) String lang,
                                           @RequestParam(required = false) String country,
                                           @RequestParam(defaultValue = "false") boolean recentActive,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int limit,
                                           @RequestParam(required = false) Long seed) {
        try {
            return discover.discover(userId, new DiscoverService.Filter(gender, lang, country, recentActive, page, limit, seed));
        } catch (IllegalArgumentException e) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    @GetMapping("/me/following")
    public List<FollowingResponse> following(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                             @RequestParam(required = false) Integer page,
                                             @RequestParam(required = false) Integer size) {
        List<User> list = page == null && size == null
                ? userRepo.findFollowing(userId)
                : userRepo.findFollowingPage(userId, org.springframework.data.domain.PageRequest.of(
                        Math.max(page == null ? 0 : page, 0), Math.min(Math.max(size == null ? 20 : size, 1), 100)));
        return list.stream()
                .map(u -> new FollowingResponse(u.getId(), u.getUsername(), u.getDisplayName(),
                        avatars.avatarFor(u), false, u.getCountry(),
                        u.getGender(), ProfileService.ageOf(u.getBirthYear())))
                .toList();
    }

    @GetMapping("/me/followers")
    public List<FollowUser> myFollowers(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                        @RequestParam(defaultValue = "0") int page,
                                        @RequestParam(defaultValue = "20") int size) {
        return profiles.followers(userId, userId, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    @GetMapping("/{id}/followers")
    public List<FollowUser> followers(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                      @PathVariable Long id,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return profiles.followers(userId, id, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    @GetMapping("/{id}/following")
    public List<FollowUser> following(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                      @PathVariable Long id,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return profiles.following(userId, id, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    @GetMapping("/search")
    public List<UserSummary> search(@RequestParam(name = "q", defaultValue = "") String q) {
        return service.search(q);
    }

    @PostMapping("/signup")
    public ResponseEntity<SignupResponse> signup(@RequestBody SignupRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.signup(request));
    }

    @ExceptionHandler(DuplicateUsernameException.class)
    public ResponseEntity<Map<String, String>> handleDuplicateUsername(DuplicateUsernameException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", ex.getMessage(), "code", "DUPLICATE_USERNAME"));
    }

    @ExceptionHandler(DuplicateEmailException.class)
    public ResponseEntity<Map<String, String>> handleDuplicateEmail(DuplicateEmailException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", ex.getMessage(), "code", "DUPLICATE_EMAIL"));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("error", ex.getMessage(), "code", "USER_NOT_FOUND"));
    }

    @ExceptionHandler(BlockedException.class)
    public ResponseEntity<Map<String, String>> handleBlocked(BlockedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", ex.getMessage(), "code", "BLOCKED"));
    }

    @ExceptionHandler(FieldLockedException.class)
    public ResponseEntity<Map<String, String>> handleLocked(FieldLockedException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", ex.getMessage(), "code", "FIELD_LOCKED", "field", ex.getField()));
    }

    @ExceptionHandler(InvalidProfileException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(InvalidProfileException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", ex.getMessage(), "code", "INVALID_PROFILE"));
    }
}
