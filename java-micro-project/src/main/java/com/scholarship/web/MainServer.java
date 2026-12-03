package com.scholarship.web;

import com.scholarship.model.DocumentType;
import com.scholarship.model.DocumentVault;
import com.scholarship.model.EligibilityResult;
import com.scholarship.model.ScholarshipCriteria;
import com.scholarship.model.Student;
import com.scholarship.service.EligibilityEvaluator;
import com.scholarship.service.GoogleScholarshipSearchService;
import com.scholarship.service.StudentAuthService;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public class MainServer {
    private static final int PORT = 8080;

    private final StudentAuthService authService = new StudentAuthService();
    private final GoogleScholarshipSearchService searchService = new GoogleScholarshipSearchService();
    private final EligibilityEvaluator evaluator = new EligibilityEvaluator();

    public static void main(String[] args) throws IOException {
        new MainServer().start();
    }

    public void start() throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(PORT), 0);
        server.createContext("/", this::handleLoginFrontPage);
        server.createContext("/register", this::handleRegister);
        server.createContext("/login", this::handleLogin);
        server.createContext("/vault", this::handleVaultPage);
        server.createContext("/save-vault", this::handleSaveVault);
        server.createContext("/evaluate", this::handleEvaluatePage);
        server.setExecutor(null);
        server.start();
        System.out.println("Academic Scholarship Eligibility Evaluator (Java) running at http://localhost:" + PORT);
    }

    private void handleLoginFrontPage(HttpExchange exchange) throws IOException {
        String html = """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <title>Academic Scholarship Eligibility Evaluator</title>
                  <style>
                    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 40px; }
                    .container { max-width: 960px; margin: 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
                    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
                    label { display: block; font-size: 14px; font-weight: 600; margin-top: 14px; }
                    input { width: 100%; padding: 10px; margin-top: 6px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; }
                    button { margin-top: 18px; width: 100%; padding: 12px; background: #1e40af; color: #fff; border: 0; border-radius: 8px; font-weight: 600; cursor: pointer; }
                  </style>
                </head>
                <body>
                  <div class="container">
                    <div class="card">
                      <h1>Academic Scholarship Eligibility Evaluator</h1>
                      <p>Register with your Name, Email, and Password to upload your required documents into one centralized vault and evaluate scholarships via Google Search.</p>
                      <ul>
                        <li>Marks Card (10th &amp; 12th) &amp; Aadhar Card</li>
                        <li>Bank Passbook, Photo Copy, Signature &amp; Caste / Income Certificate</li>
                        <li>Order Copy &amp; Fees Receipt (Optional)</li>
                      </ul>
                    </div>
                    <div class="card">
                      <h2>Student Registration</h2>
                      <form method="POST" action="/register">
                        <label>Full Name</label>
                        <input type="text" name="fullName" required />
                        <label>Email Address</label>
                        <input type="email" name="email" required />
                        <label>Create Password</label>
                        <input type="password" name="password" minlength="6" required />
                        <button type="submit">Create Student Account &amp; Open Vault</button>
                      </form>
                    </div>
                  </div>
                </body>
                </html>
                """;
        sendHtml(exchange, 200, html);
    }

    private void handleRegister(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            redirect(exchange, "/");
            return;
        }
        Map<String, String> form = parseForm(exchange);
        try {
            Student student = authService.registerStudent(
                    form.get("fullName"),
                    form.get("email"),
                    form.get("password")
            );
            String token = authService.createSessionForStudent(student);
            redirect(exchange, "/vault?token=" + token);
        } catch (Exception ex) {
            sendHtml(exchange, 400, "<h2>Registration Error</h2><p>" + escapeHtml(ex.getMessage()) + "</p><a href='/'>Go Back</a>");
        }
    }

    private void handleLogin(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            redirect(exchange, "/");
            return;
        }
        Map<String, String> form = parseForm(exchange);
        try {
            String token = authService.loginAndCreateSession(form.get("email"), form.get("password"));
            redirect(exchange, "/vault?token=" + token);
        } catch (Exception ex) {
            sendHtml(exchange, 401, "<h2>Login Failed</h2><p>" + escapeHtml(ex.getMessage()) + "</p><a href='/'>Go Back</a>");
        }
    }

    private void handleVaultPage(HttpExchange exchange) throws IOException {
        String token = getQueryParam(exchange, "token");
        Student student = authService.getStudentByToken(token);
        if (student == null) {
            redirect(exchange, "/");
            return;
        }
        DocumentVault vault = authService.getVaultForStudent(student.getId());
        StringBuilder docRows = new StringBuilder();
        for (DocumentType type : DocumentType.values()) {
            var rec = vault.getDocuments().get(type);
            String optTag = type.isOptional() ? " (Optional)" : " (Required)";
            docRows.append("<div style='margin-bottom:12px;'>")
                    .append("<label><strong>").append(escapeHtml(type.getDisplayName())).append("</strong>")
                    .append(optTag).append(" Reference / File</label>")
                    .append("<input type='text' name='doc_").append(type.getKey()).append("' value='")
                    .append(escapeHtml(rec != null ? rec.getReferenceNumber() : ""))
                    .append("' placeholder='Enter document number or file reference' />")
                    .append("</div>");
        }

        String html = """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <title>Student Document Vault &amp; Scholarship Search</title>
                  <style>
                    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px; }
                    .wrap { max-width: 960px; margin: 0 auto; }
                    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; margin-bottom: 24px; }
                    input, select { width: 100%; padding: 9px; margin-top: 4px; border: 1px solid #cbd5e1; border-radius: 6px; box-sizing: border-box; }
                    button { padding: 10px 18px; background: #1e40af; color: #fff; border: 0; border-radius: 8px; font-weight: 600; cursor: pointer; }
                  </style>
                </head>
                <body>
                  <div class="wrap">
                    <h1>Welcome, %s</h1>
                    <div class="card">
                      <h2>Search Scholarship (Google Search)</h2>
                      <form method="POST" action="/evaluate?token=%s">
                        <input type="text" name="query" placeholder="Paste scholarship name or URL (e.g. NSP Post Matric Scholarship)" required />
                        <button type="submit" style="margin-top:12px;">Search Google &amp; Evaluate Eligibility</button>
                      </form>
                    </div>
                    <div class="card">
                      <h2>Centralized Student Document Vault</h2>
                      <form method="POST" action="/save-vault?token=%s">
                        <label>10th Percentage</label>
                        <input type="number" step="0.01" name="tenthPercent" value="%.2f" required />
                        <label>12th Percentage</label>
                        <input type="number" step="0.01" name="twelfthPercent" value="%.2f" required />
                        <label>Category</label>
                        <input type="text" name="category" value="%s" required />
                        <label>Annual Family Income (INR)</label>
                        <input type="number" name="annualFamilyIncome" value="%.0f" required />
                        %s
                        <button type="submit" style="margin-top:12px;">Save All Documents at One Place</button>
                      </form>
                    </div>
                  </div>
                </body>
                </html>
                """.formatted(
                escapeHtml(student.getFullName()),
                escapeHtml(token),
                escapeHtml(token),
                vault.getTenthPercent(),
                vault.getTwelfthPercent(),
                escapeHtml(vault.getCategory()),
                vault.getAnnualFamilyIncome(),
                docRows.toString()
        );
        sendHtml(exchange, 200, html);
    }

    private void handleSaveVault(HttpExchange exchange) throws IOException {
        String token = getQueryParam(exchange, "token");
        Student student = authService.getStudentByToken(token);
        if (student == null) {
            redirect(exchange, "/");
            return;
        }
        Map<String, String> form = parseForm(exchange);
        DocumentVault vault = authService.getVaultForStudent(student.getId());
        vault.setTenthPercent(parseDoubleSafe(form.get("tenthPercent")));
        vault.setTwelfthPercent(parseDoubleSafe(form.get("twelfthPercent")));
        vault.setCategory(form.getOrDefault("category", "General"));
        vault.setAnnualFamilyIncome(parseDoubleSafe(form.get("annualFamilyIncome")));

        for (DocumentType type : DocumentType.values()) {
            String ref = form.getOrDefault("doc_" + type.getKey(), "").trim();
            vault.putDocument(type, ref.isEmpty() ? "" : type.getKey() + "_uploaded.pdf", ref, !ref.isEmpty());
        }
        authService.persistVault(vault);
        redirect(exchange, "/vault?token=" + token);
    }

    private void handleEvaluatePage(HttpExchange exchange) throws IOException {
        String token = getQueryParam(exchange, "token");
        Student student = authService.getStudentByToken(token);
        if (student == null) {
            redirect(exchange, "/");
            return;
        }
        Map<String, String> form = parseForm(exchange);
        String query = form.getOrDefault("query", "").trim();
        DocumentVault vault = authService.getVaultForStudent(student.getId());

        try {
            ScholarshipCriteria criteria = searchService.fetchRequirementsFromGoogle(query);
            EligibilityResult result = evaluator.evaluate(vault, criteria);
            String verdictTitle = result.isEligible() ? "ELIGIBLE FOR SCHOLARSHIP" : "NOT ELIGIBLE FOR SCHOLARSHIP";
            String color = result.isEligible() ? "#059669" : "#dc2626";

            StringBuilder checksHtml = new StringBuilder();
            for (String m : result.getMatchedChecks()) {
                checksHtml.append("<li style='color:#059669;'>").append(escapeHtml(m)).append("</li>");
            }
            for (String f : result.getFailedChecks()) {
                checksHtml.append("<li style='color:#dc2626;'>").append(escapeHtml(f)).append("</li>");
            }

            String html = """
                    <!DOCTYPE html>
                    <html lang="en">
                    <head><meta charset="UTF-8" /><title>Eligibility Result</title></head>
                    <body style="font-family: system-ui, sans-serif; background:#f8fafc; padding:40px; text-align:center;">
                      <div style="max-width:720px; margin:0 auto; background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:32px;">
                        <div style="font-size:84px; line-height:1;">%s</div>
                        <h1 style="color:%s;">%s</h1>
                        <h3>%s</h3>
                        <p>%s</p>
                        <ul style="text-align:left; line-height:1.8;">%s</ul>
                        <p style="margin-top:24px;"><a href="/vault?token=%s">Back to Document Vault &amp; Search</a></p>
                      </div>
                    </body>
                    </html>
                    """.formatted(
                    result.getEmoji(),
                    color,
                    verdictTitle,
                    escapeHtml(criteria.getScholarshipName()),
                    escapeHtml(criteria.getSummary()),
                    checksHtml.toString(),
                    escapeHtml(token)
            );
            sendHtml(exchange, 200, html);
        } catch (Exception ex) {
            sendHtml(exchange, 500, "<h2>Evaluation Error</h2><p>" + escapeHtml(ex.getMessage())
                    + "</p><a href='/vault?token=" + escapeHtml(token) + "'>Back to Vault</a>");
        }
    }

    private Map<String, String> parseForm(HttpExchange exchange) throws IOException {
        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        Map<String, String> map = new HashMap<>();
        for (String pair : body.split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                String k = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8);
                String v = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
                map.put(k, v);
            }
        }
        return map;
    }

    private String getQueryParam(HttpExchange exchange, String key) {
        String query = exchange.getRequestURI().getQuery();
        if (query == null) {
            return "";
        }
        for (String pair : query.split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0 && pair.substring(0, idx).equals(key)) {
                return URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
            }
        }
        return "";
    }

    private double parseDoubleSafe(String value) {
        try {
            return value == null || value.isBlank() ? 0.0 : Double.parseDouble(value.trim());
        } catch (NumberFormatException ex) {
            return 0.0;
        }
    }

    private void sendHtml(HttpExchange exchange, int status, String html) throws IOException {
        byte[] bytes = html.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "text/html; charset=UTF-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private void redirect(HttpExchange exchange, String location) throws IOException {
        exchange.getResponseHeaders().set("Location", location);
        exchange.sendResponseHeaders(302, -1);
        exchange.close();
    }

    private String escapeHtml(String input) {
        if (input == null) {
            return "";
        }
        return input.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
