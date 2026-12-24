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
@Table(name = "reverse_pickups")
public class ReversePickupEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "shipment_id", nullable = false)
    private String shipmentId;

    @Column(name = "order_id", nullable = false)
    private String orderId;

    @Column(name = "pickup_pincode", nullable = false)
    private String pickupPincode;

    @Column(name = "return_warehouse_id")
    private String returnWarehouseId;

    @Column(name = "courier_code", nullable = false)
    private String courierCode;

    @Column(name = "reverse_awb")
    private String reverseAwb;

    @Column(name = "reason", nullable = false, columnDefinition = "text")
    private String reason;

    @Column(name = "pickup_status", nullable = false)
    private String pickupStatus = "REQUESTED";

    @Column(name = "pickup_charge", nullable = false, precision = 12, scale = 2)
    private BigDecimal pickupCharge = BigDecimal.valueOf(60.00);

    @Column(name = "scheduled_at")
    private OffsetDateTime scheduledAt;

    @Column(name = "completed_at")
    private OffsetDateTime completedAt;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getShipmentId() { return shipmentId; }
    public void setShipmentId(String shipmentId) { this.shipmentId = shipmentId; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getPickupPincode() { return pickupPincode; }
    public void setPickupPincode(String pickupPincode) { this.pickupPincode = pickupPincode; }
    public String getReturnWarehouseId() { return returnWarehouseId; }
    public void setReturnWarehouseId(String returnWarehouseId) { this.returnWarehouseId = returnWarehouseId; }
    public String getCourierCode() { return courierCode; }
    public void setCourierCode(String courierCode) { this.courierCode = courierCode; }
    public String getReverseAwb() { return reverseAwb; }
    public void setReverseAwb(String reverseAwb) { this.reverseAwb = reverseAwb; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getPickupStatus() { return pickupStatus; }
    public void setPickupStatus(String pickupStatus) { this.pickupStatus = pickupStatus; }
    public BigDecimal getPickupCharge() { return pickupCharge; }
    public void setPickupCharge(BigDecimal pickupCharge) { this.pickupCharge = pickupCharge; }
    public OffsetDateTime getScheduledAt() { return scheduledAt; }
    public void setScheduledAt(OffsetDateTime scheduledAt) { this.scheduledAt = scheduledAt; }
    public OffsetDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(OffsetDateTime completedAt) { this.completedAt = completedAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
