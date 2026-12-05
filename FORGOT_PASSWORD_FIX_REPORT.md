# Forgot Password Fix Report — New Gen Job Hub

**Date:** December 4, 2026  
**Status:** FIXED & VERIFIED (Backend Tests + Frontend Build)

---

## 1. Root Cause Found
- **Backend:** `AuthController.java` and `UserService.java` had no `/api/auth/forgot-password` or `/api/auth/reset-password` endpoints, no `password_reset_tokens` table, and no `spring-boot-starter-mail` dependency.
- **Frontend (React):** `AuthModal.jsx` had no Forgot Password button or form, and `App.jsx` had no `/reset-password` route.
- **Frontend (Static `auth.html`):** `#forgotPasswordLink` pointed to `href="auth.html"`, which simply reloaded the page.

---

## 2. Backend Implementation (`NEWGEN-jobhub`)
- **Flyway Migration ([V4__password_reset_tokens.sql](file:///e:/new%20gen%20project/NEWGEN-jobhub/src/main/resources/db/migration/V4__password_reset_tokens.sql)):** Created `password_reset_tokens` (`id`, `user_id` FK -> `users.id`, unique `token_hash` `VARCHAR(64)`, `expires_at`, `used_at`, `created_at`).
- **Entity & Repository:** Added [PasswordResetToken.java](file:///e:/new%20gen%20project/NEWGEN-jobhub/src/main/java/com/halesotech/NEWGEN/jobhub/entity/PasswordResetToken.java) and [PasswordResetTokenRepository.java](file:///e:/new%20gen%20project/NEWGEN-jobhub/src/main/java/com/halesotech/NEWGEN/jobhub/repository/PasswordResetTokenRepository.java).
- **Service ([PasswordResetService.java](file:///e:/new%20gen%20project/NEWGEN-jobhub/src/main/java/com/halesotech/NEWGEN/jobhub/service/PasswordResetService.java)):**
  - Generates 32-byte cryptographically secure tokens (`SecureRandom` + URL-safe Base64).
  - Stores **only** the SHA-256 hex hash (`token_hash`) in MySQL with a **15-minute** expiry (`expires_at`).
  - Invalidates prior unused tokens when issuing a new one, and marks `used_at` immediately upon reset (single-use).
  - Hashes the new password using Spring Security's `PasswordEncoder` (`BCrypt`).
  - Prevents account enumeration: always returns the same generic HTTP `200` message regardless of whether the email exists, and never returns reset tokens or passwords in API responses.
  - Enforces instance-local per-IP and per-email rate limiting (`5` requests per `60s`, returning HTTP `429`).
- **Controller ([AuthController.java](file:///e:/new%20gen%20project/NEWGEN-jobhub/src/main/java/com/halesotech/NEWGEN/jobhub/controller/AuthController.java)):**
  - `POST /api/auth/forgot-password`
  - `GET /api/auth/reset-password/validate?token=...`
  - `POST /api/auth/reset-password`

---

## 3. Email Delivery Configuration
- Added `spring-boot-starter-mail` to [pom.xml](file:///e:/new%20gen%20project/NEWGEN-jobhub/pom.xml) and optional SMTP configuration to [application.properties](file:///e:/new%20gen%20project/NEWGEN-jobhub/src/main/resources/application.properties):
  - `APP_FRONTEND_URL` (default `http://localhost:5173`)
  - `SMTP_HOST` (empty by default; when unset, `PasswordResetService` logs a warning and does **not** pretend an email was sent or expose the token)
  - `SMTP_PORT` (default `587`)
  - `SMTP_USERNAME`
  - `SMTP_PASSWORD`
  - `SMTP_FROM` (default `no-reply@newgenjobhub.in`)

---

## 4. Frontend Implementation
- **React ([AuthModal.jsx](file:///e:/new%20gen%20project/frontend/src/components/AuthModal.jsx)):** Added clickable **Forgot password?** buttons on both Student and Employer login views, an email submission form calling `POST /api/auth/forgot-password`, generic success feedback, and a **Back to Login** button.
- **React ([ResetPasswordPage.jsx](file:///e:/new%20gen%20project/frontend/src/components/ResetPasswordPage.jsx) & [App.jsx](file:///e:/new%20gen%20project/frontend/src/App.jsx)):** Added `/reset-password` route that validates `?token=...` via `GET /api/auth/reset-password/validate`, provides New Password & Confirm Password fields with `Eye`/`EyeOff` visibility toggles, validates minimum 8-character matching passwords, submits `POST /api/auth/reset-password`, and links back to `/login`.
- **Static `auth.html` ([hireloop-api.js](file:///e:/new%20gen%20project/js/hireloop-api.js)):** Wired `#forgotPasswordLink` to open a Forgot Password modal calling `POST /api/auth/forgot-password`.

---

## 5. Test Results
- **Backend Integration Suite (`.\mvnw.cmd test` against MySQL 8 `jobhub_db`):**
  - **Tests run:** `8`, **Failures:** `0`, **Errors:** `0`, **Skipped:** `0` (`BUILD SUCCESS`).
  - `forgotPasswordAndResetFlow()` in [NewgenJobhubApplicationTests.java](file:///e:/new%20gen%20project/NEWGEN-jobhub/src/test/java/com/halesotech/NEWGEN/jobhub/NewgenJobhubApplicationTests.java) verified:
    1. Valid email submission (HTTP `200`, generic message, no token in response, SHA-256 hash stored).
    2. Unknown email submission (identical HTTP `200` generic message).
    3. Invalid token (`valid=false`, `POST /reset-password` -> HTTP `400`).
    4. Expired token (`valid=false`, `POST /reset-password` -> HTTP `400`).
    5. Successful password reset with valid token (HTTP `200`, `usedAt` set).
    6. Reuse of already-used token (`valid=false`, `POST /reset-password` -> HTTP `400`).
    7. Old password rejected (`401`) and new password login succeeds (`200` + JWT).
- **Frontend Production Build (`npm.cmd run build` in `/frontend`):**
  - **Passed** (`vite v6.4.6`, `1631` modules transformed, `0` errors).
