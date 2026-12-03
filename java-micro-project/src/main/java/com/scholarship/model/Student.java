package com.scholarship.model;

import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;

public class Student implements Serializable {
    private static final long serialVersionUID = 1L;

    private final String id;
    private final String fullName;
    private final String email;
    private final String passwordHash;
    private final String passwordSalt;
    private final String createdAt;

    public Student(String fullName, String email, String passwordHash, String passwordSalt) {
        this.id = UUID.randomUUID().toString();
        this.fullName = fullName.trim();
        this.email = email.trim().toLowerCase();
        this.passwordHash = passwordHash;
        this.passwordSalt = passwordSalt;
        this.createdAt = Instant.now().toString();
    }

    public String getId() {
        return id;
    }

    public String getFullName() {
        return fullName;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getPasswordSalt() {
        return passwordSalt;
    }

    public String getCreatedAt() {
        return createdAt;
    }
}
