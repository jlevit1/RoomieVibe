package com.example.project.service.impl;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.InvalidKeyException;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.project.dto.response.IdentityVerificationResponse;
import com.example.project.entity.IdentityVerification;
import com.example.project.entity.IdentityVerificationStatus;
import com.example.project.entity.NotificationType;
import com.example.project.entity.Role;
import com.example.project.entity.User;
import com.example.project.exception.BadRequestException;
import com.example.project.exception.ResourceNotFoundException;
import com.example.project.repository.IdentityVerificationRepository;
import com.example.project.repository.UserRepository;
import com.example.project.service.IdentityVerificationService;
import com.example.project.service.NotificationService;
import com.example.project.service.NotificationService.Mail;
import com.example.project.service.impl.VnptEkycClient.EkycUnavailableException;
import com.example.project.service.impl.VnptEkycClient.FaceMatchResult;
import com.example.project.service.impl.VnptEkycClient.IdCardResult;
import com.example.project.service.impl.VnptEkycClient.UnusablePhotoException;

import lombok.extern.slf4j.Slf4j;

/**
 * Landlord identity check. With VNPT eKYC credentials the card is read and the selfie matched automatically: a clean
 * result is approved on the spot, anything doubtful (name differs, face below threshold, reused CCCD...) is
 * handed to an admin together with the reasons. Without credentials, or when VNPT is down or out of quota,
 * every request goes to an admin. Photos are deleted as soon as a decision is made.
 */
@Slf4j
@Service
public class IdentityVerificationServiceImpl implements IdentityVerificationService {

    private static final int MAX_SUBMISSIONS_PER_DAY = 3;
    private static final int MAX_IMAGE_BYTES = 6 * 1024 * 1024;
    private static final int MIN_AGE = 18;
    private static final String DECIDED_BY_AUTO = "VNPT_EKYC";
    private static final String DECIDED_BY_ADMIN = "ADMIN";
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Pattern DATE = Pattern.compile("(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4})");

    private final IdentityVerificationRepository verificationRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final VnptEkycClient ekyc;
    private final Path storageDir;
    private final byte[] hashKey;

    public IdentityVerificationServiceImpl(IdentityVerificationRepository verificationRepository,
                                           UserRepository userRepository,
                                           NotificationService notificationService,
                                           VnptEkycClient ekyc,
                                           @Value("${app.identity.storage-dir:data/identity}") String storageDir,
                                           @Value("${app.identity.hash-secret:}") String hashSecret,
                                           @Value("${jwt.secret}") String jwtSecret) {
        this.verificationRepository = verificationRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.ekyc = ekyc;
        this.storageDir = Paths.get(storageDir).toAbsolutePath();
        // A separate key is better, but falling back to the JWT secret keeps a fresh checkout working.
        this.hashKey = (hashSecret.isBlank() ? jwtSecret : hashSecret).getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public IdentityVerificationResponse submit(String email, byte[] idFront, byte[] selfie) {
        User user = findUser(email);
        if (user.getRole() != Role.LANDLORD) {
            throw new BadRequestException("Chỉ tài khoản chủ nhà mới cần xác minh danh tính.");
        }
        if (user.getIdentityVerifiedAt() != null) {
            throw new BadRequestException("Tài khoản của bạn đã được xác minh.");
        }
        if (verificationRepository.existsByUserAndStatus(user, IdentityVerificationStatus.PENDING_REVIEW)) {
            throw new BadRequestException("Yêu cầu trước của bạn đang chờ quản trị viên duyệt.");
        }
        if (verificationRepository.countByUserAndCreatedAtAfter(user, Instant.now().minus(Duration.ofDays(1)))
                >= MAX_SUBMISSIONS_PER_DAY) {
            throw new BadRequestException("Bạn đã gửi " + MAX_SUBMISSIONS_PER_DAY + " lần trong 24 giờ, vui lòng thử lại sau.");
        }
        requireImage(idFront, "ảnh mặt trước CCCD");
        requireImage(selfie, "ảnh chân dung");

        IdentityVerification check = IdentityVerification.builder().user(user)
                .status(IdentityVerificationStatus.PENDING_REVIEW).build();
        List<String> notes = new ArrayList<>();

        if (ekyc.isConfigured()) {
            try {
                String rejection = runAutomaticCheck(user, idFront, selfie, check, notes);
                if (rejection != null) {
                    return decide(check, IdentityVerificationStatus.REJECTED, DECIDED_BY_AUTO, rejection);
                }
                if (notes.isEmpty()) {
                    return decide(check, IdentityVerificationStatus.APPROVED, DECIDED_BY_AUTO, null);
                }
            } catch (EkycUnavailableException e) {
                log.warn("VNPT eKYC unavailable, sending identity check of {} to admins: {}", email, e.getMessage());
                notes.add("Chưa kiểm tra tự động được (VNPT eKYC không phản hồi hoặc đã hết lượt), cần xem ảnh thủ công.");
            }
        } else {
            notes.add("Hệ thống chưa bật kiểm tra tự động, cần xem ảnh thủ công.");
        }

        check.setReviewNotes(String.join("\n", notes));
        check.setIdImagePath(store(idFront));
        check.setSelfieImagePath(store(selfie));
        verificationRepository.save(check);
        notifyAdmins(user);
        return toResponse(check, false);
    }

    /**
     * Fills what VNPT eKYC read into {@code check} and collects anything that needs a human into {@code notes}.
     * Returns a rejection reason when the photos themselves are unusable (the landlord should simply retake them).
     */
    private String runAutomaticCheck(User user, byte[] idFront, byte[] selfie, IdentityVerification check,
                                     List<String> notes) throws EkycUnavailableException {
        try {
            String frontHash = ekyc.upload(idFront, "id-front");
            String selfieHash = ekyc.upload(selfie, "selfie");

            IdCardResult card = ekyc.readIdCardFront(frontHash);
            if (card.cardType() != null && card.cardType().toLowerCase().contains("back")) {
                return "Ảnh bạn gửi là mặt sau CCCD. Hãy chụp mặt trước, mặt có ảnh chân dung.";
            }
            check.setFullNameOnCard(card.fullName());
            check.setDobOnCard(card.dob());
            if (card.tamperingWarning()) {
                notes.add("VNPT cảnh báo CCCD có dấu hiệu bị chỉnh sửa hoặc không hợp lệ.");
            }
            if (card.expired()) {
                notes.add("VNPT cảnh báo CCCD đã hết hạn.");
            }

            String idNumber = card.idNumber() == null ? null : card.idNumber().replaceAll("\\s", "");
            if (idNumber == null || !idNumber.matches("\\d{9}|\\d{12}")) {
                notes.add("Không đọc rõ số CCCD trên ảnh.");
            } else {
                check.setIdNumberMasked(mask(idNumber));
                check.setIdNumberHash(hmac(idNumber));
                if (verificationRepository.existsByIdNumberHashAndStatusAndUserNot(
                        check.getIdNumberHash(), IdentityVerificationStatus.APPROVED, user)) {
                    notes.add("Số CCCD này đã được dùng để xác minh một tài khoản chủ nhà khác.");
                }
            }

            if (card.fullName() == null) {
                notes.add("Không đọc rõ họ tên trên CCCD.");
            } else if (!normalizeName(card.fullName()).equals(normalizeName(user.getFullName()))) {
                notes.add("Họ tên trên CCCD (" + card.fullName() + ") khác tên tài khoản (" + user.getFullName() + ").");
            }

            LocalDate dob = parseDate(card.dob());
            if (dob == null) {
                notes.add("Không đọc rõ ngày sinh trên CCCD.");
            } else if (Period.between(dob, LocalDate.now(VN_ZONE)).getYears() < MIN_AGE) {
                notes.add("Theo ngày sinh trên CCCD, người này chưa đủ " + MIN_AGE + " tuổi.");
            }

            FaceMatchResult face = ekyc.compareFaces(frontHash, selfieHash);
            check.setFaceSimilarity(Math.round(face.similarity() * 10) / 10.0);
            if (!face.match()) {
                notes.add("Khuôn mặt trong ảnh chân dung chưa khớp ảnh trên CCCD (độ giống " + check.getFaceSimilarity() + "%).");
            }
            if (!ekyc.isLiveFace(selfieHash)) {
                notes.add("Ảnh chân dung có thể là ảnh chụp lại từ màn hình hoặc ảnh in, không phải người thật.");
            }
            return null;
        } catch (UnusablePhotoException e) {
            return e.isIdCard()
                    ? "Không nhận ra CCCD trong ảnh (ảnh mờ, bị lóa hoặc thiếu góc). Hãy chụp lại mặt trước CCCD rõ nét, đủ 4 góc."
                    : "Không thấy rõ khuôn mặt trong ảnh chân dung. Hãy chụp lại nơi đủ sáng, nhìn thẳng, không che mặt.";
        }
    }

    @Override
    @Transactional(readOnly = true)
    public IdentityVerificationResponse getMine(String email) {
        return verificationRepository.findFirstByUserOrderByCreatedAtDesc(findUser(email))
                .map(v -> toResponse(v, false))
                .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<IdentityVerificationResponse> listPending() {
        return verificationRepository.findByStatusOrderByCreatedAtAsc(IdentityVerificationStatus.PENDING_REVIEW).stream()
                .map(v -> toResponse(v, true))
                .toList();
    }

    @Override
    public long countPending() {
        return verificationRepository.countByStatus(IdentityVerificationStatus.PENDING_REVIEW);
    }

    @Override
    public byte[] getImage(Long id, String kind) {
        IdentityVerification check = findCheck(id);
        String path = "selfie".equals(kind) ? check.getSelfieImagePath() : check.getIdImagePath();
        if (path == null) throw new ResourceNotFoundException("Ảnh đã được xóa sau khi xử lý");
        try {
            return Files.readAllBytes(storageDir.resolve(path));
        } catch (IOException e) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh");
        }
    }

    @Override
    @Transactional
    public IdentityVerificationResponse approve(Long id) {
        IdentityVerification check = findPending(id);
        return decide(check, IdentityVerificationStatus.APPROVED, DECIDED_BY_ADMIN, null);
    }

    @Override
    @Transactional
    public IdentityVerificationResponse reject(Long id, String reason) {
        IdentityVerification check = findPending(id);
        return decide(check, IdentityVerificationStatus.REJECTED, DECIDED_BY_ADMIN, reason.trim());
    }

    private IdentityVerificationResponse decide(IdentityVerification check, IdentityVerificationStatus status,
                                                String decidedBy, String rejectReason) {
        check.setStatus(status);
        check.setDecidedBy(decidedBy);
        check.setDecidedAt(Instant.now());
        check.setRejectReason(rejectReason);
        deleteImages(check);
        verificationRepository.save(check);

        User user = check.getUser();
        if (status == IdentityVerificationStatus.APPROVED) {
            user.setIdentityVerifiedAt(Instant.now());
            userRepository.save(user);
            notificationService.notifyWithMail(user, NotificationType.IDENTITY_APPROVED,
                    "Danh tính của bạn đã được xác minh. Tin đăng của bạn giờ có huy hiệu “Đã xác minh”.",
                    "/listings/mine",
                    new Mail("Bạn đã được xác minh danh tính",
                            List.of("Huy hiệu “Đã xác minh” hiện trên tất cả tin đăng của bạn.",
                                    "Ảnh CCCD và ảnh chân dung đã được xóa khỏi hệ thống."),
                            "Xem tin của tôi"));
        } else {
            notificationService.notifyWithMail(user, NotificationType.IDENTITY_REJECTED,
                    "Xác minh danh tính chưa thành công: " + rejectReason, "/account/verify",
                    new Mail("Xác minh danh tính chưa thành công",
                            List.of("Lý do: " + rejectReason, "Bạn có thể gửi lại ảnh mới bất cứ lúc nào.",
                                    "Ảnh bạn đã gửi đã được xóa khỏi hệ thống."),
                            "Gửi lại"));
        }
        return toResponse(check, false);
    }

    private void notifyAdmins(User landlord) {
        for (User admin : userRepository.findByRoleAndEnabledTrue(Role.ADMIN)) {
            notificationService.notifyWithMail(admin, NotificationType.IDENTITY_SUBMITTED,
                    landlord.getFullName() + " gửi yêu cầu xác minh danh tính, cần duyệt", "/admin/identity",
                    new Mail("Có yêu cầu xác minh chủ nhà cần duyệt",
                            List.of("Chủ nhà: " + landlord.getFullName() + " (" + landlord.getEmail() + ")"),
                            "Xem yêu cầu"));
        }
    }

    private IdentityVerification findPending(Long id) {
        IdentityVerification check = findCheck(id);
        if (check.getStatus() != IdentityVerificationStatus.PENDING_REVIEW) {
            throw new BadRequestException("Yêu cầu này đã được xử lý.");
        }
        return check;
    }

    private IdentityVerification findCheck(Long id) {
        return verificationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu xác minh"));
    }

    private User findUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
    }

    private static void requireImage(byte[] bytes, String label) {
        if (bytes == null || bytes.length == 0) {
            throw new BadRequestException("Vui lòng gửi " + label + ".");
        }
        if (bytes.length > MAX_IMAGE_BYTES) {
            throw new BadRequestException("Ảnh quá lớn (tối đa 6 MB): " + label + ".");
        }
        boolean jpeg = bytes.length > 3 && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8;
        boolean png = bytes.length > 8 && Arrays.equals(Arrays.copyOf(bytes, 4), new byte[] {(byte) 0x89, 'P', 'N', 'G'});
        if (!jpeg && !png) {
            throw new BadRequestException("Chỉ nhận ảnh JPG hoặc PNG: " + label + ".");
        }
    }

    private String store(byte[] image) {
        try {
            Files.createDirectories(storageDir);
            String name = UUID.randomUUID() + ".jpg";
            Files.write(storageDir.resolve(name), image);
            return name;
        } catch (IOException e) {
            throw new IllegalStateException("Could not store identity photo", e);
        }
    }

    private void deleteImages(IdentityVerification check) {
        for (String path : new String[] {check.getIdImagePath(), check.getSelfieImagePath()}) {
            if (path == null) continue;
            try {
                Files.deleteIfExists(storageDir.resolve(path));
            } catch (IOException e) {
                log.warn("Could not delete identity photo {}: {}", path, e.getMessage());
            }
        }
        check.setIdImagePath(null);
        check.setSelfieImagePath(null);
    }

    private String hmac(String idNumber) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hashKey, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(idNumber.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("HmacSHA256 not available", e);
        }
    }

    private static String mask(String idNumber) {
        return idNumber.substring(0, 3) + "*".repeat(idNumber.length() - 6) + idNumber.substring(idNumber.length() - 3);
    }

    /** "Nguyễn  Văn An" and "NGUYEN VAN AN" compare equal. */
    static String normalizeName(String name) {
        String noMarks = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return noMarks.replace('đ', 'd').replace('Đ', 'D').toUpperCase().replaceAll("\\s+", " ").trim();
    }

    private static LocalDate parseDate(String text) {
        if (text == null) return null;
        Matcher m = DATE.matcher(text);
        if (!m.find()) return null;
        try {
            return LocalDate.of(Integer.parseInt(m.group(3)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(1)));
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static IdentityVerificationResponse toResponse(IdentityVerification v, boolean forAdmin) {
        IdentityVerificationResponse.IdentityVerificationResponseBuilder b = IdentityVerificationResponse.builder()
                .id(v.getId())
                .status(v.getStatus())
                .decidedBy(v.getDecidedBy())
                .fullNameOnCard(v.getFullNameOnCard())
                .dobOnCard(v.getDobOnCard())
                .idNumberMasked(v.getIdNumberMasked())
                .faceSimilarity(v.getFaceSimilarity())
                .reviewNotes(v.getReviewNotes() == null || v.getReviewNotes().isBlank()
                        ? List.of() : List.of(v.getReviewNotes().split("\n")))
                .rejectReason(v.getRejectReason())
                .hasImages(v.getIdImagePath() != null)
                .createdAt(v.getCreatedAt())
                .decidedAt(v.getDecidedAt());
        if (forAdmin) {
            b.userId(v.getUser().getId()).userName(v.getUser().getFullName()).userEmail(v.getUser().getEmail());
        }
        return b.build();
    }
}
