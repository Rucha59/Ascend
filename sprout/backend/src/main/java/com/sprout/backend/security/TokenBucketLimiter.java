package com.sprout.backend.security;

import java.time.Duration;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.LongSupplier;

final class TokenBucketLimiter<K> {

    private static final long IDLE_NANOS = Duration.ofMinutes(5).toNanos();
    private static final long SECOND_NANOS = Duration.ofSeconds(1).toNanos();

    private final int capacity;
    private final int maxKeys;
    private final double refillPerNano;
    private final LongSupplier clock;
    private final Map<K, Bucket> buckets = new LinkedHashMap<>(16, 0.75f, true);

    TokenBucketLimiter(int capacity, int requestsPerMinute, int maxKeys, LongSupplier clock) {
        this.capacity = capacity;
        this.maxKeys = maxKeys;
        this.refillPerNano = (double) requestsPerMinute / Duration.ofMinutes(1).toNanos();
        this.clock = clock;
    }

    synchronized long retryAfterSeconds(K key) {
        long now = clock.getAsLong();
        Bucket bucket = buckets.get(key);
        if (bucket == null) {
            removeIdleBuckets(now);
            if (buckets.size() >= maxKeys) {
                long untilOldestExpires = IDLE_NANOS - (now - buckets.values().iterator().next().lastAccess);
                return Math.max(1, (long) Math.ceil((double) untilOldestExpires / SECOND_NANOS));
            }
            bucket = new Bucket(capacity, now);
            buckets.put(key, bucket);
        }

        bucket.tokens = Math.min(capacity, bucket.tokens + (now - bucket.lastAccess) * refillPerNano);
        bucket.lastAccess = now;
        if (bucket.tokens < 1) {
            return Math.max(1, (long) Math.ceil((1 - bucket.tokens) / refillPerNano / SECOND_NANOS));
        }

        bucket.tokens--;
        return 0;
    }

    private void removeIdleBuckets(long now) {
        Iterator<Bucket> oldestFirst = buckets.values().iterator();
        while (oldestFirst.hasNext()) {
            if (now - oldestFirst.next().lastAccess < IDLE_NANOS) {
                return;
            }
            oldestFirst.remove();
        }
    }

    private static class Bucket {
        private double tokens;
        private long lastAccess;

        private Bucket(double tokens, long lastAccess) {
            this.tokens = tokens;
            this.lastAccess = lastAccess;
        }
    }
}
