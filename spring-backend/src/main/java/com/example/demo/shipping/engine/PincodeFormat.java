package com.example.demo.shipping.engine;

import java.util.regex.Pattern;

/** Indian PIN codes are exactly 6 digits and never start with 0. */
public final class PincodeFormat {
    private static final Pattern PIN = Pattern.compile("^[1-9][0-9]{5}$");
    private PincodeFormat() {}

    public static boolean isValid(String pin) { return pin != null && PIN.matcher(pin).matches(); }

    public static String require(String pin, String field) {
        String p = pin == null ? null : pin.trim();
        if (!isValid(p)) throw new ShippingValidationException(field + " must be a valid 6-digit Indian PIN code");
        return p;
    }
}
