package com.example.project.entity;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import org.hibernate.annotations.Formula;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "room_listings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RoomListing {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "landlord_id", nullable = false)
    private User landlord;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private BigDecimal price;

    private Double area;

    @Column(nullable = false)
    private String city;

    // Since the 2025 reform an address is ward + province. `district` keeps the pre-2025 quận/huyện and
    // `legacyCity` the pre-2025 province (e.g. "Bình Dương", now part of TP. Hồ Chí Minh): people still
    // search by them, and they are derived from the ward, never typed in.
    @Column(nullable = false)
    private String district;

    private String ward;

    private String legacyCity;

    @Column(nullable = false)
    private String address;

    private Double latitude;

    private Double longitude;

    @Column(nullable = false)
    private String contactPhone;

    private Integer maxOccupants;

    // Running costs on top of the rent. Null = the landlord didn't say; 0 = included in the rent.
    private BigDecimal electricityPrice;

    private BigDecimal waterPrice;

    @Enumerated(EnumType.STRING)
    @Column(columnDefinition = "varchar(20)")
    private WaterPriceUnit waterPriceUnit;

    private BigDecimal internetFee;

    private BigDecimal serviceFee;

    private BigDecimal parkingFee;

    private Integer depositMonths;

    @ElementCollection(targetClass = Amenity.class)
    @CollectionTable(name = "room_listing_amenities", joinColumns = @JoinColumn(name = "listing_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "amenity")
    @Builder.Default
    private Set<Amenity> amenities = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "room_listing_images", joinColumns = @JoinColumn(name = "listing_id"))
    @Column(name = "image_url")
    @Builder.Default
    private Set<String> imageUrls = new HashSet<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private ListingStatus status = ListingStatus.CHO_DUYET;

    private String rejectReason;

    @Column(nullable = false)
    @Builder.Default
    private Integer viewCount = 0;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Column(nullable = false)
    private Instant expiresAt;

    private Instant promotedUntil;

    // The promotedUntil value we already sent an "expiring soon" email for, so each boost period warns once.
    private Instant boostExpiryNoticeFor;

    // Computed in the same SELECT as the listing, so card lists don't need a query per listing.
    @Formula("(SELECT AVG(r.rating) FROM listing_reviews r WHERE r.listing_id = id)")
    private Double averageRating;

    @Formula("(SELECT COUNT(*) FROM listing_reviews r WHERE r.listing_id = id)")
    private Long reviewCount;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
        if (this.expiresAt == null) {
            this.expiresAt = this.createdAt.plus(Duration.ofDays(30));
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }
}
