package com.example.project.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.example.project.entity.ListingStatus;
import com.example.project.entity.ReportReason;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

/** Every open report of one listing, so the admin decides once per listing. */
@Getter
@Builder
@AllArgsConstructor
public class ListingReportGroupResponse {
    private Long listingId;
    private String title;
    private String thumbnailUrl;
    private BigDecimal price;
    private String district;
    private String ward;
    private String city;
    private ListingStatus listingStatus;
    private Long landlordId;
    private String landlordName;
    private boolean landlordVerified;
    private Instant lastReportedAt;
    private List<Item> reports;

    @Getter
    @Builder
    @AllArgsConstructor
    public static class Item {
        private Long id;
        private String reporterName;
        private ReportReason reason;
        private String details;
        private Instant createdAt;
    }
}
