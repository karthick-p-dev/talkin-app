package com.talkin.moments;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class MomentController {

    public record CreateMoment(String text, List<String> mediaIds) {}
    public record UpdateMoment(Boolean commentsOff) {}
    public record CreateComment(String text, Long replyToId) {}
    public record ReportBody(String reason) {}

    private final MomentService service;

    public MomentController(MomentService service) {
        this.service = service;
    }

    @PostMapping("/moments")
    public ResponseEntity<MomentService.MomentView> create(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                           @RequestBody CreateMoment body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(me, body.text(), body.mediaIds()));
    }

    @GetMapping("/moments")
    public MomentService.Page<MomentService.MomentView> feed(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                             @RequestParam(defaultValue = "for_you") String tab,
                                                             @RequestParam(required = false) String cursor,
                                                             @RequestParam(required = false) Long seed) {
        return service.feed(me, tab, cursor, seed);
    }

    @GetMapping("/moments/{id}")
    public MomentService.MomentView get(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.get(me, id);
    }

    @DeleteMapping("/moments/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.delete(me, id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/moments/{id}")
    public MomentService.MomentView patch(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                          @PathVariable Long id, @RequestBody UpdateMoment body) {
        return service.setCommentsOff(me, id, body.commentsOff());
    }

    @GetMapping("/users/{id}/moments")
    public MomentService.Page<MomentService.MomentView> byUser(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                               @PathVariable Long id,
                                                               @RequestParam(required = false) String cursor) {
        return service.byUser(me, id, cursor);
    }

    @PostMapping("/moments/{id}/like")
    public MomentService.LikeState like(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.likeMoment(me, id, true);
    }

    @DeleteMapping("/moments/{id}/like")
    public MomentService.LikeState unlike(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.likeMoment(me, id, false);
    }

    @PostMapping("/moments/{id}/report")
    public ResponseEntity<Void> reportMoment(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                             @PathVariable Long id, @RequestBody ReportBody body) {
        service.reportMoment(me, id, body.reason());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/moments/{id}/comments")
    public ResponseEntity<MomentService.CommentView> comment(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                             @PathVariable Long id, @RequestBody CreateComment body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.comment(me, id, body.text(), body.replyToId()));
    }

    @GetMapping("/moments/{id}/comments")
    public MomentService.Page<MomentService.CommentView> comments(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                                  @PathVariable Long id,
                                                                  @RequestParam(required = false) String cursor) {
        return service.comments(me, id, cursor);
    }

    @DeleteMapping("/comments/{id}")
    public ResponseEntity<Void> deleteComment(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.deleteComment(me, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/comments/{id}/like")
    public MomentService.LikeState likeComment(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.likeComment(me, id, true);
    }

    @DeleteMapping("/comments/{id}/like")
    public MomentService.LikeState unlikeComment(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.likeComment(me, id, false);
    }

    @PostMapping("/comments/{id}/report")
    public ResponseEntity<Void> reportComment(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                              @PathVariable Long id, @RequestBody ReportBody body) {
        service.reportComment(me, id, body.reason());
        return ResponseEntity.noContent().build();
    }
}
