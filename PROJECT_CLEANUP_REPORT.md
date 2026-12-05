# New Gen Job Hub — Project Cleanup Report (Stage 1 & 2)

**Date:** December 4, 2026  
**Git Recovery Point:** `recovery-pre-cleanup` tag created (`git tag -f recovery-pre-cleanup`).

---

## 1. Original Project Structure
- **Canonical Backend (`NEWGEN-jobhub/`):** Java 21 LTS, Spring Boot `3.5.16`, MySQL 8 (`jobhub_db`), Flyway (`V1`–`V4`), Spring Security + JWT, 89 source files.
- **Canonical Frontend (`frontend/`):** React 19, Vite `6.4.6`, Tailwind CSS 4, `i18next` (`en`, `ta`, `hi`), `vite.config.js` proxying `/api` to `http://localhost:8080`.
- **Legacy Static Frontend (`*.html`, `js/hireloop-api.js`, `css/`, `images/`):** Served by `NEWGEN-jobhub` via `pom.xml` resource copy (`..` -> `target/classes/static`).
- **Obsolete Legacy Backend (Root `pom.xml` + `src/`):** `com.hireloop:hireloop-backend`, Java 25, H2 file DB (`data/`), 42 source files in `src/main/java/com/hireloop/`.

---

## 2. Canonical Backend Identification (Proven)
- **Canonical Backend:** `NEWGEN-jobhub` (`com.halesotech:NEWGEN-jobhub`).
  - Only backend implementing `/api/public/jobs`, `/api/auth/google-employer`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/payments/create-order` (`100` paise / `₹1`), `/api/payments/status/{orderId}`, `/api/learning/job/{jobId}`, `/api/ats/**`, `/api/admin/employers/{userId}/approve`, and Flyway `V1`–`V4`.
  - Target of `frontend/vite.config.js`, `render.yaml`, and `NEWGEN-jobhub/Dockerfile`.
- **Obsolete Backend:** Root `pom.xml` + `src/` (`com.hireloop:hireloop-backend`). Not referenced by `/frontend` or `NEWGEN-jobhub`.

---

## 3. Safe Generated Files Removed & `.gitignore` Updated
- Updated `.gitignore` to exclude `target/`, `**/target/`, `data/`, `*.mv.db`, `*.trace.db`, `*.log`, `*.dumpstream`, `frontend/node_modules/`, `frontend/dist/`, `private-uploads/`, `NEWGEN-jobhub/private-uploads/`, `.env`, and `*.env.local`.
- Safely removed generated build directories:
  - `target/`
  - `NEWGEN-jobhub/target/` (rebuilt cleanly via `.\mvnw.cmd -o test`)
  - `frontend/dist/` (rebuilt cleanly via `npm.cmd run build`)

---

## 4. Proposed Source-File Deletions (Awaiting Your Approval)
Per the safety rule (*"Show me a list of proposed deletions before deleting source files"*), **no source files have been deleted yet**. Approve which items below you want removed in Stage 3:

1. **Obsolete Root Java 25 / H2 Backend:**
   - `pom.xml` (root)
   - `src/` (42 legacy `com.hireloop` Java/test files)
   - `Dockerfile` (root Java 25 Dockerfile; superseded by `NEWGEN-jobhub/Dockerfile` for Java 21)
   - `data/` (legacy H2 database files, if present locally)
2. **Optional — Legacy Static HTML/JS Duplication (Keep if still demoing `http://localhost:8080/*.html`, remove only if using React `/frontend` exclusively):**
   - Root `*.html`, `js/hireloop-api.js`, `css/`, `netlify.toml`, `_redirects` (currently still copied into `NEWGEN-jobhub` static resources).

---

## 5. Verification Results After Stage 2 Cleanup
- **Backend Compilation & Tests (`NEWGEN-jobhub`):** `.\mvnw.cmd -o test` -> **`Tests run: 8, Failures: 0, Errors: 0, Skipped: 0`** (`BUILD SUCCESS`).
- **Frontend Production Build (`/frontend`):** `npm.cmd run build` -> **Passed** (`vite v6.4.6`, `1631` modules).
- **Pricing & Security Preserved:** `VIDEO_UNLOCK` = `₹1` (`100` paise), `STUDENT`/`EMPLOYER`/`ADMIN` role isolation, Forgot/Reset Password, and `en`/`ta`/`hi` language switching all verified intact.
