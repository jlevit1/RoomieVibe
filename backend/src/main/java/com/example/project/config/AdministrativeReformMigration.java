package com.example.project.config;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.example.project.service.AdministrativeUnits;
import com.example.project.service.AdministrativeUnits.Location;
import com.example.project.service.GeocodingService;

import lombok.RequiredArgsConstructor;

/**
 * Moves addresses saved before the 2025 reform (63 provinces, quận/huyện) to the 34-province, ward-based model.
 * Runs after {@link DataSeeder}, whose seed data still uses the old names. A listing counts as converted once it
 * has a legacy_city, so each one is converted only once. Listings still without a ward then get one from their
 * coordinates through Goong's new-address API, retried on later startups if Goong was unavailable; without a
 * Goong key they keep only the old district.
 *
 * <p>Plain JDBC on purpose: going through the entities would bump every row's updatedAt.
 */
@Component
@Order(2)
@RequiredArgsConstructor
public class AdministrativeReformMigration implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdministrativeReformMigration.class);
    // Goong answers 429 when called back to back.
    private static final long GOONG_PAUSE_MS = 300;

    private final JdbcTemplate jdbc;
    private final AdministrativeUnits units;
    private final GeocodingService geocodingService;

    @Override
    public void run(String... args) {
        migrateListings();
        fillMissingWards();
        migrateRoommateProfiles();
    }

    private void migrateListings() {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, city, district, ward FROM room_listings WHERE legacy_city IS NULL");
        if (rows.isEmpty()) {
            return;
        }
        log.info("Chuyen {} tin dang sang dia gioi hanh chinh moi (2025)", rows.size());
        for (Map<String, Object> row : rows) {
            Long id = ((Number) row.get("id")).longValue();
            String city = (String) row.get("city");
            String district = (String) row.get("district");
            String ward = (String) row.get("ward");

            String newProvince = units.currentProvince(city).orElse(null);
            if (newProvince == null) {
                log.warn("Tin {}: khong nhan ra tinh/thanh '{}', giu nguyen", id, city);
                continue;
            }
            Location location = units.fromLegacy(city, district, ward, null).orElse(null);
            if (location == null) {
                continue;
            }
            jdbc.update("UPDATE room_listings SET city = ?, district = ?, ward = ?, legacy_city = ? WHERE id = ?",
                    location.city(), location.legacyDistrict(), location.ward(), location.legacyCity(), id);
        }
    }

    /** Most old listings only had a district; their new ward comes from their coordinates. */
    private void fillMissingWards() {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, city, district, latitude, longitude FROM room_listings "
                        + "WHERE ward IS NULL AND legacy_city IS NOT NULL AND latitude IS NOT NULL AND longitude IS NOT NULL");
        if (rows.isEmpty()) {
            return;
        }
        int filled = 0;
        int corrected = 0;
        for (Map<String, Object> row : rows) {
            Long id = ((Number) row.get("id")).longValue();
            String city = (String) row.get("city");
            String district = (String) row.get("district");
            AdministrativeUnits.Ward ward = geocodingService
                    .wardAt(((Number) row.get("latitude")).doubleValue(), ((Number) row.get("longitude")).doubleValue())
                    .filter(hit -> city.equals(units.currentProvince(hit.province()).orElse(null)))
                    .flatMap(hit -> units.findWard(city, hit.ward(), district))
                    .orElse(null);
            if (ward != null) {
                boolean districtMatches = ward.legacyDistricts().stream().anyMatch(d -> d.name().equals(district));
                if (districtMatches || ward.mainLegacyDistrict() == null) {
                    jdbc.update("UPDATE room_listings SET ward = ? WHERE id = ?", ward.name(), id);
                } else {
                    // The map pin (which the map, directions and radius search all use) sits outside the typed
                    // district: trust the pin, so the new ward and the "old address" shown never contradict.
                    jdbc.update("UPDATE room_listings SET ward = ?, district = ?, legacy_city = ? WHERE id = ?",
                            ward.name(), ward.mainLegacyDistrict().name(), ward.mainLegacyDistrict().province(), id);
                    corrected++;
                }
                filled++;
            }
            try {
                Thread.sleep(GOONG_PAUSE_MS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
        }
        log.info("Bo sung phuong/xa moi cho {}/{} tin dang (tu toa do), {} tin chinh lai quan cu theo vi tri ghim",
                filled, rows.size(), corrected);
    }

    private void migrateRoommateProfiles() {
        Map<Long, String> cities = new LinkedHashMap<>();
        jdbc.query("SELECT id, city FROM roommate_profiles", rs -> {
            cities.put(rs.getLong("id"), rs.getString("city"));
        });
        Map<Long, List<String>> districts = new LinkedHashMap<>();
        jdbc.query("SELECT profile_id, district FROM roommate_profile_districts", rs -> {
            districts.computeIfAbsent(rs.getLong("profile_id"), k -> new ArrayList<>()).add(rs.getString("district"));
        });

        int changed = 0;
        for (Map.Entry<Long, String> entry : cities.entrySet()) {
            Long id = entry.getKey();
            String oldCity = entry.getValue();
            String newCity = units.currentProvince(oldCity).orElse(null);
            if (newCity == null) {
                continue;
            }
            boolean touched = false;
            for (String district : districts.getOrDefault(id, List.of())) {
                // Official old name ("Cầu Giấy" -> "Quận Cầu Giấy") so it matches the options of the profile form.
                String official = units.legacyDistrict(oldCity, district)
                        .or(() -> units.legacyDistrictIn(newCity, district))
                        .map(AdministrativeUnits.LegacyDistrict::name)
                        .orElse(district);
                if (!official.equals(district)) {
                    jdbc.update("UPDATE roommate_profile_districts SET district = ? WHERE profile_id = ? AND district = ?",
                            official, id, district);
                    touched = true;
                }
            }
            if (!newCity.equals(oldCity)) {
                jdbc.update("UPDATE roommate_profiles SET city = ? WHERE id = ?", newCity, id);
                touched = true;
            }
            if (touched) {
                changed++;
            }
        }
        if (changed > 0) {
            log.info("Da chuyen {} ho so o ghep sang dia gioi hanh chinh moi", changed);
        }
    }
}
