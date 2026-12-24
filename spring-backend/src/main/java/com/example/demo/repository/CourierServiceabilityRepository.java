package com.example.demo.repository;

import com.example.demo.model.CourierServiceabilityEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CourierServiceabilityRepository extends JpaRepository<CourierServiceabilityEntity, UUID> {
    List<CourierServiceabilityEntity> findByPincode(String pincode);
    Optional<CourierServiceabilityEntity> findByCourierPartnerIdAndPincode(UUID courierPartnerId, String pincode);
}
