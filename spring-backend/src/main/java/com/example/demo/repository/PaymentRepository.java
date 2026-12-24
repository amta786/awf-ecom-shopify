package com.example.demo.repository;

import com.example.demo.model.PaymentEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentRepository extends JpaRepository<PaymentEntity, String> {
    List<PaymentEntity> findAllByOrderByCreatedAtDesc();
    List<PaymentEntity> findByOrderId(String orderId);
    void deleteByOrderId(String orderId);
}
