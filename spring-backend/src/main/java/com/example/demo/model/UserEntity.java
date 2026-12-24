package com.example.demo.model;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "users")
public class UserEntity {

    @Id
    @Column(name = "id", columnDefinition = "text")
    private String id;

    @Column(name = "name", nullable = false, columnDefinition = "text")
    private String name;

    @Column(name = "email", nullable = false, unique = true, columnDefinition = "text")
    private String email;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(name = "password", columnDefinition = "text")
    private String password;

    @Column(name = "role", nullable = false, columnDefinition = "text")
    private String role = "customer";

    @Column(name = "avatar", columnDefinition = "text")
    private String avatar;

    @Column(name = "phone", columnDefinition = "text")
    private String phone;

    @Column(name = "addresses", columnDefinition = "text")
    private String addresses;

    @Column(name = "total_spent", nullable = false)
    private Double totalSpent = 0.0;

    @Column(name = "total_earned", nullable = false)
    private Double totalEarned = 0.0;

    @Column(name = "loyalty_tier", nullable = false, columnDefinition = "text")
    private String loyaltyTier = "Bronze";

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void prePersist() {
        if (createdAt == null) {
            createdAt = UtcLocalDateTimeCodec.nowUtc();
        }
        if (role == null || role.isBlank()) {
            role = "customer";
        }
        if (totalSpent == null) {
            totalSpent = 0.0;
        }
        if (totalEarned == null) {
            totalEarned = 0.0;
        }
        if (loyaltyTier == null || loyaltyTier.isBlank()) {
            loyaltyTier = "Bronze";
        }
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }

    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }

    public String getAvatar() { return avatar; }
    public void setAvatar(String avatar) { this.avatar = avatar; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getAddresses() { return addresses; }
    public void setAddresses(String addresses) { this.addresses = addresses; }

    public Double getTotalSpent() { return totalSpent; }
    public void setTotalSpent(Double totalSpent) { this.totalSpent = totalSpent; }

    public Double getTotalEarned() { return totalEarned; }
    public void setTotalEarned(Double totalEarned) { this.totalEarned = totalEarned; }

    public String getLoyaltyTier() { return loyaltyTier; }
    public void setLoyaltyTier(String loyaltyTier) { this.loyaltyTier = loyaltyTier; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
