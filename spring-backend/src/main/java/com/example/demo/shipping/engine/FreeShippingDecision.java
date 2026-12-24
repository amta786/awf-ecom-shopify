package com.example.demo.shipping.engine;

public record FreeShippingDecision(boolean eligible, String ruleId, String ruleName, boolean waiveCodCharge) {
    public static final FreeShippingDecision NONE = new FreeShippingDecision(false, null, null, false);
}
