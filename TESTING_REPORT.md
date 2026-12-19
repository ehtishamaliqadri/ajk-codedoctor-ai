# Testing Report — AJK CodeDoctor AI v0.1.0

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

---

## 1. Automated Verification Executed in Workspace (Linux Build Container)

| Suite / Command | Result | Scope Verified |
| --- | --- | --- |
| `npm run lint` (`tsc --noEmit`) | **PASS (0 errors)** | Strict TypeScript type-checking across React frontend, Express backend, analyzers, SQLite store, and Electron shell |
| `npm test` (`tsx --test tests/engine.test.ts`) | **PASS (17 / 17 tests)** | Core PHP, broken syntax, Laravel structure, `.env` secrets redaction, SQLi/XSS/traversal/CSRF/weak-hash rules, false-positive suppression (PDO prepared statements, `htmlspecialchars`, `escapeshellarg`), 1-hop taint tracking, mixed JS/TS checks (`eval`, DOM sinks), empty/Unicode/large-file edge cases, ZIP Slip & DOS reserved names (`CON`/`NUL`), case-colliding ZIP rejection, CSV formula injection neutralization, corrupt SQLite quarantine recovery, and `sql.js` + `node:sqlite` backup/restore roundtrip |
| `npm run build` | **PASS** | Vite production bundle (`dist/index.html`, CSS, JS) |
| `npm run build:electron` | **PASS** | `dist-electron/main.cjs`, `dist-electron/preload.cjs`, `dist-electron/sql-wasm.wasm` |
| `npx electron-builder --config electron-builder.yml --win zip --x64` | **PASS** | Windows x64 `release/win-unpacked/AJK CodeDoctor AI.exe` (ASAR integrity updated) and `release/AJK CodeDoctor AI-0.1.0-win.zip` |

## 2. Checks NOT RUN (Hardware / Environment Blockers)

The following checks **were NOT run** in the hosted Linux container (`4.19.0-gvisor`) because the required platform tools and Windows OS runtime do not exist in this container:

| Check | Status | Exact Blocker | How to Execute |
| --- | --- | --- | --- |
| NSIS `.exe` & Portable `.exe` (`electron-builder --win nsis portable`) | **NOT RUN** | `wine` / Windows NSIS host absent (`spawn wine ENOENT`) | Run on Windows 10/11 or via `.github/workflows/windows-release.yml` |
| Inno Setup 6 (`ISCC.exe installer\ajk-codedoctor-ai.iss`) | **NOT RUN** | Windows Inno Setup 6 compiler absent | Run `ISCC.exe installer\ajk-codedoctor-ai.iss` on Windows |
| Windows 10/11 Install, Launch, Native File Dialog & Uninstall QA | **NOT RUN** | No Windows OS / GUI session in container | Verify manually on clean Windows 10/11 x64 VM/machine |
| Microsoft Defender / Authenticode Signing | **NOT RUN** | `MpCmdRun.exe`, `signtool.exe`, and code-signing certificate absent | Automated Defender scan in `.github/workflows/windows-release.yml` + `scripts/sign-windows.ps1` |
| Standalone PHP CLI Lint & PHPUnit (`AJK-CodeDoctor-AI`) | **NOT RUN** | `php`, `composer`, and `vendor/` absent from container | Run `php -l` and `vendor/bin/phpunit` on PHP 8.2+ or CI workflow |
