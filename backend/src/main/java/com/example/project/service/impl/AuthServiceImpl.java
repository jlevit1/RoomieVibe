package com.example.project.service.impl;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.project.dto.request.ForgotPasswordRequest;
import com.example.project.dto.request.GoogleLoginRequest;
import com.example.project.dto.request.LoginRequest;
import com.example.project.dto.request.RegisterRequest;
import com.example.project.dto.request.ResendVerificationRequest;
import com.example.project.dto.request.ResetPasswordRequest;
import com.example.project.dto.request.VerifyEmailRequest;
import com.example.project.dto.request.VerifyResetCodeRequest;
import com.example.project.dto.response.AuthResponse;
import com.example.project.dto.response.ResetCodeVerifiedResponse;
import com.example.project.entity.EmailVerificationCode;
import com.example.project.entity.PasswordResetToken;
import com.example.project.entity.Role;
import com.example.project.entity.User;
import com.example.project.exception.BadRequestException;
import com.example.project.exception.EmailNotVerifiedException;
import com.example.project.exception.ResourceNotFoundException;
import com.example.project.repository.EmailVerificationCodeRepository;
import com.example.project.repository.PasswordResetTokenRepository;
import com.example.project.repository.UserRepository;
import com.example.project.security.CustomUserDetailsService;
import com.example.project.security.GoogleTokenVerifier;
import com.example.project.security.JwtService;
import com.example.project.security.TokenBlacklistService;
import com.example.project.service.AuthService;
import com.example.project.service.MailService;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final CustomUserDetailsService userDetailsService;
    private final TokenBlacklistService blacklistService;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final PasswordResetTokenRepository resetTokenRepository;
    private final EmailVerificationCodeRepository verificationCodeRepository;
    private final MailService mailService;

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String INVALID_RESET_SESSION = "Phiên đặt lại mật khẩu đã hết hạn. Vui lòng gửi lại mã.";
    private static final String WRONG_CODE = "Mã xác nhận không đúng hoặc đã hết hạn.";
    private static final String TOO_MANY_ATTEMPTS = "Bạn đã nhập sai quá nhiều lần. Vui lòng gửi mã mới.";
    private static final int MAX_CODE_ATTEMPTS = 5;
    private static final int VERIFY_VALID_MINUTES = 15;
    private static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);

    @Value("${app.password-reset.valid-minutes:30}")
    private int resetValidMinutes;

    @Override
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new BadRequestException("Email da duoc su dung: " + request.getEmail());
        }

        Role role = request.getRole() == null ? Role.USER : request.getRole();
        if (role == Role.ADMIN) {
            throw new BadRequestException("Khong the tu dang ky voi vai tro ADMIN");
        }

        User user = User.builder()
                .fullName(request.getFullName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .phone(request.getPhone())
                .role(role)
                .emailVerified(false)
                .build();

        try {
            userRepository.save(user);
        } catch (DataIntegrityViolationException e) {
            // Two concurrent registrations for the same email can both pass the
            // existsByEmail check above before either commits; the DB's unique
            // constraint on email is the real guard, this turns that race into the
            // same clean error the pre-check gives instead of a raw 500.
            throw new BadRequestException("Email da duoc su dung: " + request.getEmail());
        }
        // No token yet: the account is usable only after the emailed code is entered (welcome mail follows then).
        issueVerificationCode(user);
        return AuthResponse.builder()
                .userId(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .role(user.getRole().name())
                .emailVerificationRequired(true)
                .build();
    }

    @Override
    public AuthResponse login(LoginRequest request) {
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword()));

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new ResourceNotFoundException("Email khong ton tai"));
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            // Right password, unconfirmed address: make sure a fresh code is on its way, then send them to the code screen.
            boolean recent = verificationCodeRepository.findFirstByUserOrderByCreatedAtDesc(user)
                    .filter(c -> c.isUsable() && c.getCreatedAt().isAfter(Instant.now().minus(RESEND_COOLDOWN)))
                    .isPresent();
            if (!recent) issueVerificationCode(user);
            throw new EmailNotVerifiedException(user.getEmail());
        }

        UserDetails userDetails = userDetailsService.loadUserByUsername(user.getEmail());
        String token = jwtService.generateToken(userDetails);

        return buildAuthResponse(user, token);
    }

    @Override
    public AuthResponse googleLogin(GoogleLoginRequest request) {
        GoogleIdToken.Payload payload = googleTokenVerifier.verify(request.getIdToken());
        String email = payload.getEmail();
        String fullName = (String) payload.get("name");

        User user = userRepository.findByEmail(email)
                .orElseGet(() -> registerGoogleUser(email, fullName, request.getRole()));
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            // Google has already proven this address belongs to the person signing in.
            user.setEmailVerified(true);
            userRepository.save(user);
        }

        UserDetails userDetails = userDetailsService.loadUserByUsername(user.getEmail());
        String token = jwtService.generateToken(userDetails);

        return buildAuthResponse(user, token);
    }

    private User registerGoogleUser(String email, String fullName, Role requestedRole) {
        Role role = requestedRole == null ? Role.USER : requestedRole;
        if (role == Role.ADMIN) {
            throw new BadRequestException("Khong the tu dang ky voi vai tro ADMIN");
        }

        User user = User.builder()
                .fullName(fullName != null ? fullName : email)
                .email(email)
                .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                .role(role)
                .build();

        User saved = userRepository.save(user);
        mailService.sendWelcome(saved);
        return saved;
    }

    @Override
    public void logout(String token) {
        blacklistService.blacklist(token);
    }

    @Override
    // A wrong code throws, but the attempt counter it bumped must still be saved.
    @Transactional(noRollbackFor = BadRequestException.class)
    public AuthResponse verifyEmail(VerifyEmailRequest request) {
        User user = userRepository.findByEmail(request.getEmail().trim())
                .filter(User::getEnabled)
                .orElseThrow(() -> new BadRequestException(WRONG_CODE));
        if (Boolean.TRUE.equals(user.getEmailVerified())) {
            throw new BadRequestException("Email này đã được xác nhận, bạn có thể đăng nhập.");
        }
        EmailVerificationCode pending = verificationCodeRepository.findFirstByUserOrderByCreatedAtDesc(user)
                .filter(EmailVerificationCode::isUsable)
                .orElseThrow(() -> new BadRequestException(WRONG_CODE + " Hãy bấm gửi lại mã."));

        if (pending.getAttempts() >= MAX_CODE_ATTEMPTS) {
            pending.setUsedAt(Instant.now());
            throw new BadRequestException(TOO_MANY_ATTEMPTS);
        }
        boolean matches = MessageDigest.isEqual(
                pending.getCodeHash().getBytes(StandardCharsets.UTF_8),
                sha256(request.getCode().trim()).getBytes(StandardCharsets.UTF_8));
        if (!matches) {
            pending.setAttempts(pending.getAttempts() + 1);
            if (pending.getAttempts() >= MAX_CODE_ATTEMPTS) {
                pending.setUsedAt(Instant.now());
                throw new BadRequestException(TOO_MANY_ATTEMPTS);
            }
            throw new BadRequestException(WRONG_CODE + " Bạn còn " + (MAX_CODE_ATTEMPTS - pending.getAttempts()) + " lần thử.");
        }

        verificationCodeRepository.retireOpenCodes(user, Instant.now());
        user.setEmailVerified(true);
        userRepository.save(user);
        mailService.sendWelcome(user);

        UserDetails userDetails = userDetailsService.loadUserByUsername(user.getEmail());
        return buildAuthResponse(user, jwtService.generateToken(userDetails));
    }

    @Override
    @Transactional
    public void resendEmailVerification(ResendVerificationRequest request) {
        Optional<User> found = userRepository.findByEmail(request.getEmail().trim())
                .filter(u -> u.getEnabled() && !Boolean.TRUE.equals(u.getEmailVerified()));
        if (found.isEmpty()) return; // silent, so the endpoint can't be used to probe which emails are registered
        User user = found.get();
        verificationCodeRepository.findFirstByUserOrderByCreatedAtDesc(user)
                .filter(c -> c.getCreatedAt().isAfter(Instant.now().minus(RESEND_COOLDOWN)))
                .ifPresent(c -> {
                    long wait = RESEND_COOLDOWN.getSeconds()
                            - Duration.between(c.getCreatedAt(), Instant.now()).getSeconds();
                    throw new BadRequestException("Vui lòng đợi " + Math.max(wait, 1) + " giây rồi gửi lại mã.");
                });
        issueVerificationCode(user);
    }

    private void issueVerificationCode(User user) {
        verificationCodeRepository.retireOpenCodes(user, Instant.now());
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        verificationCodeRepository.save(EmailVerificationCode.builder()
                .user(user)
                .codeHash(sha256(code))
                .expiresAt(Instant.now().plus(Duration.ofMinutes(VERIFY_VALID_MINUTES)))
                .build());
        mailService.sendEmailVerificationCode(user, code, VERIFY_VALID_MINUTES);
    }

    @Override
    @Transactional
    public void requestPasswordReset(ForgotPasswordRequest request) {
        userRepository.findByEmail(request.getEmail().trim())
                .filter(User::getEnabled)
                .ifPresent(user -> {
                    resetTokenRepository.retireOpenTokens(user, Instant.now());
                    String code = String.format("%06d", RANDOM.nextInt(1_000_000));
                    resetTokenRepository.save(PasswordResetToken.builder()
                            .user(user)
                            // Placeholder nobody knows; the real token is issued only after the code is verified.
                            .tokenHash(sha256(newRawToken()))
                            .codeHash(sha256(code))
                            .expiresAt(Instant.now().plus(Duration.ofMinutes(resetValidMinutes)))
                            .build());
                    mailService.sendPasswordResetCode(user, code, resetValidMinutes);
                });
    }

    @Override
    // A wrong code throws, but the attempt counter it bumped must still be saved.
    @Transactional(noRollbackFor = BadRequestException.class)
    public ResetCodeVerifiedResponse verifyResetCode(VerifyResetCodeRequest request) {
        User user = userRepository.findByEmail(request.getEmail().trim())
                .filter(User::getEnabled)
                .orElseThrow(() -> new BadRequestException(WRONG_CODE));
        PasswordResetToken pending = resetTokenRepository.findFirstByUserAndUsedAtIsNullOrderByCreatedAtDesc(user)
                .filter(t -> t.getCodeHash() != null && t.isUsable())
                .orElseThrow(() -> new BadRequestException(WRONG_CODE));

        if (pending.getAttempts() >= MAX_CODE_ATTEMPTS) {
            pending.setUsedAt(Instant.now());
            throw new BadRequestException(TOO_MANY_ATTEMPTS);
        }
        boolean matches = MessageDigest.isEqual(
                pending.getCodeHash().getBytes(StandardCharsets.UTF_8),
                sha256(request.getCode().trim()).getBytes(StandardCharsets.UTF_8));
        if (!matches) {
            pending.setAttempts(pending.getAttempts() + 1);
            if (pending.getAttempts() >= MAX_CODE_ATTEMPTS) {
                pending.setUsedAt(Instant.now());
                throw new BadRequestException(TOO_MANY_ATTEMPTS);
            }
            throw new BadRequestException(WRONG_CODE + " Bạn còn " + (MAX_CODE_ATTEMPTS - pending.getAttempts()) + " lần thử.");
        }

        String rawToken = newRawToken();
        pending.setCodeHash(null);
        pending.setTokenHash(sha256(rawToken));
        pending.setExpiresAt(Instant.now().plus(Duration.ofMinutes(resetValidMinutes)));
        return new ResetCodeVerifiedResponse(rawToken);
    }

    @Override
    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        PasswordResetToken resetToken = findUsableToken(request.getToken());
        User user = resetToken.getUser();
        if (!user.getEnabled()) {
            throw new BadRequestException(INVALID_RESET_SESSION);
        }
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
        resetTokenRepository.retireOpenTokens(user, Instant.now());
        mailService.sendPasswordChanged(user);
    }

    private PasswordResetToken findUsableToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new BadRequestException(INVALID_RESET_SESSION);
        }
        // codeHash == null: the token only becomes valid after its emailed code was verified.
        return resetTokenRepository.findByTokenHash(sha256(rawToken.trim()))
                .filter(t -> t.getCodeHash() == null && t.isUsable())
                .orElseThrow(() -> new BadRequestException(INVALID_RESET_SESSION));
    }

    private static String newRawToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    private AuthResponse buildAuthResponse(User user, String token) {
        return AuthResponse.builder()
                .token(token)
                .userId(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .role(user.getRole().name())
                .build();
    }
}
