package com.example.demo.shipping.service;

import com.example.demo.shipping.dto.PincodeServiceability;
import com.example.demo.shipping.dto.PincodeServiceability.CourierOption;
import com.example.demo.shipping.dto.PincodeServiceability.LocationInfo;
import com.example.demo.shipping.dto.PincodeServiceability.Status;
import com.example.demo.shipping.dto.ShippingDtos;
import com.example.demo.shipping.model.CourierPartnerEntity;
import com.example.demo.shipping.model.CourierServiceabilityEntity;
import com.example.demo.shipping.model.ShippingPincodeEntity;
import com.example.demo.shipping.model.ShippingZoneEntity;
import com.example.demo.shipping.repository.CourierPartnerRepository;
import com.example.demo.shipping.repository.CourierServiceabilityRepository;
import com.example.demo.shipping.repository.ShippingPincodeRepository;
import com.example.demo.shipping.repository.ShippingZoneRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Answers "can we deliver to this PIN, how, and how fast?" strictly from stored data (imported PIN master +
 * courier serviceability, populated from courier APIs / imports). A valid-looking PIN is NEVER assumed serviceable.
 * Callers must validate the PIN format first (PincodeFormat.require) so invalid input is never cached.
 */
@Service
public class PincodeServiceabilityService {

    public static final String CACHE = "pincodeServiceability";

    private final ShippingPincodeRepository pincodes;
    private final ShippingZoneRepository zones;
    private final CourierPartnerRepository couriers;
    private final CourierServiceabilityRepository serviceability;

    public PincodeServiceabilityService(ShippingPincodeRepository pincodes, ShippingZoneRepository zones,
                                        CourierPartnerRepository couriers, CourierServiceabilityRepository serviceability) {
        this.pincodes = pincodes;
        this.zones = zones;
        this.couriers = couriers;
        this.serviceability = serviceability;
    }

    @Cacheable(cacheNames = CACHE, key = "#pincode")
    @Transactional(readOnly = true)
    public PincodeServiceability check(String pincode) {
        Instant now = Instant.now();

        ShippingPincodeEntity pin = pincodes.findByPincodeAndDeletedAtIsNull(pincode).orElse(null);
        if (pin == null || !pin.isActive()) {
            return unavailable(pincode, Status.DELIVERY_UNAVAILABLE, null, now,
                    "Sorry, we do not currently deliver to PIN code " + pincode + ".");
        }

        ShippingZoneEntity zone = pin.getZoneId() == null ? null : zones.findById(pin.getZoneId()).orElse(null);
        LocationInfo location = new LocationInfo(pin.getCity(), pin.getDistrict(), pin.getState(), pin.getRegion(),
                zone == null ? null : zone.getCode(), pin.isMetro(), pin.isRemote());

        if (pin.getDisruptionUntil() != null && pin.getDisruptionUntil().isAfter(now)) {
            return unavailable(pincode, Status.TEMPORARY_DISRUPTION, location, now,
                    "Deliveries to this area are temporarily disrupted. Please try again later.");
        }

        List<CourierPartnerEntity> enabled = couriers.findByEnabledTrueAndDeletedAtIsNullOrderByPriorityAsc();
        if (enabled.isEmpty()) {
            return unavailable(pincode, Status.COURIER_SERVICE_UNAVAILABLE, location, now,
                    "Courier service is currently unavailable. Please try again later.");
        }
        Map<java.util.UUID, CourierPartnerEntity> byId = enabled.stream()
                .collect(Collectors.toMap(CourierPartnerEntity::getId, Function.identity()));

        List<CourierServiceabilityEntity> rows = serviceability.findByPincodeAndActiveTrue(pincode).stream()
                .filter(r -> byId.containsKey(r.getCourierId()))
                .filter(r -> r.isDeliveryPrepaid() || r.isDeliveryCod())
                .toList();
        List<CourierServiceabilityEntity> live = rows.stream()
                .filter(r -> r.getDisruptionUntil() == null || !r.getDisruptionUntil().isAfter(now))
                .toList();

        if (live.isEmpty()) {
            return rows.isEmpty()
                    ? unavailable(pincode, Status.DELIVERY_UNAVAILABLE, location, now,
                            "Sorry, none of our courier partners deliver to PIN code " + pincode + " at the moment.")
                    : unavailable(pincode, Status.TEMPORARY_DISRUPTION, location, now,
                            "Our courier partners are temporarily unable to deliver to this area. Please try again later.");
        }

        List<CourierOption> options = new ArrayList<>();
        for (CourierServiceabilityEntity r : live) {
            CourierPartnerEntity c = byId.get(r.getCourierId());
            options.add(new CourierOption(c.getCode(), c.getName(), r.isDeliveryPrepaid(), r.isDeliveryCod(),
                    r.isReversePickup(), r.getEstDaysMin(), r.getEstDaysMax(), r.getSource()));
        }
        options.sort(Comparator.comparingInt(o -> byId.values().stream()
                .filter(c -> c.getCode().equals(o.courierCode())).mapToInt(CourierPartnerEntity::getPriority).findFirst().orElse(1000)));

        boolean prepaid = options.stream().anyMatch(CourierOption::prepaid);
        boolean cod = options.stream().anyMatch(CourierOption::cod);
        boolean reverse = options.stream().anyMatch(CourierOption::reversePickup);

        // fastest serviceable courier: lowest max days, then lowest min days
        CourierOption fastest = options.stream().filter(o -> o.estDaysMax() != null)
                .min(Comparator.comparingInt(CourierOption::estDaysMax)
                        .thenComparingInt(o -> o.estDaysMin() == null ? o.estDaysMax() : o.estDaysMin()))
                .orElse(null);
        Integer minDays = options.stream().map(CourierOption::estDaysMin).filter(java.util.Objects::nonNull)
                .min(Integer::compare).orElse(null);
        Integer maxDays = fastest == null ? null : fastest.estDaysMax();

        Status status = (prepaid && !cod) ? Status.COD_UNAVAILABLE_PREPAID_AVAILABLE : Status.DELIVERY_AVAILABLE;
        String place = pin.getCity() != null ? pin.getCity() + ", " + pin.getState() : pin.getState();
        String message = status == Status.DELIVERY_AVAILABLE
                ? "Delivery available to " + place + "."
                : "Delivery available to " + place + ", but Cash on Delivery is not available. Prepaid payment only.";

        return new PincodeServiceability(pincode, status, true, message, location, prepaid, cod, reverse,
                minDays, maxDays, List.copyOf(options), now);
    }

    private static PincodeServiceability unavailable(String pincode, Status status, LocationInfo location, Instant now, String msg) {
        return new PincodeServiceability(pincode, status, false, msg, location, false, false, false, null, null, List.of(), now);
    }

    public ShippingDtos.PincodeServiceabilityResponse checkServiceability(
            String deliveryPincode,
            String pickupPincode,
            java.math.BigDecimal weight,
            boolean isCod) {
        PincodeServiceability p = check(deliveryPincode);
        List<ShippingDtos.CourierAvailabilityDto> courierDtos = new ArrayList<>();
        if (p.couriers() != null) {
            for (PincodeServiceability.CourierOption co : p.couriers()) {
                courierDtos.add(new ShippingDtos.CourierAvailabilityDto(
                        co.courierCode(),
                        co.courierName(),
                        p.deliverable(),
                        co.prepaid(),
                        co.cod(),
                        co.reversePickup(),
                        co.estDaysMax() != null ? co.estDaysMax() : 3,
                        java.math.BigDecimal.valueOf(99.0),
                        true,
                        co.source() != null ? co.source() : "DB"
                ));
            }
        }
        int minDays = p.estimatedDaysMin() != null ? p.estimatedDaysMin() : 2;
        int maxDays = p.estimatedDaysMax() != null ? p.estimatedDaysMax() : 5;
        java.time.LocalDate estDate = java.time.LocalDate.now().plusDays(maxDays);
        String zoneCode = p.location() != null ? p.location().zoneCode() : "NATIONAL";
        String city = p.location() != null ? p.location().city() : null;
        String district = p.location() != null ? p.location().district() : null;
        String state = p.location() != null ? p.location().state() : null;
        String region = p.location() != null ? p.location().region() : null;

        return new ShippingDtos.PincodeServiceabilityResponse(
                true,
                p.deliverable(),
                p.deliverable(),
                p.pincode(),
                p.status() != null ? p.status().name() : "DELIVERY_AVAILABLE",
                p.message(),
                city,
                district,
                state,
                region,
                zoneCode,
                p.prepaidAvailable(),
                p.codAvailable(),
                p.reversePickupAvailable(),
                minDays,
                maxDays,
                estDate,
                courierDtos
        );
    }
}
