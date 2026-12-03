package com.talkin.users;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users/me/reviews/{reviewId}/hidden")
public class ReviewHideController {

    private final ReviewService service;

    public ReviewHideController(ReviewService service) {
        this.service = service;
    }

    @PutMapping
    public ReviewResponse hide(@PathVariable Long reviewId, @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return service.setHidden(me, reviewId, true);
    }

    @DeleteMapping
    public ReviewResponse unhide(@PathVariable Long reviewId, @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long me) {
        return service.setHidden(me, reviewId, false);
    }
}
