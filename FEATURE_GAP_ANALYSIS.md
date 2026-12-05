# New Gen Job Hub — Complete Project Audit & Feature Gap Analysis

**Date:** December 5, 2026  
**Audit Type:** Analysis-Only (No source/config/database modifications made)  
**Canonical Backend:** `NEWGEN-jobhub/` (Java 21 LTS, Spring Boot `3.5.16`, MySQL 8 `jobhub_db`, Flyway `V1`–`V4`)  
**Canonical Frontend:** `/frontend` (React 19, Vite `6.4.6`, Tailwind CSS 4, `i18next`)  
**Legacy Frontend:** Root `*.html` + `js/hireloop-api.js` (served by `NEWGEN-jobhub` static resources)

---

## 1. Fully Working Features (Verified by JUnit / Live HTTP API)
- **Authentication & JWT:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` (`NewgenJobhubApplicationTests` + live HTTP).
- **Forgot & Reset Password:** `POST /api/auth/forgot-password`, `GET /api/auth/reset-password/validate`, `POST /api/auth/reset-password` (verified by `forgotPasswordAndResetFlow` JUnit test: SHA-256 hashed single-use tokens, 15-min expiry, no email enumeration).
- **Employer Google Workspace Verification & Admin Approval Gate:** `POST /api/auth/google-employer` rejects personal domains (`gmail.com`, `yahoo.com`, `outlook.com`, `hotmail.com`, `rediffmail.com`), sets `PENDING_VERIFICATION`, blocks `POST /api/jobs` (`403`), and unlocks after `PATCH /api/admin/employers/{userId}/approve`.
- **Strict Role Isolation (`STUDENT`, `EMPLOYER`/`HR`, `ADMIN`):** Enforced in `SecurityConfig.java` + verified via live `403` checks and `<RoleGuard>` in React.
- **Public Job Discovery:** `GET /api/public/jobs` & `GET /api/public/jobs/{id}` (`11` seeded jobs returning `200`).
- **Job Application & Post-Application Video Gating:** `POST /api/applications/job/{jobId}` + `GET /api/learning/job/{jobId}` (Video #1 free after applying; Videos #2+ locked at `₹1`).
- **UPI QR Payment Engine (`₹1` / `100` paise):** `POST /api/payments/create-order`, `GET /api/payments/status/{orderId}` (`PENDING`/`SUCCESS`/`FAILED`, no fake auto-capture), `POST /api/payments/verify-qr-demo` (idempotent, duplicate order blocked with `412`), `ATS_RESUME_BUILDER` (`₹149`).
- **Admin Dashboard APIs:** All 9 endpoints (`/api/admin/overview`, `/companies`, `/jobs`, `/users`, `/employers`, `/reports`, `/audit-logs`, `/payments`, `/subscriptions`) verified returning HTTP `200` after `@EntityGraph` fixes.
- **Frontend Production Build & i18n Dictionaries:** `npm.cmd run build` passes (`vite v6.4.6`, `1631` modules); `en`, `ta`, `hi` have `171` keys each (`0` missing).

---

## 2. Partially Working Features (Implemented Code, Unverified in Browser or Missing UI)
- **Student Career Suite (Backend exists, React UI missing):**
  - `AiCareerController` (`/api/ai/resume-analyze`, `/interview-prep`, `/jd-explain`, `/roadmap`, `/chat`), `CareerFitController` (`/api/careerfit/{jobId}`), and `StudentController` (`GET/PUT /api/student/profile`) exist, **but** React `/frontend` lacks Profile Strength, Cover Letter Generator, AI Roadmap, and CareerFit breakdown views (only present in legacy static HTML).
- **ATS Resume Builder PDF Export:** `AtsResumeView.jsx` unlocks via `₹149` UPI and scores resumes, **but** lacks a printable/PDF resume export template in React.
- **Language Switching (`en` / `ta` / `hi`):** Dictionaries and in-place DOM/React bindings are implemented and build cleanly, **but** visual rendering in Chrome was not executed because Chrome remote debugging (`DevToolsActivePort`) is unavailable.
- **Notifications:** `NotificationController.java` exists and is wired in `js/hireloop-api.js`, **but** React `App.jsx` has no Notification Bell UI.
- **SMTP Email Delivery:** `spring-boot-starter-mail` is wired in `PasswordResetService.java`, **but** `SMTP_HOST` is unset locally so emails are not dispatched until SMTP env vars are provided.

---

## 3. Missing Features (vs. CareerCtrl Reference)
- **Student:** Profile Completion/Strength meter in React, Cover Letter Generator in React, Portfolio Builder in React, AI Career Roadmap page in React.
- **Employer:** Candidate Search & Filtering (`/api/employer/candidates`), Interview Scheduling (`interviews` table + API + UI), Interview Feedback/Scorecards, Hiring Analytics (`GET /api/employer/analytics`).
- **Admin:** Dedicated Application Monitoring view (`GET /api/admin/applications` DTO + UI tab).

---

## 4. Broken Features
- None observed in compiled/tested backend APIs or Vite production build (`8/8` JUnit tests pass, `9/9` Admin endpoints return `200`, `npm run build` passes).
- *Minor UX gap:* `EmployerWorkspace.jsx` (`viewApplicants`) and `AtsResumeView.jsx` (`analyze`) do not display inline error banners if their API calls fail.

---

## 5. Duplicate Components or APIs
- **Duplicate Backend:** Root `pom.xml` + `src/main/java/com/hireloop/` (Java 25, H2, 42 files) is obsolete and unused by `/frontend` or `NEWGEN-jobhub`.
- **Dual Frontend:** Legacy static `*.html` + `js/hireloop-api.js` coexists with React `/frontend/src`.

---

## 6. Security Concerns
- **Rate Limiting:** `RateLimitFilter.java` (in legacy `src/`) is instance-local (`ConcurrentHashMap`), not distributed.
- **Default Secrets in `application.properties`:** Fallback dev values (`MYSQL_PASSWORD:1234`, `JWT_SECRET_KEY`) must be overridden via environment variables in production (Render).
- **No Automated Browser E2E Coverage:** UI role-guard and button flows are verified at the API/build level, not via headless browser.

---

## 7. Prioritized Improvements & Exact Files

| Priority | Improvement | Exact Backend Files | Exact Frontend Files |
|---|---|---|---|
| **Critical** | Add inline error handling in Employer & ATS views | — | `frontend/src/components/EmployerWorkspace.jsx`, `frontend/src/components/AtsResumeView.jsx` |
| **Critical** | Remove obsolete root Java 25/H2 backend (after approval) | `pom.xml`, `src/`, `Dockerfile` | — |
| **High** | React Notification Bell popover | `NotificationController.java` (existing) | `frontend/src/App.jsx`, `frontend/src/locales/*/translation.json` |
| **High** | Student Profile Strength, Cover Letter & AI Roadmap in React | `StudentController.java`, `AiCareerController.java` (existing) | `frontend/src/App.jsx`, new `StudentProfileView.jsx`, `RoadmapView.jsx` |
| **High** | Employer Candidate Search, Interview Scheduling & Feedback | New `V5__interviews_and_feedback.sql`, `Interview.java`, `EmployerRecruitmentController.java` | `frontend/src/components/EmployerWorkspace.jsx` |
| **Medium** | Employer Hiring Analytics & Admin Application Monitoring | `EmployerRecruitmentController.java`, `AdminController.java` | `frontend/src/components/EmployerWorkspace.jsx`, `frontend/src/components/AdminWorkspace.jsx` |
| **Medium** | Printable PDF Resume Export in React | — | `frontend/src/components/AtsResumeView.jsx` |
| **Low** | Portfolio Builder in React | `StudentController.java` | `frontend/src/components/StudentProfileView.jsx` |
