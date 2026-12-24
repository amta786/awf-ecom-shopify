package com.example.demo.shipping.courier;

import com.example.demo.model.CourierPartnerEntity;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class EcomExpressCourierAdapter implements CourierPartnerAdapter {

    @Override
    public String getCourierCode() {
        return "ECOM_EXPRESS";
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
                "https://ecomexpress.in/label/" + awb + ".pdf",
                "https://ecomexpress.in/tracking/?awb_field=" + awb,
                "https://ecomexpress.in/manifest/" + request.shipmentId() + ".pdf",
                false,
                "Shipment booked via Ecom Express Adapter"
        );
    }

    @Override
    public String generateAwb(CourierPartnerEntity partner, String apiKey, String shipmentId) {
        return "ECOM-" + UUID.randomUUID().toString().replace("-", "").substring(0, 9).toUpperCase();
    }

    @Override
    public boolean schedulePickup(CourierPartnerEntity partner, String apiKey, String shipmentId, String pickupDateIso) {
        return true;
    }

    @Override
    public Optional<TrackingResult> trackShipment(CourierPartnerEntity partner, String apiKey, String awbOrTracking) {
        return Optional.of(new TrackingResult(
                awbOrTracking,
                "PICKUP_SCHEDULED",
                "Regional Dispatch Center",
                List.of(Map.of("status", "PICKUP_SCHEDULED", "location", "Regional Dispatch Center", "description", "Awaiting rider pickup"))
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
        return "ECOM-REV-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
    }
}
