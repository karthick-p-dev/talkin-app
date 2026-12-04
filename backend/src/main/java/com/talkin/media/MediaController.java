package com.talkin.media;

import com.talkin.auth.JwtAuthFilter;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.Arrays;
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

    @PostMapping(value = "/audio", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadAudio(
            @RequestAttribute(JwtAuthFilter.USER_ID_ATTRIBUTE) Long userId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "durationMs", required = false) String durationMs) throws IOException {
        Integer ms = null;
        try {
            if (durationMs != null) ms = Integer.valueOf(durationMs.trim());
        } catch (NumberFormatException ignored) {
            // left null: reported as BAD_DURATION
        }
        Media m = media.uploadAudio(userId, file.getBytes(), ms);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", m.getId());
        body.put("url", "/api/media/" + m.getId());
        body.put("durationMs", m.getDurationMs());
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @GetMapping("/{id}")
    public ResponseEntity<byte[]> get(@PathVariable String id,
                                      @RequestHeader(value = HttpHeaders.RANGE, required = false) String range)
            throws IOException {
        Optional<Media> row = media.find(id);
        // Photos go straight to the public R2 address when one is set. Voice notes are always streamed
        // here, so they keep their own content type and Range support.
        if (row.isPresent() && row.get().getKind() != Media.Kind.AUDIO) {
            Optional<String> redirect = media.publicUrl(id);
            if (redirect.isPresent()) {
                return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(redirect.get())).build();
            }
        }
        Optional<byte[]> loaded = row.isPresent() ? media.load(id) : Optional.empty();
        if (loaded.isEmpty()) return ResponseEntity.notFound().build();
        byte[] bytes = loaded.get();
        String type = row.get().getContentType() == null ? MediaType.IMAGE_JPEG_VALUE : row.get().getContentType();
        ResponseEntity.BodyBuilder ok = ResponseEntity.ok();
        CacheControl cache = CacheControl.maxAge(Duration.ofDays(365)).cachePublic();
        if (range == null) {
            return ok.contentType(MediaType.parseMediaType(type)).header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header("X-Content-Type-Options", "nosniff")
                    .cacheControl(cache).body(bytes);
        }
        long[] r = parseRange(range, bytes.length);
        if (r == null) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + bytes.length).build();
        }
        return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                .contentType(MediaType.parseMediaType(type))
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_RANGE, "bytes " + r[0] + "-" + r[1] + "/" + bytes.length)
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(cache)
                .body(Arrays.copyOfRange(bytes, (int) r[0], (int) r[1] + 1));
    }

    /** A single "bytes=a-b", "bytes=a-" or "bytes=-n" range; null when it cannot be served. */
    static long[] parseRange(String header, int size) {
        if (!header.startsWith("bytes=") || header.contains(",") || size == 0) return null;
        String[] parts = header.substring(6).trim().split("-", -1);
        if (parts.length != 2) return null;
        try {
            long start, end;
            if (parts[0].isEmpty()) {
                long n = Long.parseLong(parts[1]);
                if (n <= 0) return null;
                start = Math.max(0, size - n);
                end = size - 1;
            } else {
                start = Long.parseLong(parts[0]);
                end = parts[1].isEmpty() ? size - 1 : Math.min(Long.parseLong(parts[1]), size - 1);
            }
            if (start < 0 || start >= size || end < start) return null;
            return new long[]{start, end};
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
