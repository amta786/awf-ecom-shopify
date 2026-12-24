package com.example.demo.shipping.controller;

import com.example.demo.shipping.dto.PincodeCheckRequest;
import com.example.demo.shipping.dto.PincodeServiceability;
import com.example.demo.shipping.engine.PincodeFormat;
import com.example.demo.shipping.service.PincodeServiceabilityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/shipping")
@Tag(name = "Shipping - PIN code serviceability")
public class PincodeController {

    private final PincodeServiceabilityService service;

    public PincodeController(PincodeServiceabilityService service) {
        this.service = service;
    }

    @PostMapping("/check-pincode")
    @Operation(summary = "Validate a PIN code and return serviceability, COD/prepaid/reverse-pickup availability and ETA")
    public PincodeServiceability checkPincode(@Valid @RequestBody PincodeCheckRequest request) {
        return service.check(PincodeFormat.require(request.pincode(), "pincode"));
    }

    @GetMapping("/serviceability/{pincode}")
    @Operation(summary = "Serviceability for a PIN code (same data as check-pincode)")
    public PincodeServiceability serviceability(@PathVariable String pincode) {
        return service.check(PincodeFormat.require(pincode, "pincode"));
    }
}
