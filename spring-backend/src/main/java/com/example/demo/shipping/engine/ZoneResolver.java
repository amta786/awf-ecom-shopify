package com.example.demo.shipping.engine;

/**
 * Derives the rate zone code between a pickup and a delivery location. Special zones (e.g. NORTHEAST) win,
 * then LOCAL (same city/district), REGIONAL (same state), METRO (both metro), else NATIONAL.
 * Zone codes correspond to rows in shipping_zones.
 */
public final class ZoneResolver {
    private ZoneResolver() {}

    public record Location(String pincode, String city, String district, String state, boolean metro, String specialZoneCode) {}

    public static String resolve(Location pickup, Location delivery) {
        if (delivery.specialZoneCode() != null) return delivery.specialZoneCode();
        if (pickup.specialZoneCode() != null) return pickup.specialZoneCode();
        if (sameText(pickup.city(), delivery.city()) || sameText(pickup.district(), delivery.district())) {
            if (sameText(pickup.state(), delivery.state())) return "LOCAL";
        }
        if (sameText(pickup.state(), delivery.state())) return "REGIONAL";
        if (pickup.metro() && delivery.metro()) return "METRO";
        return "NATIONAL";
    }

    private static boolean sameText(String a, String b) { return a != null && b != null && a.trim().equalsIgnoreCase(b.trim()); }
}
