package com.example.demo.shipping.service;

import com.example.demo.shipping.dto.PincodeImportResult;
import com.example.demo.shipping.dto.PincodeImportResult.RowError;
import com.example.demo.shipping.engine.PincodeFormat;
import com.example.demo.shipping.model.ShippingPincodeEntity;
import com.example.demo.shipping.model.ShippingZoneEntity;
import com.example.demo.shipping.repository.ShippingPincodeRepository;
import com.example.demo.shipping.repository.ShippingZoneRepository;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.PushbackReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Bulk PIN master import (CSV). Columns: pincode,state [required]; city,district,region,zone_code,is_metro,
 * is_remote,active [optional]. All rows are validated first; with strict=true (default) any invalid row aborts the
 * whole import so nothing is half-applied. Writes happen in one transaction and are audited.
 */
@Service
public class PincodeImportService {

    private static final int MAX_ROWS = 300_000;
    private static final int BATCH = 1000;

    private final ShippingPincodeRepository pincodes;
    private final ShippingZoneRepository zones;
    private final ShippingAuditService audit;
    private final CacheManager cacheManager;

    public PincodeImportService(ShippingPincodeRepository pincodes, ShippingZoneRepository zones,
                                ShippingAuditService audit, CacheManager cacheManager) {
        this.pincodes = pincodes;
        this.zones = zones;
        this.audit = audit;
        this.cacheManager = cacheManager;
    }

    @Transactional
    public PincodeImportResult importCsv(InputStream in, boolean dryRun, boolean strict, String actor) throws IOException {
        Map<String, UUIDRef> zoneIds = new HashMap<>();
        for (ShippingZoneEntity z : zones.findByDeletedAtIsNullOrderByCodeAsc()) zoneIds.put(z.getCode().toUpperCase(), new UUIDRef(z.getId()));

        List<RowError> errors = new ArrayList<>();
        Map<String, Map<String, String>> valid = new LinkedHashMap<>();
        int total = 0;

        try (Reader reader = stripBom(in);
             CSVParser parser = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true)
                     .setIgnoreHeaderCase(true).setTrim(true).setIgnoreEmptyLines(true).build().parse(reader)) {
            Set<String> headers = new java.util.HashSet<>();
            parser.getHeaderNames().forEach(h -> headers.add(h.toLowerCase()));
            if (!headers.contains("pincode") || !headers.contains("state")) {
                throw new com.example.demo.shipping.engine.ShippingValidationException("CSV must contain 'pincode' and 'state' columns");
            }
            for (CSVRecord rec : parser) {
                total++;
                int row = (int) rec.getRecordNumber() + 1; // +1 for header line
                if (total > MAX_ROWS) throw new com.example.demo.shipping.engine.ShippingValidationException("Too many rows (max " + MAX_ROWS + ")");
                String pin = get(rec, "pincode");
                if (!PincodeFormat.isValid(pin)) { errors.add(new RowError(row, pin, "Invalid PIN code (must be 6 digits, not starting with 0)")); continue; }
                if (get(rec, "state") == null || get(rec, "state").isBlank()) { errors.add(new RowError(row, pin, "State is required")); continue; }
                String zone = get(rec, "zone_code");
                if (zone != null && !zone.isBlank() && !zoneIds.containsKey(zone.toUpperCase())) {
                    errors.add(new RowError(row, pin, "Unknown zone_code '" + zone + "'")); continue;
                }
                if (valid.containsKey(pin)) { errors.add(new RowError(row, pin, "Duplicate PIN code in file")); continue; }
                Map<String, String> m = new LinkedHashMap<>();
                for (String h : List.of("city", "district", "state", "region", "zone_code", "is_metro", "is_remote", "active")) m.put(h, get(rec, h));
                valid.put(pin, m);
            }
        }

        boolean abort = strict && !errors.isEmpty();
        int inserted = 0, updated = 0;
        boolean applied = false;
        if (!abort) {
            List<String> keys = new ArrayList<>(valid.keySet());
            for (int i = 0; i < keys.size(); i += BATCH) {
                List<String> chunk = keys.subList(i, Math.min(i + BATCH, keys.size()));
                Map<String, ShippingPincodeEntity> existing = new HashMap<>();
                for (ShippingPincodeEntity e : pincodes.findByPincodeIn(chunk)) existing.put(e.getPincode(), e);
                List<ShippingPincodeEntity> toSave = new ArrayList<>();
                for (String pin : chunk) {
                    Map<String, String> m = valid.get(pin);
                    ShippingPincodeEntity e = existing.get(pin);
                    if (e == null) { e = new ShippingPincodeEntity(); e.setPincode(pin); inserted++; } else { updated++; }
                    e.setState(m.get("state")); e.setCity(blankToNull(m.get("city")));
                    e.setDistrict(blankToNull(m.get("district"))); e.setRegion(blankToNull(m.get("region")));
                    String z = m.get("zone_code");
                    e.setZoneId(z == null || z.isBlank() ? null : zoneIds.get(z.toUpperCase()).id());
                    e.setMetro(bool(m.get("is_metro"), false)); e.setRemote(bool(m.get("is_remote"), false));
                    e.setActive(bool(m.get("active"), true)); e.setDeletedAt(null);
                    toSave.add(e);
                }
                if (!dryRun) pincodes.saveAll(toSave);
            }
            applied = !dryRun;
            if (applied) {
                Map<String, Object> summary = new LinkedHashMap<>();
                summary.put("inserted", inserted); summary.put("updated", updated); summary.put("errors", errors.size());
                audit.record("PINCODE_IMPORT", null, "IMPORT", null, summary, actor);
                Cache cache = cacheManager.getCache(PincodeServiceabilityService.CACHE);
                if (cache != null) cache.clear();
            }
        } else {
            inserted = 0; updated = 0;
        }
        int skipped = errors.size();
        return new PincodeImportResult(total, inserted, updated, abort ? total : skipped, dryRun, applied,
                errors.size() > 200 ? errors.subList(0, 200) : errors);
    }

    private record UUIDRef(java.util.UUID id) {}

    private static String get(CSVRecord r, String col) {
        return r.isMapped(col) && r.isSet(col) ? r.get(col) : null;
    }
    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }
    private static boolean bool(String s, boolean dflt) {
        if (s == null || s.isBlank()) return dflt;
        String v = s.trim().toLowerCase();
        return v.equals("1") || v.equals("true") || v.equals("yes") || v.equals("y");
    }
    private static Reader stripBom(InputStream in) throws IOException {
        PushbackReader r = new PushbackReader(new InputStreamReader(in, StandardCharsets.UTF_8), 1);
        int c = r.read();
        if (c != -1 && c != 0xFEFF) r.unread(c);
        return r;
    }
}
