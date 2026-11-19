package com.example.project.service;

import java.util.Optional;

public interface GeocodingService {

    Optional<GeoPlace> geocode(String query);

    /** The post-2025 ward ("Cầu Giấy") and province ("Hà Nội") at a point, from Goong's new-address API. */
    Optional<WardHit> wardAt(double latitude, double longitude);

    record WardHit(String ward, String province) {
    }

    record GeoPlace(String address, double latitude, double longitude) {
    }
}
