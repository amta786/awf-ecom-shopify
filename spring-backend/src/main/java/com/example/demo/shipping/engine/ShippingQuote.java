package com.example.demo.shipping.engine;

import java.math.BigDecimal;
import java.util.List;

public record ShippingQuote(
        ChargeableWeight weight,
        List<ChargeLine> lines,
        BigDecimal subtotalBeforeDiscount,
        BigDecimal discount,
        BigDecimal taxableAmount,
        BigDecimal gstAmount,
        BigDecimal total,
        GstMode gstMode,
        String freeShippingRule,
        String priceSource,   // CONFIGURED | COURIER_API | FALLBACK
        boolean estimated) {}
