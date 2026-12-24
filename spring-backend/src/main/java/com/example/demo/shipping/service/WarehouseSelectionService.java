package com.example.demo.shipping.service;

import com.example.demo.model.WarehouseEntity;
import com.example.demo.model.WarehouseInventoryEntity;
import com.example.demo.repository.WarehouseInventoryRepository;
import com.example.demo.repository.WarehouseRepository;
import com.example.demo.shipping.dto.ShippingDtos;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class WarehouseSelectionService {

    private final WarehouseRepository warehouseRepository;
    private final WarehouseInventoryRepository warehouseInventoryRepository;

    public WarehouseSelectionService(
            WarehouseRepository warehouseRepository,
            WarehouseInventoryRepository warehouseInventoryRepository) {
        this.warehouseRepository = warehouseRepository;
        this.warehouseInventoryRepository = warehouseInventoryRepository;
    }

    public Map<WarehouseEntity, List<ShippingDtos.CartShippingItem>> assignItemsToWarehouses(
            List<ShippingDtos.CartShippingItem> items,
            String deliveryPincode,
            String requestedPickupPincode) {

        List<WarehouseEntity> activeWarehouses = warehouseRepository.findByActiveTrueAndDeletedAtIsNull();
        if (activeWarehouses.isEmpty()) {
            WarehouseEntity fallback = new WarehouseEntity();
            fallback.setWarehouseId("wh_hyderabad_01");
            fallback.setWarehouseName("Hyderabad Central Fulfillment");
            fallback.setPickupPincode("500001");
            fallback.setCity("Hyderabad");
            fallback.setState("Telangana");
            fallback.setIsDefault(true);
            activeWarehouses = List.of(fallback);
        }

        WarehouseEntity regionalDefault = pickNearestWarehouse(activeWarehouses, deliveryPincode, requestedPickupPincode);
        Map<String, WarehouseEntity> byId = new LinkedHashMap<>();
        for (WarehouseEntity w : activeWarehouses) {
            byId.put(w.getWarehouseId(), w);
        }

        Map<WarehouseEntity, List<ShippingDtos.CartShippingItem>> grouped = new LinkedHashMap<>();

        for (ShippingDtos.CartShippingItem item : items) {
            WarehouseEntity chosen = regionalDefault;

            if (requestedPickupPincode == null || requestedPickupPincode.isBlank()) {
                List<WarehouseInventoryEntity> invRows = warehouseInventoryRepository.findByProductIdOrSku(
                        item.productId() != null ? item.productId() : "",
                        item.sku() != null ? item.sku() : ""
                );
                // Prefer regional default if it holds enough stock (consolidates shipments & avoids duplicate fees)
                boolean defaultHasStock = invRows.stream().anyMatch(inv ->
                        inv.getWarehouseId().equals(regionalDefault.getWarehouseId()) &&
                                (inv.getAvailableQuantity() - inv.getReservedQuantity()) >= item.quantity());

                if (!defaultHasStock && !invRows.isEmpty()) {
                    for (WarehouseInventoryEntity inv : invRows) {
                        if ((inv.getAvailableQuantity() - inv.getReservedQuantity()) >= item.quantity()
                                && byId.containsKey(inv.getWarehouseId())) {
                            chosen = byId.get(inv.getWarehouseId());
                            break;
                        }
                    }
                }
            }

            grouped.computeIfAbsent(chosen, k -> new ArrayList<>()).add(item);
        }

        return grouped;
    }

    private WarehouseEntity pickNearestWarehouse(
            List<WarehouseEntity> warehouses,
            String deliveryPincode,
            String requestedPickupPincode) {
        if (requestedPickupPincode != null && !requestedPickupPincode.isBlank()) {
            for (WarehouseEntity w : warehouses) {
                if (requestedPickupPincode.trim().equals(w.getPickupPincode())) {
                    return w;
                }
            }
            WarehouseEntity customOrigin = new WarehouseEntity();
            customOrigin.setWarehouseId("wh_custom_" + requestedPickupPincode.trim());
            customOrigin.setWarehouseName("Origin Hub " + requestedPickupPincode.trim());
            customOrigin.setPickupPincode(requestedPickupPincode.trim());
            customOrigin.setCity("Origin");
            customOrigin.setState("India");
            return customOrigin;
        }

        String prefix = deliveryPincode != null && deliveryPincode.length() >= 2 ? deliveryPincode.substring(0, 2) : "50";
        if ("11".equals(prefix) || "12".equals(prefix) || "20".equals(prefix)) {
            return warehouses.stream().filter(w -> "110001".equals(w.getPickupPincode())).findFirst().orElse(warehouses.get(0));
        }
        if ("40".equals(prefix) || "41".equals(prefix) || "38".equals(prefix)) {
            return warehouses.stream().filter(w -> "400001".equals(w.getPickupPincode())).findFirst().orElse(warehouses.get(0));
        }
        if ("56".equals(prefix) || "57".equals(prefix) || "60".equals(prefix)) {
            return warehouses.stream().filter(w -> "560001".equals(w.getPickupPincode())).findFirst().orElse(warehouses.get(0));
        }
        return warehouses.stream().filter(w -> Boolean.TRUE.equals(w.getIsDefault())).findFirst().orElse(warehouses.get(0));
    }
}
