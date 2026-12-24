package com.example.demo.shipping.service;

import com.example.demo.shipping.model.ShippingAuditLogEntity;
import com.example.demo.shipping.repository.ShippingAuditLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Writes an audit row for every administrative shipping configuration change (joins the caller's transaction). */
@Service
public class ShippingAuditService {

    private final ShippingAuditLogRepository repository;

    public ShippingAuditService(ShippingAuditLogRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public void record(String entityType, String entityId, String action,
                       Map<String, Object> oldValue, Map<String, Object> newValue, String actor) {
        ShippingAuditLogEntity e = new ShippingAuditLogEntity();
        e.setEntityType(entityType);
        e.setEntityId(entityId);
        e.setAction(action);
        e.setOldValue(oldValue);
        e.setNewValue(newValue);
        e.setActor(actor == null || actor.isBlank() ? "unknown" : actor);
        repository.save(e);
    }

    /** The admin user forwarded by the storefront (X-Actor), else the authenticated service principal. */
    public static String resolveActor(HttpServletRequest request) {
        String header = request == null ? null : request.getHeader("X-Actor");
        if (header != null && !header.isBlank()) return header.trim().substring(0, Math.min(header.trim().length(), 120));
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a == null ? "unknown" : String.valueOf(a.getName());
    }
}
