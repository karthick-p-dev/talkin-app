package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/users/{id}")
public class ModerationController {

    public record ReportRequest(String reason) {}

    private final ModerationService service;

    public ModerationController(ModerationService service) {
        this.service = service;
    }

    @PostMapping("/block")
    public Map<String, Object> block(@PathVariable Long id,
                                     @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        service.block(me, id);
        return Map.of("userId", id, "blocked", true);
    }

    @PostMapping("/report")
    public ResponseEntity<Map<String, Object>> report(@PathVariable Long id,
                                                      @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me,
                                                      @RequestBody(required = false) ReportRequest request) {
        Report r = service.report(me, id, request == null ? null : request.reason());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", r.getId()));
    }
}
