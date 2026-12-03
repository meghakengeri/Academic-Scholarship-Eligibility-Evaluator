package com.scholarship.model;

import java.io.Serializable;
import java.time.Instant;

public class DocumentRecord implements Serializable {
    private static final long serialVersionUID = 1L;

    private final DocumentType type;
    private boolean uploaded;
    private String fileName;
    private String referenceNumber;
    private String updatedAt;

    public DocumentRecord(DocumentType type) {
        this.type = type;
        this.uploaded = false;
        this.fileName = "";
        this.referenceNumber = "";
        this.updatedAt = "";
    }

    public DocumentType getType() {
        return type;
    }

    public boolean isUploaded() {
        return uploaded;
    }

    public void setUploaded(boolean uploaded) {
        this.uploaded = uploaded;
        this.updatedAt = Instant.now().toString();
    }

    public String getFileName() {
        return fileName;
    }

    public void setFileName(String fileName) {
        this.fileName = fileName == null ? "" : fileName.trim();
        this.updatedAt = Instant.now().toString();
    }

    public String getReferenceNumber() {
        return referenceNumber;
    }

    public void setReferenceNumber(String referenceNumber) {
        this.referenceNumber = referenceNumber == null ? "" : referenceNumber.trim();
        this.updatedAt = Instant.now().toString();
    }

    public String getUpdatedAt() {
        return updatedAt;
    }

    public boolean isProvided() {
        return uploaded || !referenceNumber.isEmpty();
    }
}
