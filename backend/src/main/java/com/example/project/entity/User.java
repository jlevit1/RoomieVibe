package com.example.project.entity;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String fullName;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String password;

    private String phone;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private Role role = Role.USER;

    @Column(nullable = false)
    @Builder.Default
    private Boolean enabled = true;

    // Email/password sign-ups confirm their address with an emailed code before they can log in. Google sign-ins,
    // seeded accounts and every row that existed before this column was added count as verified (DB default).
    @Column(nullable = false, columnDefinition = "boolean default true")
    @Builder.Default
    private Boolean emailVerified = true;

    @Column(nullable = false)
    @Builder.Default
    private BigDecimal balance = BigDecimal.ZERO;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    // Set when the landlord's CCCD + selfie check is approved; shown as the "Đã xác minh" badge.
    private Instant identityVerifiedAt;

    // Where tenants transfer rent to, through VietQR. bankBin is the 6-digit NAPAS code (970436 = Vietcombank).
    @Column(length = 6)
    private String bankBin;

    @Column(length = 30)
    private String bankAccountNumber;

    @Column(length = 100)
    private String bankAccountName;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }
}
