package com.example.project.repository;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.example.project.entity.ListingReport;
import com.example.project.entity.ReportStatus;
import com.example.project.entity.RoomListing;
import com.example.project.entity.User;

public interface ListingReportRepository extends JpaRepository<ListingReport, Long> {

    boolean existsByListingAndReporterAndStatus(RoomListing listing, User reporter, ReportStatus status);

    boolean existsByListingAndStatus(RoomListing listing, ReportStatus status);

    long countByReporterAndCreatedAtAfter(User reporter, Instant since);

    List<ListingReport> findByStatusOrderByCreatedAtDesc(ReportStatus status);

    List<ListingReport> findByListingAndStatus(RoomListing listing, ReportStatus status);

    @Query("SELECT COUNT(DISTINCT r.listing) FROM ListingReport r WHERE r.status = :status")
    long countListingsByStatus(ReportStatus status);
}
