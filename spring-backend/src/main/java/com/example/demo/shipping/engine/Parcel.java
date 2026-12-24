package com.example.demo.shipping.engine;

import java.math.BigDecimal;

/** One product line: per-unit weight (kg), per-unit dimensions (cm) and quantity. */
public record Parcel(String sku, BigDecimal weightKg, BigDecimal lengthCm, BigDecimal widthCm, BigDecimal heightCm, int quantity) {
    public Parcel {
        if (weightKg == null || weightKg.signum() <= 0) throw new ShippingValidationException("Weight must be greater than 0 for SKU " + sku);
        if (weightKg.compareTo(new BigDecimal("1000")) > 0) throw new ShippingValidationException("Weight is unrealistically large for SKU " + sku);
        for (BigDecimal d : new BigDecimal[]{lengthCm, widthCm, heightCm}) {
            if (d == null || d.signum() <= 0) throw new ShippingValidationException("Length, width and height (cm) must be greater than 0 for SKU " + sku);
            if (d.compareTo(new BigDecimal("1000")) > 0) throw new ShippingValidationException("Dimension is unrealistically large for SKU " + sku);
        }
        if (quantity < 1 || quantity > 10_000) throw new ShippingValidationException("Quantity must be between 1 and 10000 for SKU " + sku);
    }
}
