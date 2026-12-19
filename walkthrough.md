# Security Summary

AJK CodeDoctor AI enforces strict environment isolation and defense-in-depth hardening across the React frontend, Express backend (`/server/*`), Electron desktop integration, and cPanel shared-hosting PHP 8.2+ / MySQL 8.0+ runtime (`shared-hosting/public_html/*`).

### Key Hardening Applied
- **Complete Admin & User Panel Separation:**
  - Dedicated Admin Console (`IndependentAdminShell`) mounted strictly at the configured admin path (`/admin-control-center`) with zero public website UI, user workbench routes, navigation links, or advertising placements.
  - Dedicated Admin authentication (`/api/v1/admin/auth/*` across Express and PHP) completely separated from User Panel authentication (`/api/v1/auth/*`), rejecting administrator logins through the public User Portal (`403`) and removing all admin navigation and bootstrap components from public and workbench views.
- **Scoped `HttpOnly` Sessions & Double-Submit CSRF Protection:**
  - Replaced `localStorage` bearer persistence in web browsers with separate `HttpOnly` session cookies (`ajk_user_session` vs. `ajk_admin_session`) and database-backed `user_sessions.panel_scope` enforcement (`403` on cross-panel use).
  - Enforced double-submit CSRF tokens (`ajk_csrf_token` cookie paired with `X-CSRF-Token` header) plus strict `Origin`/`Referer` host verification on all cookie-authenticated mutations. In-memory Bearer tokens remain limited to Electron desktop / CLI API keys (`'user'` scoped only).
- **Strong Admin Passwords, TOTP 2FA, Re-authentication & Audit Immutability:**
  - Enforced 12–128 character complexity requirements (uppercase, lowercase, digit, symbol) for administrator accounts across Express, PHP API, and the shared-hosting installer.
  - Implemented RFC 6238 Base32 TOTP 2FA (AES-256-GCM encrypted secret storage, setup URI, enable/disable flows, and login challenge), 8-hour admin session caps, new-IP login security events, recent re-authentication gates (`<= 60m`) on destructive archive restore/clear operations, and SQLite triggers preventing `UPDATE`/`DELETE` tampering on `admin_audit_logs`.
- **Token-Leak Removal, IDOR Enforcement, Headers & Input Guards:**
  - Removed plaintext email verification and password-reset token previews from all server responses and UI views.
  - Enforced strict `user_id` ownership without admin bypasses on scan history, exports, projects, websites, and scanner jobs.
  - Added `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` (`no-referrer` on Admin Console), `X-Robots-Tag: noindex, nofollow` on private/admin paths, HSTS over HTTPS, SSRF private-IP blocking, ZIP Slip path traversal rejection, package quota synchronization (`max_zip_size_mb`), and webhook HMAC verification.

---

## PoC Verification

1. **Automated Test Suite (`npm test`):** **70/70 passing tests** across `tests/engine.test.ts`, `tests/saas.test.ts`, `tests/seo.test.ts`, `tests/expansion.test.ts`, `tests/repair.test.ts`, `tests/seoIntel.test.ts`, `tests/production.test.ts`, `tests/expandedModules.test.ts`, and `tests/security.test.ts`:
   - Verified `HttpOnly` cookie issuance (`ajk_admin_session`, `ajk_user_session`), absence of raw `token` or token previews in web JSON responses, `403` admin login block on User Portal, and `401`/`403` cross-panel isolation.
   - Verified CSRF enforcement (`403` on missing `X-CSRF-Token` or mismatched `Origin`, `201` on matching cookie + header).
   - Verified IDOR ownership protection across user projects and scan records.
   - Verified Admin TOTP 2FA setup/enable/login challenge (`403 mfa_required` -> `401` invalid code -> `200` valid TOTP), session re-authentication, and immutable `admin_audit_logs` triggers.
   - Verified SSRF IP blocking (`127.0.0.1`, `169.254.169.254`), ZIP Slip rejection (`../../evil.php`), package upload quota enforcement, fail-closed `503`/forged HMAC `401` payment webhook checks, SQL injection/XSS/secret redaction analyzers, and formula-safe CSV exports.
2. **Compilation, Typecheck & Packaging:**
   - `npm run build` (`vite build`), `compile_applet`, and `lint_applet` (`tsc --noEmit`) passed cleanly with zero errors.
   - Rebuilt `releases-out/ajk-codedoctor-ai-cpanel-shared-hosting.zip` (1,896,380 bytes) with synced frontend assets and hardened PHP 8.2+ backend; `unzip -t` confirmed archive integrity.
3. **Live Runtime HTTP Verification (`http://127.0.0.1:3000`):**
   - `GET /` returned `200 OK` with `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: strict-origin-when-cross-origin`.
   - `GET /admin-control-center` returned `200 OK` with `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy: no-referrer`.
   - `GET /api/v1/admin/overview`, `GET /api/seo/admin/state`, and `GET /api/history` returned `401` unauthenticated.
   - `POST /api/v1/auth/request-password-reset` returned `{ ok: true, email_sent: false, ... }` with zero token leakage.
4. **Environment Scope Note:**
   - PHP 8.2+ / MySQL 8.0+ runtime execution, `.htaccess` Apache header evaluation, and Windows `.exe` installer signing require a live cPanel PHP/MySQL host and Windows build runner respectively.
