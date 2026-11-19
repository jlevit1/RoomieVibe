package com.example.project.controller;

import java.time.Duration;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.project.service.AdministrativeUnits;

import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@Tag(name = "Locations", description = "Don vi hanh chinh sau sap xep 2025")
public class LocationController {

    private final AdministrativeUnits administrativeUnits;

    /** 34 provinces with their wards and the pre-2025 names each ward replaced. Changes only with a new release. */
    @GetMapping("/api/locations/units")
    public ResponseEntity<byte[]> units() {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePublic())
                .body(administrativeUnits.rawJson());
    }
}
