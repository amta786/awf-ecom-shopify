package com.example.demo.repository;

import com.example.demo.model.ShippingPincodeEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingPincodeRepository extends JpaRepository<ShippingPincodeEntity, UUID> {
    Optional<ShippingPincodeEntity> findByPincodeAndDeletedAtIsNull(String pincode);
    List<ShippingPincodeEntity> findTop200ByDeletedAtIsNullOrderByPincodeAsc();
}
