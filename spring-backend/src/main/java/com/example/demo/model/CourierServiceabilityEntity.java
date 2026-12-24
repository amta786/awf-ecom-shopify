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
@Table(name = "courier_serviceability")
public class CourierServiceabilityEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "courier_partner_id", nullable = false)
    private UUID courierPartnerId;

    @Column(name = "pincode", nullable = false)
    private String pincode;

    @Column(name = "is_serviceable", nullable = false)
    private Boolean isServiceable = true;

    @Column(name = "prepaid_supported", nullable = false)
    private Boolean prepaidSupported = true;

    @Column(name = "cod_supported", nullable = false)
    private Boolean codSupported = true;

    @Column(name = "reverse_pickup_supported", nullable = false)
    private Boolean reversePickupSupported = true;

    @Column(name = "estimated_days", nullable = false)
    private Integer estimatedDays = 3;

    @Column(name = "last_verified_at", nullable = false)
    private OffsetDateTime lastVerifiedAt = OffsetDateTime.now();

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getCourierPartnerId() { return courierPartnerId; }
    public void setCourierPartnerId(UUID courierPartnerId) { this.courierPartnerId = courierPartnerId; }
    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }
    public Boolean getIsServiceable() { return isServiceable; }
    public void setIsServiceable(Boolean isServiceable) { this.isServiceable = isServiceable; }
    public Boolean getPrepaidSupported() { return prepaidSupported; }
    public void setPrepaidSupported(Boolean prepaidSupported) { this.prepaidSupported = prepaidSupported; }
    public Boolean getCodSupported() { return codSupported; }
    public void setCodSupported(Boolean codSupported) { this.codSupported = codSupported; }
    public Boolean getReversePickupSupported() { return reversePickupSupported; }
    public void setReversePickupSupported(Boolean reversePickupSupported) { this.reversePickupSupported = reversePickupSupported; }
    public Integer getEstimatedDays() { return estimatedDays; }
    public void setEstimatedDays(Integer estimatedDays) { this.estimatedDays = estimatedDays; }
    public OffsetDateTime getLastVerifiedAt() { return lastVerifiedAt; }
    public void setLastVerifiedAt(OffsetDateTime lastVerifiedAt) { this.lastVerifiedAt = lastVerifiedAt; }
}
