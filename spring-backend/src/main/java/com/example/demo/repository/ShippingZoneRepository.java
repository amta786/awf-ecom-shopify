package com.example.demo.repository;

import com.example.demo.model.ShippingZoneEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingZoneRepository extends JpaRepository<ShippingZoneEntity, UUID> {
    Optional<ShippingZoneEntity> findByZoneCodeIgnoreCase(String zoneCode);
    List<ShippingZoneEntity> findByDeletedAtIsNullOrderByZoneCodeAsc();
}
