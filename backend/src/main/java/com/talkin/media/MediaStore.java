package com.talkin.media;

import java.io.IOException;
import java.util.Optional;

/**
 * Where processed images live. Keys are random 32-char hex ids.
 * TODO: S3MediaStore (same interface, bucket from config) when we move off local disk.
 */
public interface MediaStore {
    void save(String id, byte[] jpeg) throws IOException;

    Optional<byte[]> load(String id) throws IOException;
}
