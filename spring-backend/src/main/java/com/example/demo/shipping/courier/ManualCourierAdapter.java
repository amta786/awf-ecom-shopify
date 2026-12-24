package com.example.demo.shipping.courier;

import com.example.demo.model.CourierPartnerEntity;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class ManualCourierAdapter implements CourierPartnerAdapter {

    @Override
    public String getCourierCode() {
        return "MANUAL";
    }

    @Override
    public Optional<ServiceabilityResult> checkServiceabilityAndRate(
            CourierPartnerEntity partner,
            String apiKey,
            String apiSecret,
            String pickupPincode,
            String deliveryPincode,
            BigDecimal chargeableWeightKg,
            boolean cod) {
        return Optional.empty();
    }

    @Override
    public ShipmentDispatchResult createShipment(CourierPartnerEntity partner, String apiKey, String apiSecret, ShipmentDispatchRequest request) {
        String awb = generateAwb(partner, apiKey, request.shipmentId());
        return new ShipmentDispatchResult(
                true,
                awb,
                awb,
                null,
                null,
                null,
                false,
                "Manual / Seller-managed shipment registered"
        );
    }

    @Override
    public String generateAwb(CourierPartnerEntity partner, String apiKey, String shipmentId) {
        return "MAN-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase();
    }

    @Override
    public boolean schedulePickup(CourierPartnerEntity partner, String apiKey, String shipmentId, String pickupDateIso) {
        return true;
    }

    @Override
    public Optional<TrackingResult> trackShipment(CourierPartnerEntity partner, String apiKey, String awbOrTracking) {
        return Optional.of(new TrackingResult(
                awbOrTracking,
                "CREATED",
                "Seller Warehouse",
                List.of(Map.of("status", "CREATED", "location", "Seller Warehouse", "description", "Manual dispatch queued by merchant"))
        ));
    }

    @Override
    public boolean cancelShipment(CourierPartnerEntity partner, String apiKey, String awbOrTracking) {
        return true;
    }

    @Override
    public boolean confirmDelivery(CourierPartnerEntity partner, String apiKey, String awbOrTracking) {
        return true;
    }

    @Override
    public boolean handleNdr(CourierPartnerEntity partner, String apiKey, String awbOrTracking, String action, String notes) {
        return true;
    }

    @Override
    public boolean handleRto(CourierPartnerEntity partner, String apiKey, String awbOrTracking, String reason) {
        return true;
    }

    @Override
    public String createReversePickup(CourierPartnerEntity partner, String apiKey, String shipmentId, String pickupPincode, String reason) {
        return "MAN-REV-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
    }
}
