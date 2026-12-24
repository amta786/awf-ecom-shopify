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
import java.time.LocalDateTime;

@Entity
@Table(name = "payments")
public class PaymentEntity {

    @Id
    @Column(name = "id", columnDefinition = "text")
    private String id;

    @Column(name = "order_id", nullable = false, columnDefinition = "text")
    private String orderId;

    @Column(name = "buyer_id", columnDefinition = "text")
    private String buyerId;

    @Column(name = "seller_id", columnDefinition = "text")
    private String sellerId;

    @Column(name = "amount", nullable = false)
    private Double amount = 0.0;

    @Column(name = "commission_rate", nullable = false)
    private Double commissionRate = 10.0;

    @Column(name = "buyer_cashback", nullable = false)
    private Double buyerCashback = 0.0;

    @Column(name = "status", nullable = false, columnDefinition = "text")
    private String status = "pending";

    @Column(name = "gateway", columnDefinition = "text")
    private String gateway;

    @Column(name = "payment_method", columnDefinition = "text")
    private String paymentMethod;

    @Column(name = "gateway_order_id", columnDefinition = "text")
    private String gatewayOrderId;

    @Column(name = "transaction_id", columnDefinition = "text")
    private String transactionId;

    @Column(name = "currency", nullable = false, columnDefinition = "text")
    private String currency = "USD";

    @Column(name = "payment_mode", columnDefinition = "text")
    private String paymentMode = "sandbox";

    @Column(name = "failure_reason", columnDefinition = "text")
    private String failureReason;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    public void prePersist() {
        LocalDateTime now = UtcLocalDateTimeCodec.nowUtc();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
        if (amount == null) amount = 0.0;
        if (commissionRate == null) commissionRate = 10.0;
        if (buyerCashback == null) buyerCashback = 0.0;
        if (status == null) status = "pending";
        if (currency == null) currency = "USD";
    }

    @PreUpdate
    public void preUpdate() {
        updatedAt = UtcLocalDateTimeCodec.nowUtc();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }

    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }

    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }

    public Double getAmount() { return amount; }
    public void setAmount(Double amount) { this.amount = amount; }

    public Double getCommissionRate() { return commissionRate; }
    public void setCommissionRate(Double commissionRate) { this.commissionRate = commissionRate; }

    public Double getBuyerCashback() { return buyerCashback; }
    public void setBuyerCashback(Double buyerCashback) { this.buyerCashback = buyerCashback; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getGateway() { return gateway; }
    public void setGateway(String gateway) { this.gateway = gateway; }

    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getGatewayOrderId() { return gatewayOrderId; }
    public void setGatewayOrderId(String gatewayOrderId) { this.gatewayOrderId = gatewayOrderId; }

    public String getTransactionId() { return transactionId; }
    public void setTransactionId(String transactionId) { this.transactionId = transactionId; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public String getPaymentMode() { return paymentMode; }
    public void setPaymentMode(String paymentMode) { this.paymentMode = paymentMode; }

    public String getFailureReason() { return failureReason; }
    public void setFailureReason(String failureReason) { this.failureReason = failureReason; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
