package com.example.demo.shipping.courier;

import com.example.demo.model.CourierPartnerEntity;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface CourierPartnerAdapter {

    String getCourierCode();

    record ServiceabilityResult(
            boolean serviceable,
            boolean prepaidSupported,
            boolean codSupported,
            boolean reversePickupSupported,
            int estimatedDays,
            BigDecimal liveRate,
            boolean liveApiResponse,
            String rawMessage
    ) {}

    record ShipmentDispatchRequest(
            String orderId,
            String shipmentId,
            String pickupPincode,
            String deliveryPincode,
            String serviceType,
            BigDecimal chargeableWeightKg,
            boolean cod,
            double shippingCost
    ) {}

    record ShipmentDispatchResult(
            boolean success,
            String awbNumber,
            String trackingNumber,
            String labelUrl,
            String trackUrl,
            String manifestUrl,
            boolean liveApiUsed,
            String message
    ) {}

    record TrackingResult(
            String trackingNumber,
            String currentStatus,
            String location,
            List<Map<String, String>> events
    ) {}

    Optional<ServiceabilityResult> checkServiceabilityAndRate(
            CourierPartnerEntity partner,
            String apiKey,
            String apiSecret,
            String pickupPincode,
            String deliveryPincode,
            BigDecimal chargeableWeightKg,
            boolean cod
    );

    ShipmentDispatchResult createShipment(CourierPartnerEntity partner, String apiKey, String apiSecret, ShipmentDispatchRequest request);

    String generateAwb(CourierPartnerEntity partner, String apiKey, String shipmentId);

    boolean schedulePickup(CourierPartnerEntity partner, String apiKey, String shipmentId, String pickupDateIso);

    Optional<TrackingResult> trackShipment(CourierPartnerEntity partner, String apiKey, String awbOrTracking);

    boolean cancelShipment(CourierPartnerEntity partner, String apiKey, String awbOrTracking);

    boolean confirmDelivery(CourierPartnerEntity partner, String apiKey, String awbOrTracking);

    boolean handleNdr(CourierPartnerEntity partner, String apiKey, String awbOrTracking, String action, String notes);

    boolean handleRto(CourierPartnerEntity partner, String apiKey, String awbOrTracking, String reason);

    String createReversePickup(CourierPartnerEntity partner, String apiKey, String shipmentId, String pickupPincode, String reason);
}
