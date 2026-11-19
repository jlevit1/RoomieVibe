package com.example.project.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.example.project.dto.request.RejectListingRequest;
import com.example.project.dto.request.ReportListingRequest;
import com.example.project.dto.response.ListingReportGroupResponse;
import com.example.project.service.ListingReportService;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@Tag(name = "Reports", description = "Bao cao tin dang vi pham")
public class ListingReportController {

    private final ListingReportService reportService;

    @PostMapping("/api/listings/{id}/reports")
    public ResponseEntity<Void> report(Authentication authentication, @PathVariable Long id,
                                       @Valid @RequestBody ReportListingRequest request) {
        reportService.report(authentication.getName(), id, request);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/admin/reports")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<ListingReportGroupResponse>> open() {
        return ResponseEntity.ok(reportService.listOpen());
    }

    @GetMapping("/api/admin/reports/count")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Long>> openCount() {
        return ResponseEntity.ok(Map.of("count", reportService.countOpenListings()));
    }

    @PatchMapping("/api/admin/reports/listings/{listingId}/dismiss")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> dismiss(@PathVariable Long listingId) {
        reportService.dismiss(listingId);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/api/admin/reports/listings/{listingId}/take-down")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> takeDown(@PathVariable Long listingId, @Valid @RequestBody RejectListingRequest request) {
        reportService.takeDown(listingId, request.getReason());
        return ResponseEntity.noContent().build();
    }
}
