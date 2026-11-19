package com.example.project.entity;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import jakarta.persistence.Column;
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
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * A tenant renting one of a landlord's listings, billed monthly through RoomieVibe. The prices are copied from the
 * listing when the tenancy starts and may not exceed what the listing advertised; every bill then uses them.
 */
@Entity
@Table(name = "tenancies")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Tenancy {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Bills outlive a deleted listing; roomLabel keeps what the room was called.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "listing_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private RoomListing listing;

    @Column(nullable = false)
    private String roomLabel;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "landlord_id", nullable = false)
    private User landlord;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tenant_id", nullable = false)
    private User tenant;

    @Column(nullable = false)
    private BigDecimal monthlyRent;

    @Column(nullable = false)
    private BigDecimal electricityPrice;

    @Column(nullable = false)
    private BigDecimal waterPrice;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "varchar(20)")
    private WaterPriceUnit waterPriceUnit;

    @Column(nullable = false)
    private BigDecimal internetFee;

    @Column(nullable = false)
    private BigDecimal serviceFee;

    /** Per vehicle per month. */
    @Column(nullable = false)
    private BigDecimal parkingFee;

    @Column(nullable = false)
    private Integer occupants;

    @Column(nullable = false)
    private Integer vehicles;

    /** Day of the month the landlord bills (1-28, so it exists in every month). */
    @Column(nullable = false)
    private Integer billingDay;

    /** Days the tenant has to pay after a bill is issued. */
    @Column(nullable = false)
    private Integer paymentDueDays;

    @Column(nullable = false)
    private LocalDate startDate;

    /** Meter reading at move-in; null when the landlord bills the kWh used each month instead. */
    private Integer electricityStartReading;

    /** Null when water is charged per person, or billed by m3 used without meter readings. */
    private Integer waterStartReading;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "varchar(20)")
    private TenancyStatus status;

    /** Period ("2026-11") the landlord was last reminded to bill, so that reminder goes out once a month. */
    @Column(length = 7)
    private String billingReminderSentFor;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    private Instant endedAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }
}
