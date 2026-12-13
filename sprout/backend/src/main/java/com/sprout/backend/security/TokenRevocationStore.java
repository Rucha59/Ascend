package com.sprout.backend.security;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZoneOffset;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
public class TokenRevocationStore {

    private final JdbcTemplate jdbc;

    public boolean isRevoked(UUID tokenId) {
        Boolean revoked = jdbc.queryForObject("""
                SELECT CASE WHEN row_security_active('public.revoked_ascend_tokens') THEN NULL
                    ELSE EXISTS (SELECT 1 FROM public.revoked_ascend_tokens WHERE token_id = ?)
                END
                """, Boolean.class, tokenId);
        if (revoked == null) {
            throw new IllegalStateException("The Ascend database role must be able to read all token revocations.");
        }
        return revoked;
    }

    @Transactional
    public void revoke(JwtService.VerifiedToken token) {
        jdbc.update("""
                INSERT INTO public.revoked_ascend_tokens (token_id, expires_at)
                VALUES (?, ?) ON CONFLICT (token_id) DO NOTHING
                """, token.id(), token.expiresAt().atOffset(ZoneOffset.UTC));

        // Keep a grace period so cleanup cannot race a validator whose clock is slightly behind.
        jdbc.update("""
                DELETE FROM public.revoked_ascend_tokens WHERE expires_at < CURRENT_TIMESTAMP - INTERVAL '1 day'
                """);
    }
}
