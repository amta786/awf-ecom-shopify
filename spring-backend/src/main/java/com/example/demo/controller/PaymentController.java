package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.model.PaymentEntity;
import com.example.demo.repository.PaymentRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final PaymentRepository paymentRepository;

    public PaymentController(PaymentRepository paymentRepository) {
        this.paymentRepository = paymentRepository;
    }

    @GetMapping
    public List<PaymentEntity> list(
            @RequestParam(required = false) String orderId,
            @RequestParam(required = false) String buyerId,
            @RequestParam(required = false) String sellerId,
            @RequestParam(required = false) String status) {
        return paymentRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(p -> orderId == null || orderId.isBlank() || orderId.equals(p.getOrderId()))
                .filter(p -> buyerId == null || buyerId.isBlank() || buyerId.equals(p.getBuyerId()))
                .filter(p -> sellerId == null || sellerId.isBlank() || sellerId.equals(p.getSellerId()))
                .filter(p -> status == null || status.isBlank() || status.equalsIgnoreCase(p.getStatus()))
                .toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<PaymentEntity> getById(@PathVariable String id) {
        return paymentRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<PaymentEntity> create(@RequestBody PaymentEntity payload) {
        String id = (payload.getId() != null && !payload.getId().isBlank())
                ? payload.getId().trim()
                : "pay_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PaymentEntity> upsert(@PathVariable String id, @RequestBody PaymentEntity payload) {
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    private PaymentEntity upsertInternal(String id, PaymentEntity payload) {
        LocalDateTime now = UtcLocalDateTimeCodec.nowUtc();
        PaymentEntity target = paymentRepository.findById(id).orElseGet(PaymentEntity::new);
        if (target.getId() == null) {
            target.setId(id);
            target.setCreatedAt(payload.getCreatedAt() != null ? payload.getCreatedAt() : now);
        }
        target.setOrderId(payload.getOrderId());
        target.setBuyerId(payload.getBuyerId());
        target.setSellerId(payload.getSellerId());
        target.setAmount(payload.getAmount() != null ? payload.getAmount() : 0.0);
        target.setCommissionRate(payload.getCommissionRate() != null ? payload.getCommissionRate() : 10.0);
        target.setBuyerCashback(payload.getBuyerCashback() != null ? payload.getBuyerCashback() : 0.0);
        target.setStatus(payload.getStatus() != null ? payload.getStatus() : "pending");
        target.setGateway(payload.getGateway());
        target.setPaymentMethod(payload.getPaymentMethod());
        target.setGatewayOrderId(payload.getGatewayOrderId());
        target.setTransactionId(payload.getTransactionId());
        target.setCurrency(payload.getCurrency() != null ? payload.getCurrency() : "USD");
        target.setPaymentMode(payload.getPaymentMode() != null ? payload.getPaymentMode() : "sandbox");
        target.setFailureReason(payload.getFailureReason());
        target.setUpdatedAt(now);
        return paymentRepository.save(target);
    }
}
