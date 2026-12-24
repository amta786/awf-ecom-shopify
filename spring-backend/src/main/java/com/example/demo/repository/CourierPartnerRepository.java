package com.example.demo.repository;

import com.example.demo.model.CourierPartnerEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CourierPartnerRepository extends JpaRepository<CourierPartnerEntity, UUID> {
    Optional<CourierPartnerEntity> findByCourierCodeIgnoreCase(String courierCode);
    List<CourierPartnerEntity> findByIsEnabledTrueOrderByPriorityRankAsc();
}
