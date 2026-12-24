package com.example.demo.shipping.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "shipping_pincodes")
public class ShippingPincodeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id")
    private UUID id;

    @Column(name = "pincode", nullable = false, unique = true, columnDefinition = "char(6)")
    private String pincode;

    @Column(name = "city")
    private String city;

    @Column(name = "district")
    private String district;

    @Column(name = "state", nullable = false)
    private String state;

    @Column(name = "region")
    private String region;

    @Column(name = "zone_id")
    private UUID zoneId;

    @Column(name = "is_metro", nullable = false)
    private boolean metro;

    @Column(name = "is_remote", nullable = false)
    private boolean remote;

    @Column(name = "active", nullable = false)
    private boolean active;

    @Column(name = "disruption_until")
    private Instant disruptionUntil;

    @Column(name = "disruption_note", columnDefinition = "text")
    private String disruptionNote;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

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
    public boolean isMetro() { return metro; }
    public void setMetro(boolean metro) { this.metro = metro; }
    public boolean isRemote() { return remote; }
    public void setRemote(boolean remote) { this.remote = remote; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getDisruptionUntil() { return disruptionUntil; }
    public void setDisruptionUntil(Instant disruptionUntil) { this.disruptionUntil = disruptionUntil; }
    public String getDisruptionNote() { return disruptionNote; }
    public void setDisruptionNote(String disruptionNote) { this.disruptionNote = disruptionNote; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Instant getDeletedAt() { return deletedAt; }
    public void setDeletedAt(Instant deletedAt) { this.deletedAt = deletedAt; }
}
