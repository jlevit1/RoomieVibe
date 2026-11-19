package com.example.project.dto.response;

import java.time.Instant;
import java.util.List;

import com.example.project.entity.IdentityVerificationStatus;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class IdentityVerificationResponse {

    private Long id;
    private IdentityVerificationStatus status;
    private String decidedBy;
    private String fullNameOnCard;
    private String dobOnCard;
    private String idNumberMasked;
    private Double faceSimilarity;
    private List<String> reviewNotes;
    private String rejectReason;
    private boolean hasImages;
    private Instant createdAt;
    private Instant decidedAt;

    // Only filled for admins.
    private Long userId;
    private String userName;
    private String userEmail;
}
