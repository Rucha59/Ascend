package com.sprout.backend;

import com.sprout.backend.security.JwtService.VerifiedToken;
import com.sprout.backend.security.TokenRevocationStore;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
class SproutBackendApplicationTests {

    @Autowired private TokenRevocationStore revocations;

    @Test
    void contextLoads() {
        // Verifies the Spring context (security, JPA, JWT beans) wires up cleanly.
    }

    @Test
    void persistsTokenRevocationAcrossDatabaseTransactions() {
        UUID tokenId = UUID.randomUUID();
        VerifiedToken token = new VerifiedToken(tokenId, 42L, Instant.now().plusSeconds(3600));

        assertThat(revocations.isRevoked(tokenId)).isFalse();
        revocations.revoke(token);
        revocations.revoke(token);

        assertThat(revocations.isRevoked(tokenId)).isTrue();
        assertThat(revocations.isRevoked(UUID.randomUUID())).isFalse();
    }
}
