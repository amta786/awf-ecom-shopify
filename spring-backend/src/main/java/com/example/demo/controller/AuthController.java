package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.dto.AuthDtos.RegisterRequest;
import com.example.demo.dto.AuthDtos.VerifyRequest;
import com.example.demo.dto.AuthDtos.VerifyResponse;
import com.example.demo.model.UserEntity;
import com.example.demo.repository.UserRepository;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthController(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        if (userRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Email already registered"));
        }

        UserEntity user = new UserEntity();
        String id = (req.id() != null && !req.id().isBlank())
                ? req.id().trim()
                : "user_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        user.setId(id);
        user.setName(req.name().trim());
        user.setEmail(normalizedEmail);
        user.setPassword(encodeIfNeeded(req.password(), passwordEncoder));
        String rawRole = req.role() == null ? "" : req.role().trim().toLowerCase();
        String requestedRole = "seller".equals(rawRole) ? "seller" : "customer";
        user.setRole(requestedRole);
        user.setAvatar(req.avatar());
        user.setPhone(req.phone());
        user.setAddresses(req.addresses() != null ? req.addresses() : "[]");
        user.setTotalSpent(0.0);
        user.setTotalEarned(0.0);
        user.setLoyaltyTier("Bronze");
        user.setCreatedAt(UtcLocalDateTimeCodec.nowUtc());

        UserEntity saved = userRepository.save(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PostMapping("/verify")
    public ResponseEntity<VerifyResponse> verify(@Valid @RequestBody VerifyRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        Optional<UserEntity> found = userRepository.findByEmailIgnoreCase(normalizedEmail);
        if (found.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new VerifyResponse(false, null));
        }

        UserEntity user = found.get();
        String stored = user.getPassword();
        if (stored == null || stored.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new VerifyResponse(false, null));
        }

        boolean matched;
        if (isBcryptHash(stored)) {
            matched = passwordEncoder.matches(req.password(), stored);
        } else {
            matched = MessageDigest.isEqual(
                    stored.getBytes(StandardCharsets.UTF_8),
                    req.password().getBytes(StandardCharsets.UTF_8));
            if (matched) {
                user.setPassword(passwordEncoder.encode(req.password()));
                userRepository.save(user);
            }
        }

        if (!matched) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new VerifyResponse(false, null));
        }
        return ResponseEntity.ok(new VerifyResponse(true, user));
    }

    public static boolean isBcryptHash(String value) {
        return value != null && (value.startsWith("$2a$") || value.startsWith("$2b$") || value.startsWith("$2y$"));
    }

    public static String encodeIfNeeded(String raw, PasswordEncoder encoder) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return isBcryptHash(raw) ? raw : encoder.encode(raw);
    }
}
