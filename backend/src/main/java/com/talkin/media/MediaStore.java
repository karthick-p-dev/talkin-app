package com.talkin.media;

import java.io.IOException;
import java.util.Optional;

/**
 * Where processed images live. Keys are random 32-char hex ids.
 */
public interface MediaStore {
    void save(String id, byte[] jpeg) throws IOException;

    Optional<byte[]> load(String id) throws IOException;

    /** Removes the file; no error when it is already gone. */
    void delete(String id) throws IOException;

    /** Public address of the object when the store serves it itself (for example a CDN); empty means stream it through the backend. */
    default Optional<String> publicUrl(String id) {
        return Optional.empty();
    }
}
