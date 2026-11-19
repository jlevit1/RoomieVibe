package com.example.project.service;

import java.util.List;

import com.example.project.dto.response.IdentityVerificationResponse;

public interface IdentityVerificationService {

    /** Landlord sends the front of their CCCD and a selfie; checked automatically when possible, else queued for admins. */
    IdentityVerificationResponse submit(String email, byte[] idFront, byte[] selfie);

    /** Latest check of the signed-in user, or null if they never submitted one. */
    IdentityVerificationResponse getMine(String email);

    List<IdentityVerificationResponse> listPending();

    long countPending();

    /** "id" or "selfie"; only available while the check is still pending. */
    byte[] getImage(Long id, String kind);

    IdentityVerificationResponse approve(Long id);

    IdentityVerificationResponse reject(Long id, String reason);
}
