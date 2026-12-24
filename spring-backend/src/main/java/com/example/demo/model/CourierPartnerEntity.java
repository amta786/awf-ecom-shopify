package com.example.demo.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "courier_partners")
public class CourierPartnerEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "courier_code", nullable = false, unique = true)
    private String courierCode;

    @Column(name = "courier_name", nullable = false)
    private String courierName;

    @Column(name = "api_base_url")
    private String apiBaseUrl;

    @Column(name = "volumetric_divisor", nullable = false)
    private Integer volumetricDivisor = 5000;

    @Column(name = "is_enabled", nullable = false)
    private Boolean isEnabled = true;

    @Column(name = "is_live_api_configured", nullable = false)
    private Boolean isLiveApiConfigured = false;

    @Column(name = "priority_rank", nullable = false)
    private Integer priorityRank = 10;

    @JsonIgnore
    @Column(name = "encrypted_api_key")
    private String encryptedApiKey;

    @JsonIgnore
    @Column(name = "encrypted_api_secret")
    private String encryptedApiSecret;

    @JsonIgnore
    @Column(name = "webhook_secret_encrypted")
    private String webhookSecretEncrypted;

    @Column(name = "supports_cod", nullable = false)
    private Boolean supportsCod = true;

    @Column(name = "supports_reverse_pickup", nullable = false)
    private Boolean supportsReversePickup = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getCourierCode() { return courierCode; }
    public void setCourierCode(String courierCode) { this.courierCode = courierCode; }
    public String getCourierName() { return courierName; }
    public void setCourierName(String courierName) { this.courierName = courierName; }
    public String getApiBaseUrl() { return apiBaseUrl; }
    public void setApiBaseUrl(String apiBaseUrl) { this.apiBaseUrl = apiBaseUrl; }
    public Integer getVolumetricDivisor() { return volumetricDivisor; }
    public void setVolumetricDivisor(Integer volumetricDivisor) { this.volumetricDivisor = volumetricDivisor; }
    public Boolean getIsEnabled() { return isEnabled; }
    public void setIsEnabled(Boolean isEnabled) { this.isEnabled = isEnabled; }
    public Boolean getIsLiveApiConfigured() { return isLiveApiConfigured; }
    public void setIsLiveApiConfigured(Boolean isLiveApiConfigured) { this.isLiveApiConfigured = isLiveApiConfigured; }
    public Integer getPriorityRank() { return priorityRank; }
    public void setPriorityRank(Integer priorityRank) { this.priorityRank = priorityRank; }
    public String getEncryptedApiKey() { return encryptedApiKey; }
    public void setEncryptedApiKey(String encryptedApiKey) { this.encryptedApiKey = encryptedApiKey; }
    public String getEncryptedApiSecret() { return encryptedApiSecret; }
    public void setEncryptedApiSecret(String encryptedApiSecret) { this.encryptedApiSecret = encryptedApiSecret; }
    public String getWebhookSecretEncrypted() { return webhookSecretEncrypted; }
    public void setWebhookSecretEncrypted(String webhookSecretEncrypted) { this.webhookSecretEncrypted = webhookSecretEncrypted; }
    public Boolean getSupportsCod() { return supportsCod; }
    public void setSupportsCod(Boolean supportsCod) { this.supportsCod = supportsCod; }
    public Boolean getSupportsReversePickup() { return supportsReversePickup; }
    public void setSupportsReversePickup(Boolean supportsReversePickup) { this.supportsReversePickup = supportsReversePickup; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
