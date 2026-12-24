package com.example.demo.controller;

import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.IncorrectResultSizeDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private static final Pattern PG_URL_PATTERN = Pattern.compile("(?i)(jdbc:)?postgres(?:ql)?://[^\\s'\"`]+");
    private static final Pattern NPG_TOKEN_PATTERN = Pattern.compile("\\bnpg_[A-Za-z0-9_-]+");
    private static final Pattern SECRET_KV_PATTERN =
            Pattern.compile("(?i)(password|passwd|pwd|secret|token|apikey|api_key)\\s*[:=]\\s*[^\\s,;,'\"`&]+");

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidation(MethodArgumentNotValidException ex) {
        String msg = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(fe -> fe.getField() + " " + (fe.getDefaultMessage() == null ? "is invalid" : fe.getDefaultMessage()))
                .orElse("Invalid request payload.");
        return build(HttpStatus.BAD_REQUEST, "ValidationError", sanitize(msg), null);
    }

    @ExceptionHandler({IllegalArgumentException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<Map<String, String>> handleBadRequest(Exception ex) {
        log.warn("[API] Bad request ({}): {}", ex.getClass().getSimpleName(), sanitize(ex.getMessage()));
        return build(HttpStatus.BAD_REQUEST, "BadRequest", "Invalid request payload.", null);
    }

    @ExceptionHandler(IncorrectResultSizeDataAccessException.class)
    public ResponseEntity<Map<String, String>> handleDuplicateLookup(IncorrectResultSizeDataAccessException ex) {
        log.warn("[API] Duplicate record lookup: {}", sanitize(ex.getMessage()));
        return build(HttpStatus.CONFLICT, "Conflict", "A duplicate record already exists.", "DUPLICATE_RECORD");
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> handleConflict(DataIntegrityViolationException ex) {
        SQLException sqlEx = findSqlException(ex);
        String sqlState = sqlEx != null ? sqlEx.getSQLState() : null;
        log.warn("[API] Data integrity violation (sqlState={}): {}", sqlState, sanitize(rootMessage(ex)));
        if ("23502".equals(sqlState)) {
            return build(
                    HttpStatus.BAD_REQUEST,
                    "ValidationError",
                    "A required database field is missing. Check that DATABASE_URL points to the storefront database.",
                    sqlState);
        }
        return build(
                HttpStatus.CONFLICT,
                "Conflict",
                "Record conflicts with an existing database constraint.",
                sqlState);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> handleGeneric(Exception ex) {
        SQLException sqlEx = findSqlException(ex);
        String sqlState = sqlEx != null ? sqlEx.getSQLState() : null;
        log.error(
                "[API] Unhandled exception ({}, sqlState={}): {}",
                ex.getClass().getSimpleName(),
                sqlState,
                sanitize(rootMessage(ex)));

        if ("22P02".equals(sqlState) || "42883".equals(sqlState)) {
            return build(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "SchemaMismatch",
                    "Database table column types do not match (for example, old numeric IDs instead of text IDs). Point DATABASE_URL to the storefront PostgreSQL database.",
                    sqlState);
        }
        if ("42703".equals(sqlState) || "42P01".equals(sqlState)) {
            return build(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "SchemaMismatch",
                    "Database is missing a required table or column. Point DATABASE_URL to the storefront PostgreSQL database.",
                    sqlState);
        }
        if (sqlState != null && sqlState.startsWith("08")) {
            return build(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "DatabaseUnavailable",
                    "Database connection was interrupted. Please try again.",
                    sqlState);
        }
        return build(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "InternalServerError",
                "Unable to complete database operation.",
                sqlState);
    }

    private static ResponseEntity<Map<String, String>> build(
            HttpStatus status, String error, String message, String sqlState) {
        Map<String, String> body = new LinkedHashMap<>();
        body.put("error", error);
        body.put("message", message);
        if (sqlState != null && !sqlState.isBlank()) {
            body.put("code", sqlState);
        }
        return ResponseEntity.status(status).body(body);
    }

    private static SQLException findSqlException(Throwable ex) {
        Throwable cur = ex;
        int depth = 0;
        while (cur != null && depth++ < 20) {
            if (cur instanceof SQLException sqlEx) {
                return sqlEx;
            }
            cur = cur.getCause();
        }
        return null;
    }

    private static String rootMessage(Throwable ex) {
        Throwable cur = ex;
        String last = ex != null ? ex.getMessage() : null;
        int depth = 0;
        while (cur != null && depth++ < 20) {
            if (cur.getMessage() != null && !cur.getMessage().isBlank()) {
                last = cur.getMessage();
            }
            cur = cur.getCause();
        }
        return last;
    }

    private static String sanitize(String input) {
        if (input == null) {
            return "Request error";
        }
        String s = PG_URL_PATTERN.matcher(input).replaceAll("postgresql://[redacted]");
        s = NPG_TOKEN_PATTERN.matcher(s).replaceAll("[redacted]");
        s = SECRET_KV_PATTERN.matcher(s).replaceAll("$1=[redacted]");
        return s.length() > 300 ? s.substring(0, 300) : s;
    }
}
