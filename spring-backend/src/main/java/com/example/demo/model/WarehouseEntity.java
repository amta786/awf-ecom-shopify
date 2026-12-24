package com.example.demo.model;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "warehouses")
public class WarehouseEntity {

    @Id
    @Column(name = "warehouse_id", columnDefinition = "text")
    private String warehouseId;

    @Column(name = "uuid_id")
    private UUID uuidId;

    @Column(name = "warehouse_name", nullable = false, columnDefinition = "text")
    private String warehouseName;

    @Column(name = "pickup_pincode", nullable = false, columnDefinition = "text")
    private String pickupPincode;

    @Column(name = "city", nullable = false, columnDefinition = "text")
    private String city;

    @Column(name = "state", nullable = false, columnDefinition = "text")
    private String state;

    @Column(name = "address", columnDefinition = "text")
    private String address;

    @Column(name = "contact_name", columnDefinition = "text")
    private String contactName;

    @Column(name = "contact_phone", columnDefinition = "text")
    private String contactPhone;

    @Column(name = "contact_email", columnDefinition = "text")
    private String contactEmail;

    @Column(name = "shipping_config_json", columnDefinition = "text")
    private String shippingConfigJson;

    @Column(name = "active", nullable = false)
    private Boolean active = true;

    @Column(name = "is_default", nullable = false)
    private Boolean isDefault = false;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    @PrePersist
    public void prePersist() {
        if (uuidId == null) uuidId = UUID.randomUUID();
        if (createdAt == null) createdAt = UtcLocalDateTimeCodec.nowUtc();
        if (isDefault == null) isDefault = false;
        if (active == null) active = true;
    }

    public String getWarehouseId() { return warehouseId; }
    public void setWarehouseId(String warehouseId) { this.warehouseId = warehouseId; }
    public UUID getUuidId() { return uuidId; }
    public void setUuidId(UUID uuidId) { this.uuidId = uuidId; }
    public String getWarehouseName() { return warehouseName; }
    public void setWarehouseName(String warehouseName) { this.warehouseName = warehouseName; }
    public String getPickupPincode() { return pickupPincode; }
    public void setPickupPincode(String pickupPincode) { this.pickupPincode = pickupPincode; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getContactName() { return contactName; }
    public void setContactName(String contactName) { this.contactName = contactName; }
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String contactPhone) { this.contactPhone = contactPhone; }
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String contactEmail) { this.contactEmail = contactEmail; }
    public String getShippingConfigJson() { return shippingConfigJson; }
    public void setShippingConfigJson(String shippingConfigJson) { this.shippingConfigJson = shippingConfigJson; }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }
    public Boolean getIsDefault() { return isDefault; }
    public void setIsDefault(Boolean isDefault) { this.isDefault = isDefault; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getDeletedAt() { return deletedAt; }
    public void setDeletedAt(LocalDateTime deletedAt) { this.deletedAt = deletedAt; }
}
