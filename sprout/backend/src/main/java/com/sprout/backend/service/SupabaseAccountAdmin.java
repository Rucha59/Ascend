package com.sprout.backend.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.sprout.backend.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

@Component
public class SupabaseAccountAdmin {

    private final RestClient auth;
    private final RestClient storage;

    public SupabaseAccountAdmin(@Value("${sprout.supabase.url}") String projectUrl,
                                @Value("${sprout.supabase.account-admin-key:}") String key) {
        auth = serviceClient(projectUrl, key, "/auth/v1");
        storage = serviceClient(projectUrl, key, "/storage/v1");
    }

    boolean isConfigured() {
        return auth != null;
    }

    void verifyUserIfConfigured(UUID id) {
        if (isConfigured() && !userExists(id)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Sign in with Google again.");
        }
    }

    boolean userExists(UUID id) {
        try {
            var user = auth.get().uri("/admin/users/{id}", id).retrieve().body(AuthUser.class);
            if (user == null || !id.equals(user.id())) throw unavailable();
            return true;
        } catch (RestClientResponseException ex) {
            if (isMissingUser(ex)) return false;
            throw unavailable();
        } catch (RestClientException ex) {
            throw unavailable();
        }
    }

    void deleteUser(UUID id) {
        try {
            auth.method(HttpMethod.DELETE).uri("/admin/users/{id}", id)
                    .contentType(MediaType.APPLICATION_JSON).body(Map.of("should_soft_delete", false))
                    .retrieve().toBodilessEntity();
        } catch (RestClientResponseException ex) {
            if (!isMissingUser(ex)) throw unavailable();
        } catch (RestClientException ex) {
            throw unavailable();
        }
    }

    RestClient storage() {
        return storage;
    }

    private boolean isMissingUser(RestClientResponseException ex) {
        if (ex.getStatusCode().value() != 404) return false;
        try {
            var error = ex.getResponseBodyAs(AuthError.class);
            return error != null && "user_not_found".equals(error.code());
        } catch (RestClientException ignored) {
            return false;
        }
    }

    static RestClient serviceClient(String projectUrl, String key, String apiPath) {
        if (key.isBlank()) return null;
        var requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).build());
        requests.setReadTimeout(Duration.ofSeconds(15));
        var builder = RestClient.builder().baseUrl(projectUrl.replaceAll("/+$", "") + apiPath)
                .requestFactory(requests).defaultHeader("apikey", key);
        if (!key.startsWith("sb_secret_")) builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + key);
        return builder.build();
    }

    private static ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Supabase account management is temporarily unavailable.");
    }

    private record AuthUser(UUID id) {}
    private record AuthError(@JsonProperty("error_code") String code) {}
}
