# Troubleshooting Guide — AJK CodeDoctor AI

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

## 1. Windows SmartScreen Shows "Windows protected your PC"
- Unsigned test/portable builds do not carry an OV/EV Authenticode signature yet.
- Verify `SHA256SUMS.txt` against the downloaded `.zip` or `.exe` before launching, or sign the binaries with `scripts/sign-windows.ps1` prior to public distribution. Never disable Microsoft Defender.

## 2. Scan Rejects a ZIP Archive with a Security Error
- **ZIP Slip / Reserved Name:** Archives containing `../`, NUL bytes, Windows DOS device filenames (`CON.php`, `NUL.txt`), trailing spaces/dots, or case-colliding paths (`App.php` and `app.php`) are intentionally blocked to prevent extraction attacks on Windows. Re-pack the project without OS-reserved or colliding paths.
- **Size / Compression Cap:** Archives above 50 MB or entries exceeding a 100:1 compression ratio above 1 MB are rejected safely. Exclude `vendor/`, `node_modules/`, and `.git/` before archiving.

## 3. Native `php -l` Shows `SKIPPED`
- Static lexical PHP syntax checks run directly inside the app without requiring PHP installed. Native Zend Engine linting (`php -l`) only executes when a local `php` executable is available on `PATH`; otherwise it reports `SKIPPED` honestly.

## 4. Corrupted Scan History Recovery Banner Appears
- On startup, `PRAGMA quick_check` runs automatically. If disk corruption or abrupt power loss damaged `codedoctor.sqlite`, the damaged file is renamed cleanly to `codedoctor.sqlite.corrupt.<timestamp>.bak` (never silently erased) and a fresh database is initialized. See `DATA_BACKUP_AND_RESTORE.md` to restore an earlier snapshot.

## 5. Browser Extension Errors in Hosted Preview (`Cannot set property fetch`)
- Some third-party browser extensions inject read-only `fetch` wrappers inside iframes. Disable conflicting browser extensions or run the standalone Electron desktop package on Windows.
