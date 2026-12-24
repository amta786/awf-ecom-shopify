package com.example.demo.shipping.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "courier_serviceability")
public class CourierServiceabilityEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id")
    private UUID id;

    @Column(name = "courier_id", nullable = false)
    private UUID courierId;

    @Column(name = "pincode", nullable = false, columnDefinition = "char(6)")
    private String pincode;

    @Column(name = "delivery_prepaid", nullable = false)
    private boolean deliveryPrepaid;

    @Column(name = "delivery_cod", nullable = false)
    private boolean deliveryCod;

    @Column(name = "reverse_pickup", nullable = false)
    private boolean reversePickup;

    @Column(name = "pickup", nullable = false)
    private boolean pickup;

    @Column(name = "est_days_min")
    private Integer estDaysMin;

    @Column(name = "est_days_max")
    private Integer estDaysMax;

    @Column(name = "source", nullable = false)
    private String source;

    @Column(name = "active", nullable = false)
    private boolean active;

    @Column(name = "disruption_until")
    private Instant disruptionUntil;

    @Column(name = "last_verified_at")
    private Instant lastVerifiedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getCourierId() { return courierId; }
    public void setCourierId(UUID courierId) { this.courierId = courierId; }
    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }
    public boolean isDeliveryPrepaid() { return deliveryPrepaid; }
    public void setDeliveryPrepaid(boolean deliveryPrepaid) { this.deliveryPrepaid = deliveryPrepaid; }
    public boolean isDeliveryCod() { return deliveryCod; }
    public void setDeliveryCod(boolean deliveryCod) { this.deliveryCod = deliveryCod; }
    public boolean isReversePickup() { return reversePickup; }
    public void setReversePickup(boolean reversePickup) { this.reversePickup = reversePickup; }
    public boolean isPickup() { return pickup; }
    public void setPickup(boolean pickup) { this.pickup = pickup; }
    public Integer getEstDaysMin() { return estDaysMin; }
    public void setEstDaysMin(Integer estDaysMin) { this.estDaysMin = estDaysMin; }
    public Integer getEstDaysMax() { return estDaysMax; }
    public void setEstDaysMax(Integer estDaysMax) { this.estDaysMax = estDaysMax; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getDisruptionUntil() { return disruptionUntil; }
    public void setDisruptionUntil(Instant disruptionUntil) { this.disruptionUntil = disruptionUntil; }
    public Instant getLastVerifiedAt() { return lastVerifiedAt; }
    public void setLastVerifiedAt(Instant lastVerifiedAt) { this.lastVerifiedAt = lastVerifiedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
