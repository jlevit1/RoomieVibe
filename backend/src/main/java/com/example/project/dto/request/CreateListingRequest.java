package com.example.project.dto.request;

import java.math.BigDecimal;
import java.util.Set;

import com.example.project.entity.Amenity;
import com.example.project.entity.WaterPriceUnit;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateListingRequest {

    @NotBlank(message = "Tieu de khong duoc de trong")
    private String title;

    private String description;

    @NotNull(message = "Gia khong duoc de trong")
    @DecimalMin(value = "0.0", inclusive = false, message = "Gia phai lon hon 0")
    private BigDecimal price;

    @Positive(message = "Dien tich phai lon hon 0")
    private Double area;

    @NotBlank(message = "Tinh/thanh pho khong duoc de trong")
    private String city;

    /** Optional: the old quận/huyện, only used to choose when the ward spans two of them. */
    private String district;

    @NotBlank(message = "Phuong/xa khong duoc de trong")
    private String ward;

    @NotBlank(message = "Dia chi khong duoc de trong")
    private String address;

    private Double latitude;

    private Double longitude;

    @NotBlank(message = "So dien thoai lien he khong duoc de trong")
    private String contactPhone;

    private Integer maxOccupants;

    @DecimalMin(value = "0", message = "Gia dien khong hop le")
    @DecimalMax(value = "10000", message = "Gia dien toi da 10.000d/kWh")
    private BigDecimal electricityPrice;

    @DecimalMin(value = "0", message = "Gia nuoc khong hop le")
    @DecimalMax(value = "500000", message = "Gia nuoc khong hop le")
    private BigDecimal waterPrice;

    private WaterPriceUnit waterPriceUnit;

    @DecimalMin(value = "0", message = "Phi internet khong hop le")
    @DecimalMax(value = "1000000", message = "Phi internet khong hop le")
    private BigDecimal internetFee;

    @DecimalMin(value = "0", message = "Phi dich vu khong hop le")
    @DecimalMax(value = "5000000", message = "Phi dich vu khong hop le")
    private BigDecimal serviceFee;

    @DecimalMin(value = "0", message = "Phi gui xe khong hop le")
    @DecimalMax(value = "2000000", message = "Phi gui xe khong hop le")
    private BigDecimal parkingFee;

    @Min(value = 0, message = "So thang coc khong hop le")
    @Max(value = 12, message = "Coc toi da 12 thang")
    private Integer depositMonths;

    private Set<Amenity> amenities;

    @Size(max = 6, message = "Toi da 6 anh")
    private Set<String> imageUrls;
}
