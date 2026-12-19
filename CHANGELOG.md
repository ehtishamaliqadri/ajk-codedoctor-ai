# Changelog — AJK CodeDoctor AI

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

## [0.1.0] — Hardened Release Candidate
### Security & Electron Desktop Hardening
- Enforced IPC sender origin verification (`assertAuthorizedSender` on `app://codedoctor/`) across every `ipcMain.handle` route.
- Denied all Chromium session permission requests (`setPermissionRequestHandler`, `setPermissionCheckHandler`) and blocked `<webview>` attachments.
- Tightened Electron CSP (`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `connect-src 'none'`), validated scan IDs (`/^scan_[a-f0-9]{12,16}$/`) and analyzer categories, and sanitized OS path details in error messages.
- Disabled Express `x-powered-by`, added `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`, and added clean `SIGTERM` DB close handling.
- Fixed static asset path traversal in `AJK-CodeDoctor-AI/router.php` via `realpath()` directory confinement inside `assets/`.

### Archive, Path & Report Safety
- Added Unicode NFC normalization, control character filtering, trailing dot/space checks, and Windows reserved DOS device name rejection (`CON`..`LPT9`) in `securityUtils.ts` and `ArchiveHelper.php`.
- Added case-insensitive path confinement on `win32` (`isPathInsideBase`, `PathHelper.php`) and case-colliding ZIP entry rejection.
- Added CSV formula injection neutralization (`'=` / `'+` / `'-` / `'@`) in `reportGenerator.ts` and `ReportGenerator.php`.
- Expanded `redactSecrets()` and `SecretRedactor.php` to mask PEM private keys, Bearer headers, embedded URL credentials, `github_pat_`, and `xoxp-`.

### Analyzer Accuracy & Database Resilience
- Upgraded `SecurityAnalyzer` (TypeScript + PHP) with SQL string concatenation detection, 1-hop XSS taint propagation, `escapeshellarg()` variable tracking, `SEC-CSRF` POST form checks, and JS/TS `eval`/DOM sink checks while suppressing false positives on prepared PDO statements and escaped outputs.
- Added `PRAGMA quick_check` startup verification, non-destructive `.corrupt.<timestamp>.bak` quarantine with UI recovery banner, schema `user_version = 1`, and validated **Backup DB** / **Restore DB** workflows across Web and Windows Desktop.
- Generated CycloneDX v1.5 `SBOM.cdx.json` and added `.github/workflows/windows-release.yml`.
