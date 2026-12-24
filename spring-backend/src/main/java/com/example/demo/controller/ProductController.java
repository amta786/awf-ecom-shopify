package com.example.demo.controller;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.example.demo.model.ProductEntity;
import com.example.demo.repository.ProductRepository;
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
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductRepository productRepository;

    public ProductController(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @GetMapping
    public List<ProductEntity> list(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String sellerId) {
        if (sellerId != null && !sellerId.isBlank()) {
            return productRepository.findBySellerId(sellerId.trim());
        }
        if (category != null && !category.isBlank()) {
            return productRepository.findByCategoryIgnoreCase(category.trim());
        }
        return productRepository.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProductEntity> getById(@PathVariable String id) {
        return productRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<ProductEntity> create(@RequestBody ProductEntity payload) {
        String id = (payload.getId() != null && !payload.getId().isBlank())
                ? payload.getId().trim()
                : "prod_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ProductEntity> upsert(@PathVariable String id, @RequestBody ProductEntity payload) {
        return ResponseEntity.ok(upsertInternal(id, payload));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Boolean>> delete(@PathVariable String id) {
        if (productRepository.existsById(id)) {
            productRepository.deleteById(id);
        }
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    private ProductEntity upsertInternal(String id, ProductEntity payload) {
        ProductEntity target = productRepository.findById(id).orElseGet(ProductEntity::new);
        if (target.getId() == null) {
            target.setId(id);
            target.setCreatedAt(payload.getCreatedAt() != null ? payload.getCreatedAt() : UtcLocalDateTimeCodec.nowUtc());
        }
        target.setName(payload.getName() != null ? payload.getName() : "Unnamed Product");
        target.setDescription(payload.getDescription() != null ? payload.getDescription() : "");
        target.setImages(payload.getImages() != null ? payload.getImages() : "[]");
        target.setPrice(payload.getPrice() != null ? payload.getPrice() : 0.0);
        target.setDiscount(payload.getDiscount() != null ? payload.getDiscount() : 0.0);
        target.setCategory(payload.getCategory() != null ? payload.getCategory() : "Uncategorized");
        target.setBrand(payload.getBrand() != null ? payload.getBrand() : "Generic");
        target.setSku(payload.getSku() != null ? payload.getSku() : "");
        target.setStock(payload.getStock() != null ? payload.getStock() : 0);
        target.setRating(payload.getRating() != null ? payload.getRating() : 0.0);
        target.setReviewsCount(payload.getReviewsCount() != null ? payload.getReviewsCount() : 0);
        target.setTags(payload.getTags() != null ? payload.getTags() : "[]");
        target.setSpecifications(payload.getSpecifications() != null ? payload.getSpecifications() : "{}");
        target.setVariants(payload.getVariants() != null ? payload.getVariants() : "[]");
        target.setShippingInfo(payload.getShippingInfo() != null ? payload.getShippingInfo() : "{}");
        target.setSellerId(payload.getSellerId());
        target.setVideoUrl(payload.getVideoUrl());
        return productRepository.save(target);
    }
}
