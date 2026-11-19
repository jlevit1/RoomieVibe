package com.example.project.service.impl;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.project.dto.request.ReportListingRequest;
import com.example.project.dto.response.ListingReportGroupResponse;
import com.example.project.entity.ListingReport;
import com.example.project.entity.ListingStatus;
import com.example.project.entity.NotificationType;
import com.example.project.entity.ReportReason;
import com.example.project.entity.ReportStatus;
import com.example.project.entity.Role;
import com.example.project.entity.RoomListing;
import com.example.project.entity.User;
import com.example.project.exception.BadRequestException;
import com.example.project.exception.ResourceNotFoundException;
import com.example.project.repository.ListingReportRepository;
import com.example.project.repository.RoomListingRepository;
import com.example.project.repository.UserRepository;
import com.example.project.service.ListingReportService;
import com.example.project.service.NotificationService;
import com.example.project.service.NotificationService.Mail;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ListingReportServiceImpl implements ListingReportService {

    private static final String LISTING_NOT_FOUND = "Khong tim thay tin dang";
    private static final int MAX_REPORTS_PER_DAY = 10;

    private static final Map<ReportReason, String> REASON_LABELS = Map.of(
            ReportReason.SCAM, "Có dấu hiệu lừa đảo",
            ReportReason.FAKE_PHOTOS, "Ảnh không đúng thực tế",
            ReportReason.WRONG_INFO, "Sai giá hoặc thông tin",
            ReportReason.ALREADY_RENTED, "Phòng đã cho thuê",
            ReportReason.DUPLICATE, "Tin trùng lặp",
            ReportReason.OTHER, "Lý do khác");

    private final ListingReportRepository reportRepository;
    private final RoomListingRepository roomListingRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Override
    @Transactional
    public void report(String reporterEmail, Long listingId, ReportListingRequest request) {
        User reporter = userRepository.findByEmail(reporterEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Khong tim thay nguoi dung"));
        RoomListing listing = roomListingRepository.findById(listingId)
                .orElseThrow(() -> new ResourceNotFoundException(LISTING_NOT_FOUND));

        if (listing.getStatus() != ListingStatus.HIEN_THI && listing.getStatus() != ListingStatus.DA_CHO_THUE) {
            throw new ResourceNotFoundException(LISTING_NOT_FOUND);
        }
        if (listing.getLandlord().getId().equals(reporter.getId())) {
            throw new BadRequestException("Ban khong the bao cao tin dang cua chinh minh");
        }
        String details = request.getDetails() == null ? null : request.getDetails().trim();
        if (request.getReason() == ReportReason.OTHER && (details == null || details.isEmpty())) {
            throw new BadRequestException("Vui long mo ta van de cua tin dang");
        }
        if (reportRepository.existsByListingAndReporterAndStatus(listing, reporter, ReportStatus.OPEN)) {
            throw new BadRequestException("Ban da bao cao tin nay, quan tri vien dang xem xet");
        }
        if (reportRepository.countByReporterAndCreatedAtAfter(reporter, Instant.now().minus(Duration.ofDays(1)))
                >= MAX_REPORTS_PER_DAY) {
            throw new BadRequestException("Ban da gui qua nhieu bao cao hom nay, thu lai vao ngay mai");
        }

        // Only the first open report of a listing pings the admins; later ones just join the same queue item.
        boolean firstOpenReport = !reportRepository.existsByListingAndStatus(listing, ReportStatus.OPEN);

        reportRepository.save(ListingReport.builder()
                .listing(listing)
                .reporter(reporter)
                .reason(request.getReason())
                .details(details == null || details.isEmpty() ? null : details)
                .status(ReportStatus.OPEN)
                .build());

        if (firstOpenReport) {
            String title = "“" + listing.getTitle() + "”";
            for (User admin : userRepository.findByRoleAndEnabledTrue(Role.ADMIN)) {
                notificationService.notifyWithMail(admin, NotificationType.LISTING_REPORTED,
                        "Tin " + title + " bị báo cáo: " + REASON_LABELS.get(request.getReason()), "/admin/reports",
                        new Mail("Có tin đăng bị báo cáo",
                                List.of("Tin: " + title, "Chủ nhà: " + listing.getLandlord().getFullName(),
                                        "Lý do: " + REASON_LABELS.get(request.getReason())),
                                "Xem báo cáo"));
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<ListingReportGroupResponse> listOpen() {
        Map<RoomListing, List<ListingReport>> byListing = reportRepository
                .findByStatusOrderByCreatedAtDesc(ReportStatus.OPEN).stream()
                .collect(Collectors.groupingBy(ListingReport::getListing, LinkedHashMap::new, Collectors.toList()));

        return byListing.entrySet().stream()
                .map(entry -> toGroup(entry.getKey(), entry.getValue()))
                .sorted(Comparator.<ListingReportGroupResponse>comparingInt(g -> g.getReports().size()).reversed()
                        .thenComparing(ListingReportGroupResponse::getLastReportedAt, Comparator.reverseOrder()))
                .toList();
    }

    @Override
    public long countOpenListings() {
        return reportRepository.countListingsByStatus(ReportStatus.OPEN);
    }

    @Override
    @Transactional
    public void dismiss(Long listingId) {
        RoomListing listing = roomListingRepository.findById(listingId)
                .orElseThrow(() -> new ResourceNotFoundException(LISTING_NOT_FOUND));
        List<ListingReport> open = closeOpenReports(listing, ReportStatus.DISMISSED);

        String title = "“" + listing.getTitle() + "”";
        for (User reporter : reportersOf(open)) {
            notificationService.notify(reporter, NotificationType.REPORT_RESOLVED,
                    "Cảm ơn bạn đã báo cáo tin " + title + ". Quản trị viên đã kiểm tra và chưa thấy vi phạm.",
                    "/listings/" + listing.getId());
        }
    }

    @Override
    @Transactional
    public void takeDown(Long listingId, String reason) {
        RoomListing listing = roomListingRepository.findById(listingId)
                .orElseThrow(() -> new ResourceNotFoundException(LISTING_NOT_FOUND));
        List<ListingReport> open = closeOpenReports(listing, ReportStatus.ACTION_TAKEN);

        // TU_CHOI hides it everywhere; the landlord can fix the listing and it goes back through the normal review.
        listing.setStatus(ListingStatus.TU_CHOI);
        listing.setRejectReason("Gỡ sau báo cáo: " + reason.trim());
        listing.setPromotedUntil(null);
        roomListingRepository.save(listing);

        String title = "“" + listing.getTitle() + "”";
        notificationService.notifyWithMail(listing.getLandlord(), NotificationType.LISTING_TAKEN_DOWN,
                "Tin đăng " + title + " đã bị gỡ sau báo cáo của người dùng: " + reason.trim(),
                "/listings/" + listing.getId() + "/edit",
                new Mail("Tin đăng của bạn đã bị gỡ",
                        List.of("Tin: " + title, "Lý do: " + reason.trim(),
                                "Nếu đây là nhầm lẫn, hãy sửa tin cho đúng thực tế, tin sẽ được duyệt lại."),
                        "Sửa tin đăng"));
        for (User reporter : reportersOf(open)) {
            notificationService.notify(reporter, NotificationType.REPORT_RESOLVED,
                    "Cảm ơn bạn đã báo cáo. Tin " + title + " đã bị gỡ khỏi RoomieVibe.", "/search");
        }
    }

    private List<ListingReport> closeOpenReports(RoomListing listing, ReportStatus outcome) {
        List<ListingReport> open = reportRepository.findByListingAndStatus(listing, ReportStatus.OPEN);
        if (open.isEmpty()) {
            throw new BadRequestException("Tin dang nay khong con bao cao nao can xu ly");
        }
        Instant now = Instant.now();
        open.forEach(r -> {
            r.setStatus(outcome);
            r.setResolvedAt(now);
        });
        reportRepository.saveAll(open);
        return open;
    }

    private static Set<User> reportersOf(List<ListingReport> reports) {
        return reports.stream().map(ListingReport::getReporter).collect(Collectors.toSet());
    }

    private static ListingReportGroupResponse toGroup(RoomListing listing, List<ListingReport> reports) {
        return ListingReportGroupResponse.builder()
                .listingId(listing.getId())
                .title(listing.getTitle())
                .thumbnailUrl(listing.getImageUrls().stream().findFirst().orElse(null))
                .price(listing.getPrice())
                .district(listing.getDistrict())
                .ward(listing.getWard())
                .city(listing.getCity())
                .listingStatus(listing.getStatus())
                .landlordId(listing.getLandlord().getId())
                .landlordName(listing.getLandlord().getFullName())
                .landlordVerified(listing.getLandlord().getIdentityVerifiedAt() != null)
                .lastReportedAt(reports.get(0).getCreatedAt())
                .reports(reports.stream()
                        .map(r -> ListingReportGroupResponse.Item.builder()
                                .id(r.getId())
                                .reporterName(r.getReporter().getFullName())
                                .reason(r.getReason())
                                .details(r.getDetails())
                                .createdAt(r.getCreatedAt())
                                .build())
                        .toList())
                .build();
    }
}
