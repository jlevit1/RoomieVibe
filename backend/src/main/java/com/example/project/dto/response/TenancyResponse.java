package com.example.project.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import com.example.project.entity.TenancyStatus;
import com.example.project.entity.WaterPriceUnit;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
@AllArgsConstructor
public class TenancyResponse {
    private Long id;
    private Long listingId;
    private String roomLabel;
    private String address;
    private Long landlordId;
    private String landlordName;
    private Long tenantId;
    private String tenantName;

    private BigDecimal monthlyRent;
    private BigDecimal electricityPrice;
    private BigDecimal waterPrice;
    private WaterPriceUnit waterPriceUnit;
    private BigDecimal internetFee;
    private BigDecimal serviceFee;
    private BigDecimal parkingFee;
    private Integer occupants;
    private Integer vehicles;
    private Integer billingDay;
    private Integer paymentDueDays;
    private LocalDate startDate;
    private TenancyStatus status;

    /** Opening readings of the next bill (last closing reading or move-in reading); null = bill by usage. */
    private Integer nextElectricityFrom;
    private Integer nextWaterFrom;
    /** Months that can still be billed, oldest first: after the last bill (or from move-in) up to this month. */
    private List<String> billablePeriods;

    private List<RentBillResponse> bills;
}
