package com.example.demo.repository;

import com.example.demo.model.ShipmentTrackingEventEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShipmentTrackingEventRepository extends JpaRepository<ShipmentTrackingEventEntity, UUID> {
    List<ShipmentTrackingEventEntity> findByShipmentIdOrderByEventTimestampDesc(String shipmentId);
}
