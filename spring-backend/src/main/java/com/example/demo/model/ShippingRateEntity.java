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
@Table(name = "shipping_rates")
public class ShippingRateEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "rate_name", nullable = false)
    private String rateName;

    @Column(name = "zone_id")
    private UUID zoneId;

    @Column(name = "method_id")
    private UUID methodId;

    @Column(name = "courier_partner_id")
    private UUID courierPartnerId;

    @Column(name = "pincode_prefix")
    private String pincodePrefix;

    @Column(name = "state_name")
    private String stateName;

    @Column(name = "base_rate", nullable = false, precision = 12, scale = 2)
    private BigDecimal baseRate = BigDecimal.valueOf(49.00);

    @Column(name = "min_shipping_charge", nullable = false, precision = 12, scale = 2)
    private BigDecimal minShippingCharge = BigDecimal.valueOf(39.00);

    @Column(name = "per_additional_kg_rate", nullable = false, precision = 12, scale = 2)
    private BigDecimal perAdditionalKgRate = BigDecimal.valueOf(20.00);

    @Column(name = "cod_handling_charge", nullable = false, precision = 12, scale = 2)
    private BigDecimal codHandlingCharge = BigDecimal.valueOf(45.00);

    @Column(name = "reverse_pickup_charge", nullable = false, precision = 12, scale = 2)
    private BigDecimal reversePickupCharge = BigDecimal.valueOf(60.00);

    @Column(name = "fuel_surcharge_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal fuelSurchargePercent = BigDecimal.valueOf(5.00);

    @Column(name = "remote_area_surcharge", nullable = false, precision = 12, scale = 2)
    private BigDecimal remoteAreaSurcharge = BigDecimal.valueOf(100.00);

    @Column(name = "handling_fee", nullable = false, precision = 12, scale = 2)
    private BigDecimal handlingFee = BigDecimal.ZERO;

    @Column(name = "free_shipping_threshold", nullable = false, precision = 12, scale = 2)
    private BigDecimal freeShippingThreshold = BigDecimal.valueOf(999.00);

    @Column(name = "gst_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal gstPercent = BigDecimal.valueOf(18.00);

    @Column(name = "gst_inclusive", nullable = false)
    private Boolean gstInclusive = false;

    @Column(name = "volumetric_divisor", nullable = false)
    private Integer volumetricDivisor = 5000;

    @Column(name = "effective_from", nullable = false)
    private OffsetDateTime effectiveFrom = OffsetDateTime.now();

    @Column(name = "effective_to")
    private OffsetDateTime effectiveTo;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getRateName() { return rateName; }
    public void setRateName(String rateName) { this.rateName = rateName; }
    public UUID getZoneId() { return zoneId; }
    public void setZoneId(UUID zoneId) { this.zoneId = zoneId; }
    public UUID getMethodId() { return methodId; }
    public void setMethodId(UUID methodId) { this.methodId = methodId; }
    public UUID getCourierPartnerId() { return courierPartnerId; }
    public void setCourierPartnerId(UUID courierPartnerId) { this.courierPartnerId = courierPartnerId; }
    public String getPincodePrefix() { return pincodePrefix; }
    public void setPincodePrefix(String pincodePrefix) { this.pincodePrefix = pincodePrefix; }
    public String getStateName() { return stateName; }
    public void setStateName(String stateName) { this.stateName = stateName; }
    public BigDecimal getBaseRate() { return baseRate; }
    public void setBaseRate(BigDecimal baseRate) { this.baseRate = baseRate; }
    public BigDecimal getMinShippingCharge() { return minShippingCharge; }
    public void setMinShippingCharge(BigDecimal minShippingCharge) { this.minShippingCharge = minShippingCharge; }
    public BigDecimal getPerAdditionalKgRate() { return perAdditionalKgRate; }
    public void setPerAdditionalKgRate(BigDecimal perAdditionalKgRate) { this.perAdditionalKgRate = perAdditionalKgRate; }
    public BigDecimal getCodHandlingCharge() { return codHandlingCharge; }
    public void setCodHandlingCharge(BigDecimal codHandlingCharge) { this.codHandlingCharge = codHandlingCharge; }
    public BigDecimal getReversePickupCharge() { return reversePickupCharge; }
    public void setReversePickupCharge(BigDecimal reversePickupCharge) { this.reversePickupCharge = reversePickupCharge; }
    public BigDecimal getFuelSurchargePercent() { return fuelSurchargePercent; }
    public void setFuelSurchargePercent(BigDecimal fuelSurchargePercent) { this.fuelSurchargePercent = fuelSurchargePercent; }
    public BigDecimal getRemoteAreaSurcharge() { return remoteAreaSurcharge; }
    public void setRemoteAreaSurcharge(BigDecimal remoteAreaSurcharge) { this.remoteAreaSurcharge = remoteAreaSurcharge; }
    public BigDecimal getHandlingFee() { return handlingFee; }
    public void setHandlingFee(BigDecimal handlingFee) { this.handlingFee = handlingFee; }
    public BigDecimal getFreeShippingThreshold() { return freeShippingThreshold; }
    public void setFreeShippingThreshold(BigDecimal freeShippingThreshold) { this.freeShippingThreshold = freeShippingThreshold; }
    public BigDecimal getGstPercent() { return gstPercent; }
    public void setGstPercent(BigDecimal gstPercent) { this.gstPercent = gstPercent; }
    public Boolean getGstInclusive() { return gstInclusive; }
    public void setGstInclusive(Boolean gstInclusive) { this.gstInclusive = gstInclusive; }
    public Integer getVolumetricDivisor() { return volumetricDivisor; }
    public void setVolumetricDivisor(Integer volumetricDivisor) { this.volumetricDivisor = volumetricDivisor; }
    public OffsetDateTime getEffectiveFrom() { return effectiveFrom; }
    public void setEffectiveFrom(OffsetDateTime effectiveFrom) { this.effectiveFrom = effectiveFrom; }
    public OffsetDateTime getEffectiveTo() { return effectiveTo; }
    public void setEffectiveTo(OffsetDateTime effectiveTo) { this.effectiveTo = effectiveTo; }
    public Boolean getIsActive() { return isActive; }
    public void setIsActive(Boolean isActive) { this.isActive = isActive; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
    public OffsetDateTime getDeletedAt() { return deletedAt; }
    public void setDeletedAt(OffsetDateTime deletedAt) { this.deletedAt = deletedAt; }
}
