package com.example.project.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.project.entity.IdentityVerification;
import com.example.project.entity.IdentityVerificationStatus;
import com.example.project.entity.User;

public interface IdentityVerificationRepository extends JpaRepository<IdentityVerification, Long> {

    Optional<IdentityVerification> findFirstByUserOrderByCreatedAtDesc(User user);

    boolean existsByUserAndStatus(User user, IdentityVerificationStatus status);

    long countByUserAndCreatedAtAfter(User user, Instant since);

    List<IdentityVerification> findByStatusOrderByCreatedAtAsc(IdentityVerificationStatus status);

    long countByStatus(IdentityVerificationStatus status);

    /** An approved check for this CCCD on someone else's account means the same card is being reused. */
    boolean existsByIdNumberHashAndStatusAndUserNot(String idNumberHash, IdentityVerificationStatus status, User user);
}
