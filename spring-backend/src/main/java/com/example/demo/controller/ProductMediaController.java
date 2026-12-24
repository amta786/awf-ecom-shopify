package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.model.ProductMediaEntity;
import com.example.demo.repository.ProductMediaRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/product-media")
public class ProductMediaController {

    private final ProductMediaRepository mediaRepository;

    public ProductMediaController(ProductMediaRepository mediaRepository) {
        this.mediaRepository = mediaRepository;
    }

    @GetMapping
    public List<ProductMediaEntity> list(@RequestParam(required = false) String productId) {
        if (productId != null && !productId.isBlank()) {
            return mediaRepository.findByProductIdOrderByDisplayOrderAsc(productId.trim());
        }
        return mediaRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<ProductMediaEntity> create(@RequestBody ProductMediaEntity payload) {
        String id = (payload.getId() != null && !payload.getId().isBlank())
                ? payload.getId().trim()
                : "med_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ProductMediaEntity> upsert(@PathVariable String id, @RequestBody ProductMediaEntity payload) {
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Boolean>> delete(@PathVariable String id) {
        if (mediaRepository.existsById(id)) {
            mediaRepository.deleteById(id);
        }
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    private ProductMediaEntity upsertInternal(String id, ProductMediaEntity payload) {
        ProductMediaEntity target = mediaRepository.findById(id).orElseGet(ProductMediaEntity::new);
        if (target.getId() == null) {
            target.setId(id);
            target.setCreatedAt(payload.getCreatedAt() != null ? payload.getCreatedAt() : UtcLocalDateTimeCodec.nowUtc());
        }
        target.setProductId(payload.getProductId());
        target.setMediaType(payload.getMediaType() != null ? payload.getMediaType() : "image");
        target.setFileName(payload.getFileName() != null ? payload.getFileName() : "image.jpg");
        target.setMediaUrl(payload.getMediaUrl());
        target.setThumbnailUrl(payload.getThumbnailUrl());
        target.setDisplayOrder(payload.getDisplayOrder() != null ? payload.getDisplayOrder() : 0);
        target.setIsPrimary(payload.getIsPrimary() != null ? payload.getIsPrimary() : false);
        return mediaRepository.save(target);
    }
}
