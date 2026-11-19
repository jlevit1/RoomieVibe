package com.example.project.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class BankAccountRequest {

    @NotBlank(message = "Vui long chon ngan hang")
    @Pattern(regexp = "\\d{6}", message = "Ma ngan hang khong hop le")
    private String bankBin;

    @NotBlank(message = "Vui long nhap so tai khoan")
    @Pattern(regexp = "[0-9A-Za-z]{4,30}", message = "So tai khoan chi gom chu va so, 4-30 ky tu")
    private String bankAccountNumber;

    @NotBlank(message = "Vui long nhap ten chu tai khoan")
    @Size(max = 100, message = "Ten chu tai khoan toi da 100 ky tu")
    private String bankAccountName;
}
