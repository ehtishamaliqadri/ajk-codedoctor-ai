# Release Security & Dependency Audit — AJK CodeDoctor AI v0.1.0

**Audit Date:** 2026-12-18  
**Product:** AJK CodeDoctor AI v0.1.0 (Windows Desktop Edition + PHP 8.2+ Open-Source Release)  
**Founder & Original Developer:** Ehtisham Ali Qadri  

---

## 1. Security Architecture Summary

| Surface | Control Implemented | Source Reference |
| --- | --- | --- |
| Electron Renderer Isolation | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false` | `electron/main.ts` |
| DevTools Policy | Disabled in packaged desktop builds (`devTools: !app.isPackaged`) | `electron/main.ts` |
| IPC Surface | Strict channel allowlist exposed via `contextBridge.exposeInMainWorld('ajkDesktop', ...)` | `electron/preload.ts` |
| Network & Telemetry Isolation | Zero listening TCP ports in desktop mode; `session.defaultSession.webRequest.onBeforeRequest` cancels all requests not matching `app://codedoctor/`, `data:`, or `blob:` | `electron/main.ts` |
| Navigation & Popups | `setWindowOpenHandler(() => ({ action: 'deny' }))`; `will-navigate` blocks non-`app://codedoctor/` targets | `electron/main.ts` |
| Custom Protocol Traversal Guard | Custom `app://codedoctor/` handler validates resolved file paths via `isPathInsideBase(distDir, candidate)` | `electron/main.ts`, `server/engine/securityUtils.ts` |
| Archive & Path Hardening | Max archive `50 MB`, max file `2 MB`, max file count `3000`, ZIP Slip traversal rejection, symlink blocking, ZIP bomb decompressed size check | `server/engine/securityUtils.ts` |
| Non-Executing Analysis | Scanned PHP files and `composer.json` scripts are inspected statically and never executed (`php -l` runs only syntax check if PHP CLI exists on `PATH`) | `server/engine/analyzers.ts` |
| Credential & Secret Safety | `.env` values, passwords, and API key patterns (`sk_live_`, `AIza`, `ghp_`, `AKIA`, etc.) are masked via `redactSecrets()` before persistence or report export | `server/engine/securityUtils.ts` |
| Data Persistence | SQLite database (`%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite`) stores metadata and redacted findings only—never project source files | `server/db/sqliteStore.ts` |

---

## 2. Dependency Hygiene & Audit Results

### Node.js / Electron Packaging Cleanup (`package.json` & `electron-builder.yml`)
- **Removed Unused Packages:** `@google/genai` and `dotenv` were verified unused across all source files (`grep`) and removed from `package.json`.
- **Moved Build/Type Tools to `devDependencies`:** `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, and `@types/sql.js` moved out of runtime `dependencies`.
- **Eliminated `node_modules` Bloat from Electron ASAR:** Vite bundles frontend assets into `dist/`, and `esbuild` bundles Electron main + `jszip` + `sql.js` JS glue into `dist-electron/main.cjs` (alongside `sql-wasm.wasm`). Excluding `!node_modules/**` in `electron-builder.yml` reduced `resources/app.asar` from `50.9 MB` to **`3,247,374 bytes` (~3.1 MB)**.
- **Test & Secret Exclusion:** `electron-builder.yml` explicitly excludes `tests/**`, `storage/**`, `.env*`, `server/**`, `server.ts`, `scripts/**`, `installer/**`, and `AJK-CodeDoctor-AI/tests/**` from the Windows production package.
- **`npm audit` Status:** **NOT RUN** via standard lockfile because the workspace package manager lockfile is `bun.lock` rather than `package-lock.json` (`npm audit` returns `ENOLOCK`). Audit dependency updates via `bun pm` / `npm install --package-lock-only` in CI before public release.

### PHP Open-Source Subpackage (`AJK-CodeDoctor-AI/composer.json`)
- **Runtime Dependencies:** `require` lists only PHP `^8.2` and standard extensions (`ext-json`, `ext-pdo`, `ext-pdo_sqlite`, `ext-tokenizer`, `ext-zip`) with zero external Composer runtime libraries (`allow-plugins: false`).
- **Dev Dependencies:** `phpunit/phpunit` and `phpstan/phpstan` remain strictly in `require-dev` and are excluded from production Windows packaging.

---

## 3. Windows Defender & Antivirus Compatibility Review
1. **No Obfuscation or Packing Hacks:** `scripts/build-electron.ts` outputs readable unminified CommonJS (`minify: false`) and standard Vite JS bundles inside standard Electron ASAR with executable ASAR integrity enabled.
2. **Non-Admin Per-User Install:** `electron-builder.yml` (`perMachine: false`, `allowElevation: false`) and `installer/ajk-codedoctor-ai.iss` (`PrivilegesRequired=lowest`) install to `%LOCALAPPDATA%\Programs\AJK CodeDoctor AI` without requesting UAC elevation or modifying system-wide `HKLM` keys.
3. **No Background Daemons or Startup Persistence:** Launches only on user request; exits cleanly when the desktop window closes; installs no Windows services or scheduled tasks.
4. **No Defender/SmartScreen Bypasses:** Never disables Defender, adds exclusions, or fakes certificates.
5. **Runtime Antivirus Scan Status:**
   - **ClamAV (`clamscan`):** **NOT RUN** (not installed in build container).
   - **Microsoft Defender Offline / Windows Host Scan:** **NOT RUN** (must be executed on a Windows 10/11 build/test host prior to public release).
   - **Authenticode Code Signature:** **Unsigned** in this build environment (see `CODE_SIGNING_GUIDE.md`).

---

## 4. Automated Test & Build Verification Log

| Check | Result | Scope & Environment |
| --- | --- | --- |
| `npm test` (`tsx --test tests/engine.test.ts`) | **PASS (11 / 11)** | Core PHP, Syntax Error, Laravel, Missing `.env`/`composer.lock`, Security Vulns + Secret Redaction, Empty Project, Cancelled Scan, `node:sqlite` History + HTML/JSON/CSV Export, ZIP Slip Rejection, Secret Redactor, `sql.js` WASM Desktop SQLite Persistence across Reopen |
| `npm run lint` (`tsc --noEmit`) | **PASS** | Strict TypeScript validation across React renderer, Electron main/preload, Express server, and tests |
| `npm run build` & `npm run build:electron` | **PASS** | Built `dist/`, `dist-electron/main.cjs`, `dist-electron/preload.cjs`, `dist-electron/sql-wasm.wasm` |
| `electron-builder --win zip --x64` | **PASS** | Built `release/win-unpacked/AJK CodeDoctor AI.exe` (`250,922,496 bytes`) and `release/AJK CodeDoctor AI-0.1.0-win.zip` (`155,588,882 bytes`) |
| `electron-builder --win nsis --x64` | **NOT COMPLETED (`wine` unavailable)** | Failed on Linux host at `spawn wine ENOENT` (requires Windows host or Linux + Wine/NSIS) |
| Inno Setup (`iscc.exe`) | **NOT RUN** | Requires Windows host with Inno Setup 6 |
| Windows 10 / 11 Clean Install, Launch, Upgrade, Uninstall | **NOT RUN** | Executed in Linux container (`4.19.0-gvisor`); requires Windows 10/11 test VM/host |
