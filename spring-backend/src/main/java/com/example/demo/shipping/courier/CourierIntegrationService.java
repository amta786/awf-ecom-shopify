package com.example.demo.shipping.courier;

import com.example.demo.model.CourierPartnerEntity;
import com.example.demo.repository.CourierPartnerRepository;
import com.example.demo.shipping.service.ShippingSecurityService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class CourierIntegrationService {

    private final Map<String, CourierPartnerAdapter> adapters;
    private final CourierPartnerRepository courierPartnerRepository;
    private final ShippingSecurityService securityService;

    public CourierIntegrationService(
            List<CourierPartnerAdapter> adapterList,
            CourierPartnerRepository courierPartnerRepository,
            ShippingSecurityService securityService) {
        this.adapters = adapterList.stream()
                .collect(Collectors.toMap(a -> a.getCourierCode().toUpperCase(), Function.identity()));
        this.courierPartnerRepository = courierPartnerRepository;
        this.securityService = securityService;
    }

    public CourierPartnerAdapter resolveAdapter(String courierCode) {
        if (courierCode == null || courierCode.isBlank()) {
            return adapters.getOrDefault("SHIPROCKET", adapters.get("MANUAL"));
        }
        String normalized = courierCode.trim().toUpperCase().replace(" ", "_");
        if (adapters.containsKey(normalized)) {
            return adapters.get(normalized);
        }
        if (normalized.contains("DELHIVERY")) return adapters.get("DELHIVERY");
        if (normalized.contains("BLUEDART") || normalized.contains("BLUE_DART")) return adapters.get("BLUEDART");
        if (normalized.contains("ECOM")) return adapters.get("ECOM_EXPRESS");
        if (normalized.contains("SHIPROCKET")) return adapters.get("SHIPROCKET");
        return adapters.getOrDefault("MANUAL", adapters.values().iterator().next());
    }

    public Optional<CourierPartnerAdapter.ServiceabilityResult> fetchLiveCourierQuote(
            CourierPartnerEntity partner,
            String pickupPincode,
            String deliveryPincode,
            BigDecimal chargeableWeightKg,
            boolean cod) {
        if (partner == null || !Boolean.TRUE.equals(partner.getIsEnabled())) {
            return Optional.empty();
        }
        CourierPartnerAdapter adapter = resolveAdapter(partner.getCourierCode());
        String key = securityService.decryptCredential(partner.getEncryptedApiKey());
        String secret = securityService.decryptCredential(partner.getEncryptedApiSecret());
        return adapter.checkServiceabilityAndRate(partner, key, secret, pickupPincode, deliveryPincode, chargeableWeightKg, cod);
    }

    public CourierPartnerAdapter.ShipmentDispatchResult dispatchShipment(
            String courierCode,
            CourierPartnerAdapter.ShipmentDispatchRequest request) {
        CourierPartnerEntity partner = courierPartnerRepository.findByCourierCodeIgnoreCase(courierCode).orElse(null);
        CourierPartnerAdapter adapter = resolveAdapter(courierCode);
        String key = partner != null ? securityService.decryptCredential(partner.getEncryptedApiKey()) : null;
        String secret = partner != null ? securityService.decryptCredential(partner.getEncryptedApiSecret()) : null;
        return adapter.createShipment(partner, key, secret, request);
    }
}
