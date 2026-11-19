package com.example.project.entity;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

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

/** One month's rent and utilities. Every price and amount is copied in, so a bill never changes after it is issued. */
@Entity
@Table(name = "rent_bills")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RentBill {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tenancy_id", nullable = false)
    private Tenancy tenancy;

    /** "2026-11". */
    @Column(nullable = false, length = 7)
    private String period;

    @Column(nullable = false)
    private BigDecimal rent;

    @Column(nullable = false)
    private BigDecimal electricityPrice;

    // Readings are null when the landlord entered only the kWh used; electricityUsage is always set.
    private Integer electricityFrom;

    private Integer electricityTo;

    @Column(nullable = false)
    private Integer electricityUsage;

    @Column(nullable = false)
    private BigDecimal electricityAmount;

    @Column(nullable = false)
    private BigDecimal waterPrice;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "varchar(20)")
    private WaterPriceUnit waterPriceUnit;

    private Integer waterFrom;

    private Integer waterTo;

    /** m3 used; null when water is charged per person. */
    private Integer waterUsage;

    @Column(nullable = false)
    private BigDecimal waterAmount;

    @Column(nullable = false)
    private BigDecimal internetFee;

    @Column(nullable = false)
    private BigDecimal serviceFee;

    /** Parking for all the tenancy's vehicles. */
    @Column(nullable = false)
    private BigDecimal parkingAmount;

    @Column(nullable = false)
    private Integer occupants;

    private String extraLabel;

    private BigDecimal extraAmount;

    @Column(nullable = false)
    private BigDecimal total;

    @Column(length = 500)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "varchar(20)")
    private RentBillStatus status;

    @Enumerated(EnumType.STRING)
    @Column(columnDefinition = "varchar(20)")
    private RentPaymentMethod paymentMethod;

    @Column(nullable = false, updatable = false)
    private Instant issuedAt;

    @Column(nullable = false)
    private LocalDate dueDate;

    private Instant transferReportedAt;

    private Instant paidAt;

    private Instant cancelledAt;

    @Column(nullable = false)
    @Builder.Default
    private boolean dueSoonNotified = false;

    @Column(nullable = false)
    @Builder.Default
    private boolean overdueNotified = false;

    @PrePersist
    protected void onCreate() {
        // Set by the service when the billing test clock is moved forward.
        if (this.issuedAt == null) {
            this.issuedAt = Instant.now();
        }
    }

    /** What the tenant writes in the bank transfer so the landlord can match it: "RVHD123". */
    public String transferContent() {
        return "RVHD" + id;
    }
}
