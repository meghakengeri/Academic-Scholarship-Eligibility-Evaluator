package com.scholarship.model;

public enum DocumentType {
    MARKS_10TH("marks_10th", "Marks Card (10th)", false),
    MARKS_12TH("marks_12th", "Marks Card (12th)", false),
    AADHAR_CARD("aadhar_card", "Aadhar Card", false),
    BANK_PASSBOOK("bank_passbook", "Bank Passbook", false),
    PHOTO_COPY("photo_copy", "Photo Copy", false),
    SIGNATURE("signature", "Signature", false),
    CASTE_INCOME("caste_income", "Caste & Income Certificate", false),
    ORDER_COPY("order_copy", "Order Copy", true),
    FEES_RECEIPT("fees_receipt", "Fees Receipt", true);

    private final String key;
    private final String displayName;
    private final boolean optional;

    DocumentType(String key, String displayName, boolean optional) {
        this.key = key;
        this.displayName = displayName;
        this.optional = optional;
    }

    public String getKey() {
        return key;
    }

    public String getDisplayName() {
        return displayName;
    }

    public boolean isOptional() {
        return optional;
    }

    public static DocumentType fromKey(String key) {
        for (DocumentType type : values()) {
            if (type.key.equalsIgnoreCase(key)) {
                return type;
            }
        }
        return null;
    }
}
