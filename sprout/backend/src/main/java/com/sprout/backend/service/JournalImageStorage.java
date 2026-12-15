package com.sprout.backend.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.sprout.backend.exception.ApiException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.HttpClientErrorException;

import org.springframework.web.client.RestClientResponseException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
class JournalImageStorage {
    private final RestClient client;
    private final String bucket;

    @Autowired
    JournalImageStorage(@Value("${sprout.supabase.url}") String projectUrl,
                        @Value("${sprout.supabase.service-key:}") String serviceKey,
                        @Value("${sprout.supabase.journal-bucket}") String bucket) {
        this(SupabaseAccountAdmin.serviceClient(projectUrl, serviceKey, "/storage/v1"), bucket);
    }

    JournalImageStorage(RestClient client, String bucket) {
        this.client = client;
        this.bucket = bucket;
    }

    boolean isConfigured() {
        return client != null;
    }

    void upload(Long userId, String name, String contentType, byte[] bytes) {
        RestClient storage = requireStorage();
        try {
            // Fail closed if the configured bucket is missing or publicly readable.
            Bucket metadata = storage.get()
                    .uri(builder -> builder.pathSegment("bucket", bucket).build())
                    .retrieve().body(Bucket.class);
            if (metadata == null || !Boolean.FALSE.equals(metadata.isPublic())) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "The journal image bucket must be private.");
            }

            storage.post()
                    .uri(builder -> builder.pathSegment("object", bucket, userId.toString(), name).build())
                    .contentType(MediaType.parseMediaType(contentType))
                    .header("x-upsert", "false")
                    .body(bytes)
                    .retrieve().toBodilessEntity();
        } catch (RestClientException ex) {
            throw unavailable();
        }
    }

    byte[] download(Long userId, String name) {
        try {
            byte[] bytes = requireStorage().get()
                    .uri(builder -> builder.pathSegment("object", "authenticated", bucket, userId.toString(), name).build())
                    .retrieve().body(byte[].class);
            if (bytes == null) throw unavailable();
            return bytes;
        } catch (HttpClientErrorException.NotFound ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Image not found");
        } catch (RestClientException ex) {
            throw unavailable();
        }
    }

    void delete(Long userId, List<String> names) {
        if (names.isEmpty()) return;
        List<String> paths = names.stream().map(name -> userId + "/" + name).toList();
        try {
            // Supabase accepts up to 1,000 object paths in a remove request.
            for (int from = 0; from < paths.size(); from += 1000) {
                deletePaths(requireStorage(), paths.subList(from, Math.min(from + 1000, paths.size())));
            }
        } catch (RestClientException ex) {
            throw unavailable();
        }
    }

    /** Remove objects from this account's prefix, including files without a journal database row. */
    void deleteAccountImages(Long userId, RestClient adminStorage) {
        try {
            Bucket metadata = adminStorage.get().uri("/bucket/{bucket}", bucket).retrieve().body(Bucket.class);
            if (metadata == null || (metadata.versioningStatus() != null &&
                    !"disabled".equalsIgnoreCase(metadata.versioningStatus()) &&
                    !"unversioned".equalsIgnoreCase(metadata.versioningStatus()))) throw unavailable();
            deleteFolder(adminStorage, userId + "/", 0);
        } catch (RestClientResponseException ex) {
            if (!isMissingBucket(ex)) throw unavailable();
        } catch (RestClientException ex) {
            throw unavailable();
        }
    }

    private boolean isMissingBucket(RestClientResponseException ex) {
        if (ex.getStatusCode().value() != 404 && ex.getStatusCode().value() != 400) return false;
        try {
            var error = ex.getResponseBodyAs(StorageError.class);
            return error != null && ("NoSuchBucket".equals(error.code()) ||
                    "Bucket not found".equals(error.message()));
        } catch (RestClientException ignored) {
            return false;
        }
    }

    private void deleteFolder(RestClient storage, String prefix, int depth) {
        if (depth > 8) throw unavailable();
        // Re-read the first page after each batch because deleting changes the offset.
        for (int page = 0; page < 100; page++) {
            var entries = storage.post().uri("/object/list/{bucket}", bucket)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("prefix", prefix, "limit", 100))
                    .retrieve().body(ListEntry[].class);
            if (entries == null) throw unavailable();
            if (entries.length == 0) return;
            List<String> files = new ArrayList<>();
            for (ListEntry entry : entries) {
                String name = entry.name();
                if (name == null || name.isBlank() || name.equals(".") || name.equals("..") ||
                        name.contains("/") || name.contains("\\")) throw unavailable();
                if (entry.id() == null) deleteFolder(storage, prefix + name + "/", depth + 1);
                else files.add(prefix + name);
            }
            if (!files.isEmpty()) deletePaths(storage, files);
        }
        throw unavailable();
    }

    private void deletePaths(RestClient storage, List<String> paths) {
        storage.method(HttpMethod.DELETE).uri("/object/{bucket}", bucket)
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("prefixes", paths))
                .retrieve().toBodilessEntity();
    }

    private RestClient requireStorage() {
        if (client == null) throw unavailable();
        return client;
    }

    private ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Journal image storage is unavailable.");
    }

    private record Bucket(@JsonProperty("public") Boolean isPublic,
                          @JsonProperty("versioning_status") String versioningStatus) {}
    private record ListEntry(String id, String name) {}
    private record StorageError(String code, String message) {}
}
