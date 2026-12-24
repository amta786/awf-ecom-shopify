package com.example.demo.shipping.engine;

import java.math.BigDecimal;

public record ChargeableWeight(BigDecimal actualKg, BigDecimal volumetricKg, BigDecimal chargeableKg, int volumetricDivisor) {}
