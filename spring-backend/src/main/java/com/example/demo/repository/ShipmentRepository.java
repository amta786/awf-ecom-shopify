package com.example.demo.repository;

import com.example.demo.model.ShipmentEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShipmentRepository extends JpaRepository<ShipmentEntity, String> {
    Optional<ShipmentEntity> findByOrderId(String orderId);
    List<ShipmentEntity> findAllByOrderId(String orderId);
    Optional<ShipmentEntity> findByIdempotencyKey(String idempotencyKey);
    Optional<ShipmentEntity> findByAwbNumber(String awbNumber);
    List<ShipmentEntity> findAllByDeletedAtIsNullOrderByCreatedAtDesc();
    long countByShipmentStatusAndDeletedAtIsNull(String shipmentStatus);
}
