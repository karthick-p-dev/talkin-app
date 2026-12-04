package com.talkin.media;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/media")
public class MediaController {

    private final MediaService media;

    public MediaController(MediaService media) {
        this.media = media;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> upload(@RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
                                                      @RequestParam("file") MultipartFile file) throws IOException {
        Media m = media.upload(userId, file.getBytes());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", m.getId());
        body.put("url", media.publicUrl(m.getId()).orElse("/api/media/" + m.getId()));
        body.put("width", m.getWidth());
        body.put("height", m.getHeight());
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @GetMapping("/{id}")
    public ResponseEntity<byte[]> get(@PathVariable String id) throws IOException {
        Optional<String> redirect = media.publicUrl(id);
        if (redirect.isPresent()) {
            return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(redirect.get())).build();
        }
        return media.load(id)
                .map(bytes -> ResponseEntity.ok()
                        .contentType(MediaType.IMAGE_JPEG)
                        .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic())
                        .body(bytes))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
