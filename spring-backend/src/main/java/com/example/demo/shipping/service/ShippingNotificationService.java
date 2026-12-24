package com.example.demo.shipping.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class ShippingNotificationService {

    private static final Logger log = LoggerFactory.getLogger(ShippingNotificationService.class);

    public void notifyStatusChange(String orderId, String shipmentId, String status, String trackingNumber, String details) {
        log.info("[ShippingNotification] orderId={} shipmentId={} status={} tracking={} message={}",
                orderId, shipmentId, status, trackingNumber, details);
    }
}
