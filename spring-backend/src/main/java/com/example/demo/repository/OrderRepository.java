package com.example.demo.repository;

import com.example.demo.model.OrderEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<OrderEntity, String> {
    List<OrderEntity> findAllByOrderByCreatedAtDesc();
    List<OrderEntity> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<OrderEntity> findByGatewayOrderId(String gatewayOrderId);
}
