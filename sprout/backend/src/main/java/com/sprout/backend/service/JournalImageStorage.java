package com.sprout.backend.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.sprout.backend.exception.ApiException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.HttpClientErrorException;

import java.net.http.HttpClient;
import java.time.Duration;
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
        this(storageClient(projectUrl, serviceKey), bucket);
    }

    JournalImageStorage(RestClient client, String bucket) {
        this.client = client;
        this.bucket = bucket;
    }

    boolean isConfigured() {
        return client != null;
    }

    private static RestClient storageClient(String projectUrl, String serviceKey) {
        if (serviceKey.isBlank()) return null;

        var requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).build());
        requests.setReadTimeout(Duration.ofSeconds(15));
        var builder = RestClient.builder()
                .baseUrl(projectUrl.replaceAll("/+$", "") + "/storage/v1")
                .requestFactory(requests);
        builder.defaultHeader("apikey", serviceKey);
        // Legacy service-role keys are JWTs. New Supabase secret keys use the API key header only.
        if (!serviceKey.startsWith("sb_secret_")) {
            builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + serviceKey);
        }
        return builder.build();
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
                requireStorage().method(HttpMethod.DELETE)
                        .uri(builder -> builder.pathSegment("object", bucket).build())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("prefixes", paths.subList(from, Math.min(from + 1000, paths.size()))))
                        .retrieve().toBodilessEntity();
            }
        } catch (RestClientException ex) {
            throw unavailable();
        }
    }

    private RestClient requireStorage() {
        if (client == null) throw unavailable();
        return client;
    }

    private ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Journal image storage is unavailable.");
    }

    private record Bucket(@JsonProperty("public") Boolean isPublic) {}
}
