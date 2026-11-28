package com.example.project.service.impl;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import lombok.extern.slf4j.Slf4j;

/**
 * Client for VNPT eKYC (api.idg.vnpt.vn). Every check works on images uploaded first through
 * file-service, which returns a hash the AI endpoints take instead of the image itself.
 * Credentials (Token-id, Token-key, Access token) come from the ekyc.vnpt.vn console.
 *
 * Photos VNPT cannot use (no ID card / no face found) raise {@link UnusablePhotoException} so the
 * landlord can retake them; anything else (network, quota, expired access token) raises
 * {@link EkycUnavailableException} and the landlord is asked to try again later.
 *
 * The access token is a JWT whose "exp" we read so an expired token is reported clearly instead of
 * failing every request with an opaque 401.
 */
@Slf4j
@Component
public class VnptEkycClient {

    private static final String BASE_URL = "https://api.idg.vnpt.vn";
    private static final String SUCCESS = "IDG-00000000";
    private static final String NO_DOCUMENT = "IDG-00010445";
    private static final String NO_FACE = "IDG-00010003";

    private final String tokenId;
    private final String tokenKey;
    private final String accessToken;
    private final Instant accessTokenExpiresAt;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper json = new ObjectMapper();

    public VnptEkycClient(@Value("${vnpt.ekyc.token-id:}") String tokenId,
                          @Value("${vnpt.ekyc.token-key:}") String tokenKey,
                          @Value("${vnpt.ekyc.access-token:}") String accessToken) {
        this.tokenId = tokenId.trim();
        this.tokenKey = tokenKey.trim();
        String token = accessToken.trim();
        this.accessToken = token.toLowerCase().startsWith("bearer ") ? token.substring(7).trim() : token;
        this.accessTokenExpiresAt = readExpiry(this.accessToken);

        if (!isConfigured()) {
            log.warn("VNPT eKYC is not configured: landlord identity verification is turned off");
        } else if (accessTokenExpiresAt != null) {
            Duration left = Duration.between(Instant.now(), accessTokenExpiresAt);
            if (left.isNegative()) {
                log.warn("VNPT eKYC access token EXPIRED at {} - identity verification will fail until it is replaced",
                        accessTokenExpiresAt);
            } else if (left.toHours() < 48) {
                log.warn("VNPT eKYC access token expires at {} ({} h left)", accessTokenExpiresAt, left.toHours());
            } else {
                log.info("VNPT eKYC access token valid until {}", accessTokenExpiresAt);
            }
        }
    }

    public boolean isConfigured() {
        return !tokenId.isEmpty() && !tokenKey.isEmpty() && !accessToken.isEmpty();
    }

    /** Configured and the access token has not passed its "exp" (unknown expiry counts as usable). */
    public boolean isUsable() {
        return isConfigured() && (accessTokenExpiresAt == null || Instant.now().isBefore(accessTokenExpiresAt));
    }

    public Instant accessTokenExpiresAt() {
        return accessTokenExpiresAt;
    }

    private Instant readExpiry(String jwt) {
        String[] parts = jwt.split("\\.");
        if (parts.length != 3) return null;
        try {
            JsonNode claims = json.readTree(Base64.getUrlDecoder().decode(parts[1]));
            return claims.hasNonNull("exp") ? Instant.ofEpochSecond(claims.get("exp").asLong()) : null;
        } catch (IOException | IllegalArgumentException e) {
            return null;
        }
    }

    public record IdCardResult(String idNumber, String fullName, String dob, String cardType,
                               boolean tamperingWarning, boolean expired) {
    }

    public record FaceMatchResult(boolean match, double similarity) {
    }

    public static class EkycUnavailableException extends Exception {
        public EkycUnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    /** VNPT found no ID card (front photo) or no face (selfie) in the picture. */
    public static class UnusablePhotoException extends Exception {
        private final boolean idCard;

        public UnusablePhotoException(boolean idCard) {
            super(idCard ? "no document" : "no face");
            this.idCard = idCard;
        }

        public boolean isIdCard() {
            return idCard;
        }
    }

    /** Uploads one photo and returns the hash the AI endpoints refer to it by. */
    public String upload(byte[] image, String title) throws EkycUnavailableException, UnusablePhotoException {
        JsonNode object = send(multipartRequest("/file-service/v1/addFile", image, title), true);
        String hash = object.path("hash").asText("");
        if (hash.isBlank()) throw new EkycUnavailableException("VNPT returned no file hash", null);
        return hash;
    }

    public IdCardResult readIdCardFront(String frontHash) throws EkycUnavailableException, UnusablePhotoException {
        Map<String, Object> body = session();
        body.put("img_front", frontHash);
        body.put("type", -1);
        body.put("validate_postcode", true);
        JsonNode o = send(jsonRequest("/ai/v1/ocr/id/front", body), true);
        JsonNode tampering = o.path("tampering");
        boolean tamper = "yes".equalsIgnoreCase(o.path("id_fake_warning").asText())
                || "no".equalsIgnoreCase(tampering.path("is_legal").asText());
        boolean expired = "yes".equalsIgnoreCase(o.path("expire_warning").asText());
        return new IdCardResult(clean(o.path("id").asText(null)), clean(o.path("name").asText(null)),
                clean(o.path("birth_day").asText(null)), clean(o.path("card_type").asText(null)), tamper, expired);
    }

    public FaceMatchResult compareFaces(String frontHash, String selfieHash) throws EkycUnavailableException, UnusablePhotoException {
        Map<String, Object> body = session();
        body.put("img_front", frontHash);
        body.put("img_face", selfieHash);
        JsonNode o = send(jsonRequest("/ai/v1/face/compare", body), false);
        double prob = o.path("prob").asDouble(0);
        return new FaceMatchResult("MATCH".equalsIgnoreCase(o.path("msg").asText()), prob);
    }

    /** False when VNPT thinks the selfie is a photo of a photo/screen or a swapped face. */
    public boolean isLiveFace(String selfieHash) throws EkycUnavailableException, UnusablePhotoException {
        Map<String, Object> body = session();
        body.put("img", selfieHash);
        JsonNode o = send(jsonRequest("/ai/v1/face/liveness", body), false);
        for (String flag : new String[] {"face_swapping", "fake_liveness", "fake_print_photo"}) {
            if (o.path(flag).asBoolean(false) || "true".equalsIgnoreCase(o.path(flag).asText())) return false;
        }
        return !"failure".equalsIgnoreCase(o.path("liveness").asText());
    }

    private Map<String, Object> session() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("client_session", "WEB_ROOMIEVIBE_Browser_1_" + UUID.randomUUID());
        body.put("token", UUID.randomUUID().toString().replace("-", ""));
        return body;
    }

    private HttpRequest.Builder base(String path) {
        return HttpRequest.newBuilder(URI.create(BASE_URL + path))
                .timeout(Duration.ofSeconds(45))
                .header("Token-id", tokenId)
                .header("Token-key", tokenKey)
                .header("Authorization", "Bearer " + accessToken)
                .header("mac-address", "ROOMIEVIBE");
    }

    private HttpRequest jsonRequest(String path, Map<String, Object> body) throws EkycUnavailableException {
        try {
            return base(path).header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
        } catch (IOException e) {
            throw new EkycUnavailableException("Could not build request", e);
        }
    }

    private HttpRequest multipartRequest(String path, byte[] image, String title) {
        String boundary = "----RoomieVibe" + UUID.randomUUID();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + title
                    + ".jpg\"\r\nContent-Type: image/jpeg\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            out.write(image);
            for (String[] field : new String[][] {{"title", title}, {"description", "RoomieVibe landlord verification"}}) {
                out.write(("\r\n--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + field[0] + "\"\r\n\r\n"
                        + field[1]).getBytes(StandardCharsets.UTF_8));
            }
            out.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        return base(path).header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray())).build();
    }

    /** Sends, checks the VNPT envelope and returns its "object". {@code idCard} tells which photo a no-content error is about. */
    private JsonNode send(HttpRequest request, boolean idCard) throws EkycUnavailableException, UnusablePhotoException {
        if (!isConfigured()) throw new EkycUnavailableException("VNPT eKYC credentials are not set", null);
        if (!isUsable()) throw new EkycUnavailableException("VNPT access token expired at " + accessTokenExpiresAt, null);
        HttpResponse<String> response;
        try {
            response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new EkycUnavailableException("Could not reach VNPT eKYC: " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new EkycUnavailableException("Interrupted calling VNPT eKYC", e);
        }
        if (response.statusCode() == 401 || response.statusCode() == 403) {
            // VNPT explains itself in "error", e.g. "Token id deactive" when the Token-id/Token-key pair was disabled.
            String reason = "";
            try {
                reason = json.readTree(response.body()).path("error").asText("");
            } catch (IOException | RuntimeException ignored) {
                // keep the generic message
            }
            throw new EkycUnavailableException("VNPT " + request.uri().getPath() + " rejected the credentials (HTTP "
                    + response.statusCode() + (reason.isBlank() ? "" : ", \"" + reason + "\"")
                    + ") - check Token-id/Token-key and the access token on ekyc.vnpt.vn", null);
        }

        JsonNode payload;
        try {
            payload = json.readTree(response.body() == null ? "" : response.body());
        } catch (IOException e) {
            throw new EkycUnavailableException("HTTP " + response.statusCode() + ", unreadable body", e);
        }
        if (payload == null) throw new EkycUnavailableException("HTTP " + response.statusCode() + ", empty body", null);
        String code = payload.path("message").asText("");
        if (NO_DOCUMENT.equals(code)) throw new UnusablePhotoException(true);
        if (NO_FACE.equals(code)) throw new UnusablePhotoException(false);
        if (response.statusCode() >= 300 || !SUCCESS.equals(code)) {
            throw new EkycUnavailableException("VNPT " + request.uri().getPath() + " -> HTTP " + response.statusCode()
                    + " " + code, null);
        }
        JsonNode object = payload.path("object");
        if (object.isTextual()) {
            try {
                object = json.readTree(object.asText());
            } catch (IOException e) {
                throw new EkycUnavailableException("Unreadable VNPT object", e);
            }
        }
        if (!object.isObject()) throw new EkycUnavailableException("VNPT returned no result object", null);
        return object;
    }

    private static String clean(String value) {
        return value == null || value.isBlank() || "-".equals(value.trim()) || "N/A".equalsIgnoreCase(value.trim())
                ? null : value.trim();
    }
}
