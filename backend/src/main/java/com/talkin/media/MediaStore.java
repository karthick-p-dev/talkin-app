package com.talkin.media;

import java.io.IOException;
import java.util.Optional;

/**
 * Where processed images live. Keys are random 32-char hex ids.
 * TODO (task 69): R2MediaStore for Cloudflare R2 through its S3-compatible API
 * (same interface; endpoint, bucket and keys from env vars), replacing local disk in production.
 */
public interface MediaStore {
    void save(String id, byte[] jpeg) throws IOException;

    Optional<byte[]> load(String id) throws IOException;

    /** Removes the file; no error when it is already gone. */
    void delete(String id) throws IOException;
}
