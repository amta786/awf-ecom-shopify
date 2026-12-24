package com.example.demo.config;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.StringJoiner;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

@Configuration
public class DataSourceConfig {

    @Value("${DATABASE_URL:}")
    private String databaseUrl;

    @Value("${POSTGRES_URL:}")
    private String postgresUrl;

    @Value("${SPRING_DATASOURCE_URL:}")
    private String springDatasourceUrl;

    @Value("${SPRING_DATASOURCE_USERNAME:}")
    private String springDatasourceUsername;

    @Value("${SPRING_DATASOURCE_PASSWORD:}")
    private String springDatasourcePassword;

    @Bean
    @Primary
    public DataSource dataSource() {
        String rawUrl = firstNonBlank(databaseUrl, postgresUrl, springDatasourceUrl);
        if (rawUrl.isEmpty()) {
            throw new IllegalStateException(
                    "Database URL is not configured. Set DATABASE_URL or SPRING_DATASOURCE_URL in environment variables.");
        }

        HikariConfig config = new HikariConfig();
        config.setDriverClassName("org.postgresql.Driver");
        config.setPoolName("awf-neon-hikari");
        config.setMaximumPoolSize(5);
        config.setMinimumIdle(0);
        config.setIdleTimeout(30_000L);
        config.setConnectionTimeout(20_000L);
        config.setMaxLifetime(300_000L);
        config.setKeepaliveTime(0L);

        if (rawUrl.startsWith("jdbc:")) {
            config.setJdbcUrl(normalizeJdbcQuery(rawUrl));
            String user = stripQuotes(springDatasourceUsername);
            String pass = stripQuotes(springDatasourcePassword);
            if (!user.isEmpty()) {
                config.setUsername(user);
            }
            if (!pass.isEmpty()) {
                config.setPassword(pass);
            }
            return new HikariDataSource(config);
        }

        ParsedUrl parsed = parsePostgresUrl(rawUrl);
        String jdbcUrl = "jdbc:postgresql://" + parsed.hostPort + "/" + parsed.database;
        if (!parsed.query.isEmpty()) {
            jdbcUrl = jdbcUrl + "?" + parsed.query;
        }
        config.setJdbcUrl(jdbcUrl);
        if (!parsed.username.isEmpty()) {
            config.setUsername(parsed.username);
        } else if (!stripQuotes(springDatasourceUsername).isEmpty()) {
            config.setUsername(stripQuotes(springDatasourceUsername));
        }
        if (!parsed.password.isEmpty()) {
            config.setPassword(parsed.password);
        } else if (!stripQuotes(springDatasourcePassword).isEmpty()) {
            config.setPassword(stripQuotes(springDatasourcePassword));
        }
        return new HikariDataSource(config);
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            String cleaned = stripQuotes(v);
            if (!cleaned.isEmpty()) {
                return cleaned;
            }
        }
        return "";
    }

    private static String stripQuotes(String value) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        if (trimmed.length() >= 2
                && ((trimmed.startsWith("\"") && trimmed.endsWith("\""))
                || (trimmed.startsWith("'") && trimmed.endsWith("'")))) {
            return trimmed.substring(1, trimmed.length() - 1).trim();
        }
        return trimmed;
    }

    private static String normalizeJdbcQuery(String jdbcUrl) {
        int qIdx = jdbcUrl.indexOf('?');
        String base = qIdx >= 0 ? jdbcUrl.substring(0, qIdx) : jdbcUrl;
        String query = qIdx >= 0 ? jdbcUrl.substring(qIdx + 1) : "";
        boolean isLocal = base.contains("localhost") || base.contains("127.0.0.1");
        boolean isPooler = base.contains("-pooler.");
        String normalized = rebuildQuery(query, isLocal, isPooler);
        return normalized.isEmpty() ? base : base + "?" + normalized;
    }

    private static ParsedUrl parsePostgresUrl(String raw) {
        String rest = raw;
        if (rest.toLowerCase().startsWith("postgresql://")) {
            rest = rest.substring("postgresql://".length());
        } else if (rest.toLowerCase().startsWith("postgres://")) {
            rest = rest.substring("postgres://".length());
        } else {
            throw new IllegalArgumentException("Unsupported database URL scheme. Expected postgresql:// or jdbc:postgresql://");
        }

        String rawQuery = "";
        int qIdx = rest.indexOf('?');
        if (qIdx >= 0) {
            rawQuery = rest.substring(qIdx + 1);
            rest = rest.substring(0, qIdx);
        }

        String authority = rest;
        String database = "neondb";
        int slashIdx = rest.indexOf('/');
        if (slashIdx >= 0) {
            authority = rest.substring(0, slashIdx);
            String dbPart = rest.substring(slashIdx + 1);
            if (!dbPart.isEmpty()) {
                database = dbPart.split("/")[0];
            }
        }

        String username = "";
        String password = "";
        String hostPort = authority;
        int atIdx = authority.lastIndexOf('@');
        if (atIdx >= 0) {
            String userInfo = authority.substring(0, atIdx);
            hostPort = authority.substring(atIdx + 1);
            int colonIdx = userInfo.indexOf(':');
            if (colonIdx >= 0) {
                username = urlDecode(userInfo.substring(0, colonIdx));
                password = urlDecode(userInfo.substring(colonIdx + 1));
            } else {
                username = urlDecode(userInfo);
            }
        }

        if (hostPort.isEmpty()) {
            throw new IllegalArgumentException("Database URL is missing a host.");
        }

        boolean isLocal = hostPort.startsWith("localhost") || hostPort.startsWith("127.0.0.1");
        boolean isPooler = hostPort.contains("-pooler.");
        String normalizedQuery = rebuildQuery(rawQuery, isLocal, isPooler);
        return new ParsedUrl(hostPort, database, username, password, normalizedQuery);
    }

    private static String rebuildQuery(String rawQuery, boolean isLocal, boolean isPooler) {
        Map<String, String> params = new LinkedHashMap<>();
        boolean hasSslMode = false;
        boolean hasPrepareThreshold = false;
        if (rawQuery != null && !rawQuery.isBlank()) {
            for (String pair : rawQuery.split("&")) {
                if (pair.isBlank()) {
                    continue;
                }
                int eqIdx = pair.indexOf('=');
                String key = eqIdx >= 0 ? pair.substring(0, eqIdx).trim() : pair.trim();
                String val = eqIdx >= 0 ? pair.substring(eqIdx + 1).trim() : "";
                if ("channel_binding".equalsIgnoreCase(key) || "channelBinding".equalsIgnoreCase(key)) {
                    continue;
                }
                if ("sslmode".equalsIgnoreCase(key)) {
                    hasSslMode = true;
                }
                if ("prepareThreshold".equalsIgnoreCase(key)) {
                    hasPrepareThreshold = true;
                }
                params.put(key, val);
            }
        }
        if (!isLocal && !hasSslMode) {
            params.put("sslmode", "require");
        }
        if (isPooler && !hasPrepareThreshold) {
            params.put("prepareThreshold", "0");
        }
        StringJoiner joiner = new StringJoiner("&");
        for (Map.Entry<String, String> entry : params.entrySet()) {
            joiner.add(entry.getValue().isEmpty() ? entry.getKey() : entry.getKey() + "=" + entry.getValue());
        }
        return joiner.toString();
    }

    private static String urlDecode(String value) {
        try {
            return URLDecoder.decode(value, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException ex) {
            return value;
        }
    }

    private record ParsedUrl(String hostPort, String database, String username, String password, String query) {}
}
