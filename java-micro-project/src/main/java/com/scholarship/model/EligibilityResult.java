package com.scholarship.model;

import java.util.ArrayList;
import java.util.List;

public class EligibilityResult {
    private final boolean eligible;
    private final String emoji;
    private final ScholarshipCriteria criteria;
    private final List<String> matchedChecks = new ArrayList<>();
    private final List<String> failedChecks = new ArrayList<>();
    private final List<String> missingDocuments = new ArrayList<>();

    public EligibilityResult(boolean eligible, ScholarshipCriteria criteria) {
        this.eligible = eligible;
        this.emoji = eligible ? "😊" : "😔";
        this.criteria = criteria;
    }

    public boolean isEligible() {
        return eligible;
    }

    public String getEmoji() {
        return emoji;
    }

    public ScholarshipCriteria getCriteria() {
        return criteria;
    }

    public List<String> getMatchedChecks() {
        return matchedChecks;
    }

    public List<String> getFailedChecks() {
        return failedChecks;
    }

    public List<String> getMissingDocuments() {
        return missingDocuments;
    }
}
