package com.example.demo.repository;

import com.example.demo.model.ShippingRuleEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingRuleRepository extends JpaRepository<ShippingRuleEntity, UUID> {
    List<ShippingRuleEntity> findByIsActiveTrueAndDeletedAtIsNullOrderByPriorityAsc();
    List<ShippingRuleEntity> findByDeletedAtIsNullOrderByPriorityAsc();
}
