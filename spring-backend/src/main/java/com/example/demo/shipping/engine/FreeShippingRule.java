package com.example.demo.shipping.engine;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Set;

public record FreeShippingRule(
        String id, String name, Type type,
        BigDecimal thresholdAmount, boolean thresholdAfterDiscount,
        boolean prepaidOnly, boolean waiveCodCharge,
        Set<String> productIds, Set<String> categories, Set<String> pincodes, Set<String> zoneCodes,
        String promoCode, String membershipTier,
        int priority, Instant validFrom, Instant validTo, boolean active) {

    public enum Type { CART_VALUE, PRODUCT, CATEGORY, PINCODE, ZONE, PROMOTION, MEMBERSHIP }
}
