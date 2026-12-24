package com.example.demo.shipping.repository;

import com.example.demo.shipping.model.ShippingPincodeEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShippingPincodeRepository extends JpaRepository<ShippingPincodeEntity, UUID> {
    Optional<ShippingPincodeEntity> findByPincodeAndDeletedAtIsNull(String pincode);
    List<ShippingPincodeEntity> findByPincodeIn(Collection<String> pincodes);
}
