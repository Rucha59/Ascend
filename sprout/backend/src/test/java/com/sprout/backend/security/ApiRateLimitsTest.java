package com.sprout.backend.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class ApiRateLimitsTest {

    @Test
    void aFullLimiterPreservesExistingBucketsAndIdleKeysExpire() {
        AtomicLong time = new AtomicLong();
        var limiter = new TokenBucketLimiter<String>(2, 30, 1, time::get);

        assertThat(limiter.retryAfterSeconds("first")).isZero();
        assertThat(limiter.retryAfterSeconds("first")).isZero();
        assertThat(limiter.retryAfterSeconds("new")).isPositive();
        assertThat(limiter.retryAfterSeconds("first")).isEqualTo(2);

        time.addAndGet(Duration.ofSeconds(3).toNanos());
        assertThat(limiter.retryAfterSeconds("first")).isZero();
        time.addAndGet(Duration.ofMinutes(5).toNanos());
        assertThat(limiter.retryAfterSeconds("new")).isZero();
    }

    @Test
    void renderUsesItsIngressAddressAndIgnoresForwardedFor() {
        var limiter = new ApiRateLimits(true);
        MockHttpServletRequest request = signInRequest("203.0.113.1", "192.0.2.1");
        for (int i = 0; i < 12; i++) {
            assertThat(limiter.beforeAuthentication(request, ApiRateLimits.path(request))).isZero();
        }

        request.addHeader("X-Forwarded-For", "192.0.2.200");
        assertThat(limiter.beforeAuthentication(request, ApiRateLimits.path(request))).isPositive();

        MockHttpServletRequest other = signInRequest("203.0.113.1", "192.0.2.2");
        assertThat(limiter.beforeAuthentication(other, ApiRateLimits.path(other))).isZero();

        var health = new MockHttpServletRequest("GET", "/actuator/health");
        health.addHeader("CF-Connecting-IP", "192.0.2.1");
        assertThat(limiter.beforeAuthentication(health, ApiRateLimits.path(health))).isZero();
    }

    @Test
    void outsideRenderAClientCannotRotateItsLimitWithHeaders() {
        var limiter = new ApiRateLimits(false);
        for (int i = 1; i <= 12; i++) {
            MockHttpServletRequest request = signInRequest("203.0.113.1", "192.0.2." + i);
            assertThat(limiter.beforeAuthentication(request, ApiRateLimits.path(request))).isZero();
        }

        MockHttpServletRequest request = signInRequest("203.0.113.1", "192.0.2.13");
        assertThat(limiter.beforeAuthentication(request, ApiRateLimits.path(request))).isPositive();
    }

    private MockHttpServletRequest signInRequest(String socketIp, String ingressIp) {
        var request = new MockHttpServletRequest("POST", "/api/auth/register-oauth");
        request.setRemoteAddr(socketIp);
        request.addHeader("CF-Connecting-IP", ingressIp);
        return request;
    }
}
