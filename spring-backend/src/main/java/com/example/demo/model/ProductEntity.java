package com.example.demo.model;

import com.example.demo.config.UtcLocalDateTimeCodec;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "products")
public class ProductEntity {

    @Id
    @Column(name = "id", columnDefinition = "text")
    private String id;

    @Column(name = "name", nullable = false, columnDefinition = "text")
    private String name;

    @Column(name = "description", nullable = false, columnDefinition = "text")
    private String description;

    @Column(name = "images", nullable = false, columnDefinition = "text")
    private String images = "[]";

    @Column(name = "price", nullable = false)
    private Double price = 0.0;

    @Column(name = "discount", nullable = false)
    private Double discount = 0.0;

    @Column(name = "category", nullable = false, columnDefinition = "text")
    private String category = "Uncategorized";

    @Column(name = "brand", nullable = false, columnDefinition = "text")
    private String brand = "Generic";

    @Column(name = "sku", nullable = false, columnDefinition = "text")
    private String sku = "";

    @Column(name = "stock", nullable = false)
    private Integer stock = 0;

    @Column(name = "rating", nullable = false)
    private Double rating = 0.0;

    @Column(name = "reviews_count", nullable = false)
    private Integer reviewsCount = 0;

    @Column(name = "tags", columnDefinition = "text")
    private String tags;

    @Column(name = "specifications", columnDefinition = "text")
    private String specifications;

    @Column(name = "variants", columnDefinition = "text")
    private String variants;

    @Column(name = "shipping_info", columnDefinition = "text")
    private String shippingInfo;

    @Column(name = "seller_id", columnDefinition = "text")
    private String sellerId;

    @Column(name = "video_url", columnDefinition = "text")
    private String videoUrl;

    @JsonSerialize(using = UtcLocalDateTimeCodec.Serializer.class)
    @JsonDeserialize(using = UtcLocalDateTimeCodec.Deserializer.class)
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void prePersist() {
        if (createdAt == null) createdAt = UtcLocalDateTimeCodec.nowUtc();
        if (images == null) images = "[]";
        if (price == null) price = 0.0;
        if (discount == null) discount = 0.0;
        if (category == null) category = "Uncategorized";
        if (brand == null) brand = "Generic";
        if (sku == null) sku = "";
        if (stock == null) stock = 0;
        if (rating == null) rating = 0.0;
        if (reviewsCount == null) reviewsCount = 0;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getImages() { return images; }
    public void setImages(String images) { this.images = images; }

    public Double getPrice() { return price; }
    public void setPrice(Double price) { this.price = price; }

    public Double getDiscount() { return discount; }
    public void setDiscount(Double discount) { this.discount = discount; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }

    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }

    public Integer getStock() { return stock; }
    public void setStock(Integer stock) { this.stock = stock; }

    public Double getRating() { return rating; }
    public void setRating(Double rating) { this.rating = rating; }

    public Integer getReviewsCount() { return reviewsCount; }
    public void setReviewsCount(Integer reviewsCount) { this.reviewsCount = reviewsCount; }

    public String getTags() { return tags; }
    public void setTags(String tags) { this.tags = tags; }

    public String getSpecifications() { return specifications; }
    public void setSpecifications(String specifications) { this.specifications = specifications; }

    public String getVariants() { return variants; }
    public void setVariants(String variants) { this.variants = variants; }

    public String getShippingInfo() { return shippingInfo; }
    public void setShippingInfo(String shippingInfo) { this.shippingInfo = shippingInfo; }

    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }

    public String getVideoUrl() { return videoUrl; }
    public void setVideoUrl(String videoUrl) { this.videoUrl = videoUrl; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
