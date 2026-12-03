package com.scholarship.service;

import com.scholarship.model.DocumentRecord;
import com.scholarship.model.DocumentType;
import com.scholarship.model.DocumentVault;
import com.scholarship.model.EligibilityResult;
import com.scholarship.model.ScholarshipCriteria;

import java.util.ArrayList;
import java.util.List;

public class EligibilityEvaluator {

    public EligibilityResult evaluate(DocumentVault vault, ScholarshipCriteria criteria) {
        List<String> matched = new ArrayList<>();
        List<String> failed = new ArrayList<>();
        List<String> missingDocs = new ArrayList<>();

        // 1. Verify 10th percentage requirement
        if (criteria.getMinTenthPercent() > 0) {
            if (vault.getTenthPercent() >= criteria.getMinTenthPercent()) {
                matched.add("10th Marks: " + vault.getTenthPercent() + "% meets minimum " + criteria.getMinTenthPercent() + "%");
            } else {
                failed.add("10th Marks: " + vault.getTenthPercent() + "% is below required " + criteria.getMinTenthPercent() + "%");
            }
        }

        // 2. Verify 12th percentage requirement
        if (criteria.getMinTwelfthPercent() > 0) {
            if (vault.getTwelfthPercent() >= criteria.getMinTwelfthPercent()) {
                matched.add("12th Marks: " + vault.getTwelfthPercent() + "% meets minimum " + criteria.getMinTwelfthPercent() + "%");
            } else {
                failed.add("12th Marks: " + vault.getTwelfthPercent() + "% is below required " + criteria.getMinTwelfthPercent() + "%");
            }
        }

        // 3. Verify annual family income ceiling
        if (criteria.getMaxAnnualIncome() > 0) {
            if (vault.getAnnualFamilyIncome() > 0 && vault.getAnnualFamilyIncome() <= criteria.getMaxAnnualIncome()) {
                matched.add("Family Income: Rs. " + (long) vault.getAnnualFamilyIncome()
                        + " is within Rs. " + (long) criteria.getMaxAnnualIncome() + " ceiling");
            } else {
                failed.add("Family Income: Rs. " + (long) vault.getAnnualFamilyIncome()
                        + " exceeds or does not meet Rs. " + (long) criteria.getMaxAnnualIncome() + " ceiling");
            }
        }

        // 4. Verify student category eligibility
        boolean categoryOk = criteria.getEligibleCategories().stream()
                .anyMatch(cat -> cat.equalsIgnoreCase("All")
                        || cat.equalsIgnoreCase("All Categories")
                        || cat.equalsIgnoreCase(vault.getCategory()));
        if (categoryOk) {
            matched.add("Category: " + vault.getCategory() + " is eligible");
        } else {
            failed.add("Category: " + vault.getCategory() + " is not in " + criteria.getEligibleCategories());
        }

        // 5. Match every required document against the student's centralized DocumentVault
        for (DocumentType requiredDoc : criteria.getRequiredDocuments()) {
            if (requiredDoc.isOptional()) {
                continue;
            }
            DocumentRecord record = vault.getDocuments().get(requiredDoc);
            if (record != null && record.isProvided()) {
                matched.add("Document Verified: " + requiredDoc.getDisplayName());
            } else {
                missingDocs.add(requiredDoc.getDisplayName());
                failed.add("Missing Document: " + requiredDoc.getDisplayName());
            }
        }

        boolean eligible = failed.isEmpty() && missingDocs.isEmpty();
        EligibilityResult result = new EligibilityResult(eligible, criteria);
        result.getMatchedChecks().addAll(matched);
        result.getFailedChecks().addAll(failed);
        result.getMissingDocuments().addAll(missingDocs);
        return result;
    }
}
