package com.example.project.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import com.example.project.entity.RentBillStatus;
import com.example.project.entity.RentPaymentMethod;
import com.example.project.entity.WaterPriceUnit;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
@AllArgsConstructor
public class RentBillResponse {
    private Long id;
    private Long tenancyId;
    private Long listingId;
    private String roomLabel;
    private Long landlordId;
    private String landlordName;
    private Long tenantId;
    private String tenantName;
    private String period;

    private BigDecimal rent;
    private BigDecimal electricityPrice;
    private Integer electricityFrom;
    private Integer electricityTo;
    private Integer electricityUsage;
    private BigDecimal electricityAmount;
    private BigDecimal waterPrice;
    private WaterPriceUnit waterPriceUnit;
    private Integer waterFrom;
    private Integer waterTo;
    private Integer waterUsage;
    private BigDecimal waterAmount;
    private BigDecimal internetFee;
    private BigDecimal serviceFee;
    private BigDecimal parkingAmount;
    private Integer occupants;
    private String extraLabel;
    private BigDecimal extraAmount;
    private BigDecimal total;
    private String note;

    private RentBillStatus status;
    /** Unpaid (or transfer not yet confirmed) past the due date. */
    private boolean overdue;
    private RentPaymentMethod paymentMethod;
    private Instant issuedAt;
    private LocalDate dueDate;
    private Instant transferReportedAt;
    private Instant paidAt;

    /** Transfer details for the VietQR code; null when the landlord has no bank account set up. */
    private String transferContent;
    private BankAccountResponse landlordBank;
}
