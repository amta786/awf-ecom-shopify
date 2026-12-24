package com.example.demo.controller;

import com.example.demo.model.ReversePickupEntity;
import com.example.demo.model.ShipmentEntity;
import com.example.demo.repository.ShipmentRepository;
import com.example.demo.shipping.dto.ShippingDtos;
import com.example.demo.shipping.service.ShipmentLifecycleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/api/shipments", "/api/v1/shipments"})
@Tag(name = "Shipments", description = "Idempotent shipment creation, AWB dispatch, tracking, cancellation, NDR/RTO, and reverse pickups")
public class ShipmentController {

    private final ShipmentLifecycleService shipmentLifecycleService;
    private final ShipmentRepository shipmentRepository;

    public ShipmentController(
            ShipmentLifecycleService shipmentLifecycleService,
            ShipmentRepository shipmentRepository) {
        this.shipmentLifecycleService = shipmentLifecycleService;
        this.shipmentRepository = shipmentRepository;
    }

    @GetMapping
    @Operation(summary = "List all shipments ordered by creation time")
    public List<ShipmentEntity> listShipments(@RequestParam(required = false) String orderId) {
        if (orderId != null && !orderId.isBlank()) {
            return shipmentRepository.findAllByOrderId(orderId.trim());
        }
        return shipmentRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    }

    @PostMapping("/create")
    @Operation(summary = "Create an idempotent courier shipment with AWB and label generation")
    public ResponseEntity<?> createShipment(@Valid @RequestBody ShippingDtos.ShipmentCreateRequest request) {
        try {
            ShipmentEntity created = shipmentLifecycleService.createIdempotentShipment(request);
            return ResponseEntity.ok(created);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", ex.getMessage()));
        }
    }

    @GetMapping("/{shipmentId}")
    @Operation(summary = "Fetch shipment details by shipment ID")
    public ResponseEntity<ShipmentEntity> getShipment(@PathVariable String shipmentId) {
        return shipmentRepository.findById(shipmentId)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/{shipmentId}/tracking")
    @Operation(summary = "Fetch shipment tracking timeline and reverse pickup records")
    public ResponseEntity<?> getTracking(@PathVariable String shipmentId) {
        try {
            return ResponseEntity.ok(shipmentLifecycleService.getTrackingDetails(shipmentId));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.notFound().build();
        }
    }

    @PostMapping("/{shipmentId}/schedule-pickup")
    @Operation(summary = "Schedule courier warehouse pickup for shipment")
    public ResponseEntity<?> schedulePickup(
            @PathVariable String shipmentId,
            @RequestBody(required = false) Map<String, String> payload) {
        try {
            String window = payload != null ? payload.get("pickupWindow") : null;
            return ResponseEntity.ok(shipmentLifecycleService.schedulePickup(shipmentId, window));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", ex.getMessage()));
        }
    }

    @PostMapping("/{shipmentId}/cancel")
    @Operation(summary = "Cancel shipment before delivery")
    public ResponseEntity<?> cancelShipment(
            @PathVariable String shipmentId,
            @RequestBody(required = false) Map<String, String> payload) {
        try {
            String reason = payload != null ? payload.get("reason") : "Cancelled by merchant";
            ShipmentEntity cancelled = shipmentLifecycleService.cancelShipment(shipmentId, reason);
            return ResponseEntity.ok(Map.of("success", true, "shipment", cancelled, "message", "Shipment cancelled successfully"));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", ex.getMessage()));
        }
    }

    @PostMapping("/{shipmentId}/ndr")
    @Operation(summary = "Record Non-Delivery Report (REATTEMPT) or initiate RTO")
    public ResponseEntity<?> recordNdrAction(
            @PathVariable String shipmentId,
            @Valid @RequestBody ShippingDtos.NdrRtoActionRequest request) {
        try {
            return ResponseEntity.ok(shipmentLifecycleService.recordNdrAction(shipmentId, request));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", ex.getMessage()));
        }
    }

    @PostMapping("/{shipmentId}/reverse-pickup")
    @Operation(summary = "Create reverse pickup shipment for eligible return")
    public ResponseEntity<?> reversePickup(
            @PathVariable String shipmentId,
            @Valid @RequestBody ShippingDtos.ReversePickupRequest request) {
        try {
            ReversePickupEntity rp = shipmentLifecycleService.createReversePickup(shipmentId, request);
            return ResponseEntity.ok(Map.of("success", true, "reversePickup", rp, "message", "Reverse pickup scheduled"));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", ex.getMessage()));
        }
    }
}
