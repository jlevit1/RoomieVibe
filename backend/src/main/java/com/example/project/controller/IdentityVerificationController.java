package com.example.project.controller;

import java.io.IOException;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.project.dto.response.IdentityVerificationResponse;
import com.example.project.service.IdentityVerificationService;

import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@Tag(name = "Identity", description = "Xac minh danh tinh chu nha (tu dong qua VNPT eKYC)")
public class IdentityVerificationController {

    private final IdentityVerificationService identityService;

    @PostMapping(value = "/api/identity-verification", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('LANDLORD')")
    public ResponseEntity<IdentityVerificationResponse> submit(Authentication authentication,
                                                               @RequestPart("idFront") MultipartFile idFront,
                                                               @RequestPart("selfie") MultipartFile selfie) throws IOException {
        return ResponseEntity.ok(identityService.submit(authentication.getName(), idFront.getBytes(), selfie.getBytes()));
    }

    // 200 with an empty body when the user never submitted, so the page can tell "not started" from an error.
    @GetMapping("/api/identity-verification/me")
    public ResponseEntity<IdentityVerificationResponse> mine(Authentication authentication) {
        return ResponseEntity.ok(identityService.getMine(authentication.getName()));
    }
}
