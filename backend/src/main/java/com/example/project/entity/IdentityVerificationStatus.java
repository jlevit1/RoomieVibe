package com.example.project.entity;

public enum IdentityVerificationStatus {
    /** Waiting for an admin to look at the photos (automatic check unavailable or not conclusive). */
    PENDING_REVIEW,
    APPROVED,
    REJECTED
}
