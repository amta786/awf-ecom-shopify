package com.example.demo.shipping.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class ShippingDtos {

    private ShippingDtos() {}

    public record PincodeCheckRequest(
            @NotBlank(message = "PIN code is required")
            @Pattern(regexp = "^[1-9][0-9]{5}$", message = "Must be a valid 6-digit Indian PIN code")
            String pincode,
            String pickupPincode,
            String paymentMethod,
            Double weightKg
    ) {}

    public record CourierAvailabilityDto(
            String courierCode,
            String courierName,
            boolean serviceable,
            boolean prepaidSupported,
            boolean codSupported,
            boolean reversePickupSupported,
            int estimatedDays,
            BigDecimal estimatedRate,
            boolean liveApiRate,
            String pricingSource
    ) {}

    public record PincodeServiceabilityResponse(
            boolean success,
            boolean valid,
            boolean serviceable,
            String pincode,
            String serviceStatus, // DELIVERY_AVAILABLE, DELIVERY_UNAVAILABLE, COD_UNAVAILABLE, TEMPORARY_DISRUPTION, COURIER_UNAVAILABLE
            String message,
            String city,
            String district,
            String state,
            String region,
            String zoneCode,
            boolean prepaidAvailable,
            boolean codAvailable,
            boolean reversePickupAvailable,
            int estimatedDaysMin,
            int estimatedDaysMax,
            LocalDate estimatedDeliveryDate,
            List<CourierAvailabilityDto> availableCouriers
    ) {}

    public record CartShippingItem(
            String productId,
            String sku,
            String category,
            @Min(1) int quantity,
            @DecimalMin("0.01") double weightKg,
            double lengthCm,
            double widthCm,
            double heightCm,
            @DecimalMin("0.0") double unitPrice
    ) {}

    public record ShippingCalculationRequest(
            String pickupPincode,
            @NotBlank
            @Pattern(regexp = "^[1-9][0-9]{5}$", message = "Must be a valid 6-digit Indian delivery PIN code")
            String deliveryPincode,
            @NotEmpty @Valid List<CartShippingItem> items,
            double orderSubtotal,
            double discountApplied,
            String paymentMethod, // prepaid | cod
            String shipmentType,  // STANDARD | EXPRESS | SAME_DAY | NEXT_DAY | LOCAL | SELLER_MANAGED
            String promoCode,
            String membershipTier,
            Integer volumetricDivisor,
            String orderId,
            String preferredCourierCode
    ) {}

    public record WarehouseSplitQuote(
            String warehouseId,
            String warehouseName,
            String pickupPincode,
            String deliveryPincode,
            List<String> skus,
            BigDecimal actualWeightKg,
            BigDecimal volumetricWeightKg,
            BigDecimal chargeableWeightKg,
            BigDecimal baseRate,
            BigDecimal additionalWeightCharge,
            BigDecimal codCharges,
            BigDecimal fuelSurcharge,
            BigDecimal remoteAreaSurcharge,
            BigDecimal otherFees,
            BigDecimal shippingDiscount,
            BigDecimal taxableShippingAmount,
            BigDecimal gstAmount,
            BigDecimal totalCharge,
            String courierCode,
            String courierName,
            int estimatedDays,
            LocalDate estimatedDeliveryDate,
            boolean liveCourierRate,
            boolean estimatedFallback,
            String pricingSource
    ) {}

    public record ShippingMethodOption(
            String methodCode,
            String methodName,
            String description,
            BigDecimal finalCharge,
            int estimatedDaysMin,
            int estimatedDaysMax,
            LocalDate estimatedDeliveryDate,
            boolean freeShippingApplied,
            boolean available
    ) {}

    public record ShippingCalculationResponse(
            boolean success,
            String calculationId,
            String serviceStatus,
            String message,
            String pickupPincode,
            String deliveryPincode,
            String zoneCode,
            String city,
            String district,
            String state,
            String shippingMethod,
            String paymentMethod,
            String recommendedCourierCode,
            String recommendedCourierName,
            int volumetricDivisor,
            BigDecimal totalActualWeightKg,
            BigDecimal totalVolumetricWeightKg,
            BigDecimal totalChargeableWeightKg,
            BigDecimal baseRate,
            BigDecimal additionalWeightCharge,
            BigDecimal codCharges,
            BigDecimal fuelSurcharge,
            BigDecimal remoteAreaSurcharge,
            BigDecimal otherFees,
            BigDecimal freeShippingDiscount,
            BigDecimal taxableSubtotal,
            BigDecimal gstPercent,
            BigDecimal gstAmount,
            BigDecimal finalShippingCharge,
            BigDecimal freeShippingThreshold,
            boolean freeShippingQualified,
            int estimatedDays,
            LocalDate estimatedDeliveryDate,
            boolean liveCourierRatesUsed,
            boolean estimatedFallback,
            String pricingSource,
            List<WarehouseSplitQuote> warehouseShipments,
            List<ShippingMethodOption> availableMethods
    ) {}

    public record ShipmentCreateRequest(
            @NotBlank String orderId,
            String warehouseId,
            @Pattern(regexp = "^[1-9][0-9]{5}$") String pickupPincode,
            @NotBlank @Pattern(regexp = "^[1-9][0-9]{5}$") String deliveryPincode,
            String courierCode,
            String serviceType,
            double actualWeightKg,
            double volumetricWeightKg,
            double chargeableWeightKg,
            double shippingCost,
            boolean isCod,
            String idempotencyKey
    ) {}

    public record NdrRtoActionRequest(
            @NotBlank String reason,
            String action, // REATTEMPT, RTO, UPDATE_ADDRESS
            String notes
    ) {}

    public record ReversePickupRequest(
            @NotBlank String reason,
            @Pattern(regexp = "^[1-9][0-9]{5}$") String pickupPincode,
            String returnWarehouseId
    ) {}
}
