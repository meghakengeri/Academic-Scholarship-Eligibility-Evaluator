Academic Scholarship Eligibility Evaluator (Java 17 Micro-Project)
A pure JDK 17+ web application with zero external JAR dependencies.

Project Structure
com.scholarship.model.Student — Student registration & login model (Name, Email, PBKDF2 Password Hash)
com.scholarship.model.DocumentType — Enum of the 9 mandatory student documents
com.scholarship.model.DocumentRecord — Individual document record (file name, reference ID, uploaded status)
com.scholarship.model.DocumentVault — Centralized vault storing all 9 documents & student profile metrics in one place
com.scholarship.model.ScholarshipCriteria — Extracted scholarship rules (10th/12th marks, income limit, category, required documents)
com.scholarship.model.EligibilityResult — Final eligibility outcome with 😊 (Eligible) or 😔 (Not Eligible)
com.scholarship.service.StudentAuthService — Handles student registration, PBKDF2 password hashing, and login verification
com.scholarship.service.GoogleScholarshipSearchService — Queries Google Search / Gemini API via java.net.http.HttpClient for a scholarship name or link
com.scholarship.service.EligibilityEvaluator — Matches student's saved vault against the extracted scholarship requirements
com.scholarship.web.MainServer — Embedded com.sun.net.httpserver.HttpServer serving the login front page, document vault, search bar, and result page

https://academic-scholarship-eligibility-evaluator.ai.studio/

Link to website
