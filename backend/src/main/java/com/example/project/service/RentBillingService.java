package com.example.project.service;

import java.util.List;

import com.example.project.dto.request.BankAccountRequest;
import com.example.project.dto.request.CreateTenancyRequest;
import com.example.project.dto.request.IssueRentBillRequest;
import com.example.project.dto.response.BankAccountResponse;
import com.example.project.dto.response.RentBillResponse;
import com.example.project.dto.response.TenancyResponse;
import com.example.project.entity.RentPaymentMethod;

/** Monthly rent bills between a landlord and a tenant, paid by VietQR bank transfer or from the wallet. */
public interface RentBillingService {

    BankAccountResponse getBankAccount(String landlordEmail);

    BankAccountResponse updateBankAccount(String landlordEmail, BankAccountRequest request);

    TenancyResponse createTenancy(String landlordEmail, CreateTenancyRequest request);

    TenancyResponse endTenancy(String landlordEmail, Long tenancyId);

    List<TenancyResponse> getLandlordTenancies(String landlordEmail);

    List<TenancyResponse> getTenantTenancies(String tenantEmail);

    RentBillResponse issueBill(String landlordEmail, Long tenancyId, IssueRentBillRequest request);

    RentBillResponse getBill(String email, Long billId);

    RentBillResponse payWithWallet(String tenantEmail, Long billId);

    RentBillResponse reportTransfer(String tenantEmail, Long billId);

    RentBillResponse confirmPaid(String landlordEmail, Long billId, RentPaymentMethod method);

    RentBillResponse transferNotReceived(String landlordEmail, Long billId);

    RentBillResponse cancelBill(String landlordEmail, Long billId);
}
