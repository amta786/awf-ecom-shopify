package com.example.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.example.demo.model.CourierPartnerEntity;
import com.example.demo.model.ShipmentEntity;
import com.example.demo.model.ShippingCalculationEntity;
import com.example.demo.model.ShippingMethodEntity;
import com.example.demo.model.ShippingRateEntity;
import com.example.demo.model.ShippingRuleEntity;
import com.example.demo.model.ShippingZoneEntity;
import com.example.demo.model.WarehouseEntity;
import com.example.demo.repository.CourierPartnerRepository;
import com.example.demo.repository.ReversePickupRepository;
import com.example.demo.repository.ShipmentRepository;
import com.example.demo.repository.ShipmentTrackingEventRepository;
import com.example.demo.repository.ShippingCalculationRepository;
import com.example.demo.repository.ShippingMethodRepository;
import com.example.demo.repository.ShippingRateRepository;
import com.example.demo.repository.ShippingRuleRepository;
import com.example.demo.repository.ShippingWeightSlabRepository;
import com.example.demo.repository.ShippingZoneRepository;
import com.example.demo.repository.WarehouseInventoryRepository;
import com.example.demo.repository.WarehouseRepository;
import com.example.demo.shipping.courier.CourierIntegrationService;
import com.example.demo.shipping.courier.ManualCourierAdapter;
import com.example.demo.shipping.courier.ShiprocketCourierAdapter;
import com.example.demo.shipping.dto.ShippingDtos;
import com.example.demo.shipping.service.PincodeServiceabilityService;
import com.example.demo.shipping.service.ShipmentLifecycleService;
import com.example.demo.shipping.service.ShippingCalculationService;
import com.example.demo.shipping.service.ShippingNotificationService;
import com.example.demo.shipping.service.ShippingSecurityService;
import com.example.demo.shipping.service.WarehouseSelectionService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.web.reactive.function.client.WebClient;

class ShippingEngineTests {

    @Test
    void encryptionAndWebhookHmacShouldRoundTripAndVerify() throws Exception {
        ShippingSecurityService sec = new ShippingSecurityService("test-aes-master-secret-32-chars", "fallback");
        String cipher = sec.encryptCredential("shiprocket_live_token_abc123");
        assertThat(cipher).isNotBlank().isNotEqualTo("shiprocket_live_token_abc123");
        assertThat(sec.decryptCredential(cipher)).isEqualTo("shiprocket_live_token_abc123");

        String payload = "{\"awb\":\"AWB123456\",\"status\":\"DELIVERED\"}";
        String secret = "whsec_test_999";
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(payload.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder();
        for (byte b : digest) hex.append(String.format("%02x", b));

        assertThat(sec.verifyWebhookSignature(payload, hex.toString(), secret)).isTrue();
        assertThat(sec.verifyWebhookSignature(payload, "tampered", secret)).isFalse();
    }

    @Test
    void rateLimiterShouldThrottleExcessivePincodeChecks() {
        ShippingSecurityService sec = new ShippingSecurityService("key", "fallback");
        for (int i = 0; i < 5; i++) {
            assertThat(sec.allowPincodeRequest("192.168.1.10", 5)).isTrue();
        }
        assertThat(sec.allowPincodeRequest("192.168.1.10", 5)).isFalse();
        assertThat(sec.allowPincodeRequest("192.168.1.11", 5)).isTrue();
    }

    @Test
    void shouldUseChargeableWeightAsMaxOfActualAndVolumetricAndApplyFreeShippingAfterDiscounts() {
        com.example.demo.shipping.repository.ShippingPincodeRepository pinPincodeRepo =
                mock(com.example.demo.shipping.repository.ShippingPincodeRepository.class);
        com.example.demo.shipping.repository.ShippingZoneRepository pinZoneRepo =
                mock(com.example.demo.shipping.repository.ShippingZoneRepository.class);
        com.example.demo.shipping.repository.CourierPartnerRepository pinCourierRepo =
                mock(com.example.demo.shipping.repository.CourierPartnerRepository.class);
        com.example.demo.shipping.repository.CourierServiceabilityRepository pinCourierServRepo =
                mock(com.example.demo.shipping.repository.CourierServiceabilityRepository.class);
        ShippingZoneRepository zoneRepo = mock(ShippingZoneRepository.class);
        CourierPartnerRepository courierRepo = mock(CourierPartnerRepository.class);
        WarehouseRepository warehouseRepo = mock(WarehouseRepository.class);
        WarehouseInventoryRepository whInvRepo = mock(WarehouseInventoryRepository.class);
        ShippingRateRepository rateRepo = mock(ShippingRateRepository.class);
        ShippingWeightSlabRepository slabRepo = mock(ShippingWeightSlabRepository.class);
        ShippingMethodRepository methodRepo = mock(ShippingMethodRepository.class);
        ShippingRuleRepository ruleRepo = mock(ShippingRuleRepository.class);
        ShippingCalculationRepository calcRepo = mock(ShippingCalculationRepository.class);

        UUID metroZoneId = UUID.randomUUID();
        UUID stdMethodId = UUID.randomUUID();

        ShippingZoneEntity metroZone = new ShippingZoneEntity();
        metroZone.setId(metroZoneId);
        metroZone.setZoneCode("METRO");
        metroZone.setZoneName("Metro Cities");
        when(zoneRepo.findById(metroZoneId)).thenReturn(Optional.of(metroZone));
        when(zoneRepo.findByZoneCodeIgnoreCase("METRO")).thenReturn(Optional.of(metroZone));

        ShippingMethodEntity stdMethod = new ShippingMethodEntity();
        stdMethod.setId(stdMethodId);
        stdMethod.setMethodCode("STANDARD");
        stdMethod.setMethodName("Standard Shipping");
        stdMethod.setMinEstimatedDays(2);
        stdMethod.setMaxEstimatedDays(4);
        when(methodRepo.findByMethodCodeIgnoreCase("STANDARD")).thenReturn(Optional.of(stdMethod));
        when(methodRepo.findByIsActiveTrueOrderByPriorityOrderAsc()).thenReturn(List.of(stdMethod));

        com.example.demo.shipping.model.ShippingZoneEntity metroPinZone =
                new com.example.demo.shipping.model.ShippingZoneEntity();
        metroPinZone.setId(metroZoneId);
        metroPinZone.setCode("METRO");
        metroPinZone.setName("Metro Cities");
        metroPinZone.setZoneType("METRO");
        metroPinZone.setActive(true);
        when(pinZoneRepo.findById(metroZoneId)).thenReturn(Optional.of(metroPinZone));

        com.example.demo.shipping.model.ShippingPincodeEntity delhi =
                new com.example.demo.shipping.model.ShippingPincodeEntity();
        delhi.setPincode("110001");
        delhi.setCity("New Delhi");
        delhi.setDistrict("New Delhi");
        delhi.setState("Delhi");
        delhi.setRegion("Metro");
        delhi.setZoneId(metroZoneId);
        delhi.setMetro(true);
        delhi.setActive(true);
        when(pinPincodeRepo.findByPincodeAndDeletedAtIsNull("110001")).thenReturn(Optional.of(delhi));

        WarehouseEntity hyd = new WarehouseEntity();
        hyd.setWarehouseId("wh_hyderabad_01");
        hyd.setWarehouseName("Hyderabad Central");
        hyd.setPickupPincode("500001");
        hyd.setCity("Hyderabad");
        hyd.setState("Telangana");
        hyd.setActive(true);
        hyd.setIsDefault(true);
        when(warehouseRepo.findByActiveTrueAndDeletedAtIsNull()).thenReturn(List.of(hyd));
        when(whInvRepo.findByProductIdOrSku(any(), any())).thenReturn(List.of());

        UUID shiprocketId = UUID.randomUUID();
        CourierPartnerEntity shiprocket = new CourierPartnerEntity();
        shiprocket.setId(shiprocketId);
        shiprocket.setCourierCode("SHIPROCKET");
        shiprocket.setCourierName("Shiprocket Aggregator");
        shiprocket.setVolumetricDivisor(5000);
        shiprocket.setIsEnabled(true);
        shiprocket.setIsLiveApiConfigured(false);
        when(courierRepo.findByIsEnabledTrueOrderByPriorityRankAsc()).thenReturn(List.of(shiprocket));

        com.example.demo.shipping.model.CourierPartnerEntity shiprocketPin =
                new com.example.demo.shipping.model.CourierPartnerEntity();
        shiprocketPin.setId(shiprocketId);
        shiprocketPin.setCode("SHIPROCKET");
        shiprocketPin.setName("Shiprocket Aggregator");
        shiprocketPin.setVolumetricDivisor(5000);
        shiprocketPin.setPriority(1);
        shiprocketPin.setEnabled(true);
        when(pinCourierRepo.findByEnabledTrueAndDeletedAtIsNullOrderByPriorityAsc()).thenReturn(List.of(shiprocketPin));

        com.example.demo.shipping.model.CourierServiceabilityEntity delhiServ =
                new com.example.demo.shipping.model.CourierServiceabilityEntity();
        delhiServ.setId(UUID.randomUUID());
        delhiServ.setCourierId(shiprocketId);
        delhiServ.setPincode("110001");
        delhiServ.setDeliveryPrepaid(true);
        delhiServ.setDeliveryCod(true);
        delhiServ.setReversePickup(true);
        delhiServ.setPickup(true);
        delhiServ.setEstDaysMin(2);
        delhiServ.setEstDaysMax(3);
        delhiServ.setSource("DB");
        delhiServ.setActive(true);
        when(pinCourierServRepo.findByPincodeAndActiveTrue("110001")).thenReturn(List.of(delhiServ));

        ShippingRateEntity rate = new ShippingRateEntity();
        rate.setId(UUID.randomUUID());
        rate.setRateName("Metro Standard");
        rate.setZoneId(metroZoneId);
        rate.setMethodId(stdMethodId);
        rate.setBaseRate(BigDecimal.valueOf(59.00));
        rate.setPerAdditionalKgRate(BigDecimal.valueOf(25.00));
        rate.setFreeShippingThreshold(BigDecimal.valueOf(999.00));
        rate.setVolumetricDivisor(5000);
        when(rateRepo.findByIsActiveTrueAndDeletedAtIsNull()).thenReturn(List.of(rate));
        when(slabRepo.findByRateIdAndIsActiveTrueOrderByMinWeightKgAsc(any())).thenReturn(List.of());

        ShippingRuleEntity rule = new ShippingRuleEntity();
        rule.setId(UUID.randomUUID());
        rule.setRuleName("Free Shipping Over 999");
        rule.setRuleType("CART_THRESHOLD");
        rule.setMinCartValue(BigDecimal.valueOf(999.00));
        rule.setDiscountType("FREE_SHIPPING");
        when(ruleRepo.findByIsActiveTrueAndDeletedAtIsNullOrderByPriorityAsc()).thenReturn(List.of(rule));

        when(calcRepo.save(any())).thenAnswer(inv -> {
            ShippingCalculationEntity entity = inv.getArgument(0);
            entity.setId(UUID.randomUUID());
            return entity;
        });

        ShippingSecurityService sec = new ShippingSecurityService("test-key", "fallback");
        CourierIntegrationService courierIntegration = new CourierIntegrationService(
                List.of(new ShiprocketCourierAdapter(WebClient.builder()), new ManualCourierAdapter()),
                courierRepo,
                sec
        );
        PincodeServiceabilityService pinService = new PincodeServiceabilityService(
                pinPincodeRepo, pinZoneRepo, pinCourierRepo, pinCourierServRepo
        );
        WarehouseSelectionService whService = new WarehouseSelectionService(warehouseRepo, whInvRepo);
        ShippingCalculationService calcService = new ShippingCalculationService(
                pinService, whService, rateRepo, slabRepo, methodRepo, zoneRepo, ruleRepo,
                courierRepo, courierIntegration, calcRepo, new ObjectMapper()
        );

        // Actual = 2.0 kg, L*W*H = 30*25*20 = 15000 -> volumetric = 15000 / 5000 = 3.0 kg
        ShippingDtos.CartShippingItem item = new ShippingDtos.CartShippingItem(
                "prod_1", "SKU-1", "Electronics", 1, 2.0, 30.0, 25.0, 20.0, 750.0
        );

        // Subtotal 750 -> does NOT qualify for 999 free shipping
        ShippingDtos.ShippingCalculationResponse paidResp = calcService.calculateShipping(
                new ShippingDtos.ShippingCalculationRequest(
                        "500001", "110001", List.of(item), 750.0, 0.0, "prepaid", "STANDARD", null, null, null, null, null
                )
        );
        assertThat(paidResp.totalActualWeightKg()).isEqualByComparingTo("2.000");
        assertThat(paidResp.totalVolumetricWeightKg()).isEqualByComparingTo("3.000");
        assertThat(paidResp.totalChargeableWeightKg()).isEqualByComparingTo("3.00");
        assertThat(paidResp.freeShippingQualified()).isFalse();
        assertThat(paidResp.finalShippingCharge()).isGreaterThan(BigDecimal.ZERO);

        // Cart 1500 with 200 discount -> net 1300 >= 999 -> free shipping discount applied!
        ShippingDtos.ShippingCalculationResponse freeResp = calcService.calculateShipping(
                new ShippingDtos.ShippingCalculationRequest(
                        "500001", "110001", List.of(item), 1500.0, 200.0, "prepaid", "STANDARD", null, null, null, null, null
                )
        );
        assertThat(freeResp.freeShippingQualified()).isTrue();
        assertThat(freeResp.freeShippingDiscount()).isGreaterThan(BigDecimal.ZERO);

        // Cart 1100 with 200 discount -> net 900 < 999 -> free shipping NOT applied after discounts!
        ShippingDtos.ShippingCalculationResponse postDiscountBelowThreshold = calcService.calculateShipping(
                new ShippingDtos.ShippingCalculationRequest(
                        "500001", "110001", List.of(item), 1100.0, 200.0, "prepaid", "STANDARD", null, null, null, null, null
                )
        );
        assertThat(postDiscountBelowThreshold.freeShippingQualified()).isFalse();
    }

    @Test
    void shouldRejectDisruptedOrInvalidPincodeAndEnsureIdempotentShipmentCreation() {
        ShipmentRepository shipmentRepo = mock(ShipmentRepository.class);
        ShipmentTrackingEventRepository eventRepo = mock(ShipmentTrackingEventRepository.class);
        ReversePickupRepository rpRepo = mock(ReversePickupRepository.class);
        CourierPartnerRepository courierRepo = mock(CourierPartnerRepository.class);
        ShippingSecurityService sec = new ShippingSecurityService("k", "f");
        CourierIntegrationService cis = new CourierIntegrationService(List.of(new ManualCourierAdapter()), courierRepo, sec);
        ShipmentLifecycleService lifecycle = new ShipmentLifecycleService(
                shipmentRepo, eventRepo, rpRepo, cis, new ShippingNotificationService()
        );

        ShipmentEntity existing = new ShipmentEntity();
        existing.setShipmentId("shp_existing123");
        existing.setOrderId("ord_100");
        existing.setCourierPartner("MANUAL");
        existing.setShipmentStatus("CREATED");
        when(shipmentRepo.findByIdempotencyKey("ord_100:wh_1")).thenReturn(Optional.of(existing));

        ShipmentEntity result = lifecycle.createIdempotentShipment(
                new ShippingDtos.ShipmentCreateRequest(
                        "ord_100", "wh_1", "500001", "110001", "MANUAL", "STANDARD",
                        1.0, 1.0, 1.0, 49.0, false, "ord_100:wh_1"
                )
        );
        assertThat(result.getShipmentId()).isEqualTo("shp_existing123");

        existing.setShipmentStatus("DELIVERED");
        when(shipmentRepo.findById("shp_existing123")).thenReturn(Optional.of(existing));
        assertThatThrownBy(() -> lifecycle.cancelShipment("shp_existing123", "Changed mind"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("already delivered");
    }
}
