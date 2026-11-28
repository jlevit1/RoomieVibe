package com.example.project.repository;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import com.example.project.entity.EmailVerificationCode;
import com.example.project.entity.User;

public interface EmailVerificationCodeRepository extends JpaRepository<EmailVerificationCode, Long> {

    Optional<EmailVerificationCode> findFirstByUserOrderByCreatedAtDesc(User user);

    // Sending a new code (or verifying one) retires every other code still open for that account.
    // Own transaction because register/login call it outside one (login must keep the new code even when it throws).
    @Transactional
    @Modifying
    @Query("UPDATE EmailVerificationCode c SET c.usedAt = :now WHERE c.user = :user AND c.usedAt IS NULL")
    int retireOpenCodes(@Param("user") User user, @Param("now") Instant now);
}
