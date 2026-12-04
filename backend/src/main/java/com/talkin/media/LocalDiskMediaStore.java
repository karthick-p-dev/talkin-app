package com.talkin.media;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

@Component
@ConditionalOnProperty(name = "talkin.media.store", havingValue = "local", matchIfMissing = true)
public class LocalDiskMediaStore implements MediaStore {

    private final Path dir;

    public LocalDiskMediaStore(@Value("${talkin.media.dir:./data/media}") String dir) {
        this.dir = Path.of(dir).toAbsolutePath().normalize();
    }

    @Override
    public void save(String id, byte[] jpeg) throws IOException {
        Files.createDirectories(dir);
        Files.write(path(id), jpeg);
    }

    @Override
    public Optional<byte[]> load(String id) throws IOException {
        Path p = path(id);
        return Files.isRegularFile(p) ? Optional.of(Files.readAllBytes(p)) : Optional.empty();
    }

    @Override
    public void delete(String id) throws IOException {
        Files.deleteIfExists(path(id));
    }

    private Path path(String id) {
        if (!MediaService.VALID_ID.matcher(id).matches()) throw new IllegalArgumentException("bad id");
        return dir.resolve(id + ".jpg");
    }
}
