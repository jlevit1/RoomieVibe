package com.example.project.controller;

import java.io.IOException;
import java.util.List;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.project.dto.request.RejectIdentityRequest;
import com.example.project.dto.response.IdentityVerificationResponse;
import com.example.project.service.IdentityVerificationService;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@Tag(name = "Identity", description = "Xac minh danh tinh chu nha")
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

    @GetMapping("/api/admin/identity-verifications")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<IdentityVerificationResponse>> pending() {
        return ResponseEntity.ok(identityService.listPending());
    }

    @GetMapping("/api/admin/identity-verifications/count")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Long>> pendingCount() {
        return ResponseEntity.ok(Map.of("count", identityService.countPending()));
    }

    @GetMapping("/api/admin/identity-verifications/{id}/images/{kind}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> image(@PathVariable Long id, @PathVariable String kind) {
        byte[] bytes = identityService.getImage(id, kind);
        boolean png = bytes.length > 1 && (bytes[0] & 0xFF) == 0x89;
        return ResponseEntity.ok()
                .contentType(png ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.noStore())
                .body(bytes);
    }

    @PatchMapping("/api/admin/identity-verifications/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<IdentityVerificationResponse> approve(@PathVariable Long id) {
        return ResponseEntity.ok(identityService.approve(id));
    }

    @PatchMapping("/api/admin/identity-verifications/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<IdentityVerificationResponse> reject(@PathVariable Long id,
                                                               @Valid @RequestBody RejectIdentityRequest request) {
        return ResponseEntity.ok(identityService.reject(id, request.getReason()));
    }
}
