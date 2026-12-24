package com.example.demo.controller;

import com.example.demo.repository.OrderRepository;
import com.example.demo.repository.PaymentRepository;
import com.example.demo.repository.ProductRepository;
import com.example.demo.repository.UserRepository;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

    private final JdbcTemplate jdbcTemplate;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;

    public HealthController(
            JdbcTemplate jdbcTemplate,
            UserRepository userRepository,
            ProductRepository productRepository,
            OrderRepository orderRepository,
            PaymentRepository paymentRepository) {
        this.jdbcTemplate = jdbcTemplate;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
    }

    @GetMapping("/")
    public Map<String, Object> root() {
        return Map.of(
                "service", "awf-springpost",
                "status", "ok",
                "api", "/api/v1");
    }

    @GetMapping("/api/v1/health")
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", true);
        body.put("service", "awf-springpost");
        body.put("java", System.getProperty("java.version"));
        try {
            String dbName = jdbcTemplate.queryForObject("SELECT current_database()", String.class);
            body.put("database", dbName == null ? "connected" : dbName);
            body.put("status", "connected");
            return ResponseEntity.ok(body);
        } catch (Exception ex) {
            body.put("ok", false);
            body.put("status", "error");
            body.put("message", "Database health check failed.");
            return ResponseEntity.status(503).body(body);
        }
    }

    @GetMapping("/api/v1/stats")
    public Map<String, Object> stats() {
        String dbName = jdbcTemplate.queryForObject("SELECT current_database()", String.class);
        Map<String, Long> counts = new LinkedHashMap<>();
        counts.put("users", userRepository.count());
        counts.put("products", productRepository.count());
        counts.put("orders", orderRepository.count());
        counts.put("payments", paymentRepository.count());

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "connected");
        body.put("database", dbName == null ? "neondb" : dbName);
        body.put("counts", counts);
        return body;
    }
}
