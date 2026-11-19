package com.example.project.dto.request;

import com.example.project.entity.RentPaymentMethod;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ConfirmRentPaymentRequest {

    /** BANK_TRANSFER or CASH; ignored when the tenant already reported a transfer. Defaults to BANK_TRANSFER. */
    private RentPaymentMethod method;
}
