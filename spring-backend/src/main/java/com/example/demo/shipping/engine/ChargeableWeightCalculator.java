package com.example.demo.shipping.engine;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Volumetric weight (kg) = (L x W x H in cm) / divisor, per unit, summed over quantity.
 * Chargeable = max(actual, volumetric), then raised to the minimum and rounded UP to the courier's step.
 */
public final class ChargeableWeightCalculator {
    private ChargeableWeightCalculator() {}

    public static ChargeableWeight calculate(List<Parcel> parcels, int divisor, BigDecimal roundingStepKg, BigDecimal minChargeableKg) {
        if (parcels == null || parcels.isEmpty()) throw new ShippingValidationException("At least one item is required to calculate shipping");
        if (divisor <= 0) throw new ShippingValidationException("Volumetric divisor must be positive");
        BigDecimal actual = BigDecimal.ZERO;
        BigDecimal volumetric = BigDecimal.ZERO;
        BigDecimal div = BigDecimal.valueOf(divisor);
        for (Parcel p : parcels) {
            BigDecimal qty = BigDecimal.valueOf(p.quantity());
            actual = actual.add(p.weightKg().multiply(qty));
            BigDecimal unitVol = p.lengthCm().multiply(p.widthCm()).multiply(p.heightCm()).divide(div, 6, RoundingMode.HALF_UP);
            volumetric = volumetric.add(unitVol.multiply(qty));
        }
        BigDecimal chargeable = actual.max(volumetric);
        if (minChargeableKg != null) chargeable = chargeable.max(minChargeableKg);
        // round UP to the next courier step (e.g. 2.1kg with 0.5kg step -> 2.5kg)
        chargeable = chargeable.divide(roundingStepKg, 0, RoundingMode.CEILING).multiply(roundingStepKg);
        return new ChargeableWeight(scale3(actual), scale3(volumetric), scale3(chargeable), divisor);
    }

    private static BigDecimal scale3(BigDecimal v) { return v.setScale(3, RoundingMode.HALF_UP); }
}
