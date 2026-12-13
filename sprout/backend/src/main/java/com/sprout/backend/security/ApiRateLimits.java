package com.sprout.backend.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.server.PathContainer;
import org.springframework.stereotype.Component;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

import java.io.IOException;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Pattern;

@Component
class ApiRateLimits {

    private static final PathPatternParser PATHS = PathPatternParser.defaultInstance;
    private static final PathPattern API = PATHS.parse("/api/**");
    private static final PathPattern REGISTER_OAUTH = PATHS.parse("/api/auth/register-oauth");
    private static final PathPattern SUPABASE = PATHS.parse("/api/auth/supabase");
    private static final PathPattern LOGOUT = PATHS.parse("/api/auth/logout");
    private static final PathPattern ANALYTICS = PATHS.parse("/api/analytics");
    private static final List<PathPattern> DOWNLOADS = List.of(
            PATHS.parse("/api/journal/images/{imageId}/file"),
            PATHS.parse("/api/habits/evidence/images/{photoId}/file"));
    private static final List<PathPattern> UPLOADS = List.of(
            PATHS.parse("/api/journal/{date}/images"),
            PATHS.parse("/api/habits/{habitId}/logs/images"));
    private static final Pattern IPV4 = Pattern.compile("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}");
    private static final Pattern IPV6 = Pattern.compile("[0-9a-fA-F:.]{1,45}");
    private static final int MAX_KEYS = 16_384;

    // Burst capacity, sustained requests per minute and maximum tracked identities.
    private final TokenBucketLimiter<String> apiIp = new TokenBucketLimiter<>(180, 600, MAX_KEYS, System::nanoTime);
    private final TokenBucketLimiter<String> signInIp = new TokenBucketLimiter<>(12, 30, MAX_KEYS, System::nanoTime);
    private final TokenBucketLimiter<Long> account = new TokenBucketLimiter<>(100, 240, MAX_KEYS, System::nanoTime);
    private final TokenBucketLimiter<Long> analytics = new TokenBucketLimiter<>(12, 30, MAX_KEYS, System::nanoTime);
    private final TokenBucketLimiter<Long> downloads = new TokenBucketLimiter<>(30, 90, MAX_KEYS, System::nanoTime);
    private final TokenBucketLimiter<Long> uploads = new TokenBucketLimiter<>(8, 12, MAX_KEYS, System::nanoTime);

    private final boolean onRender;

    ApiRateLimits(@Value("${RENDER:false}") boolean onRender) {
        this.onRender = onRender;
    }

    static PathContainer path(HttpServletRequest request) {
        return PathContainer.parsePath(request.getRequestURI().substring(request.getContextPath().length()));
    }

    static boolean isSignIn(String method, PathContainer path) {
        return "POST".equals(method) && (REGISTER_OAUTH.matches(path) || SUPABASE.matches(path));
    }

    long beforeAuthentication(HttpServletRequest request, PathContainer path) {
        if (!API.matches(path)) {
            return 0;
        }

        String ip = clientIp(request);
        long retryAfter = apiIp.retryAfterSeconds(ip);
        if (retryAfter == 0 && isSignIn(request.getMethod(), path)) {
            retryAfter = signInIp.retryAfterSeconds(ip);
        }
        return retryAfter;
    }

    long afterAuthentication(long userId, String method, PathContainer path) {
        if (!API.matches(path) || ("POST".equals(method) && LOGOUT.matches(path))) {
            return 0;
        }

        long retryAfter = account.retryAfterSeconds(userId);
        if (retryAfter > 0) {
            return retryAfter;
        }
        if ("POST".equals(method) && UPLOADS.stream().anyMatch(pattern -> pattern.matches(path))) {
            return uploads.retryAfterSeconds(userId);
        }
        if ("GET".equals(method) || "HEAD".equals(method)) {
            if (ANALYTICS.matches(path)) {
                return analytics.retryAfterSeconds(userId);
            }
            if (DOWNLOADS.stream().anyMatch(pattern -> pattern.matches(path))) {
                return downloads.retryAfterSeconds(userId);
            }
        }
        return 0;
    }

    static void reject(HttpServletResponse response, long retryAfter) throws IOException {
        response.setStatus(429);
        response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(retryAfter));
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write("{\"message\":\"Too many requests. Please try again shortly.\"}");
    }

    private String clientIp(HttpServletRequest request) {
        // Render's public ingress validates this header. Ascend's free service has no private ingress.
        // Use the socket address everywhere else and never use client-provided X-Forwarded-For.
        String address = onRender ? normalizeIp(request.getHeader("CF-Connecting-IP")) : null;
        if (address == null) {
            address = normalizeIp(request.getRemoteAddr());
        }
        return address == null ? "unknown" : address;
    }

    private static String normalizeIp(String value) {
        if (value == null || value.length() > 45) {
            return null;
        }
        String address = value.trim();
        if (IPV4.matcher(address).matches()) {
            String[] octets = address.split("\\.");
            for (int i = 0; i < octets.length; i++) {
                int octet = Integer.parseInt(octets[i]);
                if (octet > 255) {
                    return null;
                }
                octets[i] = Integer.toString(octet);
            }
            return String.join(".", octets);
        }
        if (!address.contains(":") || !IPV6.matcher(address).matches()) {
            return null;
        }
        try {
            InetAddress parsed = InetAddress.getByName(address);
            if (parsed instanceof Inet6Address) {
                // Share a limit across temporary addresses in the same IPv6 /64.
                return HexFormat.of().formatHex(parsed.getAddress(), 0, 8);
            }
            return parsed.getHostAddress();
        } catch (UnknownHostException ignored) {
            return null;
        }
    }
}
