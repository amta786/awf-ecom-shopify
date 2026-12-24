package com.example.demo.shipping.repository;

import com.example.demo.shipping.model.ShippingAuditLogEntity;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingAuditLogRepository extends JpaRepository<ShippingAuditLogEntity, UUID> {
    Page<ShippingAuditLogEntity> findAllByOrderByCreatedAtDesc(Pageable pageable);
}
