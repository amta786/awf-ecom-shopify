package com.example.demo.shipping.engine;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Everything the evaluator needs. `items` carries product id + category for each cart line. */
public record FreeShippingContext(
        BigDecimal cartSubtotal, BigDecimal discountAmount,
        List<Item> items, String deliveryPincode, String zoneCode,
        PaymentMethod paymentMethod, String promoCode, String membershipTier, Instant now) {

    public record Item(String productId, String category) {}
}
