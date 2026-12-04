package com.talkin.moments;

import com.talkin.chat.PresenceService;
import com.talkin.media.Media;
import com.talkin.media.MediaRepository;
import com.talkin.users.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class MomentService {

    public static final int FEED_PAGE = 20;
    public static final int COMMENT_PAGE = 30;
    static final int MAX_TEXT = 500;
    static final int MAX_COMMENT = 300;
    static final int MAX_PHOTOS = 4;
    static final int FOR_YOU_WINDOW = 300;
    static final String MOMENT = "MOMENT";
    static final String COMMENT = "COMMENT";
    static final Set<String> REASONS = Set.of("spam", "rude", "sexual", "hate", "other");

    static final long BOOST_SHARED_INTEREST = 3 * 3600L;
    static final long BOOST_SPEAKS_WHAT_I_LEARN = 6 * 3600L;
    static final long BOOST_LEARNS_WHAT_I_SPEAK = 3 * 3600L;
    static final long RANDOM_STEP = 600L;

    public record Author(Long id, String displayName, String username, Avatar avatar, String country, String gender,
                         Integer age, boolean online) {}
    public record Photo(String id, String url, int width, int height) {}
    public record MomentView(Long id, Author author, String text, List<Photo> photos, String lang, long likeCount,
                             boolean likedByMe, long commentCount, boolean commentsOff, boolean mine, Instant createdAt) {}
    public record ReplyTo(Long id, String authorName) {}
    public record CommentView(Long id, Long momentId, Author author, String text, ReplyTo replyTo, long likeCount,
                              boolean likedByMe, boolean mine, boolean canDelete, Instant createdAt) {}
    public record Page<T>(List<T> items, String nextCursor) {}
    public record LikeState(long likeCount, boolean likedByMe) {}

    private final MomentRepository moments;
    private final MomentCommentRepository comments;
    private final ItemLikeRepository likes;
    private final ItemReportRepository reports;
    private final MediaRepository media;
    private final UserRepository users;
    private final BlockRepository blocks;
    private final AvatarProvider avatars;
    private final PresenceService presence;
    private final Clock clock;

    public MomentService(MomentRepository moments, MomentCommentRepository comments, ItemLikeRepository likes,
                         ItemReportRepository reports, MediaRepository media, UserRepository users,
                         BlockRepository blocks, AvatarProvider avatars, PresenceService presence, Clock clock) {
        this.moments = moments;
        this.comments = comments;
        this.likes = likes;
        this.reports = reports;
        this.media = media;
        this.users = users;
        this.blocks = blocks;
        this.avatars = avatars;
        this.presence = presence;
        this.clock = clock;
    }

    @Transactional
    public MomentView create(Long me, String rawText, List<String> mediaIds) {
        User author = users.findById(me).filter(u -> !u.isInactive()).orElseThrow(() -> new UserNotFoundException(me));
        String text = rawText == null ? "" : rawText.trim();
        List<String> ids = mediaIds == null ? List.of() : mediaIds;
        if (text.length() > MAX_TEXT) throw bad("INVALID_MOMENT", "Text can be at most 500 characters");
        if (ids.size() > MAX_PHOTOS) throw bad("INVALID_MEDIA", "At most 4 photos");
        if (ids.stream().anyMatch(Objects::isNull) || new HashSet<>(ids).size() != ids.size()) {
            throw bad("INVALID_MEDIA", "Photos must be different uploads");
        }
        if (text.isEmpty() && ids.isEmpty()) throw bad("INVALID_MOMENT", "Write something or add a photo");
        Map<String, Media> found = new HashMap<>();
        for (Media m : media.findAllById(ids)) found.put(m.getId(), m);
        for (String id : ids) {
            Media m = found.get(id);
            if (m == null || !me.equals(m.getOwnerId()) || m.getAttachedTo() != null
                    || m.getKind() != Media.Kind.IMAGE) {
                throw bad("INVALID_MEDIA", "Photo is not one of your unused uploads");
            }
        }
        String lang = author.getNativeLang() == null || author.getNativeLang().isBlank()
                ? null : author.getNativeLang().trim().toLowerCase(Locale.ROOT);
        Moment m = moments.save(new Moment(me, text, String.join(",", ids), lang, Instant.now(clock)));
        for (Media md : found.values()) md.setAttachedTo(m.getId());
        return view(me, m);
    }

    @Transactional(readOnly = true)
    public MomentView get(Long me, Long id) {
        return view(me, loadMoment(me, id, false));
    }

    @Transactional
    public void delete(Long me, Long id) {
        Moment m = loadMoment(me, id, false);
        requireAuthor(me, m);
        m.setDeletedAt(Instant.now(clock));
    }

    @Transactional
    public MomentView setCommentsOff(Long me, Long id, Boolean commentsOff) {
        if (commentsOff == null) throw bad("INVALID_REQUEST", "commentsOff is required");
        Moment m = loadMoment(me, id, false);
        requireAuthor(me, m);
        m.setCommentsOff(commentsOff);
        return view(me, m);
    }

    @Transactional(readOnly = true)
    public Page<MomentView> feed(Long me, String tab, String cursor, Long seed) {
        User viewer = users.findById(me).orElseThrow(() -> new UserNotFoundException(me));
        return switch (tab) {
            case "following" -> descPage(me, cursor, (c, p) -> moments.following(me, c, p));
            case "lang" -> {
                Set<String> langs = lowerSet(viewer.getLearningLangs());
                if (langs.isEmpty()) yield new Page<>(List.of(), null);
                yield descPage(me, cursor, (c, p) -> moments.inLangs(me, c, langs, p));
            }
            case "for_you" -> forYou(viewer, cursor, seed);
            default -> throw bad("INVALID_TAB", "tab must be for_you, following or lang");
        };
    }

    @Transactional(readOnly = true)
    public Page<MomentView> byUser(Long me, Long authorId, String cursor) {
        User a = users.findById(authorId).filter(u -> !u.isInactive()).orElseThrow(() -> new UserNotFoundException(authorId));
        if (isBlocked(me, a.getId())) throw new MomentException(HttpStatus.FORBIDDEN, "BLOCKED", "You cannot view this person");
        return descPage(me, cursor, (c, p) -> moments.byAuthor(me, c, authorId, p));
    }

    @Transactional
    public LikeState likeMoment(Long me, Long id, boolean like) {
        Moment m = loadMoment(me, id, true);
        toggle(MOMENT, m.getId(), me, like);
        return new LikeState(likes.countFor(MOMENT, m.getId()), likes.exists(MOMENT, m.getId(), me));
    }

    @Transactional
    public void reportMoment(Long me, Long id, String reason) {
        if (reports.exists(MOMENT, id, me)) throw new MomentException(HttpStatus.CONFLICT, "ALREADY_REPORTED", "Already reported");
        Moment m = loadMoment(me, id, false);
        report(MOMENT, m.getId(), m.getAuthorId(), me, reason);
    }

    @Transactional
    public CommentView comment(Long me, Long momentId, String rawText, Long replyToId) {
        Moment m = loadMoment(me, momentId, true);
        if (m.isCommentsOff()) throw new MomentException(HttpStatus.FORBIDDEN, "COMMENTS_OFF", "Comments are off for this moment");
        String text = rawText == null ? "" : rawText.trim();
        if (text.isEmpty() || text.length() > MAX_COMMENT) throw bad("INVALID_COMMENT", "Comment must be 1 to 300 characters");
        if (replyToId != null) {
            MomentComment target = comments.findById(replyToId)
                    .filter(c -> c.getMomentId().equals(momentId) && c.getDeletedAt() == null)
                    .orElseThrow(() -> bad("INVALID_REPLY", "Comment to reply to was not found"));
            if (isBlocked(me, target.getAuthorId())) {
                throw new MomentException(HttpStatus.FORBIDDEN, "BLOCKED", "You cannot reply to this person");
            }
        }
        MomentComment c = comments.save(new MomentComment(momentId, me, text, replyToId, Instant.now(clock)));
        return commentView(me, c, m);
    }

    @Transactional(readOnly = true)
    public Page<CommentView> comments(Long me, Long momentId, String cursor) {
        Moment m = loadMoment(me, momentId, false);
        long after = cursor == null || cursor.isBlank() ? 0L : parse(cursor);
        List<MomentComment> rows = comments.page(momentId, me, after, PageRequest.of(0, COMMENT_PAGE + 1));
        boolean more = rows.size() > COMMENT_PAGE;
        List<MomentComment> pageRows = more ? rows.subList(0, COMMENT_PAGE) : rows;
        List<CommentView> out = pageRows.stream().map(c -> commentView(me, c, m)).toList();
        return new Page<>(out, more ? String.valueOf(pageRows.get(pageRows.size() - 1).getId()) : null);
    }

    @Transactional
    public void deleteComment(Long me, Long id) {
        MomentComment c = loadComment(me, id, false);
        Moment m = moments.findById(c.getMomentId()).orElseThrow();
        if (!me.equals(c.getAuthorId()) && !me.equals(m.getAuthorId())) {
            throw new MomentException(HttpStatus.FORBIDDEN, "NOT_ALLOWED", "You cannot delete this comment");
        }
        c.setDeletedAt(Instant.now(clock));
    }

    @Transactional
    public LikeState likeComment(Long me, Long id, boolean like) {
        MomentComment c = loadComment(me, id, true);
        toggle(COMMENT, c.getId(), me, like);
        return new LikeState(likes.countFor(COMMENT, c.getId()), likes.exists(COMMENT, c.getId(), me));
    }

    @Transactional
    public void reportComment(Long me, Long id, String reason) {
        if (reports.exists(COMMENT, id, me)) throw new MomentException(HttpStatus.CONFLICT, "ALREADY_REPORTED", "Already reported");
        MomentComment c = loadComment(me, id, false);
        report(COMMENT, c.getId(), c.getAuthorId(), me, reason);
    }

    // ---- feeds

    private interface Fetch { List<Moment> run(Long cursor, PageRequest page); }

    private Page<MomentView> descPage(Long me, String cursor, Fetch fetch) {
        long before = cursor == null || cursor.isBlank() ? Long.MAX_VALUE : parse(cursor);
        List<Moment> rows = fetch.run(before, PageRequest.of(0, FEED_PAGE + 1));
        boolean more = rows.size() > FEED_PAGE;
        List<Moment> pageRows = more ? rows.subList(0, FEED_PAGE) : rows;
        return new Page<>(pageRows.stream().map(m -> view(me, m)).toList(),
                more ? String.valueOf(pageRows.get(pageRows.size() - 1).getId()) : null);
    }

    private Page<MomentView> forYou(User viewer, String cursor, Long seedParam) {
        Long me = viewer.getId();
        long seed = seedParam != null ? seedParam : LocalDate.now(clock.withZone(ZoneOffset.UTC)).toEpochDay() * 31 + me;
        int offset = cursor == null || cursor.isBlank() ? 0 : (int) Math.min(parse(cursor), Integer.MAX_VALUE);
        Set<String> myInterests = lowerSet(viewer.getInterests());
        Set<String> iLearn = lowerSet(viewer.getLearningLangs());
        String iSpeak = viewer.getNativeLang() == null ? null : viewer.getNativeLang().trim().toLowerCase(Locale.ROOT);
        Map<Long, Long> keys = new HashMap<>();
        List<Moment> window = moments.visible(me, Long.MAX_VALUE, PageRequest.of(0, FOR_YOU_WINDOW));
        for (Moment m : window) {
            User a = users.findById(m.getAuthorId()).orElseThrow();
            long boost = 0;
            for (String i : lowerSet(a.getInterests())) if (myInterests.contains(i)) boost += BOOST_SHARED_INTEREST;
            if (m.getLang() != null && iLearn.contains(m.getLang())) boost += BOOST_SPEAKS_WHAT_I_LEARN;
            if (iSpeak != null && lowerSet(a.getLearningLangs()).contains(iSpeak)) boost += BOOST_LEARNS_WHAT_I_SPEAK;
            boost += DiscoverService.randomPart(seed, me, m.getId()) * RANDOM_STEP;
            keys.put(m.getId(), m.getCreatedAt().getEpochSecond() + boost);
        }
        List<Moment> sorted = window.stream()
                .sorted(Comparator.<Moment>comparingLong(m -> keys.get(m.getId())).reversed()
                        .thenComparing(Comparator.comparingLong(Moment::getId).reversed()))
                .toList();
        int from = Math.min(offset, sorted.size());
        int to = Math.min(from + FEED_PAGE, sorted.size());
        return new Page<>(sorted.subList(from, to).stream().map(m -> view(me, m)).toList(),
                to < sorted.size() ? String.valueOf(to) : null);
    }

    // ---- loading and rules

    private Moment loadMoment(Long me, Long id, boolean action) {
        Moment m = moments.findById(id).filter(x -> x.getDeletedAt() == null)
                .orElseThrow(() -> notFound("Moment not found"));
        if (!users.existsActiveById(m.getAuthorId()) || reports.exists(MOMENT, id, me)) throw notFound("Moment not found");
        if (isBlocked(me, m.getAuthorId())) {
            if (action) throw new MomentException(HttpStatus.FORBIDDEN, "BLOCKED", "You cannot do this");
            throw notFound("Moment not found");
        }
        return m;
    }

    private MomentComment loadComment(Long me, Long id, boolean action) {
        MomentComment c = comments.findById(id).filter(x -> x.getDeletedAt() == null)
                .orElseThrow(() -> notFound("Comment not found"));
        if (!users.existsActiveById(c.getAuthorId()) || reports.exists(COMMENT, id, me)) throw notFound("Comment not found");
        loadMoment(me, c.getMomentId(), action);
        if (isBlocked(me, c.getAuthorId())) {
            if (action) throw new MomentException(HttpStatus.FORBIDDEN, "BLOCKED", "You cannot do this");
            throw notFound("Comment not found");
        }
        return c;
    }

    private void requireAuthor(Long me, Moment m) {
        if (!me.equals(m.getAuthorId())) {
            throw new MomentException(HttpStatus.FORBIDDEN, "NOT_AUTHOR", "Only the author can do this");
        }
    }

    private boolean isBlocked(Long a, Long b) {
        return !a.equals(b) && (blocks.existsByBlockerIdAndBlockedId(a, b) || blocks.existsByBlockerIdAndBlockedId(b, a));
    }

    private void toggle(String kind, Long item, Long me, boolean like) {
        boolean has = likes.exists(kind, item, me);
        if (like && !has) likes.save(new ItemLike(kind, item, me));
        if (!like && has) likes.remove(kind, item, me);
    }

    private void report(String kind, Long item, Long authorId, Long me, String reason) {
        String r = reason == null ? "" : reason.trim().toLowerCase(Locale.ROOT);
        if (!REASONS.contains(r)) throw bad("INVALID_REASON", "reason must be spam, rude, sexual, hate or other");
        if (me.equals(authorId)) throw bad("CANNOT_REPORT_OWN", "You cannot report your own post");
        if (reports.exists(kind, item, me)) throw new MomentException(HttpStatus.CONFLICT, "ALREADY_REPORTED", "Already reported");
        reports.save(new ItemReport(kind, item, me, r));
    }

    // ---- views

    private MomentView view(Long me, Moment m) {
        List<Photo> photos = new ArrayList<>();
        if (m.getMediaIds() != null && !m.getMediaIds().isBlank()) {
            Map<String, Media> byId = new HashMap<>();
            for (Media md : media.findAllById(Arrays.asList(m.getMediaIds().split(",")))) byId.put(md.getId(), md);
            for (String id : m.getMediaIds().split(",")) {
                Media md = byId.get(id);
                if (md != null) photos.add(new Photo(id, "/api/media/" + id, md.getWidth(), md.getHeight()));
            }
        }
        return new MomentView(m.getId(), author(me, m.getAuthorId()), m.getText(), photos, m.getLang(),
                likes.countFor(MOMENT, m.getId()), likes.exists(MOMENT, m.getId(), me),
                comments.countVisible(m.getId(), me), m.isCommentsOff(), me.equals(m.getAuthorId()), m.getCreatedAt());
    }

    private CommentView commentView(Long me, MomentComment c, Moment m) {
        ReplyTo reply = null;
        if (c.getReplyToId() != null) {
            reply = comments.findById(c.getReplyToId())
                    .map(t -> new ReplyTo(t.getId(), nameOf(t.getAuthorId()))).orElse(null);
        }
        boolean mine = me.equals(c.getAuthorId());
        return new CommentView(c.getId(), c.getMomentId(), author(me, c.getAuthorId()), c.getText(), reply,
                likes.countFor(COMMENT, c.getId()), likes.exists(COMMENT, c.getId(), me), mine,
                mine || me.equals(m.getAuthorId()), c.getCreatedAt());
    }

    private Author author(Long me, Long id) {
        User u = users.findById(id).orElseThrow(() -> new UserNotFoundException(id));
        return new Author(u.getId(), u.getDisplayName(), u.getUsername(), avatars.avatarFor(u), u.getCountry(),
                u.getGender(), ProfileService.ageOf(u.getBirthYear()), presence.online(me, id));
    }

    private String nameOf(Long id) {
        return users.findById(id).map(u -> u.getDisplayName() != null && !u.getDisplayName().isBlank()
                ? u.getDisplayName() : u.getUsername()).orElse("");
    }

    private static Set<String> lowerSet(String csv) {
        Set<String> out = new LinkedHashSet<>();
        if (csv != null) for (String s : csv.split(",")) if (!s.isBlank()) out.add(s.trim().toLowerCase(Locale.ROOT));
        return out;
    }

    private static long parse(String cursor) {
        try {
            long v = Long.parseLong(cursor.trim());
            if (v < 0) throw new NumberFormatException();
            return v;
        } catch (NumberFormatException e) {
            throw bad("INVALID_CURSOR", "cursor is not valid");
        }
    }

    private static MomentException bad(String code, String msg) {
        return new MomentException(HttpStatus.BAD_REQUEST, code, msg);
    }

    private static MomentException notFound(String msg) {
        return new MomentException(HttpStatus.NOT_FOUND, "NOT_FOUND", msg);
    }
}
