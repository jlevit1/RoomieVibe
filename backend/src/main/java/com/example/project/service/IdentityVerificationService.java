package com.example.project.service;

import com.example.project.dto.response.IdentityVerificationResponse;

public interface IdentityVerificationService {

    /**
     * Landlord sends the front of their CCCD and a selfie; VNPT eKYC approves or rejects it on the spot.
     * Throws a BadRequestException (nothing recorded) when the eKYC service cannot be used right now.
     */
    IdentityVerificationResponse submit(String email, byte[] idFront, byte[] selfie);

    /** Latest check of the signed-in user, or null if they never submitted one. */
    IdentityVerificationResponse getMine(String email);
}
