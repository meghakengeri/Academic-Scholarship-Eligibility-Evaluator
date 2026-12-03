package com.scholarship.service;

import com.scholarship.model.DocumentVault;
import com.scholarship.model.Student;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class StudentAuthService {
    private static final String STORAGE_FILE = "scholarship_vault_store.ser";

    private final Map<String, Student> studentsByEmail = new ConcurrentHashMap<>();
    private final Map<String, DocumentVault> vaultsByStudentId = new ConcurrentHashMap<>();
    private final Map<String, String> activeSessions = new ConcurrentHashMap<>();
    private final SecureRandom secureRandom = new SecureRandom();

    public StudentAuthService() {
        loadFromDisk();
    }

    public synchronized Student registerStudent(String fullName, String email, String password) {
        if (fullName == null || fullName.trim().length() < 2) {
            throw new IllegalArgumentException("Student name must be at least 2 characters.");
        }
        if (email == null || !email.contains("@")) {
            throw new IllegalArgumentException("Valid email address is required.");
        }
        if (password == null || password.length() < 6) {
            throw new IllegalArgumentException("Password must be at least 6 characters.");
        }

        String normalizedEmail = email.trim().toLowerCase();
        if (studentsByEmail.containsKey(normalizedEmail)) {
            throw new IllegalStateException("Email is already registered. Please log in.");
        }

        byte[] saltBytes = new byte[16];
        secureRandom.nextBytes(saltBytes);
        String salt = Base64.getEncoder().encodeToString(saltBytes);
        String hash = hashPassword(password, salt);

        Student student = new Student(fullName, normalizedEmail, hash, salt);
        studentsByEmail.put(normalizedEmail, student);
        vaultsByStudentId.put(student.getId(), new DocumentVault(student.getId()));
        saveToDisk();
        return student;
    }

    public String loginAndCreateSession(String email, String password) {
        if (email == null || password == null) {
            throw new IllegalArgumentException("Email and password are required.");
        }
        Student student = studentsByEmail.get(email.trim().toLowerCase());
        if (student == null) {
            throw new IllegalArgumentException("Invalid email or password.");
        }
        String candidateHash = hashPassword(password, student.getPasswordSalt());
        boolean match = MessageDigest.isEqual(
                candidateHash.getBytes(),
                student.getPasswordHash().getBytes()
        );
        if (!match) {
            throw new IllegalArgumentException("Invalid email or password.");
        }
        String token = UUID.randomUUID().toString();
        activeSessions.put(token, student.getId());
        return token;
    }

    public String createSessionForStudent(Student student) {
        String token = UUID.randomUUID().toString();
        activeSessions.put(token, student.getId());
        return token;
    }

    public Student getStudentByToken(String token) {
        if (token == null) {
            return null;
        }
        String studentId = activeSessions.get(token);
        if (studentId == null) {
            return null;
        }
        for (Student s : studentsByEmail.values()) {
            if (s.getId().equals(studentId)) {
                return s;
            }
        }
        return null;
    }

    public DocumentVault getVaultForStudent(String studentId) {
        return vaultsByStudentId.computeIfAbsent(studentId, DocumentVault::new);
    }

    public synchronized void persistVault(DocumentVault vault) {
        vault.touchSavedTimestamp();
        vaultsByStudentId.put(vault.getStudentId(), vault);
        saveToDisk();
    }

    private String hashPassword(String password, String base64Salt) {
        try {
            byte[] salt = Base64.getDecoder().decode(base64Salt);
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, 65536, 256);
            SecretKeyFactory factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            byte[] encoded = factory.generateSecret(spec).getEncoded();
            return Base64.getEncoder().encodeToString(encoded);
        } catch (Exception ex) {
            throw new RuntimeException("Password hashing failed", ex);
        }
    }

    @SuppressWarnings("unchecked")
    private void loadFromDisk() {
        File file = new File(STORAGE_FILE);
        if (!file.exists()) {
            return;
        }
        try (ObjectInputStream ois = new ObjectInputStream(new FileInputStream(file))) {
            Map<String, Student> loadedStudents = (Map<String, Student>) ois.readObject();
            Map<String, DocumentVault> loadedVaults = (Map<String, DocumentVault>) ois.readObject();
            studentsByEmail.putAll(loadedStudents);
            vaultsByStudentId.putAll(loadedVaults);
        } catch (Exception ignored) {
            // Start with fresh store if serialized file cannot be read
        }
    }

    private void saveToDisk() {
        try (ObjectOutputStream oos = new ObjectOutputStream(new FileOutputStream(STORAGE_FILE))) {
            oos.writeObject(new ConcurrentHashMap<>(studentsByEmail));
            oos.writeObject(new ConcurrentHashMap<>(vaultsByStudentId));
        } catch (Exception ex) {
            System.err.println("Warning: Could not persist vault to disk: " + ex.getMessage());
        }
    }
}
