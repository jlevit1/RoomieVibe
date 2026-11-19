package com.example.project.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.project.dto.request.BankAccountRequest;
import com.example.project.dto.request.ConfirmRentPaymentRequest;
import com.example.project.dto.request.CreateTenancyRequest;
import com.example.project.dto.request.IssueRentBillRequest;
import com.example.project.dto.response.BankAccountResponse;
import com.example.project.dto.response.RentBillResponse;
import com.example.project.dto.response.TenancyResponse;
import com.example.project.service.RentBillingService;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/billing")
@RequiredArgsConstructor
@Tag(name = "Rent billing", description = "Hoa don tien phong hang thang, thanh toan VietQR hoac vi")
public class RentBillingController {

    private final RentBillingService billingService;

    // ---------- Landlord ----------

    @GetMapping("/bank-account")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<BankAccountResponse> bankAccount(Authentication auth) {
        return ResponseEntity.ok(billingService.getBankAccount(auth.getName()));
    }

    @PutMapping("/bank-account")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<BankAccountResponse> updateBankAccount(Authentication auth,
                                                                 @Valid @RequestBody BankAccountRequest request) {
        return ResponseEntity.ok(billingService.updateBankAccount(auth.getName(), request));
    }

    @GetMapping("/tenancies")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<List<TenancyResponse>> landlordTenancies(Authentication auth) {
        return ResponseEntity.ok(billingService.getLandlordTenancies(auth.getName()));
    }

    @PostMapping("/tenancies")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<TenancyResponse> createTenancy(Authentication auth,
                                                         @Valid @RequestBody CreateTenancyRequest request) {
        return ResponseEntity.ok(billingService.createTenancy(auth.getName(), request));
    }

    @PatchMapping("/tenancies/{id}/end")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<TenancyResponse> endTenancy(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(billingService.endTenancy(auth.getName(), id));
    }

    @PostMapping("/tenancies/{id}/bills")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<RentBillResponse> issueBill(Authentication auth, @PathVariable Long id,
                                                      @Valid @RequestBody IssueRentBillRequest request) {
        return ResponseEntity.ok(billingService.issueBill(auth.getName(), id, request));
    }

    @PatchMapping("/bills/{id}/confirm-paid")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<RentBillResponse> confirmPaid(Authentication auth, @PathVariable Long id,
                                                        @RequestBody(required = false) ConfirmRentPaymentRequest request) {
        return ResponseEntity.ok(billingService.confirmPaid(auth.getName(), id, request == null ? null : request.getMethod()));
    }

    @PatchMapping("/bills/{id}/transfer-not-received")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<RentBillResponse> transferNotReceived(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(billingService.transferNotReceived(auth.getName(), id));
    }

    @PatchMapping("/bills/{id}/cancel")
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<RentBillResponse> cancelBill(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(billingService.cancelBill(auth.getName(), id));
    }

    // ---------- Tenant ----------

    @GetMapping("/my-tenancies")
    public ResponseEntity<List<TenancyResponse>> tenantTenancies(Authentication auth) {
        return ResponseEntity.ok(billingService.getTenantTenancies(auth.getName()));
    }

    @PostMapping("/bills/{id}/pay-wallet")
    public ResponseEntity<RentBillResponse> payWithWallet(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(billingService.payWithWallet(auth.getName(), id));
    }

    @PostMapping("/bills/{id}/report-transfer")
    public ResponseEntity<RentBillResponse> reportTransfer(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(billingService.reportTransfer(auth.getName(), id));
    }

    // ---------- Both ----------

    @GetMapping("/bills/{id}")
    public ResponseEntity<RentBillResponse> bill(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(billingService.getBill(auth.getName(), id));
    }
}
