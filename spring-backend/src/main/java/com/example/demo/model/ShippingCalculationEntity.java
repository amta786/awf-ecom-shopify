package com.example.demo.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "shipping_calculations")
public class ShippingCalculationEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "order_id")
    private String orderId;

    @Column(name = "calculation_hash")
    private String calculationHash;

    @Column(name = "warehouse_id")
    private String warehouseId;

    @Column(name = "pickup_pincode", nullable = false)
    private String pickupPincode;

    @Column(name = "delivery_pincode", nullable = false)
    private String deliveryPincode;

    @Column(name = "shipping_method", nullable = false)
    private String shippingMethod;

    @Column(name = "courier_code")
    private String courierCode;

    @Column(name = "payment_method", nullable = false)
    private String paymentMethod;

    @Column(name = "actual_weight_kg", nullable = false, precision = 10, scale = 3)
    private BigDecimal actualWeightKg;

    @Column(name = "volumetric_weight_kg", nullable = false, precision = 10, scale = 3)
    private BigDecimal volumetricWeightKg;

    @Column(name = "chargeable_weight_kg", nullable = false, precision = 10, scale = 3)
    private BigDecimal chargeableWeightKg;

    @Column(name = "volumetric_divisor", nullable = false)
    private Integer volumetricDivisor = 5000;

    @Column(name = "base_rate", nullable = false, precision = 12, scale = 2)
    private BigDecimal baseRate;

    @Column(name = "additional_weight_charge", nullable = false, precision = 12, scale = 2)
    private BigDecimal additionalWeightCharge = BigDecimal.ZERO;

    @Column(name = "cod_charge", nullable = false, precision = 12, scale = 2)
    private BigDecimal codCharge = BigDecimal.ZERO;

    @Column(name = "fuel_surcharge", nullable = false, precision = 12, scale = 2)
    private BigDecimal fuelSurcharge = BigDecimal.ZERO;

    @Column(name = "remote_area_surcharge", nullable = false, precision = 12, scale = 2)
    private BigDecimal remoteAreaSurcharge = BigDecimal.ZERO;

    @Column(name = "other_fees", nullable = false, precision = 12, scale = 2)
    private BigDecimal otherFees = BigDecimal.ZERO;

    @Column(name = "shipping_discount", nullable = false, precision = 12, scale = 2)
    private BigDecimal shippingDiscount = BigDecimal.ZERO;

    @Column(name = "taxable_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal taxableAmount = BigDecimal.ZERO;

    @Column(name = "gst_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal gstAmount = BigDecimal.ZERO;

    @Column(name = "final_shipping_charge", nullable = false, precision = 12, scale = 2)
    private BigDecimal finalShippingCharge;

    @Column(name = "pricing_source", nullable = false)
    private String pricingSource = "CONFIGURED_FALLBACK_RULES";

    @Column(name = "is_estimated_fallback", nullable = false)
    private Boolean isEstimatedFallback = false;

    @Column(name = "breakdown_json", columnDefinition = "text")
    private String breakdownJson;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getCalculationHash() { return calculationHash; }
    public void setCalculationHash(String calculationHash) { this.calculationHash = calculationHash; }
    public String getWarehouseId() { return warehouseId; }
    public void setWarehouseId(String warehouseId) { this.warehouseId = warehouseId; }
    public String getPickupPincode() { return pickupPincode; }
    public void setPickupPincode(String pickupPincode) { this.pickupPincode = pickupPincode; }
    public String getDeliveryPincode() { return deliveryPincode; }
    public void setDeliveryPincode(String deliveryPincode) { this.deliveryPincode = deliveryPincode; }
    public String getShippingMethod() { return shippingMethod; }
    public void setShippingMethod(String shippingMethod) { this.shippingMethod = shippingMethod; }
    public String getCourierCode() { return courierCode; }
    public void setCourierCode(String courierCode) { this.courierCode = courierCode; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public BigDecimal getActualWeightKg() { return actualWeightKg; }
    public void setActualWeightKg(BigDecimal actualWeightKg) { this.actualWeightKg = actualWeightKg; }
    public BigDecimal getVolumetricWeightKg() { return volumetricWeightKg; }
    public void setVolumetricWeightKg(BigDecimal volumetricWeightKg) { this.volumetricWeightKg = volumetricWeightKg; }
    public BigDecimal getChargeableWeightKg() { return chargeableWeightKg; }
    public void setChargeableWeightKg(BigDecimal chargeableWeightKg) { this.chargeableWeightKg = chargeableWeightKg; }
    public Integer getVolumetricDivisor() { return volumetricDivisor; }
    public void setVolumetricDivisor(Integer volumetricDivisor) { this.volumetricDivisor = volumetricDivisor; }
    public BigDecimal getBaseRate() { return baseRate; }
    public void setBaseRate(BigDecimal baseRate) { this.baseRate = baseRate; }
    public BigDecimal getAdditionalWeightCharge() { return additionalWeightCharge; }
    public void setAdditionalWeightCharge(BigDecimal additionalWeightCharge) { this.additionalWeightCharge = additionalWeightCharge; }
    public BigDecimal getCodCharge() { return codCharge; }
    public void setCodCharge(BigDecimal codCharge) { this.codCharge = codCharge; }
    public BigDecimal getFuelSurcharge() { return fuelSurcharge; }
    public void setFuelSurcharge(BigDecimal fuelSurcharge) { this.fuelSurcharge = fuelSurcharge; }
    public BigDecimal getRemoteAreaSurcharge() { return remoteAreaSurcharge; }
    public void setRemoteAreaSurcharge(BigDecimal remoteAreaSurcharge) { this.remoteAreaSurcharge = remoteAreaSurcharge; }
    public BigDecimal getOtherFees() { return otherFees; }
    public void setOtherFees(BigDecimal otherFees) { this.otherFees = otherFees; }
    public BigDecimal getShippingDiscount() { return shippingDiscount; }
    public void setShippingDiscount(BigDecimal shippingDiscount) { this.shippingDiscount = shippingDiscount; }
    public BigDecimal getTaxableAmount() { return taxableAmount; }
    public void setTaxableAmount(BigDecimal taxableAmount) { this.taxableAmount = taxableAmount; }
    public BigDecimal getGstAmount() { return gstAmount; }
    public void setGstAmount(BigDecimal gstAmount) { this.gstAmount = gstAmount; }
    public BigDecimal getFinalShippingCharge() { return finalShippingCharge; }
    public void setFinalShippingCharge(BigDecimal finalShippingCharge) { this.finalShippingCharge = finalShippingCharge; }
    public String getPricingSource() { return pricingSource; }
    public void setPricingSource(String pricingSource) { this.pricingSource = pricingSource; }
    public Boolean getIsEstimatedFallback() { return isEstimatedFallback; }
    public void setIsEstimatedFallback(Boolean isEstimatedFallback) { this.isEstimatedFallback = isEstimatedFallback; }
    public String getBreakdownJson() { return breakdownJson; }
    public void setBreakdownJson(String breakdownJson) { this.breakdownJson = breakdownJson; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
