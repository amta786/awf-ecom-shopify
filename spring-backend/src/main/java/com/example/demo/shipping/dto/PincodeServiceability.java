package com.example.demo.shipping.dto;

import java.io.Serializable;
import java.time.Instant;
import java.util.List;

/**
 * Serviceability answer for one delivery PIN code. Serializable so it can be cached in Redis or Caffeine.
 * estimatedDaysMin/Max describe the FASTEST serviceable courier (best case min, that courier's worst case max).
 */
public record PincodeServiceability(
        String pincode,
        Status status,
        boolean deliverable,
        String message,
        LocationInfo location,
        boolean prepaidAvailable,
        boolean codAvailable,
        boolean reversePickupAvailable,
        Integer estimatedDaysMin,
        Integer estimatedDaysMax,
        List<CourierOption> couriers,
        Instant checkedAt) implements Serializable {

    public enum Status {
        DELIVERY_AVAILABLE,
        DELIVERY_UNAVAILABLE,
        COD_UNAVAILABLE_PREPAID_AVAILABLE,
        TEMPORARY_DISRUPTION,
        COURIER_SERVICE_UNAVAILABLE
    }

    public record LocationInfo(String city, String district, String state, String region, String zoneCode,
                               boolean metro, boolean remote) implements Serializable {}

    public record CourierOption(String courierCode, String courierName, boolean prepaid, boolean cod,
                                boolean reversePickup, Integer estDaysMin, Integer estDaysMax,
                                String source) implements Serializable {}
}
