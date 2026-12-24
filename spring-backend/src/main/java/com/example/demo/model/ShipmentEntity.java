package com.example.demo.model;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "shipments")
public class ShipmentEntity {

    @Id
    @Column(name = "shipment_id", columnDefinition = "text")
    private String shipmentId;

    @Column(name = "uuid_id")
    private UUID uuidId;

    @Column(name = "order_id", nullable = false, columnDefinition = "text")
    private String orderId;

    @Column(name = "warehouse_id", columnDefinition = "text")
    private String warehouseId;

    @Column(name = "courier_partner_id")
    private UUID courierPartnerId;

    @Column(name = "tracking_number", columnDefinition = "text")
    private String trackingNumber;

    @Column(name = "awb_number", columnDefinition = "text")
    private String awbNumber;

    @Column(name = "courier_partner", nullable = false, columnDefinition = "text")
    private String courierPartner;

    @Column(name = "service_type", nullable = false, columnDefinition = "text")
    private String serviceType = "Standard";

    @Column(name = "shipment_status", nullable = false, columnDefinition = "text")
    private String shipmentStatus = "CREATED";

    @Column(name = "pickup_pincode", columnDefinition = "text")
    private String pickupPincode;

    @Column(name = "delivery_pincode", columnDefinition = "text")
    private String deliveryPincode;

    @Column(name = "actual_weight_kg", precision = 10, scale = 3)
    private BigDecimal actualWeightKg;

    @Column(name = "volumetric_weight_kg", precision = 10, scale = 3)
    private BigDecimal volumetricWeightKg;

    @Column(name = "chargeable_weight_kg", precision = 10, scale = 3)
    private BigDecimal chargeableWeightKg;

    @Column(name = "label_url", columnDefinition = "text")
    private String labelUrl;

    @Column(name = "track_url", columnDefinition = "text")
    private String trackUrl;

    @Column(name = "manifest_url", columnDefinition = "text")
    private String manifestUrl;

    @Column(name = "shipping_cost", nullable = false)
    private Double shippingCost = 0.0;

    @Column(name = "pickup_scheduled_at")
    private LocalDateTime pickupScheduledAt;

    @Column(name = "estimated_delivery_date")
    private LocalDate estimatedDeliveryDate;

    @Column(name = "delivered_at")
    private LocalDateTime deliveredAt;

    @Column(name = "ndr_status", columnDefinition = "text")
    private String ndrStatus;

    @Column(name = "ndr_reason", columnDefinition = "text")
    private String ndrReason;

    @Column(name = "rto_reason", columnDefinition = "text")
    private String rtoReason;

    @Column(name = "idempotency_key", columnDefinition = "text")
    private String idempotencyKey;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    @PrePersist
    public void prePersist() {
        if (uuidId == null) uuidId = UUID.randomUUID();
        if (createdAt == null) createdAt = UtcLocalDateTimeCodec.nowUtc();
        if (updatedAt == null) updatedAt = UtcLocalDateTimeCodec.nowUtc();
        if (shippingCost == null) shippingCost = 0.0;
        if (shipmentStatus == null) shipmentStatus = "CREATED";
    }

    @PreUpdate
    public void preUpdate() {
        updatedAt = UtcLocalDateTimeCodec.nowUtc();
    }

    public String getShipmentId() { return shipmentId; }
    public void setShipmentId(String shipmentId) { this.shipmentId = shipmentId; }
    public UUID getUuidId() { return uuidId; }
    public void setUuidId(UUID uuidId) { this.uuidId = uuidId; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getWarehouseId() { return warehouseId; }
    public void setWarehouseId(String warehouseId) { this.warehouseId = warehouseId; }
    public UUID getCourierPartnerId() { return courierPartnerId; }
    public void setCourierPartnerId(UUID courierPartnerId) { this.courierPartnerId = courierPartnerId; }
    public String getTrackingNumber() { return trackingNumber; }
    public void setTrackingNumber(String trackingNumber) { this.trackingNumber = trackingNumber; }
    public String getAwbNumber() { return awbNumber; }
    public void setAwbNumber(String awbNumber) { this.awbNumber = awbNumber; }
    public String getCourierPartner() { return courierPartner; }
    public void setCourierPartner(String courierPartner) { this.courierPartner = courierPartner; }
    public String getServiceType() { return serviceType; }
    public void setServiceType(String serviceType) { this.serviceType = serviceType; }
    public String getShipmentStatus() { return shipmentStatus; }
    public void setShipmentStatus(String shipmentStatus) { this.shipmentStatus = shipmentStatus; }
    public String getPickupPincode() { return pickupPincode; }
    public void setPickupPincode(String pickupPincode) { this.pickupPincode = pickupPincode; }
    public String getDeliveryPincode() { return deliveryPincode; }
    public void setDeliveryPincode(String deliveryPincode) { this.deliveryPincode = deliveryPincode; }
    public BigDecimal getActualWeightKg() { return actualWeightKg; }
    public void setActualWeightKg(BigDecimal actualWeightKg) { this.actualWeightKg = actualWeightKg; }
    public BigDecimal getVolumetricWeightKg() { return volumetricWeightKg; }
    public void setVolumetricWeightKg(BigDecimal volumetricWeightKg) { this.volumetricWeightKg = volumetricWeightKg; }
    public BigDecimal getChargeableWeightKg() { return chargeableWeightKg; }
    public void setChargeableWeightKg(BigDecimal chargeableWeightKg) { this.chargeableWeightKg = chargeableWeightKg; }
    public String getLabelUrl() { return labelUrl; }
    public void setLabelUrl(String labelUrl) { this.labelUrl = labelUrl; }
    public String getTrackUrl() { return trackUrl; }
    public void setTrackUrl(String trackUrl) { this.trackUrl = trackUrl; }
    public String getManifestUrl() { return manifestUrl; }
    public void setManifestUrl(String manifestUrl) { this.manifestUrl = manifestUrl; }
    public Double getShippingCost() { return shippingCost; }
    public void setShippingCost(Double shippingCost) { this.shippingCost = shippingCost; }
    public LocalDateTime getPickupScheduledAt() { return pickupScheduledAt; }
    public void setPickupScheduledAt(LocalDateTime pickupScheduledAt) { this.pickupScheduledAt = pickupScheduledAt; }
    public LocalDate getEstimatedDeliveryDate() { return estimatedDeliveryDate; }
    public void setEstimatedDeliveryDate(LocalDate estimatedDeliveryDate) { this.estimatedDeliveryDate = estimatedDeliveryDate; }
    public LocalDateTime getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(LocalDateTime deliveredAt) { this.deliveredAt = deliveredAt; }
    public String getNdrStatus() { return ndrStatus; }
    public void setNdrStatus(String ndrStatus) { this.ndrStatus = ndrStatus; }
    public String getNdrReason() { return ndrReason; }
    public void setNdrReason(String ndrReason) { this.ndrReason = ndrReason; }
    public String getRtoReason() { return rtoReason; }
    public void setRtoReason(String rtoReason) { this.rtoReason = rtoReason; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public LocalDateTime getDeletedAt() { return deletedAt; }
    public void setDeletedAt(LocalDateTime deletedAt) { this.deletedAt = deletedAt; }
}
