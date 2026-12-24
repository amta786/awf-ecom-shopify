package com.example.demo.shipping.engine;

/** Thrown for invalid shipping input (bad PIN, weight, dimensions, rate config). Maps to HTTP 400. */
public class ShippingValidationException extends RuntimeException {
    public ShippingValidationException(String message) { super(message); }
}
