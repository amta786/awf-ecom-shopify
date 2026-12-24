package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.model.OrderEntity;
import com.example.demo.model.PaymentEntity;
import com.example.demo.model.WebhookEventEntity;
import com.example.demo.repository.OrderRepository;
import com.example.demo.repository.PaymentRepository;
import com.example.demo.repository.WebhookEventRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/webhooks")
public class WebhookController {

    private static final Logger log = LoggerFactory.getLogger(WebhookController.class);

    @Value("${RAZORPAY_KEY_SECRET:${PAYMENT_SHARED_SECRET:}}")
    private String webhookSecret;

    private final WebhookEventRepository webhookEventRepository;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final ObjectMapper objectMapper;

    public WebhookController(
            WebhookEventRepository webhookEventRepository,
            OrderRepository orderRepository,
            PaymentRepository paymentRepository,
            ObjectMapper objectMapper) {
        this.webhookEventRepository = webhookEventRepository;
        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
        this.objectMapper = objectMapper;
    }

    @PostMapping("/razorpay")
    public ResponseEntity<Map<String, Object>> handleRazorpayWebhook(
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
            @RequestBody String rawPayload) {

        String eventId = "evt_" + UUID_MD5(rawPayload);
        
        // 1. Idempotency Check: prevent duplicate event processing
        if (webhookEventRepository.existsById(eventId)) {
            log.info("[Webhook] Duplicate Razorpay event received (eventId={}). Skipping.", eventId);
            return ResponseEntity.ok(Map.of("status", "duplicate", "event_id", eventId));
        }

        // 2. Parse payload safely
        String eventType = "payment.captured";
        String gatewayOrderId = null;
        String paymentId = null;
        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            if (root.has("event")) {
                eventType = root.get("event").asText("payment.captured");
            }
            if (root.has("payload") && root.get("payload").has("payment")) {
                JsonNode payEntity = root.get("payload").get("payment").get("entity");
                if (payEntity != null) {
                    if (payEntity.has("order_id")) {
                        gatewayOrderId = payEntity.get("order_id").asText(null);
                    }
                    if (payEntity.has("id")) {
                        paymentId = payEntity.get("id").asText(null);
                    }
                }
            }
        } catch (Exception e) {
            log.error("[Webhook] Failed to parse Razorpay webhook payload: {}", e.getMessage());
            saveWebhookEvent(eventId, "razorpay", "parse.failed", rawPayload, "failed", e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("status", "error", "message", "Invalid JSON payload"));
        }

        // 3. Verify Signature if webhookSecret is configured
        if (webhookSecret != null && !webhookSecret.isBlank()) {
            if (signature == null || signature.isBlank()) {
                log.warn("[Webhook] Missing X-Razorpay-Signature header.");
                saveWebhookEvent(eventId, "razorpay", eventType, rawPayload, "failed", "Missing signature");
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("status", "unauthorized", "message", "Missing webhook signature"));
            }
            boolean sigValid = verifyHmacSha256(rawPayload, signature, webhookSecret);
            if (!sigValid) {
                log.warn("[Webhook] Invalid Razorpay webhook signature.");
                saveWebhookEvent(eventId, "razorpay", eventType, rawPayload, "failed", "Invalid signature");
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("status", "unauthorized", "message", "Invalid webhook signature"));
            }
        }

        // 4. Process Event & Reconcile Order / Payment transactions
        try {
            if (gatewayOrderId != null && !gatewayOrderId.isBlank()) {
                final String finalGatewayOrderId = gatewayOrderId;
                Optional<OrderEntity> orderOpt = orderRepository.findByGatewayOrderId(finalGatewayOrderId);
                if (orderOpt.isPresent()) {
                    OrderEntity order = orderOpt.get();
                    if ("payment.captured".equals(eventType) || "order.paid".equals(eventType)) {
                        order.setPaymentStatus("paid");
                        if (paymentId != null && !paymentId.isBlank()) {
                            order.setTransactionId(paymentId);
                        }
                        orderRepository.save(order);

                        // Update corresponding payment entity status
                        Optional<PaymentEntity> paymentOpt = paymentRepository.findAllByOrderByCreatedAtDesc().stream()
                                .filter(p -> finalGatewayOrderId.equals(p.getGatewayOrderId()) || order.getId().equals(p.getOrderId()))
                                .findFirst();
                        if (paymentOpt.isPresent()) {
                            PaymentEntity payment = paymentOpt.get();
                            payment.setStatus("completed");
                            if (paymentId != null && !paymentId.isBlank()) {
                                payment.setTransactionId(paymentId);
                            }
                            payment.setUpdatedAt(UtcLocalDateTimeCodec.nowUtc());
                            paymentRepository.save(payment);
                        }
                        log.info("[Webhook] Order #{0} successfully reconciled as paid via Razorpay webhook.", order.getId());
                    } else if ("payment.failed".equals(eventType)) {
                        order.setPaymentStatus("failed");
                        orderRepository.save(order);
                        log.info("[Webhook] Order #{0} marked failed via Razorpay webhook.", order.getId());
                    }
                }
            }

            saveWebhookEvent(eventId, "razorpay", eventType, rawPayload, "processed", null);
            return ResponseEntity.ok(Map.of("status", "success", "event_id", eventId));
        } catch (Exception e) {
            log.error("[Webhook] Error reconciling webhook event {}: {}", eventType, e.getMessage());
            saveWebhookEvent(eventId, "razorpay", eventType, rawPayload, "failed", e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("status", "error", "message", e.getMessage()));
        }
    }

    private void saveWebhookEvent(String eventId, String gateway, String eventType, String payload, String status, String error) {
        try {
            WebhookEventEntity ev = new WebhookEventEntity();
            ev.setEventId(eventId);
            ev.setGateway(gateway);
            ev.setEventType(eventType);
            ev.setPayload(payload != null ? payload : "{}");
            ev.setStatus(status);
            ev.setErrorMessage(error);
            ev.setCreatedAt(UtcLocalDateTimeCodec.nowUtc());
            webhookEventRepository.save(ev);
        } catch (Exception ignored) {
            // Ensure event saving failure never blocks webhook HTTP response
        }
    }

    private static boolean verifyHmacSha256(String payload, String signature, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hash = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            String calculated = sb.toString();
            return MessageDigest.isEqual(
                    calculated.getBytes(StandardCharsets.UTF_8),
                    signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            return false;
        }
    }

    private static String UUID_MD5(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] array = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : array) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return Long.toHexString(System.currentTimeMillis());
        }
    }
}
