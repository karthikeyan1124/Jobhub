package com.hireloop.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Instance-local, in-memory fixed-window rate limiter for {@code /api/**} endpoints.
 *
 * <p><strong>Scope &amp; Limitations:</strong> State is stored in a single JVM
 * {@link ConcurrentHashMap} and is <em>not</em> distributed across multiple application
 * instances. Multi-instance or high-concurrency deployments should use a centralized
 * rate-limiting store (e.g., Redis) or an API gateway.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final int MAX_REQUESTS_PER_WINDOW = 240;
    private static final long WINDOW_MILLIS = 10_000L;
    private static final long CLEANUP_INTERVAL_MILLIS = 60_000L;
    private static final long ENTRY_TTL_MILLIS = WINDOW_MILLIS * 2;

    private static final class WindowCounter {
        volatile long windowStart = System.currentTimeMillis();
        final AtomicInteger count = new AtomicInteger(0);
    }

    private final Map<String, WindowCounter> buckets = new ConcurrentHashMap<>();
    private final AtomicLong lastCleanupAt = new AtomicLong(System.currentTimeMillis());

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())
                || !path.startsWith("/api/")
                || path.equals("/api/health")
                || path.startsWith("/api/health/")
                || path.equals("/api/events/stream")) {
            filterChain.doFilter(request, response);
            return;
        }

        long now = System.currentTimeMillis();
        evictExpiredBucketsIfDue(now);

        String clientKey = resolveClientIp(request);
        WindowCounter counter = buckets.computeIfAbsent(clientKey, k -> new WindowCounter());

        int currentCount;
        long retryAfterSeconds;
        synchronized (counter) {
            if (now - counter.windowStart >= WINDOW_MILLIS) {
                counter.windowStart = now;
                counter.count.set(0);
            }
            currentCount = counter.count.incrementAndGet();
            long remainingMs = Math.max(1_000L, WINDOW_MILLIS - (now - counter.windowStart));
            retryAfterSeconds = (remainingMs + 999L) / 1_000L;
        }

        if (currentCount > MAX_REQUESTS_PER_WINDOW) {
            response.setStatus(429);
            response.setContentType("application/json");
            response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
            response.setHeader("X-RateLimit-Limit", String.valueOf(MAX_REQUESTS_PER_WINDOW));
            response.setHeader("X-RateLimit-Remaining", "0");
            response.getWriter().write(
                    "{\"status\":429,\"error\":\"Rate limit exceeded. Please slow down.\",\"retryAfterSeconds\":"
                            + retryAfterSeconds + ",\"limit\":" + MAX_REQUESTS_PER_WINDOW
                            + ",\"windowSeconds\":" + (WINDOW_MILLIS / 1000L) + "}"
            );
            return;
        }

        response.setHeader("X-RateLimit-Limit", String.valueOf(MAX_REQUESTS_PER_WINDOW));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(Math.max(0, MAX_REQUESTS_PER_WINDOW - currentCount)));
        filterChain.doFilter(request, response);
    }

    private void evictExpiredBucketsIfDue(long now) {
        long prev = lastCleanupAt.get();
        if (now - prev >= CLEANUP_INTERVAL_MILLIS && lastCleanupAt.compareAndSet(prev, now)) {
            buckets.entrySet().removeIf(e -> now - e.getValue().windowStart > ENTRY_TTL_MILLIS);
        }
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int comma = forwarded.indexOf(',');
            return (comma > 0 ? forwarded.substring(0, comma) : forwarded).trim();
        }
        return request.getRemoteAddr();
    }
}
