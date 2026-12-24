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
@Table(name = "webhook_events")
public class WebhookEventEntity {

    @Id
    @Column(name = "event_id", columnDefinition = "text")
    private String eventId;

    @Column(name = "gateway", nullable = false, columnDefinition = "text")
    private String gateway = "razorpay";

    @Column(name = "event_type", nullable = false, columnDefinition = "text")
    private String eventType;

    @Column(name = "payload", nullable = false, columnDefinition = "text")
    private String payload = "{}";

    @Column(name = "status", nullable = false, columnDefinition = "text")
    private String status = "processed"; // 'received' | 'processed' | 'failed' | 'duplicate'

    @Column(name = "error_message", columnDefinition = "text")
    private String errorMessage;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void prePersist() {
        if (createdAt == null) {
            createdAt = UtcLocalDateTimeCodec.nowUtc();
        }
        if (status == null || status.isBlank()) {
            status = "processed";
        }
        if (gateway == null || gateway.isBlank()) {
            gateway = "razorpay";
        }
        if (payload == null) {
            payload = "{}";
        }
    }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }

    public String getGateway() { return gateway; }
    public void setGateway(String gateway) { this.gateway = gateway; }

    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }

    public String getPayload() { return payload; }
    public void setPayload(String payload) { this.payload = payload; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
