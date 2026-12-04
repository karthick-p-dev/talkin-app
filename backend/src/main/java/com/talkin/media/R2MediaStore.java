package com.talkin.media;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Component
@ConditionalOnProperty(name = "talkin.media.store", havingValue = "r2")
public class R2MediaStore implements MediaStore {

    static final String CACHE_CONTROL = "public, max-age=31536000, immutable";

    private final S3Client s3;
    private final String bucket;
    private final String publicBase;

    @Autowired
    public R2MediaStore(@Value("${talkin.r2.account-id:}") String accountId,
                        @Value("${talkin.r2.access-key-id:}") String accessKeyId,
                        @Value("${talkin.r2.secret-access-key:}") String secretAccessKey,
                        @Value("${talkin.r2.bucket:}") String bucket,
                        @Value("${talkin.r2.public-base-url:}") String publicBaseUrl) {
        this(buildClient(accountId, accessKeyId, secretAccessKey, bucket, null, false), bucket, publicBaseUrl);
    }

    R2MediaStore(S3Client s3, String bucket, String publicBaseUrl) {
        this.s3 = s3;
        this.bucket = bucket;
        String base = publicBaseUrl == null ? "" : publicBaseUrl.trim();
        while (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        this.publicBase = base;
    }

    static S3Client buildClient(String accountId, String accessKeyId, String secretAccessKey, String bucket,
                                URI endpointOverride, boolean pathStyle) {
        List<String> missing = new ArrayList<>();
        if (blank(accountId) && endpointOverride == null) missing.add("TALKIN_R2_ACCOUNT_ID");
        if (blank(accessKeyId)) missing.add("TALKIN_R2_ACCESS_KEY_ID");
        if (blank(secretAccessKey)) missing.add("TALKIN_R2_SECRET_ACCESS_KEY");
        if (blank(bucket)) missing.add("TALKIN_R2_BUCKET");
        if (!missing.isEmpty()) {
            throw new IllegalStateException("talkin.media.store=r2 needs these environment variables: "
                    + String.join(", ", missing));
        }
        URI endpoint = endpointOverride != null ? endpointOverride
                : URI.create("https://" + accountId.trim() + ".r2.cloudflarestorage.com");
        return S3Client.builder()
                .endpointOverride(endpoint)
                .region(Region.of("auto"))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(accessKeyId.trim(), secretAccessKey.trim())))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(pathStyle).build())
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
                .build();
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    @Override
    public void save(String id, byte[] jpeg) throws IOException {
        try {
            s3.putObject(PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(key(id))
                    .contentType("image/jpeg")
                    .cacheControl(CACHE_CONTROL)
                    .build(), RequestBody.fromBytes(jpeg));
        } catch (SdkException e) {
            throw new IOException("Could not save image to R2", e);
        }
    }

    @Override
    public Optional<byte[]> load(String id) throws IOException {
        try {
            return Optional.of(s3.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(key(id)).build())
                    .asByteArray());
        } catch (NoSuchKeyException e) {
            return Optional.empty();
        } catch (SdkException e) {
            throw new IOException("Could not read image from R2", e);
        }
    }

    @Override
    public void delete(String id) throws IOException {
        try {
            s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key(id)).build());
        } catch (SdkException e) {
            throw new IOException("Could not delete image from R2", e);
        }
    }

    @Override
    public Optional<String> publicUrl(String id) {
        return publicBase.isEmpty() ? Optional.empty() : Optional.of(publicBase + "/" + key(id));
    }

    private static String key(String id) {
        if (!MediaService.VALID_ID.matcher(id).matches()) throw new IllegalArgumentException("bad id");
        return id + ".jpg";
    }
}
