package com.example.demo.shipping.engine;

import java.math.BigDecimal;

/** One line of the stored calculation breakdown. Discounts are negative amounts. */
public record ChargeLine(String code, String label, BigDecimal amount) {}
