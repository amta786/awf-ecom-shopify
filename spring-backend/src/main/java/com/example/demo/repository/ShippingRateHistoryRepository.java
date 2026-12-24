package com.example.demo.repository;

import com.example.demo.model.ShippingRateHistoryEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingRateHistoryRepository extends JpaRepository<ShippingRateHistoryEntity, UUID> {
    List<ShippingRateHistoryEntity> findTop100ByOrderByCreatedAtDesc();
}
