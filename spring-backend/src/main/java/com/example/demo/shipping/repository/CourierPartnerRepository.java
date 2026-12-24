package com.example.demo.shipping.repository;

import com.example.demo.shipping.model.CourierPartnerEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CourierPartnerRepository extends JpaRepository<CourierPartnerEntity, UUID> {
    List<CourierPartnerEntity> findByEnabledTrueAndDeletedAtIsNullOrderByPriorityAsc();
    Optional<CourierPartnerEntity> findByCodeAndDeletedAtIsNull(String code);
}
