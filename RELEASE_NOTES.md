# AJK CodeDoctor AI v0.1.0 — Windows Desktop Release Notes

**Official Product Name:** AJK CodeDoctor AI  
**Tagline:** Intelligent Code Analysis, Bug Detection & Deployment Readiness.  
**Version:** 0.1.0  
**Founder & Original Developer:** Ehtisham Ali Qadri  
**License:** MIT License  
**Copyright:** © 2026 Ehtisham Ali Qadri. All Rights Reserved.

---

## Release Highlights

AJK CodeDoctor AI v0.1.0 introduces the standalone **Windows Desktop Application (x64)** alongside the open-source PHP 8.2+ CLI & local dashboard package.

### What Is Included in the Desktop Edition
1. **Self-Contained Windows x64 Runtime (Electron 45 / Chromium + Node.js)**:
   - Runs directly on Windows 10 and Windows 11 (x64) without requiring Node.js, npm, PHP, or Composer to be pre-installed.
   - Launches directly into a dedicated native desktop window (`AJK CodeDoctor AI`) without opening a web browser or requiring manual `localhost:3000` setup.
2. **Zero Listening Ports & Offline Privacy**:
   - Uses hardened Electron IPC (`contextBridge`) with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
   - Binds zero local HTTP server ports in desktop mode.
   - Blocks outbound external HTTP/HTTPS requests from the desktop window so scanned source code never leaves the user's machine.
3. **Full Static Analyzer & Deployment Suite**:
   - Native Windows Explorer folder picker and ZIP archive picker (`50 MB` max archive limit, `2 MB` per-file limit, ZIP Slip / symlink / ZIP bomb protections).
   - Quick, Full, PHP, Laravel, Security, Deployment Readiness, and Custom analyzer modes.
   - Code snippet analyzer for rapid inline checks.
   - Deterministic rule reporting without fabricating security scores or claiming checks ran when `php -l` is absent (`SKIPPED` transparently reported if PHP CLI is not installed on Windows).
4. **Upgrade-Safe Local SQLite History (`%APPDATA%`)**:
   - Stores scan summaries and redacted findings in `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite` via pure-WASM `sql.js` with atomic disk writes.
   - Source code files and `.env` / API secrets are never stored in SQLite.
   - User scan history is preserved across application updates and standard uninstalls.
5. **Report & PHP CLI Export**:
   - Native Windows Save dialogs for HTML, JSON, and CSV diagnostic reports.
   - Built-in exporter for the standalone `AJK-CodeDoctor-AI-v0.1.0.zip` PHP 8.2+ CLI & local package.

---

## Packaging & Code-Signing Status (v0.1.0)
- **Built in Linux Container:** Standalone Windows x64 application directory (`release/win-unpacked/AJK CodeDoctor AI.exe`) and portable Windows x64 archive (`release/AJK CodeDoctor AI-0.1.0-win.zip`).
- **Windows Installer Targets (`AJK-CodeDoctor-AI-Setup-x64.exe` / `AJK-CodeDoctor-AI-Portable-x64.exe` / `AJK-CodeDoctor-AI-InnoSetup-x64.exe`):** Configured via `electron-builder.yml` (NSIS + Portable) and `installer/ajk-codedoctor-ai.iss` (Inno Setup 6). Requires a Windows build host or Linux with Wine to compile `.exe` installer wrappers; could not be compiled inside the current Linux sandbox (`wine` / `iscc.exe` unavailable).
- **Authenticode Signing Status:** **Unsigned** in this build environment (no private OV/EV code-signing certificate is configured). Production public distribution requires Authenticode signing via `scripts/sign-windows.ps1` (see `CODE_SIGNING_GUIDE.md`).

---

## Known Limitations
- Executing `php -l` syntax checks natively requires a local `php` binary on the Windows `PATH`; when absent, the tokenizer & static PHP syntax analyzers still run and the `php -l` step is transparently reported as `SKIPPED`.
- Remote scanning of external websites remains intentionally disabled to preserve privacy and prevent SSRF.
- Real Windows 10/11 installer execution, SmartScreen reputation behavior, and Microsoft Defender scans on Windows hosts are **NOT RUN** in this Linux build environment.
