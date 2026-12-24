package com.example.demo.repository;

import com.example.demo.model.ShippingWeightSlabEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingWeightSlabRepository extends JpaRepository<ShippingWeightSlabEntity, UUID> {
    List<ShippingWeightSlabEntity> findByRateIdAndIsActiveTrueOrderByMinWeightKgAsc(UUID rateId);
    List<ShippingWeightSlabEntity> findByIsActiveTrueOrderByMinWeightKgAsc();
}
