package com.example.project.service;

import java.util.List;

import com.example.project.dto.request.ReportListingRequest;
import com.example.project.dto.response.ListingReportGroupResponse;

public interface ListingReportService {

    void report(String reporterEmail, Long listingId, ReportListingRequest request);

    /** Listings with at least one open report, most reported first. */
    List<ListingReportGroupResponse> listOpen();

    long countOpenListings();

    /** Closes the listing's open reports as unfounded. */
    void dismiss(Long listingId);

    /** Hides the listing (landlord sees the reason and may edit it for a new review) and closes its open reports. */
    void takeDown(Long listingId, String reason);
}
