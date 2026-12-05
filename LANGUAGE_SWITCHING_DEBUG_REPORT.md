# Language Switching Debug Report — New Gen Job Hub

**Date:** December 5, 2026  
**Scope:** React (`/frontend/src`) + Static Portal (`jobs.html`, `js/hireloop-api.js`)

---

## 1. Root Causes Identified
1. **Static `jobs.html` / `js/hireloop-api.js` Partial Scope & Reload Bug:**
   - `applyStaticUiTranslations(lang)` in `js/hireloop-api.js` previously only observed `<main>`, leaving `#ng-job-modal` (Job Details, CareerFit AI Breakdown, Learn Before You Apply), header popovers, and dynamic job card counts/deadlines (`X roles found`, `N applicants`, `Deadline ...`) in English.
   - It lacked translations for `jobs.html` filter controls (`All types`, `Full-day`, `Flexible schedule`, `Shift work`, `All styles`, `Qualification & Skills`, `Any Qualification`, `Any Experience`, `All Categories`, `Apply Filters`, sample chips, PRO promo card, placeholders).
   - Clicking a language button called `location.reload()`, wiping active filter selections and open modals.
2. **React vs. Static `localStorage` Key Mismatch:**
   - React (`i18next`) persisted language in `i18nextLng`, while the static portal persisted in `newgen_lang`.
3. **Hardcoded English Strings in React Components:**
   - `App.jsx`, `AuthModal.jsx`, `ResetPasswordPage.jsx`, `SkillVideosView.jsx`, `AtsResumeView.jsx`, `EmployerWorkspace.jsx`, and `UpiQrCheckoutModal.jsx` had hardcoded English UI strings bypassing `useTranslation()` `t(...)`.

---

## 2. Files Fixed
- [hireloop-api.js](file:///e:/new%20gen%20project/js/hireloop-api.js):
  - Expanded `STATIC_UI_PHRASES` for `ta` and `hi` covering `jobs.html` filters, work schedules, categories, search placeholders, PRO promo card, job cards, and modal tabs/buttons.
  - Added `NG_ORIG_TEXT` (`WeakMap`) + `translateDynamicText(orig, lang)` to translate `document.body` (including `#ng-job-modal` and dynamically rendered cards) in-place without `location.reload()`, preserving login session, filters, and open modals.
  - Synced `newgen_lang` and `i18nextLng` in `localStorage`.
- [LanguageSwitcher.jsx](file:///e:/new%20gen%20project/frontend/src/components/LanguageSwitcher.jsx):
  - Synced both `i18nextLng` and `newgen_lang` on click while preserving the `ADMIN` English-only lock.
- [en/translation.json](file:///e:/new%20gen%20project/frontend/src/locales/en/translation.json), [ta/translation.json](file:///e:/new%20gen%20project/frontend/src/locales/ta/translation.json), [hi/translation.json](file:///e:/new%20gen%20project/frontend/src/locales/hi/translation.json):
  - Unified to `171` keys per language (`0` missing keys in `ta` or `hi`).
- React Components Updated to `t(...)`:
  - [App.jsx](file:///e:/new%20gen%20project/frontend/src/App.jsx), [AuthModal.jsx](file:///e:/new%20gen%20project/frontend/src/components/AuthModal.jsx), [ResetPasswordPage.jsx](file:///e:/new%20gen%20project/frontend/src/components/ResetPasswordPage.jsx), [SkillVideosView.jsx](file:///e:/new%20gen%20project/frontend/src/components/SkillVideosView.jsx), [AtsResumeView.jsx](file:///e:/new%20gen%20project/frontend/src/components/AtsResumeView.jsx), [EmployerWorkspace.jsx](file:///e:/new%20gen%20project/frontend/src/components/EmployerWorkspace.jsx), [UpiQrCheckoutModal.jsx](file:///e:/new%20gen%20project/frontend/src/components/UpiQrCheckoutModal.jsx).

---

## 3. Verification Performed
- **Dictionary Key Parity Check (`node` script):** `EN=171 TA=171 HI=171 MISSING_TA=0 MISSING_HI=0`.
- **Frontend Production Build (`npm.cmd run build` in `/frontend`):** Passed (`vite v6.4.6`, `1631` modules, `0` errors).
- **Static Resource Sync (`.\mvnw.cmd -o process-resources`):** Synced updated `js/hireloop-api.js` into `NEWGEN-jobhub/target/classes/static`.

---

## 4. Remaining Issues
- **Automated Headless Browser UI Clicking:** Not executed because Chrome remote debugging (`DevToolsActivePort`) is unavailable on this machine; manual verification in Chrome at http://localhost:5173/ and http://localhost:8080/jobs.html is recommended to visually inspect Tamil/Hindi rendering across mobile and desktop viewports.
