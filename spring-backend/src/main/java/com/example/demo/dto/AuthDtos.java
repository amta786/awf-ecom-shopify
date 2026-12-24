package com.example.demo.dto;

import com.example.demo.model.UserEntity;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            String id,
            @NotBlank String name,
            @NotBlank @Email String email,
            @NotBlank String password,
            String role,
            String avatar,
            String phone,
            String addresses) {}

    public record VerifyRequest(
            @NotBlank @Email String email,
            @NotBlank String password) {}

    public record VerifyResponse(boolean valid, UserEntity user) {}

    public record BenefitsUpdateRequest(
            Double totalSpent,
            String loyaltyTier,
            Double totalEarnedDelta) {}
}
