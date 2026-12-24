package com.example.demo.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "shipping_pincodes")
public class ShippingPincodeEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "pincode", nullable = false, unique = true)
    private String pincode;

    @Column(name = "city", nullable = false)
    private String city;

    @Column(name = "district", nullable = false)
    private String district;

    @Column(name = "state", nullable = false)
    private String state;

    @Column(name = "region", nullable = false)
    private String region;

    @Column(name = "zone_id")
    private UUID zoneId;

    @Column(name = "serviceable", nullable = false)
    private Boolean serviceable = true;

    @Column(name = "prepaid_available", nullable = false)
    private Boolean prepaidAvailable = true;

    @Column(name = "cod_available", nullable = false)
    private Boolean codAvailable = true;

    @Column(name = "reverse_pickup_available", nullable = false)
    private Boolean reversePickupAvailable = true;

    @Column(name = "service_status", nullable = false)
    private String serviceStatus = "DELIVERY_AVAILABLE";

    @Column(name = "estimated_days_min", nullable = false)
    private Integer estimatedDaysMin = 2;

    @Column(name = "estimated_days_max", nullable = false)
    private Integer estimatedDaysMax = 4;

    @Column(name = "is_remote_area", nullable = false)
    private Boolean isRemoteArea = false;

    @Column(name = "disruption_reason")
    private String disruptionReason;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getDistrict() { return district; }
    public void setDistrict(String district) { this.district = district; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public String getRegion() { return region; }
    public void setRegion(String region) { this.region = region; }
    public UUID getZoneId() { return zoneId; }
    public void setZoneId(UUID zoneId) { this.zoneId = zoneId; }
    public Boolean getServiceable() { return serviceable; }
    public void setServiceable(Boolean serviceable) { this.serviceable = serviceable; }
    public Boolean getPrepaidAvailable() { return prepaidAvailable; }
    public void setPrepaidAvailable(Boolean prepaidAvailable) { this.prepaidAvailable = prepaidAvailable; }
    public Boolean getCodAvailable() { return codAvailable; }
    public void setCodAvailable(Boolean codAvailable) { this.codAvailable = codAvailable; }
    public Boolean getReversePickupAvailable() { return reversePickupAvailable; }
    public void setReversePickupAvailable(Boolean reversePickupAvailable) { this.reversePickupAvailable = reversePickupAvailable; }
    public String getServiceStatus() { return serviceStatus; }
    public void setServiceStatus(String serviceStatus) { this.serviceStatus = serviceStatus; }
    public Integer getEstimatedDaysMin() { return estimatedDaysMin; }
    public void setEstimatedDaysMin(Integer estimatedDaysMin) { this.estimatedDaysMin = estimatedDaysMin; }
    public Integer getEstimatedDaysMax() { return estimatedDaysMax; }
    public void setEstimatedDaysMax(Integer estimatedDaysMax) { this.estimatedDaysMax = estimatedDaysMax; }
    public Boolean getIsRemoteArea() { return isRemoteArea; }
    public void setIsRemoteArea(Boolean isRemoteArea) { this.isRemoteArea = isRemoteArea; }
    public String getDisruptionReason() { return disruptionReason; }
    public void setDisruptionReason(String disruptionReason) { this.disruptionReason = disruptionReason; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
    public OffsetDateTime getDeletedAt() { return deletedAt; }
    public void setDeletedAt(OffsetDateTime deletedAt) { this.deletedAt = deletedAt; }
}
