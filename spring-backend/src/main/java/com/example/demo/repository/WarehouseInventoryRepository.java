package com.example.demo.repository;

import com.example.demo.model.WarehouseInventoryEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WarehouseInventoryRepository extends JpaRepository<WarehouseInventoryEntity, UUID> {
    List<WarehouseInventoryEntity> findByProductIdOrSku(String productId, String sku);
    Optional<WarehouseInventoryEntity> findByWarehouseIdAndSku(String warehouseId, String sku);
    List<WarehouseInventoryEntity> findByWarehouseId(String warehouseId);
}
