package com.example.demo.repository;

import com.example.demo.model.ShippingCalculationEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingCalculationRepository extends JpaRepository<ShippingCalculationEntity, UUID> {
    Optional<ShippingCalculationEntity> findTopByOrderIdOrderByCreatedAtDesc(String orderId);
    List<ShippingCalculationEntity> findTop50ByOrderByCreatedAtDesc();
}
