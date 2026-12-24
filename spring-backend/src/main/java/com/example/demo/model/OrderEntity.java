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

@Entity
@Table(name = "orders")
public class OrderEntity {

    @Id
    @Column(name = "id", columnDefinition = "text")
    private String id;

    @Column(name = "user_id", columnDefinition = "text")
    private String userId;

    @Column(name = "guest_email", columnDefinition = "text")
    private String guestEmail;

    @Column(name = "currency", nullable = false, columnDefinition = "text")
    private String currency = "USD";

    @Column(name = "items", nullable = false, columnDefinition = "text")
    private String items = "[]";

    @Column(name = "shipping_address", nullable = false, columnDefinition = "text")
    private String shippingAddress = "{}";

    @Column(name = "billing_address", nullable = false, columnDefinition = "text")
    private String billingAddress = "{}";

    @Column(name = "payment_method", nullable = false, columnDefinition = "text")
    private String paymentMethod = "Credit Card";

    @Column(name = "payment_status", nullable = false, columnDefinition = "text")
    private String paymentStatus = "pending";

    @Column(name = "order_status", nullable = false, columnDefinition = "text")
    private String orderStatus = "processing";

    @Column(name = "coupon_applied", columnDefinition = "text")
    private String couponApplied;

    @Column(name = "discount_amount", nullable = false)
    private Double discountAmount = 0.0;

    @Column(name = "tax_amount", nullable = false)
    private Double taxAmount = 0.0;

    @Column(name = "shipping_cost", nullable = false)
    private Double shippingCost = 0.0;

    @Column(name = "total_amount", nullable = false)
    private Double totalAmount = 0.0;

    @Column(name = "stock_deducted", nullable = false)
    private Boolean stockDeducted = true;

    @Column(name = "gateway_order_id", columnDefinition = "text")
    private String gatewayOrderId;

    @Column(name = "payment_mode", columnDefinition = "text")
    private String paymentMode = "sandbox";

    @Column(name = "transaction_id", columnDefinition = "text")
    private String transactionId;

    @Column(name = "shipping_carrier", columnDefinition = "text")
    private String shippingCarrier;

    @Column(name = "shipping_service", columnDefinition = "text")
    private String shippingService;

    @Column(name = "shipping_label_url", columnDefinition = "text")
    private String shippingLabelUrl;

    @Column(name = "shipping_track_url", columnDefinition = "text")
    private String shippingTrackUrl;

    @Column(name = "envia_shipment_id", columnDefinition = "text")
    private String enviaShipmentId;

    @Column(name = "tracking_number", columnDefinition = "text")
    private String trackingNumber;

    @Column(name = "tracking_carrier", columnDefinition = "text")
    private String trackingCarrier;

    @Column(name = "tracking_history", columnDefinition = "text")
    private String trackingHistory;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void prePersist() {
        if (createdAt == null) createdAt = UtcLocalDateTimeCodec.nowUtc();
        if (currency == null) currency = "USD";
        if (items == null) items = "[]";
        if (shippingAddress == null) shippingAddress = "{}";
        if (billingAddress == null) billingAddress = "{}";
        if (paymentMethod == null) paymentMethod = "Credit Card";
        if (paymentStatus == null) paymentStatus = "pending";
        if (orderStatus == null) orderStatus = "processing";
        if (discountAmount == null) discountAmount = 0.0;
        if (taxAmount == null) taxAmount = 0.0;
        if (shippingCost == null) shippingCost = 0.0;
        if (totalAmount == null) totalAmount = 0.0;
        if (stockDeducted == null) stockDeducted = true;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getGuestEmail() { return guestEmail; }
    public void setGuestEmail(String guestEmail) { this.guestEmail = guestEmail; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public String getItems() { return items; }
    public void setItems(String items) { this.items = items; }

    public String getShippingAddress() { return shippingAddress; }
    public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }

    public String getBillingAddress() { return billingAddress; }
    public void setBillingAddress(String billingAddress) { this.billingAddress = billingAddress; }

    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }

    public String getOrderStatus() { return orderStatus; }
    public void setOrderStatus(String orderStatus) { this.orderStatus = orderStatus; }

    public String getCouponApplied() { return couponApplied; }
    public void setCouponApplied(String couponApplied) { this.couponApplied = couponApplied; }

    public Double getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(Double discountAmount) { this.discountAmount = discountAmount; }

    public Double getTaxAmount() { return taxAmount; }
    public void setTaxAmount(Double taxAmount) { this.taxAmount = taxAmount; }

    public Double getShippingCost() { return shippingCost; }
    public void setShippingCost(Double shippingCost) { this.shippingCost = shippingCost; }

    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }

    public Boolean getStockDeducted() { return stockDeducted; }
    public void setStockDeducted(Boolean stockDeducted) { this.stockDeducted = stockDeducted; }

    public String getGatewayOrderId() { return gatewayOrderId; }
    public void setGatewayOrderId(String gatewayOrderId) { this.gatewayOrderId = gatewayOrderId; }

    public String getPaymentMode() { return paymentMode; }
    public void setPaymentMode(String paymentMode) { this.paymentMode = paymentMode; }

    public String getTransactionId() { return transactionId; }
    public void setTransactionId(String transactionId) { this.transactionId = transactionId; }

    public String getShippingCarrier() { return shippingCarrier; }
    public void setShippingCarrier(String shippingCarrier) { this.shippingCarrier = shippingCarrier; }

    public String getShippingService() { return shippingService; }
    public void setShippingService(String shippingService) { this.shippingService = shippingService; }

    public String getShippingLabelUrl() { return shippingLabelUrl; }
    public void setShippingLabelUrl(String shippingLabelUrl) { this.shippingLabelUrl = shippingLabelUrl; }

    public String getShippingTrackUrl() { return shippingTrackUrl; }
    public void setShippingTrackUrl(String shippingTrackUrl) { this.shippingTrackUrl = shippingTrackUrl; }

    public String getEnviaShipmentId() { return enviaShipmentId; }
    public void setEnviaShipmentId(String enviaShipmentId) { this.enviaShipmentId = enviaShipmentId; }

    public String getTrackingNumber() { return trackingNumber; }
    public void setTrackingNumber(String trackingNumber) { this.trackingNumber = trackingNumber; }

    public String getTrackingCarrier() { return trackingCarrier; }
    public void setTrackingCarrier(String trackingCarrier) { this.trackingCarrier = trackingCarrier; }

    public String getTrackingHistory() { return trackingHistory; }
    public void setTrackingHistory(String trackingHistory) { this.trackingHistory = trackingHistory; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
