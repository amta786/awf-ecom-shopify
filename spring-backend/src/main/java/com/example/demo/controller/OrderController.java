package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.model.OrderEntity;
import com.example.demo.repository.OrderRepository;
import com.example.demo.repository.PaymentRepository;
import com.example.demo.shipping.dto.ShippingDtos;
import com.example.demo.shipping.service.ShippingCalculationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final ShippingCalculationService shippingCalculationService;
    private final ObjectMapper objectMapper;

    public OrderController(
            OrderRepository orderRepository,
            PaymentRepository paymentRepository,
            ShippingCalculationService shippingCalculationService,
            ObjectMapper objectMapper) {
        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
        this.shippingCalculationService = shippingCalculationService;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    public List<OrderEntity> list(@RequestParam(required = false) String userId) {
        if (userId != null && !userId.isBlank()) {
            return orderRepository.findByUserIdOrderByCreatedAtDesc(userId.trim());
        }
        return orderRepository.findAllByOrderByCreatedAtDesc();
    }

    @GetMapping("/{id}")
    public ResponseEntity<OrderEntity> getById(@PathVariable String id) {
        return orderRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody OrderEntity payload) {
        String id = (payload.getId() != null && !payload.getId().isBlank())
                ? payload.getId().trim()
                : "ord_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            recomputeAuthoritativeIndianShipping(id, payload);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "ShippingValidationFailed", "message", ex.getMessage()));
        }
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @PutMapping("/{id}")
    public ResponseEntity<OrderEntity> upsert(@PathVariable String id, @RequestBody OrderEntity payload) {
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Map<String, Boolean>> delete(@PathVariable String id) {
        paymentRepository.deleteByOrderId(id);
        if (orderRepository.existsById(id)) {
            orderRepository.deleteById(id);
        }
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    private void recomputeAuthoritativeIndianShipping(String orderId, OrderEntity payload) {
        if (payload.getShippingAddress() == null || payload.getShippingAddress().isBlank()) {
            return;
        }
        try {
            JsonNode addr = objectMapper.readTree(payload.getShippingAddress());
            String postal = addr.path("postalCode").asText(addr.path("pincode").asText("")).trim();
            if (!postal.matches("^[1-9][0-9]{5}$")) {
                return;
            }
            List<ShippingDtos.CartShippingItem> items = new ArrayList<>();
            double subtotal = 0.0;
            JsonNode itemsNode = objectMapper.readTree(payload.getItems() != null ? payload.getItems() : "[]");
            if (itemsNode.isArray()) {
                for (JsonNode n : itemsNode) {
                    int qty = Math.max(1, n.path("quantity").asInt(1));
                    double price = Math.max(0.0, n.path("price").asDouble(n.path("unitPrice").asDouble(0.0)));
                    double weight = n.path("weight").asDouble(n.path("weightKg").asDouble(0.5));
                    double length = n.path("lengthCm").asDouble(n.path("length").asDouble(20.0));
                    double width = n.path("widthCm").asDouble(n.path("width").asDouble(15.0));
                    double height = n.path("heightCm").asDouble(n.path("height").asDouble(10.0));
                    subtotal += price * qty;
                    items.add(new ShippingDtos.CartShippingItem(
                            n.path("productId").asText(n.path("id").asText("item")),
                            n.path("sku").asText(n.path("id").asText("SKU")),
                            n.path("category").asText("General"),
                            qty,
                            Math.max(0.1, weight),
                            Math.max(1.0, length),
                            Math.max(1.0, width),
                            Math.max(1.0, height),
                            price
                    ));
                }
            }
            if (items.isEmpty()) {
                return;
            }
            double discount = payload.getDiscountAmount() != null ? payload.getDiscountAmount() : 0.0;
            double tax = payload.getTaxAmount() != null ? payload.getTaxAmount() : 0.0;
            String payMethod = payload.getPaymentMethod() != null && payload.getPaymentMethod().toLowerCase().contains("cod")
                    ? "cod"
                    : "prepaid";
            ShippingDtos.ShippingCalculationRequest calcReq = new ShippingDtos.ShippingCalculationRequest(
                    null,
                    postal,
                    items,
                    subtotal,
                    discount,
                    payMethod,
                    payload.getShippingService(),
                    payload.getCouponApplied(),
                    null,
                    null,
                    orderId,
                    payload.getShippingCarrier()
            );
            ShippingDtos.ShippingCalculationResponse calc = shippingCalculationService.calculateShipping(calcReq);
            double authoritativeShipping = calc.finalShippingCharge().doubleValue();
            payload.setShippingCost(authoritativeShipping);
            payload.setShippingCarrier(calc.recommendedCourierCode());
            payload.setShippingService(calc.shippingMethod());
            payload.setTotalAmount(Math.max(0.0, Math.round((subtotal - discount + tax + authoritativeShipping) * 100.0) / 100.0));
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ignored) {
            // Preserve existing order flow if JSON structure differs
        }
    }

    private OrderEntity upsertInternal(String id, OrderEntity payload) {
        OrderEntity target = orderRepository.findById(id).orElseGet(OrderEntity::new);
        if (target.getId() == null) {
            target.setId(id);
            target.setCreatedAt(payload.getCreatedAt() != null ? payload.getCreatedAt() : UtcLocalDateTimeCodec.nowUtc());
        }
        target.setUserId(payload.getUserId());
        target.setGuestEmail(payload.getGuestEmail());
        target.setCurrency(payload.getCurrency() != null ? payload.getCurrency() : "USD");
        target.setItems(payload.getItems() != null ? payload.getItems() : "[]");
        target.setShippingAddress(payload.getShippingAddress() != null ? payload.getShippingAddress() : "{}");
        target.setBillingAddress(payload.getBillingAddress() != null ? payload.getBillingAddress() : "{}");
        target.setPaymentMethod(payload.getPaymentMethod() != null ? payload.getPaymentMethod() : "Credit Card");
        target.setPaymentStatus(payload.getPaymentStatus() != null ? payload.getPaymentStatus() : "pending");
        target.setOrderStatus(payload.getOrderStatus() != null ? payload.getOrderStatus() : "processing");
        target.setCouponApplied(payload.getCouponApplied());
        target.setDiscountAmount(payload.getDiscountAmount() != null ? payload.getDiscountAmount() : 0.0);
        target.setTaxAmount(payload.getTaxAmount() != null ? payload.getTaxAmount() : 0.0);
        target.setShippingCost(payload.getShippingCost() != null ? payload.getShippingCost() : 0.0);
        target.setTotalAmount(payload.getTotalAmount() != null ? payload.getTotalAmount() : 0.0);
        target.setStockDeducted(payload.getStockDeducted() != null ? payload.getStockDeducted() : true);
        target.setGatewayOrderId(payload.getGatewayOrderId());
        target.setPaymentMode(payload.getPaymentMode() != null ? payload.getPaymentMode() : "sandbox");
        target.setTransactionId(payload.getTransactionId());
        target.setShippingCarrier(payload.getShippingCarrier());
        target.setShippingService(payload.getShippingService());
        target.setShippingLabelUrl(payload.getShippingLabelUrl());
        target.setShippingTrackUrl(payload.getShippingTrackUrl());
        target.setEnviaShipmentId(payload.getEnviaShipmentId());
        target.setTrackingNumber(payload.getTrackingNumber());
        target.setTrackingCarrier(payload.getTrackingCarrier());
        target.setTrackingHistory(payload.getTrackingHistory() != null ? payload.getTrackingHistory() : "[]");
        return orderRepository.save(target);
    }
}
