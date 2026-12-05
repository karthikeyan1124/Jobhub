# New Gen Job Hub — Demo Readiness Report

**Date:** December 4, 2026  
**Target Demo Deadline:** December 5, 2026, 10:00 AM IST  
**Status:** READY FOR CLIENT DEMO

---

## 1. Working Features
- **Two-Stage Access Flow:**
  - Public showcase (`/` in React, `index.html` in static mode) displays Tamil Nadu & Pan-India jobs (`GET /api/public/jobs`), city quick-filter pills (`All India`, `Chennai`, `Coimbatore`, `Madurai`, `Trichy`, `Salem`, `Hosur`, `Bengaluru`, `Hyderabad`, `Remote India`), transparent `₹ LPA` packages, and job detail drawer without exposing locked dashboards.
  - Authenticated workspaces are strictly role-locked (`STUDENT`, `EMPLOYER`, `ADMIN`) via `<RoleGuard>` in React Router, `enforceRoleGuard()` in `js/hireloop-api.js`, and `SecurityConfig` + `@EnableMethodSecurity` on Spring Boot APIs.
- **Employer Google Workspace Verification & Admin Approval Gate:**
  - `POST /api/auth/google-employer` and Employer signup reject personal domains (`gmail.com`, `yahoo.com`, `outlook.com`, `hotmail.com`, `rediffmail.com`).
  - New employers start with `account_status = 'PENDING_VERIFICATION'` and cannot post jobs (`POST /api/jobs`) until an `ADMIN` approves them via `PATCH /api/admin/employers/{userId}/approve`.
- **Post-Application YouTube Skill Roadmap (`LearningService.java`):**
  - Requires the student to apply to the job first (`APPLY_REQUIRED`).
  - Unlocks **Video #1 for FREE** (`priceInr: 0`) upon application; locks **Videos #2+** (`priceInr: 1`) until verified payment.
- **UPI QR Payment Engine (`PaymentService.java`, `PaymentController.java`):**
  - Single-video unlock priced at **₹1 (100 paise)** (`VIDEO_UNLOCK`); ATS Resume Builder priced at **₹149 (14900 paise)** (`ATS_RESUME_BUILDER`).
  - Merchant UPI ID configured as `karthikeyan1152005@oksbi`.
  - `GET /api/payments/status/{orderId}` reports real database state (`PENDING` / `SUCCESS` / `FAILED`) and never fakes or auto-captures payments.
  - Supports server-side Razorpay HMAC-SHA256 verification (`POST /api/payments/verify-razorpay`) and `QR_DEMO` UTR verification (`POST /api/payments/verify-qr-demo`).
- **Role-Restricted Multi-Language Support (`en`, `ta`, `hi`):**
  - Public visitors, `STUDENT`, and `EMPLOYER` can switch between **English**, **தமிழ் (Tamil)**, and **हिन्दी (Hindi)**.
  - `ADMIN` is permanently locked to **English** with the language switcher hidden.

---

## 2. Fixed Issues
1. **Payment Status Integrity (`PaymentController.java`, `PaymentService.java`, `UpiQrCheckoutModal.jsx`, `js/hireloop-api.js`):** Removed timer-based and `simulate=true` auto-capture so `GET /api/payments/status/{orderId}` strictly reflects the persisted `Payment` state (`PENDING` / `SUCCESS` / `FAILED`) and only grants video/ATS entitlements after server-side verification.
2. **Post-Application Video Gating (`LearningService.java`, `learn.html`):** Added `JobApplicationRepository` check in `LearningService.getLearnBeforeApply` so Video #1 unlocks free only after applying (`APPLY_REQUIRED` otherwise) and Videos #2+ unlock at `₹1` (`100` paise).
3. **Static Frontend Role Isolation & Admin Approval UI (`js/hireloop-api.js`, `admin.html`):** Added `enforceRoleGuard()`, role-locked header navigation, Employer Google Workspace domain blocking, `PENDING_VERIFICATION` banner on `post-job.html`, and **Approve Employer** buttons (`PATCH /api/admin/employers/{userId}/approve`) in `admin.html`.
4. **Pricing & Merchant UPI Consistency:** Standardized `VIDEO_UNLOCK` to `₹1` (`100` paise) across `PaymentService.java`, `LearningService.java`, `NewgenJobhubApplicationTests.java`, and `en`/`ta`/`hi` translation JSON files, and updated `merchant.upi.id` to `karthikeyan1152005@oksbi`.

---

## 3. Test Results
- **Backend Integration & Security Tests (`.\mvnw.cmd -o test`):**
  - **Tests run:** `7`, **Failures:** `0`, **Errors:** `0`, **Skipped:** `0` (`BUILD SUCCESS`).
  - Verified against live MySQL 8 (`jobhub_db`) with Flyway schema validation (`ddl-auto=validate`), including `VIDEO_UNLOCK` `amountInr=1`, `amountPaise=100`, `PENDING` status before verification, and `SUCCESS` status after `verify-qr-demo`.
- **Frontend Production Build (`npm.cmd run build` in `/frontend`):**
  - **Passed** (`vite v6.4.6`, 1630 modules transformed, 0 errors).
- **Live Server Smoke Check:**
  - `GET http://localhost:8080/api/public/jobs?size=3` -> `PUBLIC_JOBS_COUNT=11`
  - `GET http://localhost:5173/` -> `HTTP 200`

---

## 4. Remaining Issues & External Dependencies
- **Live Razorpay & YouTube API Keys:** `application.properties` defaults to `payment.mode=QR_DEMO` and curated YouTube fallback videos unless `PAYMENT_MODE=RAZORPAY_LIVE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `YOUTUBE_API_KEY` environment variables are provided.
- **Google OAuth Client ID:** `POST /api/auth/google-employer` uses `GoogleTokenVerifier` for real ID tokens when `idToken` is supplied; local demo testing also supports corporate email/domain verification payloads.
- **Chrome Remote Debugging:** Automated browser inspection requires Chrome running with remote debugging enabled (`chrome://inspect/#remote-debugging`); manual browser access at `http://localhost:5173/` works directly.

---

## 5. Database Status
- **Engine:** MySQL `8.0.42`
- **Database:** `jdbc:mysql://localhost:3306/jobhub_db?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
- **Credentials:** `root` / `${MYSQL_PASSWORD:1234}`
- **Flyway:** Enabled (`classpath:db/migration`), schema at version `3` (`V1__init_newgen_jobhub.sql`, `V2__employer_verification_and_audit.sql`, `V3__payments_and_video_entitlements.sql`), `spring.jpa.hibernate.ddl-auto=validate`.
- **Seeded Public Jobs:** `11` active jobs available via `/api/public/jobs`.

---

## 6. Startup Commands
- **Backend (`NEWGEN-jobhub`):**
  ```powershell
  Set-Location 'e:\new gen project\NEWGEN-jobhub'
  $env:JAVA_HOME='C:\Program Files\Microsoft\jdk-21.0.13.102-hotspot'
  .\mvnw.cmd -o spring-boot:run
  ```
- **Frontend (`/frontend`):**
  ```powershell
  Set-Location 'e:\new gen project\frontend'
  npm.cmd run dev
  ```

---

## 7. Demo Credentials
- **Student:** Register a fresh student account on `/login` (`Sign Up` tab) or `auth.html` (any valid email + password, e.g. `student.demo@college.edu.in`), or use an existing `STUDENT` account in `jobhub_db`.
- **Employer (Corporate Google Workspace):** Register on the **Employer** tab with any corporate domain (e.g. `hr@acmecorp.in` — personal domains `@gmail.com`, `@yahoo.com`, `@outlook.com`, `@hotmail.com`, `@rediffmail.com` are blocked). Newly registered employers start as `PENDING_VERIFICATION` until approved by Admin.
- **Admin:** Sign in with an `ADMIN` account in `jobhub_db` (role `ADMIN`) to approve pending employers and jobs. *(Seeded marketplace employer accounts use generated UUID passwords in `MarketplaceSeedConfig.java`.)*

---

## 8. Final Client Demonstration Checklist
1. Open `http://localhost:5173/` (React) — confirm only public job browsing, Tamil Nadu/India city pills, and `₹ LPA` salaries appear before login.
2. Switch languages (`EN | தமிழ் | हिन्दी`) on the public page and verify UI labels update cleanly.
3. Click a job -> click **Login to Apply & Unlock Free Video** -> register/sign in as **Student**.
4. Confirm Student is locked to `/student/*` (cannot open `/employer/*` or `/admin/*`).
5. Apply to a job -> open **Skill Videos** -> verify **Video #1** plays **FREE**, and **Video #2** shows **Unlock Video via UPI — ₹1** (`100` paise) with QR code for `karthikeyan1152005@oksbi` and `PENDING` status until verified.
6. Sign out -> register an **Employer** using a corporate domain (demonstrate `@gmail.com` rejection) -> confirm `PENDING_VERIFICATION` blocks job posting.
7. Sign in as **Admin** -> confirm language is locked to **English** (switcher hidden) -> approve the pending Employer -> sign back in as Employer and post a job.
