package com.talkin.media;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
public class MediaService {

    public static final Pattern VALID_ID = Pattern.compile("[a-f0-9]{32}");
    static final int MAX_BYTES = 8 * 1024 * 1024;
    static final int MAX_SIDE = 2048;
    static final int UPLOADS_PER_HOUR = 30;

    private final MediaStore store;
    private final MediaRepository repo;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public MediaService(MediaStore store, MediaRepository repo, Clock clock) {
        this.store = store;
        this.repo = repo;
        this.clock = clock;
    }

    public Media upload(Long userId, byte[] data) throws IOException {
        if (data.length > MAX_BYTES) {
            throw new MediaException(HttpStatus.PAYLOAD_TOO_LARGE, "TOO_LARGE", "Image is larger than 8 MB");
        }
        if (!hasImageMagic(data)) {
            throw new MediaException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_IMAGE", "Use a JPEG, PNG, WebP or HEIC image");
        }
        Instant now = Instant.now(clock);
        if (repo.countByOwnerIdAndCreatedAtAfter(userId, now.minus(Duration.ofHours(1))) >= UPLOADS_PER_HOUR) {
            throw new MediaException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "At most 30 uploads per hour");
        }
        BufferedImage out = scaleToRgb(decode(data));
        byte[] jpeg = encode(out);
        String id = newId();
        store.save(id, jpeg);
        return repo.save(new Media(id, userId, now, out.getWidth(), out.getHeight()));
    }

    public static final int MAX_AUDIO_BYTES = 3 * 1024 * 1024;
    public static final int MIN_AUDIO_MS = 1000;
    public static final int MAX_AUDIO_MS = 120_000;

    public Media uploadAudio(Long userId, byte[] data, Integer durationMs) throws IOException {
        if (data.length > MAX_AUDIO_BYTES) {
            throw new MediaException(HttpStatus.PAYLOAD_TOO_LARGE, "TOO_LARGE", "Voice note is larger than 3 MB");
        }
        String type = audioType(data);
        if (type == null) {
            throw new MediaException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_AUDIO", "Use an M4A, WebM or Ogg voice note");
        }
        if (durationMs == null || durationMs < MIN_AUDIO_MS || durationMs > MAX_AUDIO_MS) {
            throw new MediaException(HttpStatus.BAD_REQUEST, "BAD_DURATION", "A voice note must be 1 to 120 seconds");
        }
        Instant now = Instant.now(clock);
        if (repo.countByOwnerIdAndCreatedAtAfter(userId, now.minus(Duration.ofHours(1))) >= UPLOADS_PER_HOUR) {
            throw new MediaException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "At most 30 uploads per hour");
        }
        String id = newId();
        store.save(id, data);
        return repo.save(Media.audio(id, userId, now, type, durationMs));
    }

    static String audioType(byte[] d) {
        if (d.length < 12) return null;
        if (d[4] == 'f' && d[5] == 't' && d[6] == 'y' && d[7] == 'p') {
            String brand = new String(d, 8, 4, StandardCharsets.US_ASCII);
            if (brand.equals("M4A ") || brand.equals("mp42") || brand.equals("isom") || brand.startsWith("3gp")) {
                return "audio/mp4";
            }
            return null;
        }
        if ((d[0] & 0xFF) == 0x1A && (d[1] & 0xFF) == 0x45 && (d[2] & 0xFF) == 0xDF && (d[3] & 0xFF) == 0xA3) {
            return "audio/webm";
        }
        if (d[0] == 'O' && d[1] == 'g' && d[2] == 'g' && d[3] == 'S') return "audio/ogg";
        return null;
    }

    private String newId() {
        byte[] raw = new byte[16];
        random.nextBytes(raw);
        return HexFormat.of().formatHex(raw);
    }

    public Optional<Media> find(String id) {
        if (id == null || !VALID_ID.matcher(id).matches()) return Optional.empty();
        return repo.findById(id);
    }

    public Optional<byte[]> load(String id) throws IOException {
        if (id == null || !VALID_ID.matcher(id).matches()) return Optional.empty();
        return store.load(id);
    }

    public Optional<String> publicUrl(String id) {
        if (id == null || !VALID_ID.matcher(id).matches()) return Optional.empty();
        return store.publicUrl(id);
    }

    static boolean hasImageMagic(byte[] d) {
        if (d.length < 12) return false;
        boolean jpeg = (d[0] & 0xFF) == 0xFF && (d[1] & 0xFF) == 0xD8 && (d[2] & 0xFF) == 0xFF;
        boolean png = (d[0] & 0xFF) == 0x89 && d[1] == 'P' && d[2] == 'N' && d[3] == 'G'
                && d[4] == 0x0D && d[5] == 0x0A && d[6] == 0x1A && d[7] == 0x0A;
        boolean webp = d[0] == 'R' && d[1] == 'I' && d[2] == 'F' && d[3] == 'F'
                && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P';
        boolean heic = d[4] == 'f' && d[5] == 't' && d[6] == 'y' && d[7] == 'p' && isHeicBrand(d);
        return jpeg || png || webp || heic;
    }

    private static boolean isHeicBrand(byte[] d) {
        String brand = new String(d, 8, 4, StandardCharsets.US_ASCII);
        return switch (brand) {
            case "heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1" -> true;
            default -> false;
        };
    }

    /** Larger than this is refused before decoding: a tiny file can claim huge dimensions and exhaust memory. */
    static final long MAX_PIXELS = 100_000_000L;

    private BufferedImage decode(byte[] data) {
        try (javax.imageio.stream.ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(data))) {
            if (in == null) throw undecodable();
            java.util.Iterator<javax.imageio.ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) throw undecodable();
            javax.imageio.ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                int w = reader.getWidth(0), h = reader.getHeight(0);
                if (w < 1 || h < 1) throw undecodable();
                if ((long) w * h > MAX_PIXELS) {
                    throw new MediaException(HttpStatus.BAD_REQUEST, "IMAGE_TOO_BIG", "The image has too many pixels");
                }
                // Read big photos at reduced size so a 48 MP phone photo does not need ~200 MB of memory.
                javax.imageio.ImageReadParam param = reader.getDefaultReadParam();
                int step = Math.max(1, Math.max(w, h) / (MAX_SIDE * 2));
                if (step > 1) param.setSourceSubsampling(step, step, 0, 0);
                BufferedImage img = reader.read(0, param);
                if (img == null || img.getWidth() < 1 || img.getHeight() < 1) throw undecodable();
                return img;
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException e) {
            if (e instanceof MediaException me) throw me;
            throw undecodable();
        }
    }

    private MediaException undecodable() {
        return new MediaException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_IMAGE", "The image could not be read");
    }

    private BufferedImage scaleToRgb(BufferedImage src) {
        int w = src.getWidth(), h = src.getHeight();
        double scale = Math.min(1.0, (double) MAX_SIDE / Math.max(w, h));
        int nw = Math.max(1, (int) Math.round(w * scale));
        int nh = Math.max(1, (int) Math.round(h * scale));
        BufferedImage out = new BufferedImage(nw, nh, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        try {
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, nw, nh);
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(src, 0, 0, nw, nh, null);
        } finally {
            g.dispose();
        }
        return out;
    }

    private byte[] encode(BufferedImage img) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ImageWriteParam p = writer.getDefaultWriteParam();
        p.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        p.setCompressionQuality(0.85f);
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        try (MemoryCacheImageOutputStream ios = new MemoryCacheImageOutputStream(bos)) {
            writer.setOutput(ios);
            writer.write(null, new IIOImage(img, null, null), p);
        } finally {
            writer.dispose();
        }
        return bos.toByteArray();
    }
}
