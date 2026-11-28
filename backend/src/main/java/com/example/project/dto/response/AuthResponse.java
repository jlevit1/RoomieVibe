package com.example.project.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
@AllArgsConstructor
public class AuthResponse {
    private String token;
    private Long userId;
    private String fullName;
    private String email;
    private String role;

    // Only after an email/password sign-up: no token yet, the user must enter the emailed code first.
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Boolean emailVerificationRequired;
}
