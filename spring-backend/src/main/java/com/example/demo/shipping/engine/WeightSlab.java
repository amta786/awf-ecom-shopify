package com.example.demo.shipping.engine;

import java.math.BigDecimal;

/**
 * Covers (fromKg, toKg]. toKg == null means open-ended; if additionalStepKg is set the charge grows by
 * additionalStepCharge for every started step beyond fromKg.
 */
public record WeightSlab(BigDecimal fromKg, BigDecimal toKg, BigDecimal charge,
                         BigDecimal additionalStepKg, BigDecimal additionalStepCharge) {
    public boolean contains(BigDecimal w) {
        return w.compareTo(fromKg) > 0 && (toKg == null || w.compareTo(toKg) <= 0);
    }
}
