package com.talkin.rooms;

import com.talkin.auth.JwtAuthFilter;
import com.talkin.rooms.Room.JoinPolicy;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/rooms")
public class RoomController {

    public record CreateRoom(String topic, String language, JoinPolicy joinPolicy, Boolean voice) {}
    public record MuteBody(Boolean lock) {}
    public record UpdateRoom(String topic, JoinPolicy joinPolicy) {}
    public record AutoAccept(Boolean enabled) {}
    public record SendMessage(String body, String clientId) {}
    public record ReportBody(String reason, Long memberId) {}
    public record InviteBody(Long userId) {}

    private final RoomService service;

    public RoomController(RoomService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<RoomService.RoomDetail> create(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                         @RequestBody CreateRoom body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.create(me, body.topic(), body.language(), body.joinPolicy(), Boolean.TRUE.equals(body.voice())));
    }

    @GetMapping
    public Object list(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                       @RequestParam(defaultValue = "false") boolean paged,
                       @RequestParam(defaultValue = "0") int page) {
        RoomService.Page p = service.list(me, page);
        return paged ? p : p.items();
    }

    @GetMapping("/{id}")
    public RoomService.RoomDetail get(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.get(me, id);
    }

    @PutMapping("/{id}")
    public RoomService.RoomDetail update(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                         @PathVariable Long id, @RequestBody UpdateRoom body) {
        return service.update(me, id, body.topic(), body.joinPolicy());
    }

    @PostMapping("/{id}/join")
    public RoomService.RoomDetail join(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        return service.join(me, id);
    }

    @PostMapping("/{id}/leave")
    public ResponseEntity<Void> leave(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.leave(me, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/raise-hand")
    public ResponseEntity<Void> raise(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.raiseHand(me, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/lower-hand")
    public ResponseEntity<Void> lower(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.lowerHand(me, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members/{userId}/accept")
    public ResponseEntity<Void> accept(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                       @PathVariable Long id, @PathVariable Long userId) {
        service.accept(me, id, userId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members/{userId}/decline")
    public ResponseEntity<Void> decline(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                        @PathVariable Long id, @PathVariable Long userId) {
        service.decline(me, id, userId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members/{userId}/remove")
    public ResponseEntity<Void> remove(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                       @PathVariable Long id, @PathVariable Long userId) {
        service.remove(me, id, userId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members/{userId}/cohost")
    public ResponseEntity<Void> cohost(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                       @PathVariable Long id, @PathVariable Long userId) {
        service.setCohost(me, id, userId, true);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members/{userId}/uncohost")
    public ResponseEntity<Void> uncohost(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                         @PathVariable Long id, @PathVariable Long userId) {
        service.setCohost(me, id, userId, false);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/me/mute")
    public ResponseEntity<Void> muteMe(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.muteSelf(me, id, true);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/me/unmute")
    public ResponseEntity<Void> unmuteMe(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.muteSelf(me, id, false);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members/{userId}/mute")
    public ResponseEntity<Void> mute(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                     @PathVariable Long id, @PathVariable Long userId,
                                     @RequestBody(required = false) MuteBody body) {
        service.muteOther(me, id, userId, true, body != null && Boolean.TRUE.equals(body.lock()));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members/{userId}/unmute")
    public ResponseEntity<Void> unmute(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                       @PathVariable Long id, @PathVariable Long userId) {
        service.muteOther(me, id, userId, false, false);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/invite")
    public ResponseEntity<Void> invite(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                       @PathVariable Long id, @RequestBody InviteBody body) {
        service.invite(me, id, body.userId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/auto-accept")
    public ResponseEntity<Void> autoAccept(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                           @PathVariable Long id, @RequestBody AutoAccept body) {
        service.setAutoAccept(me, id, body.enabled());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/end")
    public ResponseEntity<Void> end(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me, @PathVariable Long id) {
        service.end(me, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/messages")
    public ResponseEntity<RoomService.MessageView> send(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                        @PathVariable Long id, @RequestBody SendMessage body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.send(me, id, body.body(), body.clientId()));
    }

    @GetMapping("/{id}/messages")
    public RoomService.MessagePage messages(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                            @PathVariable Long id,
                                            @RequestParam(required = false) Long before,
                                            @RequestParam(required = false) Integer limit) {
        return service.history(me, id, before, limit);
    }

    @PostMapping("/{id}/report")
    public ResponseEntity<Void> report(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                       @PathVariable Long id, @RequestBody ReportBody body) {
        service.report(me, id, body.reason(), body.memberId());
        return ResponseEntity.noContent().build();
    }
}
