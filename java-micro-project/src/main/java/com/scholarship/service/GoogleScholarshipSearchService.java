package com.scholarship.service;

import com.scholarship.model.DocumentType;
import com.scholarship.model.ScholarshipCriteria;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class GoogleScholarshipSearchService {
    private static final String GEMINI_ENDPOINT =
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=";

    private final HttpClient httpClient;

    public GoogleScholarshipSearchService() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .build();
    }

    public ScholarshipCriteria fetchRequirementsFromGoogle(String scholarshipQueryOrUrl) throws Exception {
        String apiKey = System.getenv("GEMINI_API_KEY");
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException(
                    "GEMINI_API_KEY environment variable is required to run live Google scholarship searches."
            );
        }

        String prompt = "Search Google for official eligibility criteria and required documents for the scholarship: \""
                + escapeJson(scholarshipQueryOrUrl)
                + "\". Respond strictly as JSON with keys: scholarshipName, provider, sourceUrl, "
                + "minTenthPercent (number), minTwelfthPercent (number), maxAnnualIncome (number in INR), "
                + "eligibleCategories (array of strings), requiredDocumentKeys (array from: "
                + "marks_10th, marks_12th, aadhar_card, bank_passbook, photo_copy, signature, caste_income). "
                + "Note: order_copy and fees_receipt are optional. summary.";

        String requestBody = "{"
                + "\"contents\": [{\"parts\": [{\"text\": \"" + escapeJson(prompt) + "\"}]}],"
                + "\"tools\": [{\"google_search\": {}}]"
                + "}";

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(GEMINI_ENDPOINT + URLEncoder.encode(apiKey, StandardCharsets.UTF_8)))
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(30))
                .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 400) {
            throw new RuntimeException("Google Search API returned HTTP " + response.statusCode() + ": " + response.body());
        }

        String textBlock = extractCandidateText(response.body());
        return parseCriteriaFromJson(textBlock, scholarshipQueryOrUrl);
    }

    private ScholarshipCriteria parseCriteriaFromJson(String json, String fallbackName) {
        ScholarshipCriteria criteria = new ScholarshipCriteria();
        criteria.setScholarshipName(extractStringField(json, "scholarshipName", fallbackName));
        criteria.setProvider(extractStringField(json, "provider", "Google Search Result"));
        criteria.setSourceUrl(extractStringField(json, "sourceUrl", "https://scholarships.gov.in"));
        criteria.setSummary(extractStringField(json, "summary", "Requirements retrieved via Google Search."));
        criteria.setMinTenthPercent(extractDoubleField(json, "minTenthPercent", 0.0));
        criteria.setMinTwelfthPercent(extractDoubleField(json, "minTwelfthPercent", 0.0));
        criteria.setMaxAnnualIncome(extractDoubleField(json, "maxAnnualIncome", 0.0));

        List<String> categories = extractStringArray(json, "eligibleCategories");
        if (categories.isEmpty()) {
            categories = Arrays.asList("SC", "ST", "OBC", "EWS", "General");
        }
        criteria.setEligibleCategories(categories);

        List<String> docKeys = extractStringArray(json, "requiredDocumentKeys");
        List<DocumentType> docs = new ArrayList<>();
        for (String key : docKeys) {
            DocumentType type = DocumentType.fromKey(key);
            if (type != null && !docs.contains(type)) {
                docs.add(type);
            }
        }
        if (docs.isEmpty()) {
            docs.addAll(Arrays.asList(
                    DocumentType.MARKS_10TH,
                    DocumentType.MARKS_12TH,
                    DocumentType.AADHAR_CARD,
                    DocumentType.BANK_PASSBOOK,
                    DocumentType.CASTE_INCOME
            ));
        }
        criteria.setRequiredDocuments(docs);
        return criteria;
    }

    private String extractCandidateText(String rawResponse) {
        Pattern p = Pattern.compile("\"text\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
        Matcher m = p.matcher(rawResponse);
        if (m.find()) {
            return unescapeJson(m.group(1));
        }
        return rawResponse;
    }

    private String extractStringField(String json, String key, String defaultVal) {
        Pattern p = Pattern.compile("\"" + key + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
        Matcher m = p.matcher(json);
        return m.find() ? unescapeJson(m.group(1)) : defaultVal;
    }

    private double extractDoubleField(String json, String key, double defaultVal) {
        Pattern p = Pattern.compile("\"" + key + "\"\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)");
        Matcher m = p.matcher(json);
        return m.find() ? Double.parseDouble(m.group(1)) : defaultVal;
    }

    private List<String> extractStringArray(String json, String key) {
        List<String> items = new ArrayList<>();
        Pattern arrPattern = Pattern.compile("\"" + key + "\"\\s*:\\s*\\[(.*?)\\]", Pattern.DOTALL);
        Matcher arrMatcher = arrPattern.matcher(json);
        if (arrMatcher.find()) {
            Matcher itemMatcher = Pattern.compile("\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(arrMatcher.group(1));
            while (itemMatcher.find()) {
                items.add(unescapeJson(itemMatcher.group(1)));
            }
        }
        return items;
    }

    private String escapeJson(String input) {
        return input.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "");
    }

    private String unescapeJson(String input) {
        return input.replace("\\n", "\n")
                .replace("\\\"", "\"")
                .replace("\\\\", "\\");
    }
}
