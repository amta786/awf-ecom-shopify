package com.example.demo.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class ApiKeyAuthFilter extends OncePerRequestFilter {

    private final String expectedApiKey;
    private final String adminApiKey;

    public ApiKeyAuthFilter(String expectedApiKey) {
        this(expectedApiKey, "");
    }

    /** adminApiKey (optional) additionally grants ROLE_ADMIN for /api/admin/** shipping administration. */
    public ApiKeyAuthFilter(String expectedApiKey, String adminApiKey) {
        this.expectedApiKey = expectedApiKey == null ? "" : expectedApiKey.trim();
        this.adminApiKey = adminApiKey == null ? "" : adminApiKey.trim();
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        if (path == null) {
            return false;
        }
        return "/".equals(path)
                || "/api/v1/health".equals(path)
                || "/actuator/health".equals(path)
                || path.startsWith("/actuator/health/")
                || "/swagger-ui.html".equals(path)
                || path.startsWith("/swagger-ui/")
                || path.startsWith("/v3/api-docs")
                || path.startsWith("/api/webhooks/shipping/")
                || path.startsWith("/api/v1/webhooks/shipping/")
                || "/api/v1/webhooks/razorpay".equals(path);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {
        if (expectedApiKey.isEmpty()) {
            writeJsonError(
                    response,
                    HttpServletResponse.SC_SERVICE_UNAVAILABLE,
                    "ServiceUnavailable",
                    "SPRING_BACKEND_API_KEY is not configured on the Spring Boot server.");
            return;
        }

        String provided = extractToken(request);
        boolean isAdmin = !adminApiKey.isEmpty() && !provided.isEmpty() && constantTimeEquals(adminApiKey, provided);
        if (provided.isEmpty() || (!isAdmin && !constantTimeEquals(expectedApiKey, provided))) {
            writeJsonError(
                    response,
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Unauthorized",
                    "Missing or invalid API key.");
            return;
        }

        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                isAdmin ? "admin-service" : "storefront-service",
                null,
                isAdmin
                        ? List.of(new SimpleGrantedAuthority("ROLE_SERVICE"), new SimpleGrantedAuthority("ROLE_ADMIN"))
                        : List.of(new SimpleGrantedAuthority("ROLE_SERVICE")));
        SecurityContextHolder.getContext().setAuthentication(auth);
        filterChain.doFilter(request, response);
    }

    private static String extractToken(HttpServletRequest request) {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return authHeader.substring(7).trim();
        }
        String apiKeyHeader = request.getHeader("X-API-Key");
        return apiKeyHeader == null ? "" : apiKeyHeader.trim();
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8));
    }

    private static void writeJsonError(HttpServletResponse response, int status, String error, String message)
            throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"error\":\"" + error + "\",\"message\":\"" + message + "\"}");
    }
}
