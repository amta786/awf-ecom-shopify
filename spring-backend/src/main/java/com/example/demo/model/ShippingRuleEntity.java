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
@Table(name = "shipping_rules")
public class ShippingRuleEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "rule_name", nullable = false)
    private String ruleName;

    @Column(name = "rule_type", nullable = false)
    private String ruleType;

    @Column(name = "discount_type", nullable = false)
    private String discountType = "FREE_SHIPPING";

    @Column(name = "discount_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountValue = BigDecimal.valueOf(100.00);

    @Column(name = "min_cart_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal minCartValue = BigDecimal.valueOf(999.00);

    @Column(name = "applies_after_discounts", nullable = false)
    private Boolean appliesAfterDiscounts = true;

    @Column(name = "prepaid_only", nullable = false)
    private Boolean prepaidOnly = false;

    @Column(name = "target_products_json", columnDefinition = "text")
    private String targetProductsJson;

    @Column(name = "target_categories_json", columnDefinition = "text")
    private String targetCategoriesJson;

    @Column(name = "target_pincodes_json", columnDefinition = "text")
    private String targetPincodesJson;

    @Column(name = "target_zones_json", columnDefinition = "text")
    private String targetZonesJson;

    @Column(name = "membership_tiers_json", columnDefinition = "text")
    private String membershipTiersJson;

    @Column(name = "promo_code")
    private String promoCode;

    @Column(name = "valid_from", nullable = false)
    private OffsetDateTime validFrom = OffsetDateTime.now();

    @Column(name = "valid_to")
    private OffsetDateTime validTo;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @Column(name = "priority", nullable = false)
    private Integer priority = 1;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getRuleName() { return ruleName; }
    public void setRuleName(String ruleName) { this.ruleName = ruleName; }
    public String getRuleType() { return ruleType; }
    public void setRuleType(String ruleType) { this.ruleType = ruleType; }
    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }
    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal discountValue) { this.discountValue = discountValue; }
    public BigDecimal getMinCartValue() { return minCartValue; }
    public void setMinCartValue(BigDecimal minCartValue) { this.minCartValue = minCartValue; }
    public Boolean getAppliesAfterDiscounts() { return appliesAfterDiscounts; }
    public void setAppliesAfterDiscounts(Boolean appliesAfterDiscounts) { this.appliesAfterDiscounts = appliesAfterDiscounts; }
    public Boolean getPrepaidOnly() { return prepaidOnly; }
    public void setPrepaidOnly(Boolean prepaidOnly) { this.prepaidOnly = prepaidOnly; }
    public String getTargetProductsJson() { return targetProductsJson; }
    public void setTargetProductsJson(String targetProductsJson) { this.targetProductsJson = targetProductsJson; }
    public String getTargetCategoriesJson() { return targetCategoriesJson; }
    public void setTargetCategoriesJson(String targetCategoriesJson) { this.targetCategoriesJson = targetCategoriesJson; }
    public String getTargetPincodesJson() { return targetPincodesJson; }
    public void setTargetPincodesJson(String targetPincodesJson) { this.targetPincodesJson = targetPincodesJson; }
    public String getTargetZonesJson() { return targetZonesJson; }
    public void setTargetZonesJson(String targetZonesJson) { this.targetZonesJson = targetZonesJson; }
    public String getMembershipTiersJson() { return membershipTiersJson; }
    public void setMembershipTiersJson(String membershipTiersJson) { this.membershipTiersJson = membershipTiersJson; }
    public String getPromoCode() { return promoCode; }
    public void setPromoCode(String promoCode) { this.promoCode = promoCode; }
    public OffsetDateTime getValidFrom() { return validFrom; }
    public void setValidFrom(OffsetDateTime validFrom) { this.validFrom = validFrom; }
    public OffsetDateTime getValidTo() { return validTo; }
    public void setValidTo(OffsetDateTime validTo) { this.validTo = validTo; }
    public Boolean getIsActive() { return isActive; }
    public void setIsActive(Boolean isActive) { this.isActive = isActive; }
    public Integer getPriority() { return priority; }
    public void setPriority(Integer priority) { this.priority = priority; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
    public OffsetDateTime getDeletedAt() { return deletedAt; }
    public void setDeletedAt(OffsetDateTime deletedAt) { this.deletedAt = deletedAt; }
}
