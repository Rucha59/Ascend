package com.sprout.backend.controller;

// import com.sprout.backend.dto.request.LoginRequest;
import com.sprout.backend.dto.request.RegisterOAuthRequest;
// import com.sprout.backend.dto.request.RegisterRequest;
import com.sprout.backend.dto.response.AuthResponse;
import com.sprout.backend.exception.ApiException;
import com.sprout.backend.security.JwtAuthenticationFilter;
import com.sprout.backend.security.JwtService;
import com.sprout.backend.security.TokenRevocationStore;
import com.sprout.backend.service.AuthService;
// import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final JwtDecoder supabaseJwtDecoder;
    private final TokenRevocationStore revocations;

    /* Email/password authentication is paused. Restore the matching service methods
       and security matchers before re-enabling these routes.
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }
    */


    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @RequestAttribute(JwtAuthenticationFilter.VERIFIED_TOKEN_ATTRIBUTE) JwtService.VerifiedToken token) {
        revocations.revoke(token);
        return ResponseEntity.noContent().build();
    }

    @PostMapping({"/register-oauth", "/supabase"})
    public ResponseEntity<AuthResponse> registerOAuth(
            @RequestHeader(value = "Authorization", required = false)
            String authorization) {

        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "Missing Supabase access token"
            );
        }

        Jwt jwt;

        try {
            jwt = supabaseJwtDecoder.decode(authorization.substring(7));
        } catch (JwtException ex) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid Supabase access token"
            );
        }

        // Remove this Google-only restriction when verified email sign-in is restored.
        if (!isGoogleSession(jwt)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Sign in with Google to continue.");
        }

        String email = jwt.getClaimAsString("email");
        Map<String, Object> metadata = jwt.getClaimAsMap("user_metadata");

        if (email == null || email.isBlank() || !email.contains("@")) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "Valid email is required"
            );
        }

        String fallbackUsername = email.substring(0, email.indexOf("@"));

        String name = metadata != null &&
                metadata.get("name") instanceof String value
                ? value
                : fallbackUsername;

        String username = metadata != null &&
                metadata.get("username") instanceof String value
                ? value
                : metadata != null &&
                metadata.get("user_name") instanceof String value
                  ? value
                  : fallbackUsername;

        UUID subject;
        try {
            if (jwt.getSubject() == null) throw new IllegalArgumentException();
            subject = UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid Supabase account ID");
        }

        RegisterOAuthRequest request = new RegisterOAuthRequest(subject, email, name, username);

        return ResponseEntity.ok(authService.registerOAuth(request));
    }

    private boolean isGoogleSession(Jwt jwt) {
        if (!(jwt.getClaim("amr") instanceof List<?> methods)
                || methods.stream().noneMatch(method ->
                        method instanceof Map<?, ?> entry && "oauth".equals(entry.get("method")))) {
            return false;
        }

        Map<String, Object> metadata = jwt.getClaimAsMap("app_metadata");
        if (metadata == null) return false;

        // A linked email identity is allowed. Another OAuth provider would make the
        // generic "oauth" method insufficient to identify which provider was used.
        if (metadata.get("providers") instanceof List<?> providers) {
            return providers.contains("google")
                    && providers.stream().allMatch(provider -> "google".equals(provider) || "email".equals(provider));
        }
        return "google".equals(metadata.get("provider"));
    }
}
