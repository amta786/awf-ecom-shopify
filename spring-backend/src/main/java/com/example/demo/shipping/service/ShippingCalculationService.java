package com.example.demo.shipping.service;

import com.example.demo.model.CourierPartnerEntity;
import com.example.demo.model.ShippingCalculationEntity;
import com.example.demo.model.ShippingMethodEntity;
import com.example.demo.model.ShippingRateEntity;
import com.example.demo.model.ShippingRuleEntity;
import com.example.demo.model.ShippingWeightSlabEntity;
import com.example.demo.model.ShippingZoneEntity;
import com.example.demo.model.WarehouseEntity;
import com.example.demo.repository.CourierPartnerRepository;
import com.example.demo.repository.ShippingCalculationRepository;
import com.example.demo.repository.ShippingMethodRepository;
import com.example.demo.repository.ShippingRateRepository;
import com.example.demo.repository.ShippingRuleRepository;
import com.example.demo.repository.ShippingWeightSlabRepository;
import com.example.demo.repository.ShippingZoneRepository;
import com.example.demo.shipping.courier.CourierIntegrationService;
import com.example.demo.shipping.courier.CourierPartnerAdapter;
import com.example.demo.shipping.dto.ShippingDtos;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ShippingCalculationService {

    private final PincodeServiceabilityService pincodeService;
    private final WarehouseSelectionService warehouseService;
    private final ShippingRateRepository rateRepository;
    private final ShippingWeightSlabRepository slabRepository;
    private final ShippingMethodRepository methodRepository;
    private final ShippingZoneRepository zoneRepository;
    private final ShippingRuleRepository ruleRepository;
    private final CourierPartnerRepository courierPartnerRepository;
    private final CourierIntegrationService courierIntegrationService;
    private final ShippingCalculationRepository calculationRepository;
    private final ObjectMapper objectMapper;

    public ShippingCalculationService(
            PincodeServiceabilityService pincodeService,
            WarehouseSelectionService warehouseService,
            ShippingRateRepository rateRepository,
            ShippingWeightSlabRepository slabRepository,
            ShippingMethodRepository methodRepository,
            ShippingZoneRepository zoneRepository,
            ShippingRuleRepository ruleRepository,
            CourierPartnerRepository courierPartnerRepository,
            CourierIntegrationService courierIntegrationService,
            ShippingCalculationRepository calculationRepository,
            ObjectMapper objectMapper) {
        this.pincodeService = pincodeService;
        this.warehouseService = warehouseService;
        this.rateRepository = rateRepository;
        this.slabRepository = slabRepository;
        this.methodRepository = methodRepository;
        this.zoneRepository = zoneRepository;
        this.ruleRepository = ruleRepository;
        this.courierPartnerRepository = courierPartnerRepository;
        this.courierIntegrationService = courierIntegrationService;
        this.calculationRepository = calculationRepository;
        this.objectMapper = objectMapper;
    }

    @Cacheable(
            cacheNames = "shippingRates",
            key = "#request.deliveryPincode() + ':' + (#request.pickupPincode() == null ? 'AUTO' : #request.pickupPincode()) + ':' + #request.shipmentType() + ':' + #request.paymentMethod() + ':' + #request.orderSubtotal() + ':' + #request.items().size()",
            condition = "#request.orderId() == null"
    )
    @Transactional
    public ShippingDtos.ShippingCalculationResponse calculateShipping(ShippingDtos.ShippingCalculationRequest request) {
        String methodCode = normalizeMethodCode(request.shipmentType());
        boolean isCod = "cod".equalsIgnoreCase(request.paymentMethod());

        ShippingDtos.PincodeServiceabilityResponse serviceability = pincodeService.checkServiceability(
                request.deliveryPincode(),
                request.pickupPincode(),
                null,
                isCod
        );

        if (!serviceability.valid() || !serviceability.serviceable()) {
            throw new IllegalArgumentException(serviceability.message());
        }
        if (isCod && !serviceability.codAvailable()) {
            throw new IllegalArgumentException("Cash on Delivery is unavailable for PIN code " + request.deliveryPincode() + ". Please select Prepaid.");
        }

        Map<WarehouseEntity, List<ShippingDtos.CartShippingItem>> warehouseSplit = warehouseService.assignItemsToWarehouses(
                request.items(),
                request.deliveryPincode(),
                request.pickupPincode()
        );

        double netSubtotalAfterDiscounts = Math.max(0.0, request.orderSubtotal() - request.discountApplied());
        List<ShippingRuleEntity> activeRules = ruleRepository.findByIsActiveTrueAndDeletedAtIsNullOrderByPriorityAsc();
        List<CourierPartnerEntity> enabledCouriers = courierPartnerRepository.findByIsEnabledTrueOrderByPriorityRankAsc();

        CourierPartnerEntity preferredCourier = selectPreferredCourier(enabledCouriers, request.preferredCourierCode());
        ShippingRateEntity rateRule = resolveRateRule(serviceability.zoneCode(), methodCode, serviceability.state(), request.deliveryPincode());
        int divisor = request.volumetricDivisor() != null && request.volumetricDivisor() > 0
                ? request.volumetricDivisor()
                : (preferredCourier != null && preferredCourier.getVolumetricDivisor() != null
                        ? preferredCourier.getVolumetricDivisor()
                        : rateRule.getVolumetricDivisor());

        List<ShippingDtos.WarehouseSplitQuote> warehouseQuotes = new ArrayList<>();
        BigDecimal aggActual = BigDecimal.ZERO;
        BigDecimal aggVolumetric = BigDecimal.ZERO;
        BigDecimal aggChargeable = BigDecimal.ZERO;
        BigDecimal aggBase = BigDecimal.ZERO;
        BigDecimal aggWeightFee = BigDecimal.ZERO;
        BigDecimal aggCod = BigDecimal.ZERO;
        BigDecimal aggFuel = BigDecimal.ZERO;
        BigDecimal aggRemote = BigDecimal.ZERO;
        BigDecimal aggOther = BigDecimal.ZERO;
        BigDecimal aggDiscount = BigDecimal.ZERO;
        BigDecimal aggTaxable = BigDecimal.ZERO;
        BigDecimal aggGst = BigDecimal.ZERO;
        BigDecimal aggFinal = BigDecimal.ZERO;
        boolean anyLiveCourierUsed = false;
        boolean anyEstimatedFallback = false;
        int maxEtaDays = serviceability.estimatedDaysMax();

        for (Map.Entry<WarehouseEntity, List<ShippingDtos.CartShippingItem>> entry : warehouseSplit.entrySet()) {
            WarehouseEntity wh = entry.getKey();
            List<ShippingDtos.CartShippingItem> whItems = entry.getValue();

            double whActual = 0.0;
            double whVol = 0.0;
            for (ShippingDtos.CartShippingItem item : whItems) {
                int qty = Math.max(1, item.quantity());
                double w = (item.weightKg() > 0 ? item.weightKg() : 0.5) * qty;
                double l = item.lengthCm() > 0 ? item.lengthCm() : 20.0;
                double wd = item.widthCm() > 0 ? item.widthCm() : 15.0;
                double h = item.heightCm() > 0 ? item.heightCm() : 10.0;
                double vol = ((l * wd * h) / divisor) * qty;
                whActual += w;
                whVol += vol;
            }

            BigDecimal actualBd = BigDecimal.valueOf(whActual).setScale(3, RoundingMode.HALF_UP);
            BigDecimal volBd = BigDecimal.valueOf(whVol).setScale(3, RoundingMode.HALF_UP);
            BigDecimal rawChargeable = actualBd.max(volBd);
            BigDecimal chargeableBd = applyWeightSlabRounding(rawChargeable, rateRule);

            String whZoneCode = wh.getPickupPincode().equals(request.deliveryPincode()) ? "LOCAL" : serviceability.zoneCode();
            ShippingRateEntity whRate = resolveRateRule(whZoneCode, methodCode, serviceability.state(), request.deliveryPincode());

            boolean liveApiRate = false;
            BigDecimal baseRate = whRate.getBaseRate();
            BigDecimal additionalWeightCharge = computeAdditionalWeightCharge(chargeableBd, whRate, methodCode);
            int etaDays = resolveEtaDays(methodCode, serviceability.estimatedDaysMax());

            if (preferredCourier != null && Boolean.TRUE.equals(preferredCourier.getIsLiveApiConfigured())) {
                Optional<CourierPartnerAdapter.ServiceabilityResult> liveQuote = courierIntegrationService.fetchLiveCourierQuote(
                        preferredCourier,
                        wh.getPickupPincode(),
                        request.deliveryPincode(),
                        chargeableBd,
                        isCod
                );
                if (liveQuote.isPresent() && liveQuote.get().liveRate() != null) {
                    liveApiRate = true;
                    baseRate = liveQuote.get().liveRate().setScale(2, RoundingMode.HALF_UP);
                    additionalWeightCharge = BigDecimal.ZERO;
                    etaDays = liveQuote.get().estimatedDays();
                }
            }

            boolean estimatedFallback = !liveApiRate;
            String pricingSource = liveApiRate ? "LIVE_COURIER_API" : "CONFIGURED_FALLBACK_RULES";

            if (liveApiRate) anyLiveCourierUsed = true;
            if (estimatedFallback) anyEstimatedFallback = true;

            BigDecimal codFee = isCod ? whRate.getCodHandlingCharge() : BigDecimal.ZERO;
            BigDecimal fuelFee = baseRate.add(additionalWeightCharge)
                    .multiply(whRate.getFuelSurchargePercent())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            BigDecimal remoteFee = "SPECIAL_NE".equalsIgnoreCase(whZoneCode) ? whRate.getRemoteAreaSurcharge() : BigDecimal.ZERO;
            BigDecimal otherFees = whRate.getHandlingFee();

            BigDecimal grossBeforeDiscount = baseRate.add(additionalWeightCharge).add(codFee).add(fuelFee).add(remoteFee).add(otherFees);
            if (grossBeforeDiscount.compareTo(whRate.getMinShippingCharge()) < 0) {
                grossBeforeDiscount = whRate.getMinShippingCharge();
            }

            FreeShippingEval freeEval = evaluateFreeShipping(
                    activeRules,
                    whRate,
                    methodCode,
                    netSubtotalAfterDiscounts,
                    !isCod,
                    request.deliveryPincode(),
                    whZoneCode,
                    whItems,
                    request.promoCode(),
                    request.membershipTier(),
                    baseRate.add(additionalWeightCharge),
                    grossBeforeDiscount
            );

            BigDecimal discount = freeEval.discountAmount();
            BigDecimal taxable = grossBeforeDiscount.subtract(discount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            BigDecimal gstAmount = Boolean.TRUE.equals(whRate.getGstInclusive())
                    ? BigDecimal.ZERO
                    : taxable.multiply(whRate.getGstPercent()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            BigDecimal finalWhCharge = taxable.add(gstAmount).setScale(2, RoundingMode.HALF_UP);

            maxEtaDays = Math.max(maxEtaDays, etaDays);
            String cCode = preferredCourier != null ? preferredCourier.getCourierCode() : "SHIPROCKET";
            String cName = preferredCourier != null ? preferredCourier.getCourierName() : "Shiprocket Aggregator";

            warehouseQuotes.add(new ShippingDtos.WarehouseSplitQuote(
                    wh.getWarehouseId(),
                    wh.getWarehouseName(),
                    wh.getPickupPincode(),
                    request.deliveryPincode(),
                    whItems.stream().map(i -> i.sku() != null ? i.sku() : i.productId()).toList(),
                    actualBd,
                    volBd,
                    chargeableBd,
                    baseRate,
                    additionalWeightCharge,
                    codFee,
                    fuelFee,
                    remoteFee,
                    otherFees,
                    discount,
                    taxable,
                    gstAmount,
                    finalWhCharge,
                    cCode,
                    cName,
                    etaDays,
                    LocalDate.now().plusDays(etaDays),
                    liveApiRate,
                    estimatedFallback,
                    pricingSource
            ));

            aggActual = aggActual.add(actualBd);
            aggVolumetric = aggVolumetric.add(volBd);
            aggChargeable = aggChargeable.add(chargeableBd);
            aggBase = aggBase.add(baseRate);
            aggWeightFee = aggWeightFee.add(additionalWeightCharge);
            aggCod = aggCod.add(codFee);
            aggFuel = aggFuel.add(fuelFee);
            aggRemote = aggRemote.add(remoteFee);
            aggOther = aggOther.add(otherFees);
            aggDiscount = aggDiscount.add(discount);
            aggTaxable = aggTaxable.add(taxable);
            aggGst = aggGst.add(gstAmount);
            aggFinal = aggFinal.add(finalWhCharge);
        }

        List<ShippingDtos.ShippingMethodOption> methodOptions = buildMethodOptions(
                netSubtotalAfterDiscounts,
                aggChargeable,
                isCod,
                serviceability.zoneCode(),
                activeRules,
                rateRule
        );

        String pickupSummary = warehouseQuotes.stream().map(ShippingDtos.WarehouseSplitQuote::pickupPincode).findFirst().orElse("500001");
        String courierCode = warehouseQuotes.isEmpty() ? "SHIPROCKET" : warehouseQuotes.get(0).courierCode();
        String courierName = warehouseQuotes.isEmpty() ? "Shiprocket Aggregator" : warehouseQuotes.get(0).courierName();
        boolean freeQualified = aggDiscount.compareTo(BigDecimal.ZERO) > 0;

        ShippingCalculationEntity calcRecord = persistCalculation(
                request,
                warehouseQuotes.isEmpty() ? null : warehouseQuotes.get(0).warehouseId(),
                pickupSummary,
                methodCode,
                courierCode,
                divisor,
                aggActual,
                aggVolumetric,
                aggChargeable,
                aggBase,
                aggWeightFee,
                aggCod,
                aggFuel,
                aggRemote,
                aggOther,
                aggDiscount,
                aggTaxable,
                aggGst,
                aggFinal,
                anyEstimatedFallback,
                warehouseQuotes
        );

        return new ShippingDtos.ShippingCalculationResponse(
                true,
                calcRecord.getId().toString(),
                serviceability.serviceStatus(),
                serviceability.message(),
                pickupSummary,
                request.deliveryPincode(),
                serviceability.zoneCode(),
                serviceability.city(),
                serviceability.district(),
                serviceability.state(),
                methodCode,
                isCod ? "cod" : "prepaid",
                courierCode,
                courierName,
                divisor,
                aggActual,
                aggVolumetric,
                aggChargeable,
                aggBase,
                aggWeightFee,
                aggCod,
                aggFuel,
                aggRemote,
                aggOther,
                aggDiscount,
                aggTaxable,
                rateRule.getGstPercent(),
                aggGst,
                aggFinal,
                rateRule.getFreeShippingThreshold(),
                freeQualified,
                maxEtaDays,
                LocalDate.now().plusDays(maxEtaDays),
                anyLiveCourierUsed,
                anyEstimatedFallback,
                anyLiveCourierUsed ? "LIVE_COURIER_API" : "CONFIGURED_FALLBACK_RULES",
                warehouseQuotes,
                methodOptions
        );
    }

    private BigDecimal applyWeightSlabRounding(BigDecimal rawChargeable, ShippingRateEntity rate) {
        List<ShippingWeightSlabEntity> slabs = slabRepository.findByRateIdAndIsActiveTrueOrderByMinWeightKgAsc(rate.getId());
        BigDecimal step = slabs.isEmpty() ? BigDecimal.valueOf(0.5) : slabs.get(0).getRoundingStepKg();
        if (step.compareTo(BigDecimal.ZERO) <= 0) {
            return rawChargeable.setScale(2, RoundingMode.CEILING);
        }
        BigDecimal units = rawChargeable.divide(step, 0, RoundingMode.CEILING);
        return units.multiply(step).setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal computeAdditionalWeightCharge(BigDecimal chargeableKg, ShippingRateEntity rate, String methodCode) {
        double methodMultiplier = switch (methodCode) {
            case "EXPRESS" -> 1.75;
            case "NEXT_DAY" -> 2.25;
            case "SAME_DAY" -> 3.0;
            default -> 1.0;
        };
        BigDecimal excess = chargeableKg.subtract(BigDecimal.valueOf(0.5)).max(BigDecimal.ZERO);
        return excess.multiply(rate.getPerAdditionalKgRate())
                .multiply(BigDecimal.valueOf(methodMultiplier))
                .setScale(2, RoundingMode.HALF_UP);
    }

    private ShippingRateEntity resolveRateRule(String zoneCode, String methodCode, String state, String pincode) {
        List<ShippingRateEntity> allRates = rateRepository.findByIsActiveTrueAndDeletedAtIsNull();
        Optional<ShippingZoneEntity> zone = zoneRepository.findByZoneCodeIgnoreCase(zoneCode);
        Optional<ShippingMethodEntity> method = methodRepository.findByMethodCodeIgnoreCase(methodCode);

        OffsetDateTime now = OffsetDateTime.now();
        for (ShippingRateEntity r : allRates) {
            if (r.getEffectiveFrom() != null && r.getEffectiveFrom().isAfter(now)) continue;
            if (r.getEffectiveTo() != null && r.getEffectiveTo().isBefore(now)) continue;
            if (r.getPincodePrefix() != null && pincode.startsWith(r.getPincodePrefix())) {
                return r;
            }
        }
        for (ShippingRateEntity r : allRates) {
            if (zone.isPresent() && method.isPresent()
                    && zone.get().getId().equals(r.getZoneId())
                    && method.get().getId().equals(r.getMethodId())) {
                return r;
            }
        }
        if (!allRates.isEmpty()) {
            return adjustDefaultsByMethod(allRates.get(0), methodCode);
        }
        ShippingRateEntity fallback = new ShippingRateEntity();
        return adjustDefaultsByMethod(fallback, methodCode);
    }

    private ShippingRateEntity adjustDefaultsByMethod(ShippingRateEntity source, String methodCode) {
        ShippingRateEntity copy = new ShippingRateEntity();
        copy.setId(source.getId());
        copy.setRateName(source.getRateName());
        copy.setVolumetricDivisor(source.getVolumetricDivisor());
        copy.setPerAdditionalKgRate(source.getPerAdditionalKgRate());
        copy.setCodHandlingCharge(source.getCodHandlingCharge());
        copy.setFuelSurchargePercent(source.getFuelSurchargePercent());
        copy.setRemoteAreaSurcharge(source.getRemoteAreaSurcharge());
        copy.setHandlingFee(source.getHandlingFee());
        copy.setFreeShippingThreshold(source.getFreeShippingThreshold());
        copy.setGstPercent(source.getGstPercent());
        copy.setGstInclusive(source.getGstInclusive());
        copy.setMinShippingCharge(source.getMinShippingCharge());
        copy.setBaseRate(switch (methodCode) {
            case "EXPRESS" -> BigDecimal.valueOf(99.00);
            case "NEXT_DAY" -> BigDecimal.valueOf(149.00);
            case "SAME_DAY" -> BigDecimal.valueOf(199.00);
            case "LOCAL" -> BigDecimal.valueOf(39.00);
            default -> source.getBaseRate();
        });
        return copy;
    }

    private FreeShippingEval evaluateFreeShipping(
            List<ShippingRuleEntity> rules,
            ShippingRateEntity rateRule,
            String methodCode,
            double netSubtotal,
            boolean isPrepaid,
            String pincode,
            String zoneCode,
            List<ShippingDtos.CartShippingItem> items,
            String promoCode,
            String membershipTier,
            BigDecimal shippingBaseAndWeight,
            BigDecimal totalGrossShipping) {

        if ("SAME_DAY".equals(methodCode) || "NEXT_DAY".equals(methodCode)) {
            return new FreeShippingEval(false, BigDecimal.ZERO);
        }

        OffsetDateTime now = OffsetDateTime.now();
        for (ShippingRuleEntity rule : rules) {
            if (rule.getValidFrom() != null && rule.getValidFrom().isAfter(now)) continue;
            if (rule.getValidTo() != null && rule.getValidTo().isBefore(now)) continue;
            if (Boolean.TRUE.equals(rule.getPrepaidOnly()) && !isPrepaid) continue;

            boolean matched = switch (rule.getRuleType()) {
                case "CART_THRESHOLD" -> netSubtotal >= rule.getMinCartValue().doubleValue();
                case "PREPAID_ONLY" -> isPrepaid && netSubtotal >= rule.getMinCartValue().doubleValue()
                        && (rule.getPromoCode() == null || rule.getPromoCode().isBlank() || rule.getPromoCode().equalsIgnoreCase(promoCode));
                case "PROMOTIONAL" -> promoCode != null && promoCode.equalsIgnoreCase(rule.getPromoCode())
                        && netSubtotal >= rule.getMinCartValue().doubleValue();
                case "MEMBERSHIP" -> membershipTier != null && rule.getMembershipTiersJson() != null
                        && rule.getMembershipTiersJson().toUpperCase().contains(membershipTier.toUpperCase());
                case "PINCODE_ZONE" -> (rule.getTargetPincodesJson() != null && rule.getTargetPincodesJson().contains(pincode))
                        || (rule.getTargetZonesJson() != null && rule.getTargetZonesJson().toUpperCase().contains(zoneCode.toUpperCase()));
                case "SELECTED_PRODUCTS" -> rule.getTargetProductsJson() != null && items.stream()
                        .anyMatch(i -> i.productId() != null && rule.getTargetProductsJson().contains(i.productId()));
                case "SELECTED_CATEGORIES" -> rule.getTargetCategoriesJson() != null && items.stream()
                        .anyMatch(i -> i.category() != null && rule.getTargetCategoriesJson().toLowerCase().contains(i.category().toLowerCase()));
                default -> false;
            };

            if (matched) {
                BigDecimal disc = "FREE_SHIPPING".equals(rule.getDiscountType())
                        ? shippingBaseAndWeight
                        : ("PERCENTAGE".equals(rule.getDiscountType())
                                ? totalGrossShipping.multiply(rule.getDiscountValue()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
                                : rule.getDiscountValue().min(totalGrossShipping));
                return new FreeShippingEval(true, disc.setScale(2, RoundingMode.HALF_UP));
            }
        }

        if (netSubtotal >= rateRule.getFreeShippingThreshold().doubleValue()) {
            return new FreeShippingEval(true, shippingBaseAndWeight.setScale(2, RoundingMode.HALF_UP));
        }
        return new FreeShippingEval(false, BigDecimal.ZERO);
    }

    private List<ShippingDtos.ShippingMethodOption> buildMethodOptions(
            double netSubtotal,
            BigDecimal chargeableKg,
            boolean isCod,
            String zoneCode,
            List<ShippingRuleEntity> activeRules,
            ShippingRateEntity baseRule) {
        List<ShippingMethodEntity> methods = methodRepository.findByIsActiveTrueOrderByPriorityOrderAsc();
        List<ShippingDtos.ShippingMethodOption> options = new ArrayList<>();
        for (ShippingMethodEntity m : methods) {
            ShippingRateEntity r = resolveRateRule(zoneCode, m.getMethodCode(), "", "500001");
            BigDecimal weightCharge = computeAdditionalWeightCharge(chargeableKg, r, m.getMethodCode());
            BigDecimal cod = isCod ? r.getCodHandlingCharge() : BigDecimal.ZERO;
            BigDecimal gross = r.getBaseRate().add(weightCharge).add(cod);
            boolean qualifiesFree = !("SAME_DAY".equals(m.getMethodCode()) || "NEXT_DAY".equals(m.getMethodCode()))
                    && netSubtotal >= baseRule.getFreeShippingThreshold().doubleValue();
            BigDecimal discount = qualifiesFree ? r.getBaseRate().add(weightCharge) : BigDecimal.ZERO;
            BigDecimal taxable = gross.subtract(discount).max(BigDecimal.ZERO);
            BigDecimal withGst = taxable.multiply(BigDecimal.ONE.add(r.getGstPercent().divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP)))
                    .setScale(2, RoundingMode.HALF_UP);
            options.add(new ShippingDtos.ShippingMethodOption(
                    m.getMethodCode(),
                    m.getMethodName(),
                    m.getDescription(),
                    withGst,
                    m.getMinEstimatedDays(),
                    m.getMaxEstimatedDays(),
                    LocalDate.now().plusDays(m.getMaxEstimatedDays()),
                    qualifiesFree,
                    true
            ));
        }
        return options;
    }

    private ShippingCalculationEntity persistCalculation(
            ShippingDtos.ShippingCalculationRequest req,
            String warehouseId,
            String pickupPin,
            String methodCode,
            String courierCode,
            int divisor,
            BigDecimal actual,
            BigDecimal vol,
            BigDecimal chargeable,
            BigDecimal base,
            BigDecimal weightFee,
            BigDecimal cod,
            BigDecimal fuel,
            BigDecimal remote,
            BigDecimal other,
            BigDecimal discount,
            BigDecimal taxable,
            BigDecimal gst,
            BigDecimal finalCharge,
            boolean estimatedFallback,
            List<ShippingDtos.WarehouseSplitQuote> splits) {
        ShippingCalculationEntity entity = new ShippingCalculationEntity();
        entity.setOrderId(req.orderId());
        entity.setWarehouseId(warehouseId);
        entity.setPickupPincode(pickupPin);
        entity.setDeliveryPincode(req.deliveryPincode());
        entity.setShippingMethod(methodCode);
        entity.setCourierCode(courierCode);
        entity.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod() : "prepaid");
        entity.setActualWeightKg(actual);
        entity.setVolumetricWeightKg(vol);
        entity.setChargeableWeightKg(chargeable);
        entity.setVolumetricDivisor(divisor);
        entity.setBaseRate(base);
        entity.setAdditionalWeightCharge(weightFee);
        entity.setCodCharge(cod);
        entity.setFuelSurcharge(fuel);
        entity.setRemoteAreaSurcharge(remote);
        entity.setOtherFees(other);
        entity.setShippingDiscount(discount);
        entity.setTaxableAmount(taxable);
        entity.setGstAmount(gst);
        entity.setFinalShippingCharge(finalCharge);
        entity.setIsEstimatedFallback(estimatedFallback);
        entity.setPricingSource(estimatedFallback ? "CONFIGURED_FALLBACK_RULES" : "LIVE_COURIER_API");
        try {
            entity.setBreakdownJson(objectMapper.writeValueAsString(splits));
        } catch (Exception ignored) {}
        return calculationRepository.save(entity);
    }

    private static String normalizeMethodCode(String raw) {
        if (raw == null || raw.isBlank()) return "STANDARD";
        String up = raw.trim().toUpperCase().replace("-", "_").replace(" ", "_");
        if (up.contains("EXPRESS")) return "EXPRESS";
        if (up.contains("SAME")) return "SAME_DAY";
        if (up.contains("NEXT")) return "NEXT_DAY";
        if (up.contains("LOCAL")) return "LOCAL";
        if (up.contains("SELLER")) return "SELLER_MANAGED";
        return "STANDARD";
    }

    private static int resolveEtaDays(String methodCode, int zoneMax) {
        return switch (methodCode) {
            case "SAME_DAY", "NEXT_DAY" -> 1;
            case "EXPRESS" -> Math.max(1, zoneMax - 1);
            default -> Math.max(2, zoneMax);
        };
    }

    private static CourierPartnerEntity selectPreferredCourier(List<CourierPartnerEntity> enabled, String requestedCode) {
        if (requestedCode != null && !requestedCode.isBlank()) {
            for (CourierPartnerEntity c : enabled) {
                if (c.getCourierCode().equalsIgnoreCase(requestedCode.trim())) return c;
            }
        }
        return enabled.isEmpty() ? null : enabled.get(0);
    }

    private record FreeShippingEval(boolean applied, BigDecimal discountAmount) {}
}
