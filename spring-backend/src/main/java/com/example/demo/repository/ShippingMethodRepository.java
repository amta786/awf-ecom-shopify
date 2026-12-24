package com.example.demo.repository;

import com.example.demo.model.ShippingMethodEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingMethodRepository extends JpaRepository<ShippingMethodEntity, UUID> {
    Optional<ShippingMethodEntity> findByMethodCodeIgnoreCase(String methodCode);
    List<ShippingMethodEntity> findByIsActiveTrueOrderByPriorityOrderAsc();
}
