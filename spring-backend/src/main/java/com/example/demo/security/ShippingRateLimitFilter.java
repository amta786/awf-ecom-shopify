package com.example.demo.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Fixed-window rate limiter for the public PIN-code validation endpoints.
 * The caller is normally the storefront server, so the end customer's address is expected in X-Client-IP
 * (falls back to the socket address). In-memory per instance: for multi-instance deployments put an edge
 * limiter (or Redis-backed bucket) in front as well.
 */
public class ShippingRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;
    private final int limitPerWindow;
    private final ConcurrentHashMap<String, long[]> windows = new ConcurrentHashMap<>(); // key -> [windowStart, count]

    public ShippingRateLimitFilter(int limitPerWindow) {
        this.limitPerWindow = Math.max(1, limitPerWindow);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String p = request.getRequestURI();
        return p == null || !(p.equals("/api/shipping/check-pincode") || p.startsWith("/api/shipping/serviceability/"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String client = req.getHeader("X-Client-IP");
        if (client == null || client.isBlank()) client = req.getRemoteAddr();
        client = client.trim();
        if (client.length() > 64) client = client.substring(0, 64);

        long now = System.currentTimeMillis();
        long[] w = windows.compute(client, (k, cur) -> {
            if (cur == null || now - cur[0] >= WINDOW_MS) return new long[]{now, 1};
            cur[1]++;
            return cur;
        });
        if (windows.size() > 50_000) windows.entrySet().removeIf(e -> now - e.getValue()[0] >= WINDOW_MS);

        if (w[1] > limitPerWindow) {
            long retry = Math.max(1, (WINDOW_MS - (now - w[0])) / 1000);
            res.setStatus(429);
            res.setHeader("Retry-After", String.valueOf(retry));
            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
            res.setCharacterEncoding(StandardCharsets.UTF_8.name());
            res.getWriter().write("{\"error\":\"TooManyRequests\",\"message\":\"Too many PIN code checks. Please retry shortly.\"}");
            return;
        }
        chain.doFilter(req, res);
    }
}
