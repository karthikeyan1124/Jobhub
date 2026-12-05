# New Gen Job Hub — Final Deployment & Testing Report

**Generated:** December 4, 2026  
**Backend:** `NEWGEN-jobhub` (Java 21 LTS, Spring Boot 3.5.16, MySQL 8, Flyway)  
**Frontend:** `/frontend` (React 19, Vite 6, Tailwind CSS 4) + Legacy Static HTML/JS (`index.html`, `js/hireloop-api.js`)

---

## 1. Payment & Pricing Verification
- **`PaymentService.java`:**
  - `VIDEO_UNLOCK` single-video price verified at **₹1 (`100` paise)**; `ATS_RESUME_BUILDER` at **₹149 (`14900` paise)**.
  - `merchant.upi.id` set to `karthikeyan1152005@oksbi`.
  - Server-side validation enforced: `verifyRazorpay` validates HMAC-SHA256 signature with `razorpay.key.secret`; `verifyQrDemo` validates `QR_DEMO` mode + UTR reference; `getPaymentStatus` returns real persisted state (`PENDING` / `SUCCESS` / `FAILED`) and never fakes payment capture.
  - Idempotency & duplicate prevention: `verifyQrDemo` and `verifyRazorpay` are `@Transactional` and return `alreadyCaptured: true` without re-capturing; `createOrder` blocks duplicate `VIDEO_UNLOCK` orders for already-unlocked videos (`412 Precondition Failed`).
- **`LearningService.java`:**
  - Enforces post-application gating (`JobApplicationRepository.findByJobAndStudent`): students must apply first (`APPLY_REQUIRED`), after which Video #1 is unlocked free (`priceInr: 0`) and Videos #2+ are locked at `priceInr: 1`.

---

## 2. Backend Integration & Live API Test Results
- **JUnit Integration Suite (`.\mvnw.cmd -o test` against MySQL 8 `jobhub_db`):**
  - **Tests run:** `7`, **Failures:** `0`, **Errors:** `0`, **Skipped:** `0` (`BUILD SUCCESS`).
  - Covers public job access, Student/Employer/Admin role permissions, Employer Google Workspace validation + `PENDING_VERIFICATION` -> Admin approval (`PATCH /api/admin/employers/{userId}/approve`), `VIDEO_UNLOCK` (`amountInr=1`, `amountPaise=100`, `PENDING` -> `SUCCESS`), and `ATS_RESUME_BUILDER` (`149`).
- **Live HTTP API Checks (`http://localhost:8080`):**
  - Student registration & login (`role=STUDENT`): **Passed**.
  - Employer registration (`@gmail.com` blocked with `400`; corporate `@acmecorp.in` created with `PENDING_VERIFICATION`): **Passed**.
  - Cross-role & unauthorized access: `STUDENT` -> `/api/admin/overview` (`403`), `EMPLOYER` -> `/api/learning/videos` (`403`), unauthenticated -> `/api/applications/my-applications` (`403`), `PENDING_VERIFICATION` employer -> `POST /api/jobs` (`403`): **Passed**.
  - Public jobs -> apply -> post-application video gating (`beforeApplied=False`, `afterApplied=True`, `v1Unlocked=True`, `v2Unlocked=False`, `v2Price=1`): **Passed**.
  - Payment order (`amtInr=1`, `amtPaise=100`) -> `PENDING` -> `verify-qr-demo` -> idempotent retry (`alreadyCaptured=True`) -> `SUCCESS` -> duplicate order blocked (`412`): **Passed**.

---

## 3. Frontend Build & Browser Testing Status
- **Production Build (`npm.cmd run build` in `/frontend`):**
  - **Passed** (`vite v6.4.6`, `1630` modules transformed, `dist/_redirects` verified present).
- **Live Dev Server (`http://localhost:5173/`):**
  - **HTTP 200** verified.
- **Automated Browser Testing:**
  - **Not executed / Blocked:** Chrome remote debugging (`DevToolsActivePort`) is unavailable on this machine (`chrome://inspect/#remote-debugging` not enabled). No automated browser UI test pass is claimed.

---

## 4. Production Deployment Configuration

### A. Netlify (React Frontend in `/frontend`)
- **`frontend/src/api.js`:** Updated `apiFetch` to use `import.meta.env.VITE_API_BASE_URL` when set (falling back to relative `/api/...` for Vite local proxy).
- **`frontend/netlify.toml`:** Configured `base = "frontend"`, `command = "npm run build"`, `publish = "dist"`, and React Router SPA fallback (`/* -> /index.html 200`).
- **`frontend/public/_redirects`:** Added `/* /index.html 200` (verified copied to `frontend/dist/_redirects`).
- **Netlify Environment Variable to Set:**
  - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`

### B. Render (Spring Boot Backend in `NEWGEN-jobhub`)
- **`NEWGEN-jobhub/Dockerfile`:** Multi-stage Java 21 LTS build (`maven:3.9.9-eclipse-temurin-21` -> `eclipse-temurin:21-jre-alpine`) binding `-Dserver.port=${PORT:-8080}`.
- **`render.yaml`:** Blueprint for `newgen-jobhub-api` (`rootDir: NEWGEN-jobhub`, `healthCheckPath: /api/public/jobs`).
- **Render Environment Variables to Set:**
  - `SPRING_DATASOURCE_URL` (managed MySQL 8 JDBC URL)
  - `SPRING_DATASOURCE_USERNAME`
  - `MYSQL_PASSWORD`
  - `CORS_ALLOWED_ORIGINS` (your Netlify URL, e.g. `https://newgen-jobhub.netlify.app`)
  - `PAYMENT_MODE` (`QR_DEMO` for demo, or `RAZORPAY_LIVE` with `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`)
  - Optional: `YOUTUBE_API_KEY`, `GEMINI_API_KEY`
