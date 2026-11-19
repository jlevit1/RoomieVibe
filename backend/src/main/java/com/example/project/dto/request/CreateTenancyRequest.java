package com.example.project.dto.request;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.example.project.entity.WaterPriceUnit;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateTenancyRequest {

    @NotNull(message = "Vui long chon phong")
    private Long listingId;

    @NotNull(message = "Vui long chon nguoi thue")
    private Long tenantId;

    @NotNull(message = "Vui long nhap tien phong")
    @DecimalMin(value = "0", inclusive = false, message = "Tien phong phai lon hon 0")
    private BigDecimal monthlyRent;

    @NotNull(message = "Vui long nhap gia dien")
    @DecimalMin(value = "0", message = "Gia dien khong hop le")
    @DecimalMax(value = "10000", message = "Gia dien toi da 10.000d/kWh")
    private BigDecimal electricityPrice;

    @NotNull(message = "Vui long nhap gia nuoc")
    @DecimalMin(value = "0", message = "Gia nuoc khong hop le")
    @DecimalMax(value = "500000", message = "Gia nuoc khong hop le")
    private BigDecimal waterPrice;

    @NotNull(message = "Vui long chon cach tinh tien nuoc")
    private WaterPriceUnit waterPriceUnit;

    // Internet, service and parking are optional: many rooms don't charge them. Missing = 0.
    @DecimalMin(value = "0", message = "Phi internet khong hop le")
    private BigDecimal internetFee;

    @DecimalMin(value = "0", message = "Phi dich vu khong hop le")
    private BigDecimal serviceFee;

    @DecimalMin(value = "0", message = "Phi gui xe khong hop le")
    private BigDecimal parkingFee;

    @NotNull(message = "Vui long nhap so nguoi o")
    @Min(value = 1, message = "So nguoi o toi thieu 1")
    @Max(value = 20, message = "So nguoi o khong hop le")
    private Integer occupants;

    @Min(value = 0, message = "So xe khong hop le")
    @Max(value = 10, message = "So xe khong hop le")
    private Integer vehicles;

    @NotNull(message = "Vui long chon ngay chot tien hang thang")
    @Min(value = 1, message = "Ngay chot tien tu 1 den 28")
    @Max(value = 28, message = "Ngay chot tien tu 1 den 28")
    private Integer billingDay;

    @NotNull(message = "Vui long nhap han thanh toan")
    @Min(value = 1, message = "Han thanh toan tu 1 den 15 ngay")
    @Max(value = 15, message = "Han thanh toan tu 1 den 15 ngay")
    private Integer paymentDueDays;

    @NotNull(message = "Vui long chon ngay bat dau thue")
    private LocalDate startDate;

    /** Optional: without it the landlord enters the kWh used each month instead of a meter reading. */
    @Min(value = 0, message = "Chi so dien khong hop le")
    private Integer electricityStartReading;

    /** Optional, like electricityStartReading; only used when water is charged per m3. */
    @Min(value = 0, message = "Chi so nuoc khong hop le")
    private Integer waterStartReading;
}
