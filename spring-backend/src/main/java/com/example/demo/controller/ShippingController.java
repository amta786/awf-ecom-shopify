package com.example.demo.controller;

import com.example.demo.model.ShippingMethodEntity;
import com.example.demo.model.WarehouseEntity;
import com.example.demo.repository.ShippingMethodRepository;
import com.example.demo.repository.WarehouseRepository;
import com.example.demo.shipping.dto.ShippingDtos;
import com.example.demo.shipping.service.PincodeServiceabilityService;
import com.example.demo.shipping.service.ShippingCalculationService;
import com.example.demo.shipping.service.ShippingSecurityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/api/shipping", "/api/v1/shipping"})
@Tag(name = "Shipping Engine", description = "Indian PIN code serviceability, volumetric shipping calculation, and courier discovery")
public class ShippingController {

    private final PincodeServiceabilityService pincodeServiceabilityService;
    private final ShippingCalculationService shippingCalculationService;
    private final ShippingMethodRepository shippingMethodRepository;
    private final WarehouseRepository warehouseRepository;
    private final ShippingSecurityService shippingSecurityService;

    public ShippingController(
            PincodeServiceabilityService pincodeServiceabilityService,
            ShippingCalculationService shippingCalculationService,
            ShippingMethodRepository shippingMethodRepository,
            WarehouseRepository warehouseRepository,
            ShippingSecurityService shippingSecurityService) {
        this.pincodeServiceabilityService = pincodeServiceabilityService;
        this.shippingCalculationService = shippingCalculationService;
        this.shippingMethodRepository = shippingMethodRepository;
        this.warehouseRepository = warehouseRepository;
        this.shippingSecurityService = shippingSecurityService;
    }

    @PostMapping("/check-pincode")
    @Operation(summary = "Validate 6-digit Indian PIN code and discover serviceable couriers")
    public ResponseEntity<?> checkPincode(
            @Valid @RequestBody ShippingDtos.PincodeCheckRequest request,
            HttpServletRequest httpRequest) {
        String clientIp = extractClientKey(httpRequest);
        if (!shippingSecurityService.allowPincodeRequest(clientIp, 90)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "message", "Rate limit exceeded for PIN code validation. Please wait a minute."));
        }
        boolean isCod = "cod".equalsIgnoreCase(request.paymentMethod());
        BigDecimal weight = request.weightKg() != null && request.weightKg() > 0
                ? BigDecimal.valueOf(request.weightKg())
                : BigDecimal.ONE;
        ShippingDtos.PincodeServiceabilityResponse response = pincodeServiceabilityService.checkServiceability(
                request.pincode(),
                request.pickupPincode(),
                weight,
                isCod
        );
        return ResponseEntity.ok(response);
    }

    @GetMapping("/serviceability/{pincode}")
    @Operation(summary = "Check PIN code serviceability via path parameter")
    public ResponseEntity<?> getServiceability(
            @PathVariable String pincode,
            @RequestParam(required = false) String pickupPincode,
            @RequestParam(required = false, defaultValue = "1.0") Double weightKg,
            @RequestParam(required = false, defaultValue = "prepaid") String paymentMethod,
            HttpServletRequest httpRequest) {
        String clientIp = extractClientKey(httpRequest);
        if (!shippingSecurityService.allowPincodeRequest(clientIp, 90)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "message", "Rate limit exceeded for PIN code validation."));
        }
        ShippingDtos.PincodeServiceabilityResponse response = pincodeServiceabilityService.checkServiceability(
                pincode,
                pickupPincode,
                BigDecimal.valueOf(Math.max(0.1, weightKg)),
                "cod".equalsIgnoreCase(paymentMethod)
        );
        if (!response.valid()) {
            return ResponseEntity.badRequest().body(response);
        }
        return ResponseEntity.ok(response);
    }

    @PostMapping("/calculate")
    @Operation(summary = "Calculate centralized multi-warehouse volumetric shipping charges with GST and free-shipping rules")
    public ResponseEntity<?> calculateShipping(@Valid @RequestBody ShippingDtos.ShippingCalculationRequest request) {
        try {
            ShippingDtos.ShippingCalculationResponse response = shippingCalculationService.calculateShipping(request);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", ex.getMessage()));
        }
    }

    @GetMapping("/estimate")
    @Operation(summary = "Quick shipping charge & ETA estimate for product detail or cart drawer")
    public ResponseEntity<?> quickEstimate(
            @RequestParam String deliveryPincode,
            @RequestParam(required = false) String pickupPincode,
            @RequestParam(required = false, defaultValue = "1.0") Double weightKg,
            @RequestParam(required = false, defaultValue = "20") Double lengthCm,
            @RequestParam(required = false, defaultValue = "15") Double widthCm,
            @RequestParam(required = false, defaultValue = "10") Double heightCm,
            @RequestParam(required = false, defaultValue = "499.0") Double orderSubtotal,
            @RequestParam(required = false, defaultValue = "0.0") Double discountApplied,
            @RequestParam(required = false, defaultValue = "prepaid") String paymentMethod,
            @RequestParam(required = false, defaultValue = "STANDARD") String shipmentType) {
        try {
            ShippingDtos.CartShippingItem syntheticItem = new ShippingDtos.CartShippingItem(
                    "estimate-item",
                    "EST-01",
                    "General",
                    1,
                    Math.max(0.1, weightKg),
                    Math.max(1.0, lengthCm),
                    Math.max(1.0, widthCm),
                    Math.max(1.0, heightCm),
                    Math.max(0.0, orderSubtotal)
            );
            ShippingDtos.ShippingCalculationRequest req = new ShippingDtos.ShippingCalculationRequest(
                    pickupPincode,
                    deliveryPincode,
                    List.of(syntheticItem),
                    orderSubtotal,
                    discountApplied,
                    paymentMethod,
                    shipmentType,
                    null,
                    null,
                    null,
                    null,
                    null
            );
            return ResponseEntity.ok(shippingCalculationService.calculateShipping(req));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", ex.getMessage()));
        }
    }

    @GetMapping("/methods")
    @Operation(summary = "List active shipping methods configured in PostgreSQL")
    public List<ShippingMethodEntity> getShippingMethods() {
        return shippingMethodRepository.findByIsActiveTrueOrderByPriorityOrderAsc();
    }

    @GetMapping("/warehouses")
    @Operation(summary = "List active fulfillment warehouses")
    public List<WarehouseEntity> listWarehouses() {
        return warehouseRepository.findByActiveTrueAndDeletedAtIsNull();
    }

    private static String extractClientKey(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return req.getRemoteAddr();
    }
}
