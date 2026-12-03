package com.scholarship.model;

import java.io.Serializable;
import java.time.Instant;
import java.util.EnumMap;
import java.util.Map;

public class DocumentVault implements Serializable {
    private static final long serialVersionUID = 1L;

    private final String studentId;
    private final Map<DocumentType, DocumentRecord> documents;
    private double tenthPercent;
    private double twelfthPercent;
    private String category;
    private double annualFamilyIncome;
    private String domicileState;
    private String rationCardType;
    private double annualTuitionFees;
    private boolean aadhaarBankSeeded;
    private String lastSavedAt;

    public DocumentVault(String studentId) {
        this.studentId = studentId;
        this.documents = new EnumMap<>(DocumentType.class);
        for (DocumentType type : DocumentType.values()) {
            this.documents.put(type, new DocumentRecord(type));
        }
        this.category = "OBC";
        this.domicileState = "Karnataka";
        this.rationCardType = "BPL";
        this.aadhaarBankSeeded = true;
        this.lastSavedAt = Instant.now().toString();
    }

    public String getStudentId() {
        return studentId;
    }

    public Map<DocumentType, DocumentRecord> getDocuments() {
        return documents;
    }

    public void putDocument(DocumentType type, String fileName, String referenceNumber, boolean uploaded) {
        DocumentRecord record = documents.get(type);
        if (record != null) {
            record.setFileName(fileName);
            record.setReferenceNumber(referenceNumber);
            record.setUploaded(uploaded);
        }
        this.lastSavedAt = Instant.now().toString();
    }

    public double getTenthPercent() {
        return tenthPercent;
    }

    public void setTenthPercent(double tenthPercent) {
        this.tenthPercent = tenthPercent;
    }

    public double getTwelfthPercent() {
        return twelfthPercent;
    }

    public void setTwelfthPercent(double twelfthPercent) {
        this.twelfthPercent = twelfthPercent;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public double getAnnualFamilyIncome() {
        return annualFamilyIncome;
    }

    public void setAnnualFamilyIncome(double annualFamilyIncome) {
        this.annualFamilyIncome = annualFamilyIncome;
    }

    public String getDomicileState() {
        return domicileState;
    }

    public void setDomicileState(String domicileState) {
        this.domicileState = domicileState;
    }

    public String getRationCardType() {
        return rationCardType;
    }

    public void setRationCardType(String rationCardType) {
        this.rationCardType = rationCardType;
    }

    public double getAnnualTuitionFees() {
        return annualTuitionFees;
    }

    public void setAnnualTuitionFees(double annualTuitionFees) {
        this.annualTuitionFees = annualTuitionFees;
    }

    public boolean isAadhaarBankSeeded() {
        return aadhaarBankSeeded;
    }

    public void setAadhaarBankSeeded(boolean aadhaarBankSeeded) {
        this.aadhaarBankSeeded = aadhaarBankSeeded;
    }

    public String getLastSavedAt() {
        return lastSavedAt;
    }

    public void touchSavedTimestamp() {
        this.lastSavedAt = Instant.now().toString();
    }
}
