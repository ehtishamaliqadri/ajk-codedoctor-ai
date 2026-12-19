# Security Policy — AJK CodeDoctor AI

**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

## Security Architecture

AJK CodeDoctor AI enforces defense-in-depth across its Electron desktop shell, Node/Express API, archive extractor, SQLite persistence layer, and PHP modules:

1. **Electron Desktop Isolation (`electron/main.ts`, `electron/preload.ts`)**
   - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`.
   - Serves bundled frontend assets strictly via `app://codedoctor/` rather than unguarded `file://` origins.
   - Blocks `window.open`, external navigation, and `<webview>` attachments.
   - Denies all browser permission requests (`setPermissionRequestHandler`, `setPermissionCheckHandler`) and blocks unexpected HTTP/HTTPS outbound requests via `webRequest.onBeforeRequest`.
   - Enforces sender verification (`assertAuthorizedSender`) on every `ipcMain.handle` channel and validates scan IDs (`/^scan_[a-f0-9]{12,16}$/`), modes, and categories.
   - Content Security Policy: `default-src 'self' app:; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; connect-src 'none'`.

2. **Non-Executing Static Analysis**
   - Scanned `.php`, `.js`/`.ts`, `.env`, and `composer.json` files are parsed as UTF-8 text; scanned project code and `composer.json` scripts are never executed.

3. **Archive & Path Validation**
   - `isUnsafeRelativePath()` normalizes Unicode NFC, blocks NUL/control characters, `..` traversal, drive-letter/UNC prefixes, trailing spaces/dots, and Windows DOS reserved filenames (`CON`, `PRN`, `AUX`, `NUL`, `COM1–9`, `LPT1–9`).
   - `extractZipInMemorySafely()` blocks symlinks (`0120000`), case-colliding duplicate entries, excessive header compression ratios (`> 100x` above 1 MB), archives over 50 MB, and files over 2 MB; skips nested archives/executables safely.

4. **PHP Static Server Router Hardening (`AJK-CodeDoctor-AI/router.php`)**
   - Static asset reads verify `realpath()` confinement strictly inside `AJK-CodeDoctor-AI/assets/` and send `X-Content-Type-Options: nosniff`.

5. **Secret Redaction & Export Safety**
   - `redactSecrets()` masks `.env` credentials, PEM private keys, HTTP Bearer tokens, embedded database URL credentials, and API tokens before persistence or export.
   - CSV exports neutralize leading formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

## Supported Versions

| Version | Status |
| --- | --- |
| `0.1.0` | Active release |

## Reporting a Vulnerability

Please report suspected vulnerabilities privately to the Founder & Original Developer (**Ehtisham Ali Qadri**) via repository security advisories before public disclosure, including reproduction steps and affected file paths. Do not include live credentials or customer source code in public issue trackers.
