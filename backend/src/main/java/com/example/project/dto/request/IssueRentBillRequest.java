package com.example.project.dto.request;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class IssueRentBillRequest {

    /** "2026-11"; defaults to the current month. */
    @Pattern(regexp = "\\d{4}-(0[1-9]|1[0-2])", message = "Ky hoa don khong hop le")
    private String period;

    // Each meter takes either the new reading or the amount used this month (kWh / m3); usage wins if both are sent.
    @Min(value = 0, message = "Chi so dien khong hop le")
    private Integer electricityTo;

    @Min(value = 0, message = "So kWh khong hop le")
    private Integer electricityUsage;

    /** Water fields only apply when water is charged per m3. */
    @Min(value = 0, message = "Chi so nuoc khong hop le")
    private Integer waterTo;

    @Min(value = 0, message = "So m3 nuoc khong hop le")
    private Integer waterUsage;

    /**
     * People living in the room this month (water per person is charged on it); someone moving in or out changes
     * it, and later bills start from the new number. Defaults to the tenancy's.
     */
    @Min(value = 1, message = "So nguoi o toi thieu 1")
    @Max(value = 20, message = "So nguoi o khong hop le")
    private Integer occupants;

    @Size(max = 100, message = "Ten khoan khac toi da 100 ky tu")
    private String extraLabel;

    @DecimalMin(value = "0", message = "Khoan khac khong hop le")
    @DecimalMax(value = "50000000", message = "Khoan khac khong hop le")
    private BigDecimal extraAmount;

    @Size(max = 500, message = "Ghi chu toi da 500 ky tu")
    private String note;
}
