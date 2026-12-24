package com.example.demo.shipping.engine;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

/**
 * Picks the highest-priority (lowest number) matching rule. Cart-value thresholds are compared against the
 * subtotal AFTER discounts unless a rule is configured for BEFORE_DISCOUNT.
 * Product/category rules require ALL cart items to qualify (a mixed cart is not shipped free).
 */
public final class FreeShippingEvaluator {
    private FreeShippingEvaluator() {}

    public static FreeShippingDecision evaluate(List<FreeShippingRule> rules, FreeShippingContext ctx) {
        return rules.stream()
                .filter(FreeShippingRule::active)
                .filter(r -> r.validFrom() == null || !ctx.now().isBefore(r.validFrom()))
                .filter(r -> r.validTo() == null || ctx.now().isBefore(r.validTo()))
                .filter(r -> !r.prepaidOnly() || ctx.paymentMethod() == PaymentMethod.PREPAID)
                .filter(r -> matches(r, ctx))
                .min(Comparator.comparingInt(FreeShippingRule::priority))
                .map(r -> new FreeShippingDecision(true, r.id(), r.name(), r.waiveCodCharge()))
                .orElse(FreeShippingDecision.NONE);
    }

    private static boolean matches(FreeShippingRule r, FreeShippingContext c) {
        return switch (r.type()) {
            case CART_VALUE -> {
                if (r.thresholdAmount() == null) yield false;
                BigDecimal basis = r.thresholdAfterDiscount() ? c.cartSubtotal().subtract(c.discountAmount()) : c.cartSubtotal();
                yield basis.compareTo(r.thresholdAmount()) >= 0;
            }
            case PRODUCT -> !c.items().isEmpty() && c.items().stream().allMatch(i -> in(r.productIds(), i.productId()));
            case CATEGORY -> !c.items().isEmpty() && c.items().stream().allMatch(i -> in(r.categories(), i.category()));
            case PINCODE -> in(r.pincodes(), c.deliveryPincode());
            case ZONE -> in(r.zoneCodes(), c.zoneCode());
            case PROMOTION -> r.promoCode() != null && r.promoCode().equalsIgnoreCase(c.promoCode());
            case MEMBERSHIP -> r.membershipTier() != null && r.membershipTier().equalsIgnoreCase(c.membershipTier());
        };
    }

    private static boolean in(Set<String> set, String v) { return v != null && set != null && set.contains(v); }
}
