package com.example.demo.shipping.engine;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

/**
 * Pure, deterministic shipping charge calculation:
 *
 *   Final = Base + Additional weight + Fuel surcharge + COD + Remote surcharge + Handling
 *           (floored at the minimum shipping charge) - Shipping discount, then GST per configured mode.
 *
 * Every number comes from the RateCard / FreeShippingDecision passed in. Nothing is hardcoded here.
 */
public final class ShippingChargeCalculator {
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private ShippingChargeCalculator() {}

    public static ShippingQuote calculate(RateCard rate, List<Parcel> parcels, PaymentMethod payment,
                                          BigDecimal orderValue, boolean remoteArea, FreeShippingDecision free,
                                          String priceSource, boolean estimated) {
        if (orderValue == null || orderValue.signum() < 0) throw new ShippingValidationException("Order value must not be negative");
        ChargeableWeight w = ChargeableWeightCalculator.calculate(parcels, rate.volumetricDivisor(), rate.roundingStepKg(), rate.minChargeableKg());

        WeightSlab slab = rate.slabs().stream().filter(s -> s.contains(w.chargeableKg())).findFirst()
                .orElseThrow(() -> new ShippingValidationException("No weight slab configured for " + w.chargeableKg() + " kg"));

        List<ChargeLine> lines = new ArrayList<>();
        BigDecimal base = money(slab.charge());
        lines.add(new ChargeLine("BASE", "Base shipping rate", base));

        BigDecimal additional = BigDecimal.ZERO;
        if (slab.additionalStepKg() != null && slab.additionalStepKg().signum() > 0) {
            BigDecimal extra = w.chargeableKg().subtract(slab.fromKg());
            BigDecimal steps = extra.divide(slab.additionalStepKg(), 0, RoundingMode.CEILING);
            additional = money(steps.multiply(slab.additionalStepCharge()));
            if (additional.signum() > 0) lines.add(new ChargeLine("ADDITIONAL_WEIGHT", "Additional weight charges", additional));
        }
        BigDecimal freight = base.add(additional);

        BigDecimal fuel = money(freight.multiply(rate.fuelSurchargePercent()).divide(HUNDRED, 6, RoundingMode.HALF_UP));
        if (fuel.signum() > 0) lines.add(new ChargeLine("FUEL", "Fuel surcharge", fuel));

        BigDecimal cod = BigDecimal.ZERO;
        if (payment == PaymentMethod.COD) {
            BigDecimal pct = orderValue.multiply(rate.codPercent()).divide(HUNDRED, 6, RoundingMode.HALF_UP);
            cod = money(rate.codFixedCharge().max(pct));   // greater of fixed fee or % of order value
            if (cod.signum() > 0) lines.add(new ChargeLine("COD", "COD handling charge", cod));
        }

        BigDecimal remote = remoteArea ? money(rate.remoteAreaSurcharge()) : BigDecimal.ZERO;
        if (remote.signum() > 0) lines.add(new ChargeLine("REMOTE", "Remote area surcharge", remote));

        BigDecimal handling = money(rate.handlingFee());
        if (handling.signum() > 0) lines.add(new ChargeLine("HANDLING", "Additional handling fee", handling));

        BigDecimal subtotal = freight.add(fuel).add(cod).add(remote).add(handling);
        BigDecimal minCharge = money(rate.minShippingCharge());
        if (subtotal.compareTo(minCharge) < 0) {
            BigDecimal topUp = minCharge.subtract(subtotal);
            lines.add(new ChargeLine("MIN_CHARGE_ADJUSTMENT", "Minimum shipping charge adjustment", topUp));
            subtotal = minCharge;
        }

        // Free shipping waives everything except COD handling (unless the rule says otherwise).
        BigDecimal discount = BigDecimal.ZERO;
        String ruleName = null;
        if (free != null && free.eligible()) {
            BigDecimal waivable = free.waiveCodCharge() ? subtotal : subtotal.subtract(cod);
            discount = waivable.max(BigDecimal.ZERO);
            ruleName = free.ruleName();
            if (discount.signum() > 0) lines.add(new ChargeLine("FREE_SHIPPING", "Free shipping (" + ruleName + ")", discount.negate()));
        }

        BigDecimal taxable = subtotal.subtract(discount);
        BigDecimal gst = BigDecimal.ZERO;
        BigDecimal total = taxable;
        GstMode mode = rate.gstMode() == null ? GstMode.NONE : rate.gstMode();
        BigDecimal pct = rate.gstPercent() == null ? BigDecimal.ZERO : rate.gstPercent();
        if (mode == GstMode.EXCLUSIVE && pct.signum() > 0) {
            gst = money(taxable.multiply(pct).divide(HUNDRED, 6, RoundingMode.HALF_UP));
            total = taxable.add(gst);
            if (gst.signum() > 0) lines.add(new ChargeLine("GST", "GST @ " + pct.stripTrailingZeros().toPlainString() + "%", gst));
        } else if (mode == GstMode.INCLUSIVE && pct.signum() > 0) {
            BigDecimal net = taxable.divide(BigDecimal.ONE.add(pct.divide(HUNDRED, 8, RoundingMode.HALF_UP)), 6, RoundingMode.HALF_UP);
            gst = money(taxable.subtract(net));   // informational: already inside the total
        }
        return new ShippingQuote(w, List.copyOf(lines), subtotal, discount, taxable, gst, money(total), mode, ruleName, priceSource, estimated);
    }

    static BigDecimal money(BigDecimal v) { return v.setScale(2, RoundingMode.HALF_UP); }
}
