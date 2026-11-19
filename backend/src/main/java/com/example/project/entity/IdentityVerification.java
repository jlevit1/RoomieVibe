package com.example.project.entity;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * One landlord identity check (CCCD photo + selfie). The photos live on disk only while an admin may still
 * need them and are deleted once a decision is made; the CCCD number is kept only as a keyed hash
 * (to stop one CCCD backing several landlord accounts) plus a masked copy for display.
 */
@Entity
@Table(name = "identity_verifications")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class IdentityVerification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    // varchar, not a MySQL enum, so new statuses never need an ALTER TABLE.
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "varchar(20)")
    private IdentityVerificationStatus status;

    /** "VNPT_EKYC" when the automatic check decided, "ADMIN" when a person did. */
    @Column(length = 20)
    private String decidedBy;

    private String fullNameOnCard;

    private String dobOnCard;

    @Column(length = 20)
    private String idNumberMasked;

    @Column(length = 64)
    private String idNumberHash;

    private Double faceSimilarity;

    /** Why the automatic check handed this to an admin, one reason per line. */
    @Column(columnDefinition = "TEXT")
    private String reviewNotes;

    private String rejectReason;

    private String idImagePath;

    private String selfieImagePath;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    private Instant decidedAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }
}
