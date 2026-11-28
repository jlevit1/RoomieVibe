package com.example.project.exception;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Translates user-facing backend messages into the language the frontend asks for with Accept-Language
 * ("en" for English, anything else for Vietnamese with diacritics). The table lives in i18n/messages.json:
 * exact messages, plus regex patterns for messages that contain a value. Unknown messages are returned unchanged.
 */
public final class MessageTranslator {

    private record Entry(String vi, String en) {}

    private record Rule(Pattern regex, String vi, String en, Map<String, Map<String, String>> terms) {}

    private static final Map<String, Entry> EXACT = new HashMap<>();
    private static final List<Rule> PATTERNS = new ArrayList<>();

    static {
        try (InputStream in = MessageTranslator.class.getResourceAsStream("/i18n/messages.json")) {
            JsonNode root = new ObjectMapper().readTree(in);
            root.path("exact").fields().forEachRemaining(e ->
                    EXACT.put(e.getKey(), new Entry(e.getValue().path("vi").asText(), e.getValue().path("en").asText())));
            for (JsonNode p : root.path("patterns")) {
                Map<String, Map<String, String>> terms = new HashMap<>();
                p.path("terms").fields().forEachRemaining(lang -> {
                    Map<String, String> words = new HashMap<>();
                    lang.getValue().fields().forEachRemaining(w -> words.put(w.getKey(), w.getValue().asText()));
                    terms.put(lang.getKey(), words);
                });
                PATTERNS.add(new Rule(Pattern.compile(p.path("regex").asText()), p.path("vi").asText(), p.path("en").asText(), terms));
            }
        } catch (IOException | RuntimeException e) {
            // without the table every message is simply returned as written in the code
        }
    }

    private MessageTranslator() {}

    /** Language of the current HTTP request, from Accept-Language. */
    public static boolean english(HttpServletRequest request) {
        String header = request == null ? null : request.getHeader("Accept-Language");
        return header != null && header.toLowerCase().startsWith("en");
    }

    public static String translate(String message) {
        HttpServletRequest request = null;
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            request = attrs.getRequest();
        }
        return translate(message, request);
    }

    public static String translate(String message, HttpServletRequest request) {
        if (message == null) return null;
        boolean en = english(request);
        Entry exact = EXACT.get(message);
        if (exact != null) return en ? exact.en() : exact.vi();
        for (Rule rule : PATTERNS) {
            Matcher m = rule.regex().matcher(message);
            if (!m.matches()) continue;
            String out = en ? rule.en() : rule.vi();
            Map<String, String> words = rule.terms().getOrDefault(en ? "en" : "vi", Map.of());
            for (int g = m.groupCount(); g >= 1; g--) {
                String value = m.group(g) == null ? "" : m.group(g);
                out = out.replace("{" + g + "}", words.getOrDefault(value, value));
            }
            return out;
        }
        return message;
    }
}
