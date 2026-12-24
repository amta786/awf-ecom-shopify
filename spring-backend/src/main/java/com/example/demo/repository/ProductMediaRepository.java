package com.example.demo.repository;

import com.example.demo.model.ProductMediaEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductMediaRepository extends JpaRepository<ProductMediaEntity, String> {
    List<ProductMediaEntity> findByProductIdOrderByDisplayOrderAsc(String productId);
}
