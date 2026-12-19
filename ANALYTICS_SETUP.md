# Google Analytics 4 (GA4) Privacy-Boundary Setup Guide

**Current Status:** `Pending External Measurement ID` — disabled by default (`GA4_MEASUREMENT_ID=""`).

---

## 1. Strict Privacy Separation Principle

AJK CodeDoctor AI separates public marketing/documentation analytics from private diagnostic tools:
- **Public Website Routes (`/` and 21 public documentation/feature pages):** Automatically inject the GA4 `gtag.js` snippet inside `server/seo/ssrHtml.ts` **only when** a valid `G-XXXXXXXXXX` Measurement ID is configured via `GA4_MEASUREMENT_ID` or the **SEO & Visibility** Admin panel.
- **Private Workbench (`/workbench*`) & Desktop Electron App:** **Never** load Google Analytics or third-party tracking scripts (`ssrHtml.ts` short-circuits before injecting GA4 on `/workbench*`).
- **Privacy Disclosure:** The public `/privacy-policy` page explicitly documents this separation so developers retain complete confidentiality during code analysis.

---

## 2. Activation Steps on Production Domain

1. Create a GA4 Web Data Stream in Google Analytics for your live public domain.
2. Enter your `G-XXXXXXXXXX` Measurement ID into `GA4_MEASUREMENT_ID` environment variable or `/workbench` -> **SEO & Visibility** -> **Search Integrations**.
3. Verify in browser DevTools on `/` that `gtag('config', 'G-...')` loads, and verify on `/workbench` that zero GA requests occur.
