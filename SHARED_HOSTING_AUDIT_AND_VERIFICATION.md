# AJK CodeDoctor AI — Shared Hosting Audit, Compatibility & Verification Report

**Brand:** AJK CodeDoctor AI  
**Developer By:** Ehtisham Ali Qadri  
**Copyright:** © 2026 AJK CodeDoctor AI. All Rights Reserved.  
**Audit Date:** 2026-12-18  

---

## 1. Executive Summary & Final Production Decision

**Final Production Decision: `PARTIALLY READY`**

What is **ready and packaged right now**:
- Complete cPanel shared-hosting release archive built and integrity-checked:
  - **Path:** `releases-out/ajk-codedoctor-ai-cpanel-shared-hosting.zip`
  - **Contents:** 74 files (`1,893,566` bytes / ~1.81 MB), verified with `unzip -t` (**OK**, 0 forbidden files)
  - **Zero Node.js / npm / Express / tsx / Nginx / Docker / terminal requirement** on shared hosting
- Freshly synced React/Vite production assets (`index.html`, `assets/index-CaQFfFAU.js`, `assets/index-CQAhA_NT.css`, `brand/`, `src/assets/images/`)
- Non-destructive MySQL/MariaDB migration suite: **84 tables** (`CREATE TABLE IF NOT EXISTS`, including added `projects.description`, `projects.website_url`, `projects.status`), **164 `INSERT IGNORE` catalog seed rows**, **0 `DROP`/`TRUNCATE`**, MySQL 8.0 + MariaDB 10.6+ safe upgrade script (items 1–9)
- Expanded pure-PHP SaaS backend (`api/index.php`, `api/bootstrap.php`, `api/routes_workspace.php`, `api/routes_admin.php`) with **0 MySQL strict-mode/column mismatches** across all SaaS PHP files, strict per-user scan history scoping (IDOR fixed), multi-provider DB-backed AI gateway (OpenAI/Gemini/Anthropic/Cohere), atomic finance deposit/withdrawal workflows, and legacy ZIP feature alias cleanup (`max_zip_mb` → `max_zip_size_mb`)
- Bundled pure-PHP 13-analyzer scanning engine (`api/scanner-engine/`, zero Composer required)
- Hardened Apache `.htaccess`, directory-level `.htaccess` blocks, SSRF-safe cURL client, HTML sanitizer, ZIP Slip + decompression guards, admin-protected diagnostics page (`/admin/diagnostics.php`), PHP cron runner (`/cron/cron_runner.php`), dynamic SEO endpoint (`seo.php`)

Why it is **`PARTIALLY READY`** (honest blockers before calling it `READY` for full-parity live production):
1. **No PHP CLI or MySQL server in this build sandbox:** `php -l` syntax execution, live Apache `.htaccess` rewrite behavior, and live MySQL/MariaDB import could **not** be executed here (**48 PHP files** passed a Python static lexer check with **0 errors**, and all SaaS PHP files passed strict MySQL schema/column matching with **0 issues**). Live verification on your cPanel host is still required.
2. **Partial PHP REST API parity (expanded core + workspace + admin routes implemented vs. ~260 in Node/Express):** The PHP backend covers public catalog/CMS/SEO, auth (register, login lockout, verify email, password reset, claim admin), dashboard summary, projects CRUD, 13-analyzer scanning & exports (user-scoped), passive SSRF-safe website checks, finance gateways/calculator/atomic requests/admin approve-reject, affiliates, free-only ads, multi-provider AI assist/admin test, package feature alias sync, settings, branding, and diagnostics. Remaining deep multi-page BeyondSEO orchestration, payment webhook SDKs, and secondary admin CRUD routes return an honest **`501 Not Implemented`** JSON response rather than faking success.
3. **Headless browser / Node-only tooling incompatible with shared hosting:** Playwright Chromium JS rendering, heavy multi-page BeyondSEO crawling orchestration, and continuous Node background workers cannot run on ordinary cPanel shared hosting.
4. **Desktop installers require platform build hosts:** `npm run build:electron` compiled cleanly (`dist-electron/main.cjs`, `preload.cjs`, `sql-wasm.wasm`), but Electron runtime binaries and Windows/macOS cross-compilers (`wine`, `makensis`, macOS toolchain) are absent in this Linux sandbox.

---

## 2. Critical Shared-Hosting Bugs Discovered & Fixed in This Pass

1. **MySQL 8.0 strict-mode `INSERT` crashes (`1364`):** Fixed `users` inserts in `installation/index.php` and `api/index.php` (`/claim-admin`, `/register`) to supply all `NOT NULL` columns (`password_salt`, `verification_token_hash`, `reset_token_hash`, `failed_login_count`, `quota_overrides_json`, `notification_prefs_json`, `phone`, `company`), plus `website_domains.last_error` and `website_scan_jobs.error_message`.
2. **Mismatched MySQL column names:** Fixed `user_sessions.client_type` (was `source`), `admin_audit_logs` (`target_type`, `target_id`), `system_settings` / `admin_config` (`` `key`, `value_json` ``), `managed_websites.primary_url`, `website_scan_jobs` (`hostname`, `scan_mode`, `result_json`, `error_message`), `usage_events` (`quantity`, `bytes_delta`, `metadata_json`), `contact_inquiries`, `cms_pages` (`route_path`, `description`), and `software_releases` (`published`, `archived`).
3. **Missing `projects` columns:** Added `description`, `website_url`, and `status` to `install_schema_mysql.sql` and additive `information_schema.COLUMNS` guards (items 7–9) to `upgrade_migrations_mysql.sql`.
4. **Cross-user scan history IDOR:** `scans` now stores `user_id` on insert and scopes all history/detail/export/delete queries strictly by `WHERE user_id = ?`.
5. **Frontend API contract parity:** Added `GET /api/fixtures`, `GET /api/seo/public`, `GET /api/v1/account/dashboard-summary`, `/api/v1/account/projects*`, `DELETE /api/history*`, nested `{ scan: { summary: ... } }` payloads, `branding.slots` loading, and `/api/v1/plans` flags (`currency`, `subscriptions_enabled`, `payments_enabled`).
6. **Stale bundled assets:** Replaced outdated `index-BVaZEop-.js` / `index-BC1vDxJ1.css` in `shared-hosting/public_html/assets/` with the fresh `index-CaQFfFAU.js` / `index-CQAhA_NT.css` build (including repaired routing, session restore, responsive header, and admin panels).

---

## 3. Complete Feature Inventory (Shared Hosting Runtime vs. Node.js Runtime)

| Feature Area | Node.js Dev/Test Status | Shared Hosting PHP Status | Notes / Dependencies |
|---|---|---|---|
| **Authentication (Register, Login Lockout, Verify, Reset, Logout, Me, Claim Admin)** | Working (66/66 tests) | **Implemented in PHP** | Uses `password_hash()` + SHA-256 hashed bearer tokens; legacy Node `scrypt` hashes require one-time reset |
| **User Dashboard & Projects** | Working | **Implemented in PHP** | `/api/v1/account/dashboard-summary`, `/api/v1/account/projects*` (ownership + `max_projects` quota), notification read |
| **New Scan — Code Snippet, Files & ZIP Upload** | Working | **Implemented in PHP** | Uses bundled 13-analyzer pure-PHP engine (`api/scanner-engine/`), streaming + base64 ZIP, ZIP Slip & decompression limits, user-scoped MySQL persistence |
| **13 PHP Code Analyzers** | Working | **Bundled in PHP** | Syntax, static, version, extensions, Laravel, Composer, env, database, security, permissions, deployment, quality, errors (`pdo_sqlite` used by embedded `ScanHistoryManager`) |
| **Scan History & Exports (JSON / CSV / HTML)** | Working | **Implemented in PHP** | Strictly user-scoped (`WHERE user_id = ?`), formula-safe CSV export & HTML-escaped report output, delete single/all |
| **50 MB → 500 MB Package Limit Sync** | Working | **Implemented in PHP** | `routes_admin.php` cleans legacy `max_zip_mb` → `max_zip_size_mb` alias on save + automatic `php.ini` ceiling detection (`413 INFRA_LIMIT_EXCEEDED`) |
| **Website Security Scanner (Passive HTTP)** | Working | **Implemented (Single-Page)** | `/api/v1/scanner/domains` & `/jobs` with SSRF-protected cURL (DNS IP pinning & redirect validation) |
| **Headless JS Rendering (Playwright)** | Optional/Node | **Incompatible with Shared Hosting** | Returns `501`; requires Chromium/VPS |
| **Dynamic SEO Files (`sitemap.xml`, `robots.txt`, `llm.xml`, `llms.txt`)** | Working | **Implemented in PHP** | Served from MySQL via `seo.php` + `.htaccess` + `/api/seo/public` alias |
| **SEO / AEO / GEO / AI Visibility Deep Suite** | Working in Node | **Partial / Returns `501` in PHP** | Status endpoint implemented; deep multi-provider SERP/backlinks/competitors orchestration returns `501` |
| **AI Providers (Multi-Provider Gateway)** | Working w/ keys | **Implemented (DB + Fallback)** | Supports OpenAI (`o1/o3/o4/gpt-5` `max_completion_tokens`), Gemini `/v1beta`, Anthropic, and Cohere with admin test endpoints; returns honest `503 BLOCKED` when unconfigured |
| **Admin Panel Shell, Settings, Users & Branding** | Working | **Implemented in PHP** | Shell match/config, overview, settings GET/PUT/POST, user updates/session revocation, branding GET, package feature sync, audit logs, hosting diagnostics |
| **Remaining Secondary Admin CRUD / Webhooks** | Working in Node | **Returns `501` in PHP** | Unported secondary CRUD & payment webhook SDK handlers return honest `501` |
| **Deposit/Withdrawal Gateways & Requests** | Working in Node | **Implemented in PHP** | Calculator, atomic request creation with idempotency & wallet hold, admin list & atomic `processing`/`approve`/`paid`/`reject` transitions |
| **Affiliates** | Working in Node | **Implemented (Core)** | Public click tracking, user `/me` & `/apply`, admin overview; full payout execution returns `501` |
| **Ads (Free Users Only)** | Working | **Implemented in PHP** | `/api/v1/ads/active` suppresses ads on admin surface, admin users, and paid/ad-free plans |
| **Background Cron Tasks** | Node timers | **Implemented (cPanel Cron)** | `cron/cron_runner.php` (CLI or `cron_token` HTTP) expires subscriptions, purges sessions, cleans temp scan dirs >2h, updates SEO check timestamp |
| **Hosting Compatibility Diagnostics** | N/A | **Implemented (Admin-Only)** | `/admin/diagnostics.php` + `/api/v1/admin/hosting-diagnostics` |
| **Responsive UI & Branding** | Working | **Bundled (Fresh Build)** | Synced `assets/index-CaQFfFAU.js`, `assets/index-CQAhA_NT.css`, `brand/*`, and `src/assets/images/*` |

---

## 3. Database Migration Integrity & Security Summary

- **Schema:** `84` InnoDB `utf8mb4_unicode_ci` tables (`CREATE TABLE IF NOT EXISTS`, `VARCHAR(191)` on indexed keys).
- **Seed Data:** `164` `INSERT IGNORE` catalog rows (plans, features, durations, CMS pages, providers, settings).
- **Upgrade Script:** `2` tables + `9` MySQL 8.0/MariaDB 10.6+ `information_schema.COLUMNS` additive guards (including `projects.description`, `projects.website_url`, `projects.status`).
- **Destructive SQL Check:** `0` `DROP TABLE`, `0` `TRUNCATE TABLE`, `0` `AUTOINCREMENT`, `0` `PRAGMA`, `0` `DELIMITER`.
- **Key Security Safeguards:**
  - All database queries use parameterized PDO prepared statements (emulated prepares disabled).
  - Direct web access to `config/`, `storage/`, `uploads/`, `reports/`, `api/scanner-engine/`, `.env*`, `.sql`, `.sqlite*`, and `.log` files is blocked by Apache `.htaccess` rules.
  - Outbound HTTP requests (website checks and Gemini API proxy) validate public URLs, block private/loopback/metadata IP ranges, pin resolved IPv4 addresses, re-validate every redirect hop, and pass API keys via headers (`x-goog-api-key`) instead of URL query strings.
  - ZIP scanning enforces path-traversal blocking (ZIP Slip), file count limits, per-file size caps, total decompression limits, and automatic cleanup.
  - Hosting diagnostics require authenticated administrator login and never expose secrets publicly.
  - `installation/` locks itself with `storage/installed.lock` after setup.

---

## 4. Licensing & Attribution Audit

- **Project License:** `LICENSE` — MIT License, © 2026 Ehtisham Ali Qadri.
- **Third-Party Notices:** `THIRD_PARTY_NOTICES.md` properly documents runtime dependencies (`express`, `jszip`, `lucide-react`, `react`, `react-dom`, `sql.js`), devDependencies, and MIT-licensed concepts referenced from BeyondSEO.
- **Branding:** Preserved exact attribution: **AJK CodeDoctor AI**, **Developer By: Ehtisham Ali Qadri**, **© 2026 AJK CodeDoctor AI. All Rights Reserved.**

---

## 5. Electron Desktop Release Status

- **Compiled Electron main/preload (`npm run build:electron`):** **PASSED**
  - `dist-electron/main.cjs` (`554,124` bytes)
  - `dist-electron/preload.cjs` (`2,521` bytes)
  - `dist-electron/sql-wasm.wasm` (`688,280` bytes)
  - 1 non-blocking esbuild warning noted: `import.meta` empty in CJS output (`server/db/sqliteStore.ts:167`).
- **Packaged OS Installers:** **NOT GENERATED in this sandbox**
  - `node_modules/electron/dist/` and `~/.cache/electron` are absent.
  - Windows (`.exe`/`.nsis`/`.portable`), macOS (`.dmg`/`.zip`), and Linux (`.AppImage`/`.deb`/`.rpm`) installers must be built on their native runners (or via `.github/workflows/windows-release.yml`).

---

## 6. Verification Checklist & Sandbox Limitations

| Check | Result | Method / Evidence |
|---|---|---|
| React/Vite production build (`npm run build`) | **PASS** | Fresh assets synced (`index-CaQFfFAU.js`, `index-CQAhA_NT.css`, `brand/*`, `src/assets/images/*`) |
| TypeScript & unit test suite | **PASS** | 66/66 tests passed; `compile_applet` & `lint_applet` 0 errors |
| Static PHP lexer check (48 files) | **PASS (Static Only)** | 0 errors across all 48 `.php` files (including `routes_workspace.php` & `routes_admin.php`) |
| MySQL strict-mode & column match check (all SaaS PHP files) | **PASS (Static Only)** | 0 issues in all MySQL-backed PHP files (3 SQLite-only hits verified inside embedded `ScanHistoryManager`) |
| Real `php -l` syntax check | **NOT VERIFIED** | `php` binary is not installed in this sandbox |
| Live MySQL/MariaDB import & cPanel Apache test | **NOT VERIFIED** | `mysql`/`mariadb` and Apache are not installed in this sandbox |
| SQL safety & hazard scan (4 `.sql` files) | **PASS** | 0 `DROP`/`TRUNCATE`/`AUTOINCREMENT`/`PRAGMA`/`DELIMITER` |
| cPanel ZIP integrity (`unzip -t`) | **PASS** | `releases-out/ajk-codedoctor-ai-cpanel-shared-hosting.zip` (74 files, `1,893,566` bytes / 1.81 MB, 0 forbidden files, OK) |
| `.gitignore` secret protection | **PASS** | Excludes `storage/`, `releases-out/`, `config/app.php`, `installed.lock`, `.env*`, `*.sqlite*` |
| Secret scan in `shared-hosting/public_html/` | **PASS** | 0 hardcoded API keys or passwords found |
| GitHub remote push | **NOT PERFORMED** | No GitHub credentials configured in this session |

---

## 7. Answers to the 10 Final Release Questions

1. **Does it run on cPanel shared hosting without Node.js/npm/Express/terminal?** Yes — the ZIP uses Apache `.htaccess`, PHP 8.2+, MySQL/MariaDB, and prebuilt static assets.
2. **Are all ~260 backend routes fully ported to PHP?** No — core public, auth, dashboard, projects, scanning, passive website checks, finance gateways/requests, affiliates, ads, multi-provider AI gateway, settings, branding, package alias sync, and diagnostics routes are implemented in PHP; unported secondary routes honestly return `501 Not Implemented`.
3. **Is there a real non-destructive MySQL schema and seed export?** Yes — 84 `CREATE TABLE IF NOT EXISTS` tables, 164 `INSERT IGNORE` rows, and a MySQL 8.0/MariaDB 10.6+ additive upgrade script (9 column guards).
4. **Were real `php -l` and live MySQL imports executed here?** No — neither `php` nor `mysql` exists in this sandbox; static PHP lexer and MySQL strict-mode/column checks passed with 0 SaaS issues, and live cPanel verification is still required.
5. **Does the bundled 13-analyzer PHP engine require Composer?** No — autoloading is built into `api/index.php` (`pdo_sqlite` is used by its embedded `ScanHistoryManager`).
6. **Is the 50 MB → 500 MB upload limit handled honestly on shared hosting?** Yes — PHP cleans legacy `max_zip_mb` → `max_zip_size_mb` aliases on save and detects `upload_max_filesize`/`post_max_size`, returning `413 INFRA_LIMIT_EXCEEDED` whenever the host cap is lower than the package limit.
7. **Does AI assistance fabricate output when unconfigured?** No — `/api/v1/ai/assist` supports OpenAI/Gemini/Anthropic/Cohere from MySQL `ai_providers` (with `config/app.php` Gemini fallback) and returns `503 BLOCKED` when no key is configured.
8. **Are private database exports and live configs kept out of Git?** Yes — `.gitignore` excludes `storage/`, `releases-out/`, `config/app.php`, `installed.lock`, and `.env*` (keeping `.env.example`).
9. **Are Windows/macOS/Linux Electron installers ready?** No — main/preload compilation (`npm run build:electron`) succeeded, but installers require native build hosts or GitHub Actions.
10. **What is the overall production decision?** **`PARTIALLY READY`** — safe to upload and test on cPanel shared hosting now for core scanning/auth/dashboard/projects/finance/AI/SEO/diagnostics, while completing live cPanel PHP/MySQL testing and deciding which remaining `501` secondary endpoints need PHP ports before full public launch.
