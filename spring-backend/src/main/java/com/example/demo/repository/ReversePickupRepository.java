package com.example.demo.repository;

import com.example.demo.model.ReversePickupEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReversePickupRepository extends JpaRepository<ReversePickupEntity, UUID> {
    List<ReversePickupEntity> findByShipmentIdOrderByCreatedAtDesc(String shipmentId);
}
