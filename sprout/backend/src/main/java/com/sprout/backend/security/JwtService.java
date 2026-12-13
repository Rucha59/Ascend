package com.sprout.backend.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {

    private final SecretKey signingKey;
    private final JwtParser parser;
    private final long expirationMs;

    public JwtService(@Value("${sprout.jwt.secret}") String secret,
                      @Value("${sprout.jwt.expiration-ms}") long expirationMs) {
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secret.isBlank() || keyBytes.length < 32) {
            throw new IllegalArgumentException("JWT_SECRET must be non-blank and at least 32 bytes.");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.parser = Jwts.parser().verifyWith(signingKey).build();
        this.expirationMs = expirationMs;
    }

    public String generateToken(UserPrincipal principal) {
        Instant now = Instant.now();

        return Jwts.builder()
                .subject(principal.getUsername())
                .claim("uid", principal.getId())
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusMillis(expirationMs)))
                .signWith(signingKey)
                .compact();
    }

    public VerifiedToken verify(String token) {
        Claims claims = parser.parseSignedClaims(token).getPayload();
        Long userId = claims.get("uid", Long.class);
        if (claims.getExpiration() == null || claims.getId() == null || userId == null || userId <= 0) {
            throw new JwtException("Invalid Ascend token claims.");
        }
        return new VerifiedToken(UUID.fromString(claims.getId()), userId, claims.getExpiration().toInstant());
    }

    public record VerifiedToken(UUID id, long userId, Instant expiresAt) {}
}
