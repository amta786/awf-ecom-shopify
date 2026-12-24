package com.example.demo.shipping.engine;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * Pure unit tests (no Spring, no DB). All rates below are ILLUSTRATIVE TEST FIXTURES, not live courier prices.
 */
class ShippingEngineTest {

    private static BigDecimal d(String v) { return new BigDecimal(v); }

    /** (0,0.5] = 50 ; (0.5, open) = 50 + 30 per started 0.5kg above 0.5kg. Fuel 10%, COD max(40, 2%), GST 18% exclusive. */
    private static RateCard card(GstMode gst, BigDecimal minCharge, BigDecimal remote, BigDecimal handling) {
        return new RateCard("test-card",
                List.of(new WeightSlab(d("0"), d("0.5"), d("50"), null, null),
                        new WeightSlab(d("0.5"), null, d("50"), d("0.5"), d("30"))),
                minCharge, d("40"), d("2"), d("10"), remote, handling, d("18"), gst, 5000, d("0.5"), d("0.5"));
    }
    private static RateCard card() { return card(GstMode.EXCLUSIVE, d("0"), d("0"), d("0")); }

    /** 500001 -> 110001 style example: actual 2 kg, volumetric 3 kg (25x20x30 cm / 5000). */
    private static final List<Parcel> EXAMPLE = List.of(new Parcel("SKU1", d("2"), d("25"), d("20"), d("30"), 1));

    @Test void volumetricWeightWinsWhenHigherThanActual() {
        ChargeableWeight w = ChargeableWeightCalculator.calculate(EXAMPLE, 5000, d("0.5"), d("0.5"));
        assertEquals(d("2.000"), w.actualKg());
        assertEquals(d("3.000"), w.volumetricKg());
        assertEquals(d("3.000"), w.chargeableKg());
    }

    @Test void divisorIsConfigurable() {
        ChargeableWeight w = ChargeableWeightCalculator.calculate(EXAMPLE, 4000, d("0.5"), d("0.5"));
        assertEquals(d("3.750"), w.volumetricKg());   // 15000/4000
        assertEquals(d("4.000"), w.chargeableKg());   // rounded up to 0.5 step
    }

    @Test void chargeableWeightRoundsUpToCourierStepAndMinimum() {
        List<Parcel> p = List.of(new Parcel("A", d("2.1"), d("5"), d("5"), d("5"), 1));
        assertEquals(d("2.500"), ChargeableWeightCalculator.calculate(p, 5000, d("0.5"), d("0.5")).chargeableKg());
        List<Parcel> tiny = List.of(new Parcel("B", d("0.05"), d("2"), d("2"), d("2"), 1));
        assertEquals(d("0.500"), ChargeableWeightCalculator.calculate(tiny, 5000, d("0.5"), d("0.5")).chargeableKg());
    }

    @Test void quantityMultipliesBothWeights() {
        List<Parcel> p = List.of(new Parcel("A", d("1"), d("10"), d("10"), d("10"), 3)); // vol 0.2 each => 0.6
        ChargeableWeight w = ChargeableWeightCalculator.calculate(p, 5000, d("0.5"), d("0"));
        assertEquals(d("3.000"), w.actualKg());
        assertEquals(d("0.600"), w.volumetricKg());
    }

    @Test void prepaidQuoteMatchesFormula() {
        ShippingQuote q = ShippingChargeCalculator.calculate(card(), EXAMPLE, PaymentMethod.PREPAID, d("1500"), false,
                FreeShippingDecision.NONE, "CONFIGURED", false);
        // base 50 + 5 steps*30 = 200 ; fuel 10% = 20 ; subtotal 220 ; GST 18% = 39.60
        assertEquals(d("220.00"), q.subtotalBeforeDiscount());
        assertEquals(d("39.60"), q.gstAmount());
        assertEquals(d("259.60"), q.total());
        assertFalse(q.estimated());
    }

    @Test void codAddsGreaterOfFixedOrPercent() {
        ShippingQuote lowValue = ShippingChargeCalculator.calculate(card(), EXAMPLE, PaymentMethod.COD, d("1500"), false,
                FreeShippingDecision.NONE, "CONFIGURED", false);
        // 2% of 1500 = 30 < fixed 40 => 40 ; subtotal 260 ; GST 46.80 ; total 306.80
        assertEquals(d("306.80"), lowValue.total());
        ShippingQuote highValue = ShippingChargeCalculator.calculate(card(), EXAMPLE, PaymentMethod.COD, d("5000"), false,
                FreeShippingDecision.NONE, "CONFIGURED", false);
        // 2% of 5000 = 100 => subtotal 320 ; GST 57.60 ; total 377.60
        assertEquals(d("377.60"), highValue.total());
    }

    @Test void remoteSurchargeAndHandlingFeeApplied() {
        RateCard c = card(GstMode.NONE, d("0"), d("75"), d("15"));
        ShippingQuote q = ShippingChargeCalculator.calculate(c, EXAMPLE, PaymentMethod.PREPAID, d("1000"), true,
                FreeShippingDecision.NONE, "CONFIGURED", false);
        assertEquals(d("310.00"), q.total()); // 200 + 20 + 75 + 15
        ShippingQuote notRemote = ShippingChargeCalculator.calculate(c, EXAMPLE, PaymentMethod.PREPAID, d("1000"), false,
                FreeShippingDecision.NONE, "CONFIGURED", false);
        assertEquals(d("235.00"), notRemote.total());
    }

    @Test void minimumShippingChargeFloorsTheTotal() {
        List<Parcel> tiny = List.of(new Parcel("B", d("0.1"), d("2"), d("2"), d("2"), 1));
        RateCard c = card(GstMode.NONE, d("80"), d("0"), d("0"));
        ShippingQuote q = ShippingChargeCalculator.calculate(c, tiny, PaymentMethod.PREPAID, d("100"), false,
                FreeShippingDecision.NONE, "CONFIGURED", false);
        assertEquals(d("80.00"), q.total()); // 50 + 5 fuel = 55 -> raised to 80
    }

    @Test void inclusiveGstDoesNotChangeTotal() {
        RateCard c = new RateCard("incl", List.of(new WeightSlab(d("0"), null, d("118"), null, null)),
                d("0"), d("0"), d("0"), d("0"), d("0"), d("0"), d("18"), GstMode.INCLUSIVE, 5000, d("0.5"), d("0.5"));
        ShippingQuote q = ShippingChargeCalculator.calculate(c, EXAMPLE.subList(0, 1), PaymentMethod.PREPAID, d("100"), false,
                FreeShippingDecision.NONE, "CONFIGURED", false);
        assertEquals(d("118.00"), q.total());
        assertEquals(d("18.00"), q.gstAmount());
    }

    @Test void freeShippingWaivesFreightButKeepsCodCharge() {
        FreeShippingDecision free = new FreeShippingDecision(true, "r1", "Free above 999", false);
        ShippingQuote prepaid = ShippingChargeCalculator.calculate(card(), EXAMPLE, PaymentMethod.PREPAID, d("1500"), false, free, "CONFIGURED", false);
        assertEquals(d("0.00"), prepaid.total());
        ShippingQuote cod = ShippingChargeCalculator.calculate(card(), EXAMPLE, PaymentMethod.COD, d("1500"), false, free, "CONFIGURED", false);
        assertEquals(d("47.20"), cod.total()); // COD 40 + 18% GST
        ShippingQuote codWaived = ShippingChargeCalculator.calculate(card(), EXAMPLE, PaymentMethod.COD, d("1500"), false,
                new FreeShippingDecision(true, "r2", "All free", true), "CONFIGURED", false);
        assertEquals(d("0.00"), codWaived.total());
    }

    @Test void fallbackQuotesAreFlaggedEstimated() {
        ShippingQuote q = ShippingChargeCalculator.calculate(card(), EXAMPLE, PaymentMethod.PREPAID, d("100"), false,
                FreeShippingDecision.NONE, "FALLBACK", true);
        assertTrue(q.estimated());
        assertEquals("FALLBACK", q.priceSource());
    }

    @Test void missingSlabIsAnErrorNotAGuess() {
        RateCard c = new RateCard("gap", List.of(new WeightSlab(d("0"), d("1"), d("50"), null, null)),
                d("0"), d("0"), d("0"), d("0"), d("0"), d("0"), d("0"), GstMode.NONE, 5000, d("0.5"), d("0.5"));
        assertThrows(ShippingValidationException.class, () ->
                ShippingChargeCalculator.calculate(c, EXAMPLE, PaymentMethod.PREPAID, d("100"), false, FreeShippingDecision.NONE, "CONFIGURED", false));
    }

    @Test void invalidInputsAreRejected() {
        assertThrows(ShippingValidationException.class, () -> new Parcel("x", d("0"), d("1"), d("1"), d("1"), 1));
        assertThrows(ShippingValidationException.class, () -> new Parcel("x", d("1"), d("0"), d("1"), d("1"), 1));
        assertThrows(ShippingValidationException.class, () -> new Parcel("x", d("1"), d("1"), d("1"), d("1"), 0));
        assertThrows(ShippingValidationException.class, () -> ChargeableWeightCalculator.calculate(List.of(), 5000, d("0.5"), d("0.5")));
    }

    @Test void pincodeFormat() {
        assertTrue(PincodeFormat.isValid("500001"));
        assertTrue(PincodeFormat.isValid("110001"));
        assertFalse(PincodeFormat.isValid("050001"));   // cannot start with 0
        assertFalse(PincodeFormat.isValid("50001"));
        assertFalse(PincodeFormat.isValid("5000011"));
        assertFalse(PincodeFormat.isValid("50000A"));
        assertFalse(PincodeFormat.isValid(null));
        assertThrows(ShippingValidationException.class, () -> PincodeFormat.require("abc", "deliveryPincode"));
    }

    // ---- free shipping rules ----
    private static FreeShippingRule cartRule(String id, int prio, String threshold, boolean afterDiscount, boolean prepaidOnly) {
        return new FreeShippingRule(id, "Free above " + threshold, FreeShippingRule.Type.CART_VALUE, d(threshold), afterDiscount,
                prepaidOnly, false, Set.of(), Set.of(), Set.of(), Set.of(), null, null, prio, null, null, true);
    }
    private static FreeShippingContext ctx(String subtotal, String discount, PaymentMethod pm) {
        return new FreeShippingContext(d(subtotal), d(discount), List.of(new FreeShippingContext.Item("p1", "Books")),
                "110001", "NATIONAL", pm, null, null, Instant.parse("2026-12-19T00:00:00Z"));
    }

    @Test void cartValueThresholdExample() {
        // Cart Rs 1,500, threshold Rs 999 => free
        assertTrue(FreeShippingEvaluator.evaluate(List.of(cartRule("a", 1, "999", true, false)), ctx("1500", "0", PaymentMethod.PREPAID)).eligible());
    }

    @Test void thresholdIsEvaluatedAfterDiscountByDefault() {
        List<FreeShippingRule> after = List.of(cartRule("a", 1, "999", true, false));
        List<FreeShippingRule> before = List.of(cartRule("b", 1, "999", false, false));
        assertFalse(FreeShippingEvaluator.evaluate(after, ctx("1100", "200", PaymentMethod.PREPAID)).eligible());   // 900 < 999
        assertTrue(FreeShippingEvaluator.evaluate(before, ctx("1100", "200", PaymentMethod.PREPAID)).eligible());
    }

    @Test void prepaidOnlyRuleDoesNotApplyToCod() {
        List<FreeShippingRule> rules = List.of(cartRule("a", 1, "999", true, true));
        assertTrue(FreeShippingEvaluator.evaluate(rules, ctx("1500", "0", PaymentMethod.PREPAID)).eligible());
        assertFalse(FreeShippingEvaluator.evaluate(rules, ctx("1500", "0", PaymentMethod.COD)).eligible());
    }

    @Test void lowestPriorityNumberWinsAndInactiveOrExpiredIgnored() {
        FreeShippingRule expired = new FreeShippingRule("x", "Expired", FreeShippingRule.Type.CART_VALUE, d("0"), true, false, false,
                Set.of(), Set.of(), Set.of(), Set.of(), null, null, 0, null, Instant.parse("2026-01-01T00:00:00Z"), true);
        FreeShippingRule inactive = new FreeShippingRule("y", "Off", FreeShippingRule.Type.CART_VALUE, d("0"), true, false, false,
                Set.of(), Set.of(), Set.of(), Set.of(), null, null, 0, null, null, false);
        FreeShippingDecision d = FreeShippingEvaluator.evaluate(
                List.of(expired, inactive, cartRule("low", 50, "100", true, false), cartRule("high", 5, "100", true, false)),
                ctx("500", "0", PaymentMethod.PREPAID));
        assertEquals("high", d.ruleId());
    }

    @Test void productRuleRequiresEveryItemToQualify() {
        FreeShippingRule r = new FreeShippingRule("p", "Free books", FreeShippingRule.Type.CATEGORY, null, true, false, false,
                Set.of(), Set.of("Books"), Set.of(), Set.of(), null, null, 1, null, null, true);
        FreeShippingContext allBooks = new FreeShippingContext(d("500"), d("0"), List.of(new FreeShippingContext.Item("1", "Books")),
                "110001", "NATIONAL", PaymentMethod.PREPAID, null, null, Instant.now());
        FreeShippingContext mixed = new FreeShippingContext(d("500"), d("0"),
                List.of(new FreeShippingContext.Item("1", "Books"), new FreeShippingContext.Item("2", "Toys")),
                "110001", "NATIONAL", PaymentMethod.PREPAID, null, null, Instant.now());
        assertTrue(FreeShippingEvaluator.evaluate(List.of(r), allBooks).eligible());
        assertFalse(FreeShippingEvaluator.evaluate(List.of(r), mixed).eligible());
    }

    @Test void promoAndMembershipAndPincodeAndZoneRules() {
        FreeShippingRule promo = new FreeShippingRule("pr", "Promo", FreeShippingRule.Type.PROMOTION, null, true, false, false,
                Set.of(), Set.of(), Set.of(), Set.of(), "FREESHIP", null, 1, null, null, true);
        FreeShippingRule member = new FreeShippingRule("m", "Gold", FreeShippingRule.Type.MEMBERSHIP, null, true, false, false,
                Set.of(), Set.of(), Set.of(), Set.of(), null, "GOLD", 1, null, null, true);
        FreeShippingRule pin = new FreeShippingRule("pin", "Pin", FreeShippingRule.Type.PINCODE, null, true, false, false,
                Set.of(), Set.of(), Set.of("110001"), Set.of(), null, null, 1, null, null, true);
        FreeShippingRule zone = new FreeShippingRule("z", "Zone", FreeShippingRule.Type.ZONE, null, true, false, false,
                Set.of(), Set.of(), Set.of(), Set.of("LOCAL"), null, null, 1, null, null, true);
        FreeShippingContext base = ctx("100", "0", PaymentMethod.PREPAID);
        assertFalse(FreeShippingEvaluator.evaluate(List.of(promo, member, zone), base).eligible());
        assertTrue(FreeShippingEvaluator.evaluate(List.of(pin), base).eligible());
        assertTrue(FreeShippingEvaluator.evaluate(List.of(promo),
                new FreeShippingContext(d("100"), d("0"), base.items(), "110001", "NATIONAL", PaymentMethod.PREPAID, "freeship", null, base.now())).eligible());
        assertTrue(FreeShippingEvaluator.evaluate(List.of(member),
                new FreeShippingContext(d("100"), d("0"), base.items(), "110001", "NATIONAL", PaymentMethod.PREPAID, null, "gold", base.now())).eligible());
    }

    // ---- zones ----
    @Test void zoneResolution() {
        ZoneResolver.Location hyd = new ZoneResolver.Location("500001", "Hyderabad", "Hyderabad", "Telangana", true, null);
        ZoneResolver.Location hyd2 = new ZoneResolver.Location("500081", "Hyderabad", "Rangareddy", "Telangana", true, null);
        ZoneResolver.Location wgl = new ZoneResolver.Location("506001", "Warangal", "Warangal", "Telangana", false, null);
        ZoneResolver.Location del = new ZoneResolver.Location("110001", "New Delhi", "Central Delhi", "Delhi", true, null);
        ZoneResolver.Location jaipur = new ZoneResolver.Location("302001", "Jaipur", "Jaipur", "Rajasthan", false, null);
        ZoneResolver.Location guwahati = new ZoneResolver.Location("781001", "Guwahati", "Kamrup", "Assam", false, "NORTHEAST");
        assertEquals("LOCAL", ZoneResolver.resolve(hyd, hyd2));
        assertEquals("REGIONAL", ZoneResolver.resolve(hyd, wgl));
        assertEquals("METRO", ZoneResolver.resolve(hyd, del));
        assertEquals("NATIONAL", ZoneResolver.resolve(hyd, jaipur));
        assertEquals("NORTHEAST", ZoneResolver.resolve(hyd, guwahati));
    }
}
