package com.example.demo.controller;

import com.example.demo.model.CourierPartnerEntity;
import com.example.demo.model.ShipmentEntity;
import com.example.demo.model.ShippingMethodEntity;
import com.example.demo.model.ShippingPincodeEntity;
import com.example.demo.model.ShippingRateEntity;
import com.example.demo.model.ShippingRateHistoryEntity;
import com.example.demo.model.ShippingRuleEntity;
import com.example.demo.model.ShippingWeightSlabEntity;
import com.example.demo.model.ShippingZoneEntity;
import com.example.demo.model.WarehouseEntity;
import com.example.demo.repository.CourierPartnerRepository;
import com.example.demo.repository.ShipmentRepository;
import com.example.demo.repository.ShippingMethodRepository;
import com.example.demo.repository.ShippingPincodeRepository;
import com.example.demo.repository.ShippingRateHistoryRepository;
import com.example.demo.repository.ShippingRateRepository;
import com.example.demo.repository.ShippingRuleRepository;
import com.example.demo.repository.ShippingWeightSlabRepository;
import com.example.demo.repository.ShippingZoneRepository;
import com.example.demo.repository.WarehouseRepository;
import com.example.demo.shipping.service.ShippingSecurityService;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/api/admin/shipping", "/api/v1/admin/shipping"})
@Tag(name = "Admin Shipping Management", description = "Rate cards, zones, bulk PIN code CSV import, weight slabs, free shipping rules, warehouses, courier credentials, analytics, and audit logs")
public class AdminShippingController {

    private final ShippingRateRepository rateRepository;
    private final ShippingZoneRepository zoneRepository;
    private final ShippingPincodeRepository pincodeRepository;
    private final ShippingWeightSlabRepository slabRepository;
    private final ShippingRuleRepository ruleRepository;
    private final ShippingMethodRepository methodRepository;
    private final WarehouseRepository warehouseRepository;
    private final CourierPartnerRepository courierPartnerRepository;
    private final ShipmentRepository shipmentRepository;
    private final ShippingRateHistoryRepository historyRepository;
    private final ShippingSecurityService shippingSecurityService;
    private final CacheManager cacheManager;
    private final ObjectMapper objectMapper;

    public AdminShippingController(
            ShippingRateRepository rateRepository,
            ShippingZoneRepository zoneRepository,
            ShippingPincodeRepository pincodeRepository,
            ShippingWeightSlabRepository slabRepository,
            ShippingRuleRepository ruleRepository,
            ShippingMethodRepository methodRepository,
            WarehouseRepository warehouseRepository,
            CourierPartnerRepository courierPartnerRepository,
            ShipmentRepository shipmentRepository,
            ShippingRateHistoryRepository historyRepository,
            ShippingSecurityService shippingSecurityService,
            CacheManager cacheManager,
            ObjectMapper objectMapper) {
        this.rateRepository = rateRepository;
        this.zoneRepository = zoneRepository;
        this.pincodeRepository = pincodeRepository;
        this.slabRepository = slabRepository;
        this.ruleRepository = ruleRepository;
        this.methodRepository = methodRepository;
        this.warehouseRepository = warehouseRepository;
        this.courierPartnerRepository = courierPartnerRepository;
        this.shipmentRepository = shipmentRepository;
        this.historyRepository = historyRepository;
        this.shippingSecurityService = shippingSecurityService;
        this.cacheManager = cacheManager;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/analytics")
    @Operation(summary = "Shipping analytics KPIs and courier-wise cost breakdown")
    public Map<String, Object> getAnalytics() {
        List<ShipmentEntity> all = shipmentRepository.findAllByDeletedAtIsNullOrderByCreatedAtDesc();
        long total = all.size();
        long pending = all.stream().filter(s -> isAny(s.getShipmentStatus(), "CREATED", "PICKUP_SCHEDULED", "PENDING")).count();
        long inTransit = all.stream().filter(s -> isAny(s.getShipmentStatus(), "IN_TRANSIT", "OUT_FOR_DELIVERY", "SHIPPED")).count();
        long delivered = all.stream().filter(s -> "DELIVERED".equalsIgnoreCase(s.getShipmentStatus())).count();
        long failed = all.stream().filter(s -> isAny(s.getShipmentStatus(), "DELIVERY_FAILED", "FAILED", "NDR")).count();
        long rto = all.stream().filter(s -> isAny(s.getShipmentStatus(), "RTO_INITIATED", "RTO_DELIVERED", "RETURNED")).count();

        Map<String, Map<String, Object>> byCourier = new LinkedHashMap<>();
        for (ShipmentEntity s : all) {
            String key = s.getCourierPartner() != null ? s.getCourierPartner() : "UNKNOWN";
            Map<String, Object> agg = byCourier.computeIfAbsent(key, k -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("courier", k);
                m.put("shipments", 0L);
                m.put("totalCost", 0.0);
                return m;
            });
            agg.put("shipments", ((Long) agg.get("shipments")) + 1L);
            agg.put("totalCost", Math.round((((Double) agg.get("totalCost")) + (s.getShippingCost() != null ? s.getShippingCost() : 0.0)) * 100.0) / 100.0);
        }

        return Map.of(
                "totalShipments", total,
                "pendingShipments", pending,
                "inTransitShipments", inTransit,
                "deliveredShipments", delivered,
                "failedDeliveries", failed,
                "rtoShipments", rto,
                "courierCosts", new ArrayList<>(byCourier.values())
        );
    }

    @GetMapping("/rates")
    public List<ShippingRateEntity> listRates() {
        return rateRepository.findByDeletedAtIsNullOrderByCreatedAtDesc();
    }

    @PostMapping("/rates")
    @Transactional
    public ResponseEntity<ShippingRateEntity> createRate(
            @RequestBody ShippingRateEntity payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        payload.setId(null);
        payload.setCreatedAt(OffsetDateTime.now());
        payload.setUpdatedAt(OffsetDateTime.now());
        if (payload.getEffectiveFrom() == null) payload.setEffectiveFrom(OffsetDateTime.now());
        ShippingRateEntity saved = rateRepository.save(payload);
        audit("RATE", saved.getId().toString(), "CREATE", actorId, null, saved, "Created shipping rate " + saved.getRateName());
        evictShippingCaches();
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/rates/{id}")
    @Transactional
    public ResponseEntity<ShippingRateEntity> updateRate(
            @PathVariable UUID id,
            @RequestBody ShippingRateEntity payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        return rateRepository.findById(id).map(existing -> {
            String prevJson = safeJson(existing);
            existing.setRateName(payload.getRateName() != null ? payload.getRateName() : existing.getRateName());
            if (payload.getBaseRate() != null) existing.setBaseRate(payload.getBaseRate());
            if (payload.getMinShippingCharge() != null) existing.setMinShippingCharge(payload.getMinShippingCharge());
            if (payload.getPerAdditionalKgRate() != null) existing.setPerAdditionalKgRate(payload.getPerAdditionalKgRate());
            if (payload.getCodHandlingCharge() != null) existing.setCodHandlingCharge(payload.getCodHandlingCharge());
            if (payload.getFuelSurchargePercent() != null) existing.setFuelSurchargePercent(payload.getFuelSurchargePercent());
            if (payload.getRemoteAreaSurcharge() != null) existing.setRemoteAreaSurcharge(payload.getRemoteAreaSurcharge());
            if (payload.getHandlingFee() != null) existing.setHandlingFee(payload.getHandlingFee());
            if (payload.getFreeShippingThreshold() != null) existing.setFreeShippingThreshold(payload.getFreeShippingThreshold());
            if (payload.getGstPercent() != null) existing.setGstPercent(payload.getGstPercent());
            if (payload.getGstInclusive() != null) existing.setGstInclusive(payload.getGstInclusive());
            if (payload.getVolumetricDivisor() != null) existing.setVolumetricDivisor(payload.getVolumetricDivisor());
            if (payload.getIsActive() != null) existing.setIsActive(payload.getIsActive());
            existing.setUpdatedAt(OffsetDateTime.now());
            ShippingRateEntity saved = rateRepository.save(existing);
            audit("RATE", id.toString(), "UPDATE", actorId, prevJson, saved, "Updated shipping rate " + saved.getRateName());
            evictShippingCaches();
            return ResponseEntity.ok(saved);
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/rates/bulk-update")
    @Transactional
    public ResponseEntity<Map<String, Object>> bulkUpdateRates(
            @RequestBody Map<String, Object> body,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        double percentageAdjustment = body.get("percentageAdjustment") != null
                ? Double.parseDouble(body.get("percentageAdjustment").toString())
                : 0.0;
        BigDecimal freeThreshold = body.get("freeShippingThreshold") != null
                ? new BigDecimal(body.get("freeShippingThreshold").toString())
                : null;
        List<ShippingRateEntity> rates = rateRepository.findByDeletedAtIsNullOrderByCreatedAtDesc();
        int updatedCount = 0;
        BigDecimal multiplier = BigDecimal.ONE.add(BigDecimal.valueOf(percentageAdjustment / 100.0));
        for (ShippingRateEntity r : rates) {
            if (percentageAdjustment != 0.0) {
                r.setBaseRate(r.getBaseRate().multiply(multiplier).setScale(2, java.math.RoundingMode.HALF_UP));
                r.setPerAdditionalKgRate(r.getPerAdditionalKgRate().multiply(multiplier).setScale(2, java.math.RoundingMode.HALF_UP));
            }
            if (freeThreshold != null) {
                r.setFreeShippingThreshold(freeThreshold);
            }
            r.setUpdatedAt(OffsetDateTime.now());
            rateRepository.save(r);
            updatedCount++;
        }
        audit("RATE", "BULK", "BULK_UPDATE", actorId, null, body, "Bulk updated " + updatedCount + " shipping rates");
        evictShippingCaches();
        return ResponseEntity.ok(Map.of("success", true, "updatedCount", updatedCount));
    }

    @GetMapping("/zones")
    public List<ShippingZoneEntity> listZones() {
        return zoneRepository.findByDeletedAtIsNullOrderByZoneCodeAsc();
    }

    @PostMapping("/zones")
    @Transactional
    public ShippingZoneEntity upsertZone(
            @RequestBody ShippingZoneEntity payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        ShippingZoneEntity target = zoneRepository.findByZoneCodeIgnoreCase(payload.getZoneCode())
                .orElseGet(ShippingZoneEntity::new);
        String prev = safeJson(target);
        target.setZoneCode(payload.getZoneCode().trim().toUpperCase());
        target.setZoneName(payload.getZoneName());
        target.setZoneType(payload.getZoneType() != null ? payload.getZoneType() : "NATIONAL");
        target.setDescription(payload.getDescription());
        target.setActive(payload.getActive() != null ? payload.getActive() : true);
        target.setUpdatedAt(OffsetDateTime.now());
        ShippingZoneEntity saved = zoneRepository.save(target);
        audit("ZONE", saved.getId().toString(), "UPSERT", actorId, prev, saved, "Saved shipping zone " + saved.getZoneCode());
        evictShippingCaches();
        return saved;
    }

    @GetMapping("/pincodes")
    public List<ShippingPincodeEntity> listPincodes() {
        return pincodeRepository.findTop200ByDeletedAtIsNullOrderByPincodeAsc();
    }

    @PostMapping("/pincodes/import")
    @Transactional
    public ResponseEntity<Map<String, Object>> importPincodes(
            @RequestBody Map<String, Object> payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        int imported = 0;
        Object itemsObj = payload.get("pincodes");
        if (itemsObj instanceof List<?> list) {
            for (Object entryObj : list) {
                if (entryObj instanceof Map<?, ?> m) {
                    if (upsertPincodeFromMap(m)) imported++;
                }
            }
        }
        Object csvObj = payload.get("csvContent");
        if (csvObj instanceof String csv && !csv.isBlank()) {
            String[] lines = csv.split("\\r?\\n");
            for (int i = 0; i < lines.length; i++) {
                String line = lines[i].trim();
                if (line.isEmpty() || (i == 0 && line.toLowerCase().contains("pincode"))) continue;
                String[] cols = line.split(",");
                if (cols.length >= 4) {
                    String pin = cols[0].trim();
                    if (!pin.matches("^[1-9][0-9]{5}$")) continue;
                    ShippingPincodeEntity entity = pincodeRepository.findByPincodeAndDeletedAtIsNull(pin)
                            .orElseGet(ShippingPincodeEntity::new);
                    entity.setPincode(pin);
                    entity.setCity(cols[1].trim());
                    entity.setDistrict(cols.length > 2 ? cols[2].trim() : cols[1].trim());
                    entity.setState(cols.length > 3 ? cols[3].trim() : "India");
                    entity.setRegion(cols.length > 4 ? cols[4].trim() : "Rest of India");
                    entity.setServiceable(cols.length > 5 ? Boolean.parseBoolean(cols[5].trim()) : true);
                    entity.setPrepaidAvailable(cols.length > 6 ? Boolean.parseBoolean(cols[6].trim()) : true);
                    entity.setCodAvailable(cols.length > 7 ? Boolean.parseBoolean(cols[7].trim()) : true);
                    entity.setEstimatedDaysMin(cols.length > 8 ? Integer.parseInt(cols[8].trim()) : 2);
                    entity.setEstimatedDaysMax(cols.length > 9 ? Integer.parseInt(cols[9].trim()) : 4);
                    entity.setServiceStatus(Boolean.TRUE.equals(entity.getServiceable())
                            ? (Boolean.TRUE.equals(entity.getCodAvailable()) ? "DELIVERY_AVAILABLE" : "COD_UNAVAILABLE")
                            : "DELIVERY_UNAVAILABLE");
                    entity.setUpdatedAt(OffsetDateTime.now());
                    pincodeRepository.save(entity);
                    imported++;
                }
            }
        }
        audit("PINCODE", "BULK_IMPORT", "IMPORT", actorId, null, Map.of("importedCount", imported), "Bulk imported " + imported + " PIN codes");
        evictShippingCaches();
        return ResponseEntity.ok(Map.of("success", true, "importedCount", imported));
    }

    private boolean upsertPincodeFromMap(Map<?, ?> m) {
        Object pinObj = m.get("pincode");
        if (pinObj == null) return false;
        String pin = pinObj.toString().trim();
        if (!pin.matches("^[1-9][0-9]{5}$")) return false;
        ShippingPincodeEntity entity = pincodeRepository.findByPincodeAndDeletedAtIsNull(pin)
                .orElseGet(ShippingPincodeEntity::new);
        entity.setPincode(pin);
        entity.setCity(strVal(m.get("city"), "Unknown City"));
        entity.setDistrict(strVal(m.get("district"), entity.getCity()));
        entity.setState(strVal(m.get("state"), "India"));
        entity.setRegion(strVal(m.get("region"), "Rest of India"));
        boolean serviceable = boolVal(m.get("serviceable"), true);
        boolean prepaid = boolVal(m.get("prepaidAvailable"), serviceable);
        boolean cod = boolVal(m.get("codAvailable"), serviceable);
        entity.setServiceable(serviceable);
        entity.setPrepaidAvailable(prepaid);
        entity.setCodAvailable(cod);
        entity.setReversePickupAvailable(boolVal(m.get("reversePickupAvailable"), serviceable));
        entity.setEstimatedDaysMin(intVal(m.get("estimatedDaysMin"), 2));
        entity.setEstimatedDaysMax(intVal(m.get("estimatedDaysMax"), 4));
        entity.setServiceStatus(strVal(m.get("serviceStatus"), serviceable ? (cod ? "DELIVERY_AVAILABLE" : "COD_UNAVAILABLE") : "DELIVERY_UNAVAILABLE"));
        entity.setDisruptionReason(m.get("disruptionReason") != null ? m.get("disruptionReason").toString() : null);
        entity.setUpdatedAt(OffsetDateTime.now());
        pincodeRepository.save(entity);
        return true;
    }

    @GetMapping("/weight-slabs")
    public List<ShippingWeightSlabEntity> listWeightSlabs() {
        return slabRepository.findByIsActiveTrueOrderByMinWeightKgAsc();
    }

    @PostMapping("/weight-slabs")
    @Transactional
    public ShippingWeightSlabEntity saveWeightSlab(
            @RequestBody ShippingWeightSlabEntity payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        payload.setId(null);
        payload.setCreatedAt(OffsetDateTime.now());
        payload.setUpdatedAt(OffsetDateTime.now());
        ShippingWeightSlabEntity saved = slabRepository.save(payload);
        audit("WEIGHT_SLAB", saved.getId().toString(), "CREATE", actorId, null, saved, "Created weight slab " + saved.getSlabLabel());
        evictShippingCaches();
        return saved;
    }

    @GetMapping("/rules")
    public List<ShippingRuleEntity> listRules() {
        return ruleRepository.findByDeletedAtIsNullOrderByPriorityAsc();
    }

    @PostMapping("/rules")
    @Transactional
    public ShippingRuleEntity createRule(
            @RequestBody ShippingRuleEntity payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        payload.setId(null);
        payload.setCreatedAt(OffsetDateTime.now());
        payload.setUpdatedAt(OffsetDateTime.now());
        if (payload.getValidFrom() == null) payload.setValidFrom(OffsetDateTime.now());
        ShippingRuleEntity saved = ruleRepository.save(payload);
        audit("RULE", saved.getId().toString(), "CREATE", actorId, null, saved, "Created free shipping / discount rule " + saved.getRuleName());
        evictShippingCaches();
        return saved;
    }

    @PutMapping("/rules/{id}")
    @Transactional
    public ResponseEntity<ShippingRuleEntity> updateRule(
            @PathVariable UUID id,
            @RequestBody ShippingRuleEntity payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        return ruleRepository.findById(id).map(existing -> {
            String prev = safeJson(existing);
            if (payload.getRuleName() != null) existing.setRuleName(payload.getRuleName());
            if (payload.getMinCartValue() != null) existing.setMinCartValue(payload.getMinCartValue());
            if (payload.getPrepaidOnly() != null) existing.setPrepaidOnly(payload.getPrepaidOnly());
            if (payload.getIsActive() != null) existing.setIsActive(payload.getIsActive());
            if (payload.getPromoCode() != null) existing.setPromoCode(payload.getPromoCode());
            existing.setUpdatedAt(OffsetDateTime.now());
            ShippingRuleEntity saved = ruleRepository.save(existing);
            audit("RULE", id.toString(), "UPDATE", actorId, prev, saved, "Updated shipping rule " + saved.getRuleName());
            evictShippingCaches();
            return ResponseEntity.ok(saved);
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/warehouses")
    public List<WarehouseEntity> listWarehouses() {
        return warehouseRepository.findByActiveTrueAndDeletedAtIsNull();
    }

    @PostMapping("/warehouses")
    @Transactional
    public WarehouseEntity upsertWarehouse(
            @RequestBody WarehouseEntity payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        String id = (payload.getWarehouseId() != null && !payload.getWarehouseId().isBlank())
                ? payload.getWarehouseId().trim()
                : "wh_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        WarehouseEntity target = warehouseRepository.findById(id).orElseGet(WarehouseEntity::new);
        String prev = safeJson(target);
        target.setWarehouseId(id);
        target.setWarehouseName(payload.getWarehouseName());
        target.setPickupPincode(payload.getPickupPincode());
        target.setCity(payload.getCity());
        target.setState(payload.getState());
        target.setAddress(payload.getAddress());
        target.setContactName(payload.getContactName());
        target.setContactPhone(payload.getContactPhone());
        target.setContactEmail(payload.getContactEmail());
        target.setActive(payload.getActive() != null ? payload.getActive() : true);
        target.setIsDefault(payload.getIsDefault() != null ? payload.getIsDefault() : false);
        WarehouseEntity saved = warehouseRepository.save(target);
        audit("WAREHOUSE", id, "UPSERT", actorId, prev, saved, "Saved warehouse " + saved.getWarehouseName());
        evictShippingCaches();
        return saved;
    }

    @GetMapping("/couriers")
    @Operation(summary = "List configured courier partners (API keys remain encrypted and are never exposed)")
    public List<Map<String, Object>> listCouriers() {
        return courierPartnerRepository.findAll().stream().map(c -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.getId());
            m.put("courierCode", c.getCourierCode());
            m.put("courierName", c.getCourierName());
            m.put("apiBaseUrl", c.getApiBaseUrl());
            m.put("volumetricDivisor", c.getVolumetricDivisor());
            m.put("isEnabled", c.getIsEnabled());
            m.put("isLiveApiConfigured", c.getIsLiveApiConfigured());
            m.put("priorityRank", c.getPriorityRank());
            m.put("supportsCod", c.getSupportsCod());
            m.put("supportsReversePickup", c.getSupportsReversePickup());
            m.put("hasCredentials", c.getEncryptedApiKey() != null && !c.getEncryptedApiKey().isBlank());
            return m;
        }).toList();
    }

    @PutMapping("/couriers/{code}")
    @Transactional
    @Operation(summary = "Update courier configuration and store API credentials with AES-256-GCM encryption")
    public ResponseEntity<Map<String, Object>> updateCourier(
            @PathVariable String code,
            @RequestBody Map<String, Object> payload,
            @RequestHeader(value = "X-Actor-Id", required = false, defaultValue = "admin") String actorId) {
        CourierPartnerEntity partner = courierPartnerRepository.findByCourierCodeIgnoreCase(code)
                .orElseGet(() -> {
                    CourierPartnerEntity p = new CourierPartnerEntity();
                    p.setCourierCode(code.trim().toUpperCase());
                    p.setCourierName(strVal(payload.get("courierName"), code.trim().toUpperCase()));
                    return p;
                });

        if (payload.get("courierName") != null) partner.setCourierName(payload.get("courierName").toString());
        if (payload.get("apiBaseUrl") != null) partner.setApiBaseUrl(payload.get("apiBaseUrl").toString());
        if (payload.get("volumetricDivisor") != null) partner.setVolumetricDivisor(intVal(payload.get("volumetricDivisor"), 5000));
        if (payload.get("isEnabled") != null) partner.setIsEnabled(boolVal(payload.get("isEnabled"), true));
        if (payload.get("priorityRank") != null) partner.setPriorityRank(intVal(payload.get("priorityRank"), 10));
        if (payload.get("supportsCod") != null) partner.setSupportsCod(boolVal(payload.get("supportsCod"), true));
        if (payload.get("supportsReversePickup") != null) partner.setSupportsReversePickup(boolVal(payload.get("supportsReversePickup"), true));

        String rawApiKey = payload.get("apiKey") != null ? payload.get("apiKey").toString().trim() : "";
        String rawApiSecret = payload.get("apiSecret") != null ? payload.get("apiSecret").toString().trim() : "";
        String rawWebhookSecret = payload.get("webhookSecret") != null ? payload.get("webhookSecret").toString().trim() : "";

        if (!rawApiKey.isEmpty()) {
            partner.setEncryptedApiKey(shippingSecurityService.encryptCredential(rawApiKey));
            partner.setIsLiveApiConfigured(true);
        }
        if (!rawApiSecret.isEmpty()) {
            partner.setEncryptedApiSecret(shippingSecurityService.encryptCredential(rawApiSecret));
        }
        if (!rawWebhookSecret.isEmpty()) {
            partner.setWebhookSecretEncrypted(shippingSecurityService.encryptCredential(rawWebhookSecret));
        }
        if (payload.get("isLiveApiConfigured") != null) {
            partner.setIsLiveApiConfigured(boolVal(payload.get("isLiveApiConfigured"), partner.getIsLiveApiConfigured()));
        }
        partner.setUpdatedAt(OffsetDateTime.now());
        CourierPartnerEntity saved = courierPartnerRepository.save(partner);
        audit("COURIER", saved.getCourierCode(), "UPDATE_CONFIG", actorId, null, Map.of("courierCode", saved.getCourierCode(), "isEnabled", saved.getIsEnabled(), "volumetricDivisor", saved.getVolumetricDivisor()), "Updated courier settings (secrets redacted)");
        evictShippingCaches();
        return ResponseEntity.ok(Map.of(
                "success", true,
                "courierCode", saved.getCourierCode(),
                "isEnabled", saved.getIsEnabled(),
                "isLiveApiConfigured", saved.getIsLiveApiConfigured(),
                "hasCredentials", saved.getEncryptedApiKey() != null
        ));
    }

    @GetMapping("/methods")
    public List<ShippingMethodEntity> listMethods() {
        return methodRepository.findByIsActiveTrueOrderByPriorityOrderAsc();
    }

    @GetMapping("/audit-logs")
    public List<ShippingRateHistoryEntity> getAuditLogs() {
        return historyRepository.findTop100ByOrderByCreatedAtDesc();
    }

    private void audit(String entityType, String entityId, String action, String actorId, String prevJson, Object nextObj, String notes) {
        try {
            ShippingRateHistoryEntity h = new ShippingRateHistoryEntity();
            h.setEntityType(entityType);
            h.setEntityId(entityId);
            h.setAction(action);
            h.setActorId(actorId != null ? actorId : "admin");
            h.setActorRole("ADMIN");
            h.setPreviousValueJson(prevJson);
            h.setNewValueJson(safeJson(nextObj));
            h.setNotes(notes);
            h.setCreatedAt(OffsetDateTime.now());
            historyRepository.save(h);
        } catch (Exception ignored) {}
    }

    private String safeJson(Object obj) {
        if (obj == null) return null;
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception ex) {
            return obj.toString();
        }
    }

    private void evictShippingCaches() {
        if (cacheManager == null) return;
        for (String name : List.of("pincodeServiceability", "shippingRates")) {
            Cache cache = cacheManager.getCache(name);
            if (cache != null) cache.clear();
        }
    }

    private static boolean isAny(String actual, String... candidates) {
        if (actual == null) return false;
        for (String c : candidates) {
            if (c.equalsIgnoreCase(actual)) return true;
        }
        return false;
    }

    private static String strVal(Object val, String fallback) {
        return val == null || val.toString().isBlank() ? fallback : val.toString().trim();
    }

    private static boolean boolVal(Object val, boolean fallback) {
        if (val == null) return fallback;
        return Boolean.parseBoolean(val.toString());
    }

    private static int intVal(Object val, int fallback) {
        if (val == null) return fallback;
        try {
            return Integer.parseInt(val.toString());
        } catch (Exception ex) {
            return fallback;
        }
    }
}
