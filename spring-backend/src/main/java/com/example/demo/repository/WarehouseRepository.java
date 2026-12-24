package com.example.demo.repository;

import com.example.demo.model.WarehouseEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WarehouseRepository extends JpaRepository<WarehouseEntity, String> {
    List<WarehouseEntity> findByActiveTrueAndDeletedAtIsNull();
}
