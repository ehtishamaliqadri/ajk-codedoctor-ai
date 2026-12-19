# Security Audit Report — AJK CodeDoctor AI v0.1.0

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

---

## Findings Identified & Remediated During Security Hardening Audit

| ID | Component | Issue Found | Remediation Applied | Verification |
| --- | --- | --- | --- | --- |
| AUD-01 | `AJK-CodeDoctor-AI/router.php` | Prefix check `str_starts_with($uri, '/assets/')` without `realpath()` canonicalization allowed path traversal reads outside `assets/` (e.g. `/assets/../../...`). | Enforced `realpath()` containment inside `AJK-CodeDoctor-AI/assets/` + `X-Content-Type-Options: nosniff`. | Code review & containment logic |
| AUD-02 | `electron/main.ts` | Missing explicit IPC sender origin check, missing session permission denial handler, missing `<webview>` attach guard, and permissive `webRequest` scheme check. | Added `assertAuthorizedSender()` (`app://codedoctor/`) on every IPC channel, denied all Chromium permission checks/requests, blocked `will-attach-webview`, tightened CSP (`object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`), and validated scan IDs & categories. | Compiled cleanly in `main.cjs` + static inspection |
| AUD-03 | `server/engine/securityUtils.ts`, `ArchiveHelper.php`, `PathHelper.php` | Missing Windows reserved DOS device names (`CON`..`LPT9`), ASCII control-char blocking, trailing dot/space checks, case-colliding ZIP entry rejection, and case-insensitive Windows path comparisons. | Added NFC normalization, control-char & DOS name checks, header compression-ratio cap (`100x`), duplicate case-insensitive path blocking, and `win32` case-insensitive `isPathInsideBase()`. | Covered by Test 9 & Test 15 (`npm test`) |
| AUD-04 | `server/engine/reportGenerator.ts`, `ReportGenerator.php` | Exported CSV cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` could trigger spreadsheet formula execution in Excel/LibreOffice. | Prefixed leading formula triggers with `'` prior to CSV quoting. | Covered by Test 16 (`npm test`) |
| AUD-05 | `server/engine/securityUtils.ts`, `SecretRedactor.php` | Extended credential formats (PEM private keys, Bearer headers, embedded URL credentials, `github_pat_`, `xoxp-`) needed redaction coverage. | Expanded regex redaction patterns consistently across TS & PHP engines. | Covered by Test 10 & Test 16 (`npm test`) |
| AUD-06 | `server/engine/analyzers.ts`, `SecurityAnalyzer.php` | Concatenated SQL strings (`->query("..." . $_POST[...])`), 1-hop tainted XSS variables, and multi-line `escapeshellarg()` sanitization caused false negatives / false positives. | Added SQL concatenation rule, 1-hop taint propagation (`$q = $_GET[...]`), `escapeshellarg` variable tracking, `SEC-CSRF` POST form check, and JS/TS `eval`/DOM sink checks. | Covered by Test 12 & Test 13 (`npm test`) |
| AUD-07 | `server/db/sqliteStore.ts` | Startup lacked `PRAGMA quick_check` corruption quarantine and atomic user-triggered backup/restore validation. | Added schema `user_version = 1`, `busy_timeout = 5000`, automatic `.corrupt.<ts>.bak` quarantine with UI recovery notice, and magic-header + schema-validated `backupTo`/`restoreFromBytes`. | Covered by Test 17 (`npm test`) |

## Remaining Open Risk Items (Environmental / Operational)
- **Windows Unsigned Binary Reputation:** Built Windows `.zip`/`.exe` artifacts in sandbox lack an Authenticode signature until signed via `scripts/sign-windows.ps1`.
- **Standalone PHP Runtime Untested in Linux Sandbox:** `AJK-CodeDoctor-AI/*.php` changes (`router.php`, `ArchiveHelper.php`, `PathHelper.php`, `SecretRedactor.php`, `SecurityAnalyzer.php`, `ReportGenerator.php`) were audited structurally but require PHP 8.2+ execution via `.github/workflows/windows-release.yml` or local workstation (`php -l`, `phpunit`).
