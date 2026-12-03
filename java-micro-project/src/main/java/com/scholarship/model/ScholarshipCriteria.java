package com.scholarship.model;

import java.util.ArrayList;
import java.util.List;

public class ScholarshipCriteria {
    private String scholarshipName;
    private String provider;
    private String sourceUrl;
    private double minTenthPercent;
    private double minTwelfthPercent;
    private double maxAnnualIncome;
    private List<String> eligibleCategories = new ArrayList<>();
    private List<DocumentType> requiredDocuments = new ArrayList<>();
    private String summary;

    public String getScholarshipName() {
        return scholarshipName;
    }

    public void setScholarshipName(String scholarshipName) {
        this.scholarshipName = scholarshipName;
    }

    public String getProvider() {
        return provider;
    }

    public void setProvider(String provider) {
        this.provider = provider;
    }

    public String getSourceUrl() {
        return sourceUrl;
    }

    public void setSourceUrl(String sourceUrl) {
        this.sourceUrl = sourceUrl;
    }

    public double getMinTenthPercent() {
        return minTenthPercent;
    }

    public void setMinTenthPercent(double minTenthPercent) {
        this.minTenthPercent = minTenthPercent;
    }

    public double getMinTwelfthPercent() {
        return minTwelfthPercent;
    }

    public void setMinTwelfthPercent(double minTwelfthPercent) {
        this.minTwelfthPercent = minTwelfthPercent;
    }

    public double getMaxAnnualIncome() {
        return maxAnnualIncome;
    }

    public void setMaxAnnualIncome(double maxAnnualIncome) {
        this.maxAnnualIncome = maxAnnualIncome;
    }

    public List<String> getEligibleCategories() {
        return eligibleCategories;
    }

    public void setEligibleCategories(List<String> eligibleCategories) {
        this.eligibleCategories = eligibleCategories;
    }

    public List<DocumentType> getRequiredDocuments() {
        return requiredDocuments;
    }

    public void setRequiredDocuments(List<DocumentType> requiredDocuments) {
        this.requiredDocuments = requiredDocuments;
    }

    public String getSummary() {
        return summary;
    }

    public void setSummary(String summary) {
        this.summary = summary;
    }
}
