package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/feedback")
public class FeedbackController {

    public record FeedbackRequest(String text) {}

    private final FeedbackRepository feedback;

    public FeedbackController(FeedbackRepository feedback) {
        this.feedback = feedback;
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> send(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                                    @RequestBody FeedbackRequest body) {
        String text = body == null || body.text() == null ? "" : body.text().trim();
        if (text.isEmpty() || text.length() > 1000) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "text must be 1 to 1000 characters", "code", "INVALID_FEEDBACK"));
        }
        Feedback f = feedback.save(new Feedback(userId, text));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", f.getId()));
    }
}
