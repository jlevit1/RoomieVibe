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
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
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
 * Landlord identity check, fully automatic through VNPT eKYC: the card is read, the selfie matched and checked
 * for liveness, and the request is approved or rejected on the spot with a concrete reason - no admin review.
 * When VNPT cannot be used (not configured, expired token, outage, no quota) nothing is recorded and the
 * landlord is asked to try again later. Photos are never stored on our side.
 */
@Slf4j
@Service
public class IdentityVerificationServiceImpl implements IdentityVerificationService {

    private static final int MAX_SUBMISSIONS_PER_DAY = 3;
    private static final int MAX_IMAGE_BYTES = 6 * 1024 * 1024;
    private static final int MIN_AGE = 18;
    private static final String DECIDED_BY_AUTO = "VNPT_EKYC";
    private static final String DECIDED_BY_SYSTEM = "SYSTEM";
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Locale VI = Locale.forLanguageTag("vi-VN");
    private static final Pattern DATE = Pattern.compile("(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4})");
    private static final String UNAVAILABLE =
            "Hệ thống xác minh danh tính đang tạm gián đoạn. Ảnh của bạn chưa được lưu, vui lòng thử lại sau ít phút.";
    private static final String RETAKE_FRONT =
            "Hãy chụp lại mặt trước CCCD rõ nét, đủ 4 góc, không bị lóa hoặc che chữ.";
    private static final String RETAKE_SELFIE =
            "Hãy chụp lại ảnh chân dung trực tiếp bằng camera, nơi đủ sáng, nhìn thẳng, không đeo kính râm hay khẩu trang.";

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

    /** What the automatic check decided: a rejection reason, or approval (optionally renaming the account). */
    private record Outcome(String rejectReason, String nameOnCard) {
        static Outcome reject(String reason) {
            return new Outcome(reason, null);
        }
    }

    // Not @Transactional on purpose: the VNPT calls can take tens of seconds and must not hold a DB connection.
    @Override
    public IdentityVerificationResponse submit(String email, byte[] idFront, byte[] selfie) {
        User user = findUser(email);
        if (user.getRole() != Role.LANDLORD) {
            throw new BadRequestException("Chỉ tài khoản chủ nhà mới cần xác minh danh tính.");
        }
        if (user.getIdentityVerifiedAt() != null) {
            throw new BadRequestException("Tài khoản của bạn đã được xác minh.");
        }
        if (verificationRepository.countByUserAndCreatedAtAfter(user, Instant.now().minus(Duration.ofDays(1)))
                >= MAX_SUBMISSIONS_PER_DAY) {
            throw new BadRequestException("Bạn đã gửi " + MAX_SUBMISSIONS_PER_DAY + " lần trong 24 giờ, vui lòng thử lại sau.");
        }
        requireImage(idFront, "ảnh mặt trước CCCD");
        requireImage(selfie, "ảnh chân dung");
        if (!ekyc.isUsable()) {
            log.warn("Identity check of {} refused: VNPT eKYC not usable (configured={}, token expires {})",
                    email, ekyc.isConfigured(), ekyc.accessTokenExpiresAt());
            throw new BadRequestException(UNAVAILABLE);
        }

        IdentityVerification check = IdentityVerification.builder().user(user)
                .status(IdentityVerificationStatus.REJECTED).build();
        Outcome outcome;
        try {
            outcome = runAutomaticCheck(user, idFront, selfie, check);
        } catch (EkycUnavailableException e) {
            log.warn("VNPT eKYC unavailable for {}: {}", email, e.getMessage());
            throw new BadRequestException(UNAVAILABLE);
        }

        if (outcome.rejectReason() != null) {
            return decide(check, IdentityVerificationStatus.REJECTED, outcome.rejectReason(), null);
        }
        String renamedTo = null;
        if (outcome.nameOnCard() != null && !normalizeName(outcome.nameOnCard()).equals(normalizeName(user.getFullName()))) {
            renamedTo = titleCase(outcome.nameOnCard());
            check.setReviewNotes("Tên tài khoản đã được cập nhật theo CCCD: " + renamedTo);
            user.setFullName(renamedTo);
        }
        return decide(check, IdentityVerificationStatus.APPROVED, null, renamedTo);
    }

    /**
     * Reads the card, then (only if the card is fine) compares the faces and checks liveness, so a bad card photo
     * costs as few VNPT calls as possible. Fills what VNPT read into {@code check}.
     */
    private Outcome runAutomaticCheck(User user, byte[] idFront, byte[] selfie, IdentityVerification check)
            throws EkycUnavailableException {
        try {
            String frontHash = ekyc.upload(idFront, "id-front");
            IdCardResult card = ekyc.readIdCardFront(frontHash);
            if (card.cardType() != null && card.cardType().toLowerCase().contains("back")) {
                return Outcome.reject("Ảnh bạn gửi là mặt sau CCCD. Hãy chụp mặt trước, mặt có ảnh chân dung.");
            }
            check.setFullNameOnCard(card.fullName());
            check.setDobOnCard(card.dob());

            String idNumber = card.idNumber() == null ? null : card.idNumber().replaceAll("\\s", "");
            boolean idReadable = idNumber != null && idNumber.matches("\\d{9}|\\d{12}");
            if (idReadable) {
                check.setIdNumberMasked(mask(idNumber));
                check.setIdNumberHash(hmac(idNumber));
            }
            LocalDate dob = parseDate(card.dob());
            if (card.tamperingWarning()) {
                return Outcome.reject("CCCD có dấu hiệu bị chỉnh sửa hoặc không hợp lệ. Hãy chụp trực tiếp CCCD gốc, "
                        + "không dùng ảnh đã qua chỉnh sửa hay bản photo.");
            }
            if (card.expired()) {
                return Outcome.reject("CCCD đã hết hạn sử dụng. Hãy xác minh bằng CCCD còn hạn.");
            }
            if (!idReadable || card.fullName() == null || dob == null) {
                return Outcome.reject("Không đọc rõ số CCCD, họ tên hoặc ngày sinh trên ảnh. " + RETAKE_FRONT);
            }
            if (verificationRepository.existsByIdNumberHashAndStatusAndUserNot(
                    check.getIdNumberHash(), IdentityVerificationStatus.APPROVED, user)) {
                return Outcome.reject("Số CCCD này đã được dùng để xác minh một tài khoản chủ nhà khác.");
            }
            if (Period.between(dob, LocalDate.now(VN_ZONE)).getYears() < MIN_AGE) {
                return Outcome.reject("Chủ nhà phải đủ " + MIN_AGE + " tuổi theo ngày sinh trên CCCD.");
            }

            String selfieHash = ekyc.upload(selfie, "selfie");
            FaceMatchResult face = ekyc.compareFaces(frontHash, selfieHash);
            check.setFaceSimilarity(Math.round(face.similarity() * 10) / 10.0);
            if (!face.match()) {
                return Outcome.reject("Khuôn mặt trong ảnh chân dung chưa khớp ảnh trên CCCD (độ giống "
                        + check.getFaceSimilarity() + "%). Người chụp chân dung phải là chủ CCCD. " + RETAKE_SELFIE);
            }
            if (!ekyc.isLiveFace(selfieHash)) {
                return Outcome.reject("Ảnh chân dung có vẻ được chụp lại từ màn hình hoặc ảnh in, không phải người thật. "
                        + RETAKE_SELFIE);
            }
            return new Outcome(null, card.fullName());
        } catch (UnusablePhotoException e) {
            return Outcome.reject(e.isIdCard()
                    ? "Không nhận ra CCCD trong ảnh. " + RETAKE_FRONT
                    : "Không thấy rõ khuôn mặt trong ảnh chân dung. " + RETAKE_SELFIE);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public IdentityVerificationResponse getMine(String email) {
        return verificationRepository.findFirstByUserOrderByCreatedAtDesc(findUser(email))
                .map(this::toResponse)
                .orElse(null);
    }

    /**
     * Requests queued for manual review before verification became fully automatic: close them, delete their
     * photos and ask the landlord to submit again, so no ID photos stay on disk.
     */
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void closeLegacyManualReviews() {
        List<IdentityVerification> pending =
                verificationRepository.findByStatusOrderByCreatedAtAsc(IdentityVerificationStatus.PENDING_REVIEW);
        for (IdentityVerification check : pending) {
            check.setStatus(IdentityVerificationStatus.REJECTED);
            check.setDecidedBy(DECIDED_BY_SYSTEM);
            check.setDecidedAt(Instant.now());
            check.setRejectReason("Hệ thống đã chuyển sang xác minh tự động. Hãy gửi lại ảnh để được xác minh ngay.");
            deleteImages(check);
            verificationRepository.save(check);
            notificationService.notifyWithMail(check.getUser(), NotificationType.IDENTITY_REJECTED,
                    "Hãy gửi lại ảnh xác minh danh tính, giờ kết quả có ngay sau vài giây.", "/account/verify",
                    new Mail("Hãy gửi lại yêu cầu xác minh danh tính",
                            List.of("RoomieVibe đã chuyển sang xác minh tự động, không cần chờ duyệt nữa.",
                                    "Ảnh bạn gửi trước đây đã được xóa khỏi hệ thống."),
                            "Gửi lại"));
        }
        if (!pending.isEmpty()) {
            log.info("Closed {} identity check(s) left over from manual review", pending.size());
        }
    }

    private IdentityVerificationResponse decide(IdentityVerification check, IdentityVerificationStatus status,
                                                String rejectReason, String renamedTo) {
        check.setStatus(status);
        check.setDecidedBy(DECIDED_BY_AUTO);
        check.setDecidedAt(Instant.now());
        check.setRejectReason(rejectReason);
        verificationRepository.save(check);

        User user = check.getUser();
        if (status == IdentityVerificationStatus.APPROVED) {
            user.setIdentityVerifiedAt(Instant.now());
            userRepository.save(user);
            List<String> lines = renamedTo == null
                    ? List.of("Huy hiệu “Đã xác minh” hiện trên tất cả tin đăng của bạn.")
                    : List.of("Huy hiệu “Đã xác minh” hiện trên tất cả tin đăng của bạn.",
                              "Tên tài khoản đã được cập nhật theo CCCD: " + renamedTo + ".");
            notificationService.notifyWithMail(user, NotificationType.IDENTITY_APPROVED,
                    "Danh tính của bạn đã được xác minh. Tin đăng của bạn giờ có huy hiệu “Đã xác minh”.",
                    "/listings/mine",
                    new Mail("Bạn đã được xác minh danh tính", lines, "Xem tin của tôi"));
        }
        // A rejection is shown on the page right away, so no notification or email is needed.
        return toResponse(check);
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

    /** "NGUYỄN VĂN AN" -> "Nguyễn Văn An". */
    static String titleCase(String name) {
        StringBuilder out = new StringBuilder();
        for (String word : name.trim().toLowerCase(VI).split("\\s+")) {
            if (word.isEmpty()) continue;
            if (!out.isEmpty()) out.append(' ');
            out.append(word.substring(0, 1).toUpperCase(VI)).append(word.substring(1));
        }
        return out.toString();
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

    private IdentityVerificationResponse toResponse(IdentityVerification v) {
        return IdentityVerificationResponse.builder()
                .id(v.getId())
                .status(v.getStatus())
                .decidedBy(v.getDecidedBy())
                .fullNameOnCard(v.getFullNameOnCard())
                .dobOnCard(v.getDobOnCard())
                .idNumberMasked(v.getIdNumberMasked())
                .faceSimilarity(v.getFaceSimilarity())
                .reviewNotes(v.getReviewNotes() == null || v.getReviewNotes().isBlank()
                        ? List.of() : java.util.Arrays.stream(v.getReviewNotes().split("\n"))
                                .map(com.example.project.exception.MessageTranslator::translate).toList())
                .rejectReason(com.example.project.exception.MessageTranslator.translate(v.getRejectReason()))
                .hasImages(false)
                .createdAt(v.getCreatedAt())
                .decidedAt(v.getDecidedAt())
                .userId(v.getUser().getId())
                .userName(v.getUser().getFullName())
                .build();
    }
}
