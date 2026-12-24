package com.example.demo.shipping.repository;

import com.example.demo.shipping.model.ShippingZoneEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingZoneRepository extends JpaRepository<ShippingZoneEntity, UUID> {
    Optional<ShippingZoneEntity> findByCodeAndDeletedAtIsNull(String code);
    List<ShippingZoneEntity> findByDeletedAtIsNullOrderByCodeAsc();
}
