package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.dto.AuthDtos.BenefitsUpdateRequest;
import com.example.demo.model.UserEntity;
import com.example.demo.repository.UserRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserController(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping
    public List<UserEntity> listAll() {
        return userRepository.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<UserEntity> getById(@PathVariable String id) {
        return userRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/by-email")
    public ResponseEntity<UserEntity> getByEmail(@RequestParam String email) {
        return userRepository.findByEmailIgnoreCase(email.trim().toLowerCase())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<UserEntity> create(@RequestBody UserEntity payload) {
        String id = (payload.getId() != null && !payload.getId().isBlank())
                ? payload.getId().trim()
                : "user_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @PutMapping("/{id}")
    public ResponseEntity<UserEntity> upsert(@PathVariable String id, @RequestBody UserEntity payload) {
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @PatchMapping("/{id}/benefits")
    public ResponseEntity<UserEntity> updateBenefits(
            @PathVariable String id,
            @RequestBody BenefitsUpdateRequest req) {
        Optional<UserEntity> found = userRepository.findById(id);
        if (found.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        UserEntity user = found.get();
        if (req.totalSpent() != null) {
            user.setTotalSpent(req.totalSpent());
        }
        if (req.loyaltyTier() != null && !req.loyaltyTier().isBlank()) {
            user.setLoyaltyTier(req.loyaltyTier().trim());
        }
        if (req.totalEarnedDelta() != null) {
            double current = user.getTotalEarned() == null ? 0.0 : user.getTotalEarned();
            user.setTotalEarned(Math.round((current + req.totalEarnedDelta()) * 100.0) / 100.0);
        }
        return ResponseEntity.ok(userRepository.save(user));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Boolean>> delete(@PathVariable String id) {
        if (userRepository.existsById(id)) {
            userRepository.deleteById(id);
        }
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    private UserEntity upsertInternal(String id, UserEntity payload) {
        String normalizedEmail = payload.getEmail() != null
                ? payload.getEmail().trim().toLowerCase()
                : "user_" + id + "@marketplace.local";

        UserEntity existing = userRepository.findById(id)
                .orElseGet(() -> userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null));

        UserEntity target = existing != null ? existing : new UserEntity();
        if (existing == null) {
            target.setId(id);
            target.setCreatedAt(payload.getCreatedAt() != null ? payload.getCreatedAt() : UtcLocalDateTimeCodec.nowUtc());
        }

        target.setName(payload.getName() != null && !payload.getName().isBlank() ? payload.getName().trim() : "User");
        target.setEmail(normalizedEmail);
        target.setRole(payload.getRole() != null && !payload.getRole().isBlank() ? payload.getRole().trim() : "customer");
        target.setAvatar(payload.getAvatar());
        target.setPhone(payload.getPhone());
        target.setAddresses(payload.getAddresses() != null ? payload.getAddresses() : "[]");
        if (payload.getTotalSpent() != null) {
            target.setTotalSpent(payload.getTotalSpent());
        } else if (target.getTotalSpent() == null) {
            target.setTotalSpent(0.0);
        }
        if (payload.getTotalEarned() != null) {
            target.setTotalEarned(payload.getTotalEarned());
        } else if (target.getTotalEarned() == null) {
            target.setTotalEarned(0.0);
        }
        if (payload.getLoyaltyTier() != null && !payload.getLoyaltyTier().isBlank()) {
            target.setLoyaltyTier(payload.getLoyaltyTier());
        } else if (target.getLoyaltyTier() == null) {
            target.setLoyaltyTier("Bronze");
        }

        if (payload.getPassword() != null && !payload.getPassword().isBlank()) {
            target.setPassword(AuthController.encodeIfNeeded(payload.getPassword(), passwordEncoder));
        }

        return userRepository.save(target);
    }
}
