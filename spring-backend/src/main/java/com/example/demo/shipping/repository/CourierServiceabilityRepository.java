package com.example.demo.shipping.repository;

import com.example.demo.shipping.model.CourierServiceabilityEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CourierServiceabilityRepository extends JpaRepository<CourierServiceabilityEntity, UUID> {
    List<CourierServiceabilityEntity> findByPincodeAndActiveTrue(String pincode);
}
