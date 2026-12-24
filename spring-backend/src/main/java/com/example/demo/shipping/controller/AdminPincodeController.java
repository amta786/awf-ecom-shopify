package com.example.demo.shipping.controller;

import com.example.demo.shipping.dto.PincodeImportResult;
import com.example.demo.shipping.service.PincodeImportService;
import com.example.demo.shipping.service.ShippingAuditService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/admin/shipping")
@Tag(name = "Shipping admin")
public class AdminPincodeController {

    private final PincodeImportService importService;

    public AdminPincodeController(PincodeImportService importService) {
        this.importService = importService;
    }

    @PostMapping(value = "/pincodes/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Bulk import PIN code master data from CSV (dryRun to validate only; strict aborts on any bad row)")
    public PincodeImportResult importPincodes(@RequestParam("file") MultipartFile file,
                                              @RequestParam(defaultValue = "false") boolean dryRun,
                                              @RequestParam(defaultValue = "true") boolean strict,
                                              HttpServletRequest request) throws IOException {
        return importService.importCsv(file.getInputStream(), dryRun, strict, ShippingAuditService.resolveActor(request));
    }
}
