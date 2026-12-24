package com.example.demo.shipping.engine;

import java.math.BigDecimal;
import java.util.List;

/** All pricing inputs for one (zone, method, courier) combination. Loaded from the database - never hardcoded. */
public record RateCard(
        String id,
        List<WeightSlab> slabs,
        BigDecimal minShippingCharge,
        BigDecimal codFixedCharge,
        BigDecimal codPercent,
        BigDecimal fuelSurchargePercent,
        BigDecimal remoteAreaSurcharge,
        BigDecimal handlingFee,
        BigDecimal gstPercent,
        GstMode gstMode,
        int volumetricDivisor,
        BigDecimal roundingStepKg,
        BigDecimal minChargeableKg) {

    public RateCard {
        if (slabs == null || slabs.isEmpty()) throw new ShippingValidationException("Rate card " + id + " has no weight slabs configured");
        if (volumetricDivisor <= 0) throw new ShippingValidationException("Volumetric divisor must be positive");
        if (roundingStepKg == null || roundingStepKg.signum() <= 0) throw new ShippingValidationException("Rounding step must be positive");
        slabs = List.copyOf(slabs);
    }
}
