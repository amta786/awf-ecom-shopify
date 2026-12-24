package com.example.demo.shipping.dto;

import java.util.List;

public record PincodeImportResult(int totalRows, int inserted, int updated, int skipped,
                                  boolean dryRun, boolean applied, List<RowError> errors) {
    public record RowError(int row, String pincode, String message) {}
}
