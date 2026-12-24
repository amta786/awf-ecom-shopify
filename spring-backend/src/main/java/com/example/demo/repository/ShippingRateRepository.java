package com.example.demo.repository;

import com.example.demo.model.ShippingRateEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingRateRepository extends JpaRepository<ShippingRateEntity, UUID> {
    List<ShippingRateEntity> findByIsActiveTrueAndDeletedAtIsNull();
    List<ShippingRateEntity> findByDeletedAtIsNullOrderByCreatedAtDesc();
}
