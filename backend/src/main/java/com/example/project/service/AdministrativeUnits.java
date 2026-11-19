package com.example.project.service;

import java.io.IOException;
import java.io.InputStream;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Vietnam's administrative units after the 2025 reform (34 provinces, no district tier, effective 2025-07-01),
 * with the pre-2025 province/district/ward each new ward was formed from. Listings store the new province + ward
 * plus the old district and province ("legacy"), because renters still search by the old quận/huyện names.
 *
 * <p>Data: {@code data/vn-admin-units-2025.json}, generated from the official old-new conversion table.
 */
@Component
public class AdministrativeUnits {

    public static final String RESOURCE = "data/vn-admin-units-2025.json";

    public record LegacyDistrict(String name, String province) {
    }

    public record Ward(String name, String province, List<LegacyDistrict> legacyDistricts) {
        /** The old district most of this ward came from; a ward can span two old districts. */
        public LegacyDistrict mainLegacyDistrict() {
            return legacyDistricts.isEmpty() ? null : legacyDistricts.get(0);
        }
    }

    /** Where a listing sits, in both systems. {@code ward} is null when it could not be worked out. */
    public record Location(String city, String ward, String legacyDistrict, String legacyCity) {
    }

    private static final Pattern UNIT_PREFIX = Pattern.compile(
            "^(thanh pho|tp\\.?|tinh|quan|huyen|thi xa|thi tran|phuong|xa|dac khu)\\s+");

    private final byte[] rawJson;
    private final List<String> provinceNames = new ArrayList<>();
    // new province -> normalized ward name -> ward
    private final Map<String, Map<String, Ward>> wardsByProvince = new HashMap<>();
    // normalized old province -> new province
    private final Map<String, String> newProvinceByOld = new HashMap<>();
    // normalized "oldProvince|oldDistrict" -> legacy district (official name) and the wards it went into
    private final Map<String, LegacyDistrict> legacyDistricts = new HashMap<>();
    private final Map<String, List<Ward>> wardsByLegacyDistrict = new HashMap<>();
    // normalized "oldProvince|oldDistrict|oldWard" -> the new ward most of that old ward became
    private final Map<String, Ward> wardByLegacyWard = new HashMap<>();

    public AdministrativeUnits() throws IOException {
        try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
            rawJson = in.readAllBytes();
        }
        JsonNode root = new ObjectMapper().readTree(rawJson);
        for (JsonNode p : root.path("provinces")) {
            String province = p.path("name").asText();
            provinceNames.add(province);
            // Both "TP. Hồ Chí Minh" and Goong's "Hồ Chí Minh"; an old province also finds its new one.
            newProvinceByOld.put(normalize(province), province);
            newProvinceByOld.put(stripPrefix(normalize(province)), province);
            for (JsonNode old : p.path("oldProvinces")) {
                newProvinceByOld.put(normalize(old.asText()), province);
                newProvinceByOld.put(stripPrefix(normalize(old.asText())), province);
            }

            List<LegacyDistrict> districts = new ArrayList<>();
            for (JsonNode d : p.path("districts")) {
                LegacyDistrict district = new LegacyDistrict(d.path(0).asText(), d.path(1).asText());
                districts.add(district);
                legacyDistricts.put(key(district.province(), district.name()), district);
            }

            Map<String, Ward> wards = new LinkedHashMap<>();
            for (JsonNode w : p.path("wards")) {
                List<LegacyDistrict> wardDistricts = new ArrayList<>();
                for (JsonNode index : w.path("d")) {
                    wardDistricts.add(districts.get(index.asInt()));
                }
                Ward ward = new Ward(w.path("name").asText(), province, List.copyOf(wardDistricts));
                wards.put(normalize(ward.name()), ward);
                for (LegacyDistrict d : wardDistricts) {
                    wardsByLegacyDistrict.computeIfAbsent(key(d.province(), d.name()), k -> new ArrayList<>()).add(ward);
                }
                for (JsonNode old : w.path("old")) {
                    boolean onlyPartly = old.size() > 2;
                    if (!onlyPartly) {
                        LegacyDistrict d = districts.get(old.path(1).asInt());
                        wardByLegacyWard.put(key(d.province(), d.name(), old.path(0).asText()), ward);
                    }
                }
            }
            wardsByProvince.put(province, wards);
        }
    }

    /** The data file as served to the frontend. */
    public byte[] rawJson() {
        return rawJson;
    }

    public List<String> provinceNames() {
        return Collections.unmodifiableList(provinceNames);
    }

    public boolean isProvince(String name) {
        return name != null && wardsByProvince.containsKey(name);
    }

    /** "Bình Dương" -> "TP. Hồ Chí Minh"; a current province name maps to itself. */
    public Optional<String> currentProvince(String oldOrNewName) {
        if (oldOrNewName == null || oldOrNewName.isBlank()) {
            return Optional.empty();
        }
        String normalized = normalize(oldOrNewName);
        return Optional.ofNullable(newProvinceByOld.getOrDefault(normalized, newProvinceByOld.get(stripPrefix(normalized))));
    }

    /** A ward of {@code province}, matched loosely ("Cầu Giấy", "phường cầu giấy" and "Phường Cầu Giấy" all work). */
    public Optional<Ward> findWard(String province, String wardName) {
        Map<String, Ward> wards = province == null ? null : wardsByProvince.get(province);
        if (wards == null || wardName == null || wardName.isBlank()) {
            return Optional.empty();
        }
        Ward exact = wards.get(normalize(wardName));
        if (exact != null) {
            return Optional.of(exact);
        }
        // "Cầu Giấy" without its "Phường" prefix: unique match only.
        String bare = stripPrefix(normalize(wardName));
        List<Ward> matches = wards.entrySet().stream()
                .filter(e -> stripPrefix(e.getKey()).equals(bare))
                .map(Map.Entry::getValue)
                .toList();
        return matches.size() == 1 ? Optional.of(matches.get(0)) : Optional.empty();
    }

    /** Picks, among same-named wards, the one that was part of {@code legacyDistrict} - e.g. a Goong reverse-geocode hit. */
    public Optional<Ward> findWard(String province, String wardName, String legacyDistrict) {
        Map<String, Ward> wards = province == null ? null : wardsByProvince.get(province);
        if (wards == null || wardName == null) {
            return Optional.empty();
        }
        String bare = stripPrefix(normalize(wardName));
        List<Ward> matches = wards.values().stream()
                .filter(w -> stripPrefix(normalize(w.name())).equals(bare))
                .toList();
        if (matches.size() <= 1 || legacyDistrict == null) {
            return matches.size() == 1 ? Optional.of(matches.get(0)) : findWard(province, wardName);
        }
        String district = stripPrefix(normalize(legacyDistrict));
        return matches.stream()
                .filter(w -> w.legacyDistricts().stream().anyMatch(d -> stripPrefix(normalize(d.name())).equals(district)))
                .findFirst();
    }

    /**
     * Location of a new-format address: {@code preferredDistrict} (the old district the landlord picked) is kept
     * when the ward really spans it, otherwise the ward's main old district is used.
     */
    public Optional<Location> locate(String province, String wardName, String preferredDistrict) {
        return findWard(province, wardName).map(ward -> {
            LegacyDistrict district = ward.legacyDistricts().stream()
                    .filter(d -> preferredDistrict != null && d.name().equals(preferredDistrict))
                    .findFirst()
                    .orElse(ward.mainLegacyDistrict());
            return district == null
                    // Island "đặc khu" were whole districts before; their name stands in for the old district.
                    ? new Location(province, ward.name(), stripUnitPrefix(ward.name()), province)
                    : new Location(province, ward.name(), district.name(), district.province());
        });
    }

    /**
     * Converts a pre-2025 address. {@code oldWard} may be null (most seed listings only have a district); then the
     * ward stays null unless {@code newWardHint} (e.g. reverse geocoded from coordinates) names a ward of that area.
     */
    public Optional<Location> fromLegacy(String oldProvince, String oldDistrict, String oldWard, String newWardHint) {
        Optional<String> province = currentProvince(oldProvince);
        if (province.isEmpty()) {
            return Optional.empty();
        }
        String oldProvinceName = legacyProvinceName(oldProvince, province.get());
        LegacyDistrict district = oldDistrict == null ? null : findLegacyDistrict(oldProvinceName, oldDistrict);

        Ward ward = null;
        if (district != null && oldWard != null && !oldWard.isBlank()) {
            ward = findLegacyWard(district, oldWard);
        }
        if (ward == null && newWardHint != null) {
            ward = findWard(province.get(), newWardHint, district == null ? null : district.name()).orElse(null);
        }
        String legacyDistrictName = district != null ? district.name() : oldDistrict;
        return Optional.of(new Location(province.get(), ward == null ? null : ward.name(), legacyDistrictName,
                oldProvinceName));
    }

    /** The official old district name ("Cầu Giấy" -> "Quận Cầu Giấy") within an old province, if it existed. */
    public Optional<LegacyDistrict> legacyDistrict(String oldProvince, String districtName) {
        return Optional.ofNullable(oldProvince == null || districtName == null ? null
                : findLegacyDistrict(oldProvince, districtName));
    }

    /** Old district of a current province, wherever it came from ("Thủ Dầu Một" in "TP. Hồ Chí Minh"). */
    public Optional<LegacyDistrict> legacyDistrictIn(String province, String districtName) {
        if (districtName == null || !isProvince(province)) {
            return Optional.empty();
        }
        String bare = stripPrefix(normalize(districtName));
        return legacyDistricts.values().stream()
                .filter(d -> province.equals(currentProvince(d.province()).orElse(null)))
                .filter(d -> stripPrefix(normalize(d.name())).equals(bare))
                .findFirst();
    }

    private String legacyProvinceName(String oldProvince, String newProvince) {
        String wanted = normalize(oldProvince);
        return legacyDistricts.values().stream()
                .map(LegacyDistrict::province)
                .filter(p -> normalize(p).equals(wanted))
                .findFirst()
                .orElse(newProvince);
    }

    private LegacyDistrict findLegacyDistrict(String oldProvince, String districtName) {
        LegacyDistrict exact = legacyDistricts.get(key(oldProvince, districtName));
        if (exact != null) {
            return exact;
        }
        String prefix = normalize(oldProvince) + "|";
        String bare = stripPrefix(normalize(districtName));
        List<LegacyDistrict> matches = legacyDistricts.entrySet().stream()
                .filter(e -> e.getKey().startsWith(prefix))
                .filter(e -> stripPrefix(e.getKey().substring(prefix.length())).equals(bare))
                .map(Map.Entry::getValue)
                .toList();
        return matches.size() == 1 ? matches.get(0) : null;
    }

    private Ward findLegacyWard(LegacyDistrict district, String oldWard) {
        Ward exact = wardByLegacyWard.get(key(district.province(), district.name(), oldWard));
        if (exact != null) {
            return exact;
        }
        String prefix = key(district.province(), district.name()) + "|";
        String bare = stripPrefix(normalize(oldWard));
        return wardByLegacyWard.entrySet().stream()
                .filter(e -> e.getKey().startsWith(prefix))
                .filter(e -> stripPrefix(e.getKey().substring(prefix.length())).equals(bare))
                .map(Map.Entry::getValue)
                .findFirst()
                .orElse(null);
    }

    private static String key(String... parts) {
        StringBuilder sb = new StringBuilder();
        for (String part : parts) {
            if (!sb.isEmpty()) {
                sb.append('|');
            }
            sb.append(normalize(part));
        }
        return sb.toString();
    }

    /** Lowercase, no diacritics, single spaces: "Phường Yên Hoà" and "phuong yen hoa" compare equal. */
    static String normalize(String s) {
        String noMarks = Normalizer.normalize(s.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return noMarks.replace('đ', 'd').replace('Đ', 'D').toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private static String stripPrefix(String normalized) {
        return UNIT_PREFIX.matcher(normalized).replaceFirst("");
    }

    private static String stripUnitPrefix(String name) {
        return name.replaceFirst("^(Phường|Xã|Đặc khu|Thị trấn)\\s+", "");
    }
}
