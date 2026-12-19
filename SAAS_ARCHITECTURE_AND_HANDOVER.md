# AJK CodeDoctor AI — SaaS Platform Architecture & Handover Guide

**Product:** AJK CodeDoctor AI (`v0.1.0`)  
**Founder & Original Developer:** Ehtisham Ali Qadri  

This document summarizes the unified SaaS platform architecture, database schema, security controls, API surface, starter configuration, Electron Desktop sync behavior, and verified test coverage across Web, Backend, and Desktop runtimes.

---

## 1. Connected Ecosystem Overview

All runtime surfaces operate against one shared source of truth:

- **Public SaaS Website (`29` routes / `27` sitemap URLs):** Includes SSR SEO head & JSON-LD metadata (`/`, `/features`, `/how-it-works`, `/download`, `/pricing`, `/ai-features`, `/documentation`, `/faq`, `/about`, `/contact`, `/login`, `/register`, `/privacy-policy`, `/terms-of-service`, `/refund-policy`, plus specialist analyzer & founder routes). `/login` and `/register` emit `noindex, follow` and are excluded from `sitemap.xml`.
- **Unified RBAC Account & Session System (`role: 'user' | 'admin'`):** Single authentication flow across Web and Electron Desktop using salted `scrypt` password hashes, token hashing in SQLite, lockout after repeated failed logins, email verification token generation, password reset flows, session revocation, and a first-run `Initialize Platform Administrator` workflow (`has_admin === false`).
- **User Dashboard (`Account & Plan`):** Displays active subscription plan, visual usage quota meters (projects, daily scans, file/ZIP upload caps, storage MB, AI requests), live checkout upgrade ordering with coupon savings preview, invoice/payment history, project tracking, notifications, and Electron Desktop sync/update checks.
- **SaaS Admin Control Center (`SaaS Admin`):** Role-gated administration portal spanning 7 views:
  1. `Overview` (live metrics + audit log trail)
  2. `Settings Switchboard` (20+ centralized runtime toggles & upload/session/lockout caps)
  3. `Packages & Pricing` (CRUD/duplicate/deactivate/archive/delete unlimited plans, custom multi-year durations up to 240 months, dynamic numeric/boolean/text/unlimited features, `%`/fixed discounts, and coupon management)
  4. `Users & Subs` (search, activate/suspend, manual plan assignment, session revocation)
  5. `Payments` (bank transfer instructions, Stripe webhook config, manual approve/reject/refund actions)
  6. `Releases` (release metadata + server binary `.exe`/`.zip` upload in `storage/releases/` with automatic SHA-256 checksum computation & public/login/subscription access gating)
  7. `AI Providers` (modular OpenAI-compatible & Gemini REST provider management with encrypted keys and SSRF validation)

---

## 2. Database & File Persistence (`storage/`)

All SQLite stores use `node:sqlite` (`DatabaseSync` with `sql.js` compatibility fallback) cleanly persisted on disk without destructive migrations:

- **`storage/saas/platform.sqlite`:** Stores `users`, `sessions`, `verification_tokens`, `password_reset_tokens`, `billing_durations`, `subscription_plans`, `plan_features`, `plan_duration_pricing`, `coupons`, `subscriptions`, `payment_providers`, `payments`, `invoices`, `refunds`, `user_projects`, `usage_events`, `ai_providers`, `ai_usage_logs`, `software_releases`, `download_logs`, `centralized_settings`, `notifications`, `contact_messages`, and `admin_audit_logs`.
- **`storage/history/codedoctor.sqlite`:** Stores deterministic scan execution summaries and redacted diagnostic findings scoped cleanly by user/session when authenticated.
- **`storage/seo/seo.sqlite`:** Preserves BeyondSEO-inspired crawler audits, redirects, metadata overrides, and visibility history.
- **`storage/releases/`:** Stores uploaded installer binaries referenced by SHA-256 and served only when download gating passes.

### Seeded Starter Defaults (Created Automatically on Clean Startup)

- **Durations:** `Monthly` (1 mo), `1 Year` (12 mo), `2 Years` (24 mo), `3 Years` (36 mo), `5 Years` (60 mo), `10 Years` (120 mo). Admins can add/delete custom durations dynamically.
- **Starter Plans:** `Free Local Core`, `Starter Pro`, `Professional Studio`, `Business Unlimited` (all editable, duplicable, archivable, or replaceable by the Admin).
- **Payment Providers:** `manual_bank` (enabled by default; requires bank reference number and explicit Admin verification before activation) and `stripe_webhook` (disabled until configured).

---

## 3. Environment Variables (`.env.example`)

Configure optional server-side secrets in your deployment environment (never expose secrets with `VITE_*`):

- `APP_URL`: Canonical deployment URL for SEO metadata and Electron desktop sync defaults.
- `AJK_ENCRYPTION_KEY`: Optional 32-byte key / passphrase for AES-256-GCM encryption of stored AI provider API keys and sensitive secrets (if unset, a server-local random key is generated outside git tracking).
- `AJK_PAYMENT_WEBHOOK_SECRET`: Optional HMAC-SHA256 signing secret required to authenticate `POST /api/v1/webhooks/payment/:provider`.
- `GEMINI_API_KEY`: Optional Gemini runtime API key if deploying with server-side Gemini REST defaults.
- `AJK_ADMIN_PASSCODE`: Optional legacy passcode for the SEO panel (signed-in SaaS admins authenticate directly without a second password).

---

## 4. Security & AI Gateway Guarantees

- **Zero Client Secret Leakage:** Browser tokens are held strictly in React runtime memory (`src/api.ts`) rather than `localStorage`; Electron Desktop persists tokens via OS `safeStorage` (`electron/main.ts`). AI provider API keys are AES-256-GCM encrypted in SQLite and returned masked (e.g., `sk-l••••8765`).
- **AI Gateway Protections (`server/saas/aiGateway.ts`):** Enforces global `ai_system_enabled` toggle, plan allowance (`ai_allowed`), daily/monthly request caps, SSRF blocking of private/loopback URLs unless `allow_local_endpoint` is explicitly set, timeout/fallback provider retry, and automated secret/credential redaction via `redactSecrets()` before prompts leave the server.
- **Archive & Upload Safety:** Subscription-aware limits (`max_zip_size_mb`, `max_files_per_project`, daily scan quota) integrate cleanly with existing ZIP Slip, symlink traversal, and decompression bomb protections.

---

## 5. First-Run Setup & Desktop Sync Instructions

1. **Claim Primary Administrator:** Open `/login`, select **First Admin Setup**, and create the initial administrator account (this endpoint automatically locks once one admin exists).
2. **Configure Packages & Payments:** Open **SaaS Admin → Packages & Pricing** to customize plans, durations, and coupons, and **SaaS Admin → Payments** to add bank instructions or enable webhook billing.
3. **Upload Software Releases (Optional):** Open **SaaS Admin → Releases** to upload real `.exe`/`.zip` desktop installers (computed SHA-256 is published automatically). Unuploaded installer artifacts are never fabricated.
4. **Connect AI Provider (Optional):** Open **SaaS Admin → AI Providers**, enter a Gemini or OpenAI-compatible API key, run **Test Provider**, and save.
5. **Electron Desktop Sync:** In the Windows Desktop app under **Account & Plan**, configure your SaaS server URL (optional for standalone local use) and sign in to sync active entitlements, AI quota, and release update checks via OS `safeStorage`.

---

## 6. Verification Summary

- `npm run lint` (`tsc --noEmit`): Passed cleanly with zero errors.
- `npm run build` (`vite build`): Passed cleanly.
- `npx --yes tsx --test tests/seo.test.ts tests/saas.test.ts`: **12 / 12** tests passed covering pricing math, coupons, AES-256-GCM secret masking, RBAC bootstrap/lockout/session revocation, package lifecycle & quotas, manual bank & HMAC webhook payments + refunds, release binary gating + SHA-256, AI gateway SSRF/secret redaction/toggles, 29 SEO routes, JSON-LD, robots.txt, and sitemap.xml.
- Browser UI & Responsive Inspection (`playwright-cli` headless Chromium at `1440x900` & `390x844`): Verified Home, Pricing, Downloads, Login/Admin Setup, SaaS Admin Console tabs, Account & Plan, Workbench navigation, zero horizontal overflow, and zero browser console errors. Note: `platform.sqlite` was reset after browser testing so first-run administrator claim remains cleanly available for the site owner.
