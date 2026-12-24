package com.example.demo.shipping.service;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.model.ReversePickupEntity;
import com.example.demo.model.ShipmentEntity;
import com.example.demo.model.ShipmentTrackingEventEntity;
import com.example.demo.repository.ReversePickupRepository;
import com.example.demo.repository.ShipmentRepository;
import com.example.demo.repository.ShipmentTrackingEventRepository;
import com.example.demo.shipping.courier.CourierIntegrationService;
import com.example.demo.shipping.courier.CourierPartnerAdapter;
import com.example.demo.shipping.dto.ShippingDtos;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ShipmentLifecycleService {

    private final ShipmentRepository shipmentRepository;
    private final ShipmentTrackingEventRepository trackingEventRepository;
    private final ReversePickupRepository reversePickupRepository;
    private final CourierIntegrationService courierIntegrationService;
    private final ShippingNotificationService notificationService;

    public ShipmentLifecycleService(
            ShipmentRepository shipmentRepository,
            ShipmentTrackingEventRepository trackingEventRepository,
            ReversePickupRepository reversePickupRepository,
            CourierIntegrationService courierIntegrationService,
            ShippingNotificationService notificationService) {
        this.shipmentRepository = shipmentRepository;
        this.trackingEventRepository = trackingEventRepository;
        this.reversePickupRepository = reversePickupRepository;
        this.courierIntegrationService = courierIntegrationService;
        this.notificationService = notificationService;
    }

    @Transactional
    public ShipmentEntity createIdempotentShipment(ShippingDtos.ShipmentCreateRequest req) {
        String effectiveKey = (req.idempotencyKey() != null && !req.idempotencyKey().isBlank())
                ? req.idempotencyKey().trim()
                : req.orderId() + ":" + (req.warehouseId() != null ? req.warehouseId() : "DEFAULT");

        Optional<ShipmentEntity> existingByKey = shipmentRepository.findByIdempotencyKey(effectiveKey);
        if (existingByKey.isPresent()) {
            return existingByKey.get();
        }

        String shipmentId = "shp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String courierCode = (req.courierCode() != null && !req.courierCode().isBlank())
                ? req.courierCode().trim().toUpperCase()
                : "SHIPROCKET";

        BigDecimal chargeable = BigDecimal.valueOf(
                Math.max(0.1, Math.max(req.chargeableWeightKg(), Math.max(req.actualWeightKg(), req.volumetricWeightKg())))
        );

        CourierPartnerAdapter.ShipmentDispatchResult dispatch = courierIntegrationService.dispatchShipment(
                courierCode,
                new CourierPartnerAdapter.ShipmentDispatchRequest(
                        req.orderId(),
                        shipmentId,
                        req.pickupPincode() != null ? req.pickupPincode() : "500001",
                        req.deliveryPincode(),
                        req.serviceType() != null ? req.serviceType() : "STANDARD",
                        chargeable,
                        req.isCod(),
                        req.shippingCost()
                )
        );

        ShipmentEntity entity = new ShipmentEntity();
        entity.setShipmentId(shipmentId);
        entity.setOrderId(req.orderId());
        entity.setWarehouseId(req.warehouseId() != null ? req.warehouseId() : "wh_hyderabad_01");
        entity.setCourierPartner(courierCode);
        entity.setServiceType(req.serviceType() != null ? req.serviceType() : "STANDARD");
        entity.setPickupPincode(req.pickupPincode() != null ? req.pickupPincode() : "500001");
        entity.setDeliveryPincode(req.deliveryPincode());
        entity.setActualWeightKg(BigDecimal.valueOf(req.actualWeightKg() > 0 ? req.actualWeightKg() : 0.5));
        entity.setVolumetricWeightKg(BigDecimal.valueOf(req.volumetricWeightKg() > 0 ? req.volumetricWeightKg() : 0.5));
        entity.setChargeableWeightKg(chargeable);
        entity.setAwbNumber(dispatch.awbNumber());
        entity.setTrackingNumber(dispatch.trackingNumber());
        entity.setLabelUrl(dispatch.labelUrl());
        entity.setTrackUrl(dispatch.trackUrl());
        entity.setManifestUrl(dispatch.manifestUrl());
        entity.setShippingCost(req.shippingCost());
        entity.setShipmentStatus("CREATED");
        entity.setEstimatedDeliveryDate(LocalDate.now().plusDays(3));
        entity.setIdempotencyKey(effectiveKey);
        entity.setCreatedAt(UtcLocalDateTimeCodec.nowUtc());
        entity.setUpdatedAt(UtcLocalDateTimeCodec.nowUtc());

        ShipmentEntity saved = shipmentRepository.save(entity);
        recordEvent(saved.getShipmentId(), "CREATED", saved.getPickupPincode(), dispatch.message(), "CREATED");
        notificationService.notifyStatusChange(saved.getOrderId(), saved.getShipmentId(), "CREATED", saved.getAwbNumber(), dispatch.message());
        return saved;
    }

    @Transactional
    public ShipmentEntity cancelShipment(String shipmentId, String reason) {
        ShipmentEntity shipment = shipmentRepository.findById(shipmentId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found: " + shipmentId));
        if ("DELIVERED".equalsIgnoreCase(shipment.getShipmentStatus())) {
            throw new IllegalArgumentException("Cannot cancel an already delivered shipment. Request a reverse pickup instead.");
        }
        CourierPartnerAdapter adapter = courierIntegrationService.resolveAdapter(shipment.getCourierPartner());
        adapter.cancelShipment(null, null, shipment.getAwbNumber());
        shipment.setShipmentStatus("CANCELLED");
        shipment.setUpdatedAt(UtcLocalDateTimeCodec.nowUtc());
        ShipmentEntity saved = shipmentRepository.save(shipment);
        recordEvent(shipmentId, "CANCELLED", shipment.getPickupPincode(), reason != null ? reason : "Cancelled by merchant/customer", "CANCELLED");
        notificationService.notifyStatusChange(shipment.getOrderId(), shipmentId, "CANCELLED", shipment.getAwbNumber(), reason);
        return saved;
    }

    @Transactional
    public ShipmentEntity schedulePickup(String shipmentId, String pickupWindow) {
        ShipmentEntity shipment = shipmentRepository.findById(shipmentId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found: " + shipmentId));
        CourierPartnerAdapter adapter = courierIntegrationService.resolveAdapter(shipment.getCourierPartner());
        adapter.schedulePickup(null, null, shipmentId, pickupWindow);
        shipment.setShipmentStatus("PICKUP_SCHEDULED");
        shipment.setPickupScheduledAt(UtcLocalDateTimeCodec.nowUtc());
        shipment.setUpdatedAt(UtcLocalDateTimeCodec.nowUtc());
        ShipmentEntity saved = shipmentRepository.save(shipment);
        recordEvent(shipmentId, "PICKUP_SCHEDULED", shipment.getPickupPincode(), "Courier pickup scheduled (" + (pickupWindow != null ? pickupWindow : "Next Slot") + ")", "PICKUP_SCHEDULED");
        return saved;
    }

    @Transactional
    public ShipmentEntity recordNdrAction(String shipmentId, ShippingDtos.NdrRtoActionRequest req) {
        ShipmentEntity shipment = shipmentRepository.findById(shipmentId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found: " + shipmentId));
        CourierPartnerAdapter adapter = courierIntegrationService.resolveAdapter(shipment.getCourierPartner());
        if ("RTO".equalsIgnoreCase(req.action())) {
            adapter.handleRto(null, null, shipment.getAwbNumber(), req.reason());
            shipment.setShipmentStatus("RTO_INITIATED");
            shipment.setRtoReason(req.reason());
            recordEvent(shipmentId, "RTO_INITIATED", shipment.getDeliveryPincode(), "RTO initiated: " + req.reason(), "RTO_INITIATED");
        } else {
            adapter.handleNdr(null, null, shipment.getAwbNumber(), req.action(), req.notes());
            shipment.setShipmentStatus("DELIVERY_FAILED");
            shipment.setNdrStatus(req.action() != null ? req.action() : "REATTEMPT");
            shipment.setNdrReason(req.reason());
            recordEvent(shipmentId, "DELIVERY_FAILED", shipment.getDeliveryPincode(), "NDR recorded (" + req.reason() + ")", "DELIVERY_FAILED");
        }
        shipment.setUpdatedAt(UtcLocalDateTimeCodec.nowUtc());
        return shipmentRepository.save(shipment);
    }

    @Transactional
    public ReversePickupEntity createReversePickup(String shipmentId, ShippingDtos.ReversePickupRequest req) {
        ShipmentEntity shipment = shipmentRepository.findById(shipmentId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found: " + shipmentId));
        CourierPartnerAdapter adapter = courierIntegrationService.resolveAdapter(shipment.getCourierPartner());
        String pin = req.pickupPincode() != null ? req.pickupPincode() : shipment.getDeliveryPincode();
        String revAwb = adapter.createReversePickup(null, null, shipmentId, pin, req.reason());

        ReversePickupEntity rp = new ReversePickupEntity();
        rp.setShipmentId(shipmentId);
        rp.setOrderId(shipment.getOrderId());
        rp.setPickupPincode(pin != null ? pin : "500001");
        rp.setReturnWarehouseId(req.returnWarehouseId() != null ? req.returnWarehouseId() : shipment.getWarehouseId());
        rp.setCourierCode(shipment.getCourierPartner());
        rp.setReverseAwb(revAwb);
        rp.setReason(req.reason());
        rp.setPickupStatus("SCHEDULED");
        rp.setScheduledAt(OffsetDateTime.now().plusDays(1));
        ReversePickupEntity saved = reversePickupRepository.save(rp);

        recordEvent(shipmentId, "REVERSE_PICKUP_SCHEDULED", rp.getPickupPincode(), "Reverse pickup AWB " + revAwb + ": " + req.reason(), "REVERSE_PICKUP");
        notificationService.notifyStatusChange(shipment.getOrderId(), shipmentId, "REVERSE_PICKUP", revAwb, req.reason());
        return saved;
    }

    public Map<String, Object> getTrackingDetails(String shipmentId) {
        ShipmentEntity s = shipmentRepository.findById(shipmentId)
                .orElseThrow(() -> new IllegalArgumentException("Shipment not found: " + shipmentId));
        List<ShipmentTrackingEventEntity> events = trackingEventRepository.findByShipmentIdOrderByEventTimestampDesc(shipmentId);
        List<ReversePickupEntity> reversePickups = reversePickupRepository.findByShipmentIdOrderByCreatedAtDesc(shipmentId);
        Map<String, Object> map = new java.util.HashMap<>();
        map.put("shipmentId", s.getShipmentId());
        map.put("orderId", s.getOrderId());
        map.put("trackingNumber", s.getTrackingNumber() != null ? s.getTrackingNumber() : "");
        map.put("awbNumber", s.getAwbNumber() != null ? s.getAwbNumber() : "");
        map.put("courierPartner", s.getCourierPartner());
        map.put("status", s.getShipmentStatus());
        map.put("estimatedDeliveryDate", s.getEstimatedDeliveryDate() != null ? s.getEstimatedDeliveryDate().toString() : "");
        map.put("labelUrl", s.getLabelUrl() != null ? s.getLabelUrl() : "");
        map.put("trackUrl", s.getTrackUrl() != null ? s.getTrackUrl() : "");
        map.put("events", events);
        map.put("reversePickups", reversePickups);
        return map;
    }

    public void recordEvent(String shipmentId, String status, String location, String description, String rawStatus) {
        ShipmentTrackingEventEntity ev = new ShipmentTrackingEventEntity();
        ev.setShipmentId(shipmentId);
        ev.setStatus(status);
        ev.setLocation(location);
        ev.setDescription(description);
        ev.setCourierRawStatus(rawStatus);
        ev.setEventTimestamp(OffsetDateTime.now());
        trackingEventRepository.save(ev);
    }
}
