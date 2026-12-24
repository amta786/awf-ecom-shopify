package com.example.demo.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "shipping_weight_slabs")
public class ShippingWeightSlabEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "rate_id")
    private UUID rateId;

    @Column(name = "slab_label", nullable = false)
    private String slabLabel;

    @Column(name = "min_weight_kg", nullable = false, precision = 10, scale = 3)
    private BigDecimal minWeightKg;

    @Column(name = "max_weight_kg", nullable = false, precision = 10, scale = 3)
    private BigDecimal maxWeightKg;

    @Column(name = "slab_rate", nullable = false, precision = 12, scale = 2)
    private BigDecimal slabRate;

    @Column(name = "rounding_step_kg", nullable = false, precision = 10, scale = 3)
    private BigDecimal roundingStepKg = BigDecimal.valueOf(0.5);

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getRateId() { return rateId; }
    public void setRateId(UUID rateId) { this.rateId = rateId; }
    public String getSlabLabel() { return slabLabel; }
    public void setSlabLabel(String slabLabel) { this.slabLabel = slabLabel; }
    public BigDecimal getMinWeightKg() { return minWeightKg; }
    public void setMinWeightKg(BigDecimal minWeightKg) { this.minWeightKg = minWeightKg; }
    public BigDecimal getMaxWeightKg() { return maxWeightKg; }
    public void setMaxWeightKg(BigDecimal maxWeightKg) { this.maxWeightKg = maxWeightKg; }
    public BigDecimal getSlabRate() { return slabRate; }
    public void setSlabRate(BigDecimal slabRate) { this.slabRate = slabRate; }
    public BigDecimal getRoundingStepKg() { return roundingStepKg; }
    public void setRoundingStepKg(BigDecimal roundingStepKg) { this.roundingStepKg = roundingStepKg; }
    public Boolean getIsActive() { return isActive; }
    public void setIsActive(Boolean isActive) { this.isActive = isActive; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
