package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.model.CourierPartnerEntity;
import com.example.demo.model.ShipmentEntity;
import com.example.demo.repository.CourierPartnerRepository;
import com.example.demo.repository.ShipmentRepository;
import com.example.demo.shipping.service.ShipmentLifecycleService;
import com.example.demo.shipping.service.ShippingNotificationService;
import com.example.demo.shipping.service.ShippingSecurityService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/api/webhooks/shipping", "/api/v1/webhooks/shipping"})
public class ShippingWebhookController {

    @Value("${app.webhooks.shipping-secret:}")
    private String globalWebhookSecret;

    private final CourierPartnerRepository courierPartnerRepository;
    private final ShipmentRepository shipmentRepository;
    private final ShipmentLifecycleService shipmentLifecycleService;
    private final ShippingSecurityService shippingSecurityService;
    private final ShippingNotificationService notificationService;
    private final ObjectMapper objectMapper;

    public ShippingWebhookController(
            CourierPartnerRepository courierPartnerRepository,
            ShipmentRepository shipmentRepository,
            ShipmentLifecycleService shipmentLifecycleService,
            ShippingSecurityService shippingSecurityService,
            ShippingNotificationService notificationService,
            ObjectMapper objectMapper) {
        this.courierPartnerRepository = courierPartnerRepository;
        this.shipmentRepository = shipmentRepository;
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.shippingSecurityService = shippingSecurityService;
        this.notificationService = notificationService;
        this.objectMapper = objectMapper;
    }

    @PostMapping("/{courier}")
    @Transactional
    public ResponseEntity<Map<String, Object>> handleCourierWebhook(
            @PathVariable String courier,
            @RequestHeader(value = "X-Webhook-Signature", required = false) String signature,
            @RequestBody String rawPayload) {

        Optional<CourierPartnerEntity> partner = courierPartnerRepository.findByCourierCodeIgnoreCase(courier);
        String partnerSecret = partner
                .map(CourierPartnerEntity::getWebhookSecretEncrypted)
                .map(shippingSecurityService::decryptCredential)
                .orElse(null);

        String effectiveSecret = (partnerSecret != null && !partnerSecret.isBlank()) ? partnerSecret : globalWebhookSecret;
        if (effectiveSecret != null && !effectiveSecret.isBlank()) {
            if (!shippingSecurityService.verifyWebhookSignature(rawPayload, signature, effectiveSecret)) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("success", false, "message", "Invalid courier webhook HMAC signature"));
            }
        }

        try {
            JsonNode node = objectMapper.readTree(rawPayload);
            String awb = node.path("awb").asText(node.path("awb_number").asText(""));
            String shipmentId = node.path("shipmentId").asText("");
            String rawStatus = node.path("status").asText("IN_TRANSIT");
            String location = node.path("location").asText("Transit Hub");
            String description = node.path("description").asText("Carrier scan update: " + rawStatus);

            Optional<ShipmentEntity> shipmentOpt = !shipmentId.isBlank()
                    ? shipmentRepository.findById(shipmentId)
                    : (!awb.isBlank() ? shipmentRepository.findByAwbNumber(awb) : Optional.empty());

            if (shipmentOpt.isEmpty()) {
                return ResponseEntity.ok(Map.of("success", true, "ignored", true, "message", "No matching shipment found"));
            }

            ShipmentEntity shipment = shipmentOpt.get();
            String normalizedStatus = normalizeWebhookStatus(rawStatus);
            shipment.setShipmentStatus(normalizedStatus);
            if ("DELIVERED".equals(normalizedStatus)) {
                shipment.setDeliveredAt(UtcLocalDateTimeCodec.nowUtc());
            }
            shipment.setUpdatedAt(UtcLocalDateTimeCodec.nowUtc());
            shipmentRepository.save(shipment);

            shipmentLifecycleService.recordEvent(shipment.getShipmentId(), normalizedStatus, location, description, rawStatus);
            notificationService.notifyStatusChange(shipment.getOrderId(), shipment.getShipmentId(), normalizedStatus, shipment.getAwbNumber(), description);
            return ResponseEntity.ok(Map.of("success", true, "shipmentId", shipment.getShipmentId(), "status", normalizedStatus));
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", "Invalid webhook payload"));
        }
    }

    private static String normalizeWebhookStatus(String raw) {
        String up = raw == null ? "" : raw.trim().toUpperCase().replace(" ", "_");
        if (up.contains("DELIVERED") && !up.contains("OUT") && !up.contains("RTO")) return "DELIVERED";
        if (up.contains("OUT_FOR_DELIVERY") || up.contains("OFD")) return "OUT_FOR_DELIVERY";
        if (up.contains("RTO")) return "RTO_INITIATED";
        if (up.contains("FAIL") || up.contains("NDR")) return "DELIVERY_FAILED";
        if (up.contains("CANCEL")) return "CANCELLED";
        if (up.contains("PICKED")) return "IN_TRANSIT";
        return up.isEmpty() ? "IN_TRANSIT" : up;
    }
}
