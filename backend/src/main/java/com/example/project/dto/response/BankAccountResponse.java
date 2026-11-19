package com.example.project.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

/** A landlord's account for receiving rent; null fields mean none has been set up. */
@Getter
@Builder
@AllArgsConstructor
public class BankAccountResponse {
    private String bankBin;
    private String bankAccountNumber;
    private String bankAccountName;
}
