package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/users/me/pins")
public class PinController {

    public record PinRequest(Long userId) {}

    private final PinService service;

    public PinController(PinService service) {
        this.service = service;
    }

    @GetMapping
    public List<PinService.PinView> list(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return service.list(me);
    }

    @PostMapping
    public List<PinService.PinView> pin(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                        @RequestBody PinRequest request) {
        if (request == null || request.userId() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "userId required");
        }
        service.pin(me, request.userId());
        return service.list(me);
    }

    @DeleteMapping("/{userId}")
    public List<PinService.PinView> unpin(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                          @PathVariable Long userId) {
        service.unpin(me, userId);
        return service.list(me);
    }

    @ExceptionHandler(PinService.PinLimitException.class)
    public ResponseEntity<Map<String, Object>> limit(PinService.PinLimitException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("code", "PIN_LIMIT", "limit", ex.getLimit()));
    }
}
