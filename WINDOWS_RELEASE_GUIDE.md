# Windows Release Guide — AJK CodeDoctor AI

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Release Version:** 0.1.0  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

## Release Verification Checklist

1. **Automated Pre-Release Gates:**
   - `npm run lint` passes with 0 TypeScript errors.
   - `npm test` passes all 17 unit, security, ZIP, SQLite recovery, and report sanitization tests.
   - `npx tsx scripts/generate-sbom.ts` updates `SBOM.cdx.json`.
2. **Windows Artifact Generation (via `.github/workflows/windows-release.yml` on `windows-latest`):**
   - `release/win-unpacked/AJK CodeDoctor AI.exe` (unpacked desktop binary + ASAR integrity).
   - `release/AJK CodeDoctor AI-0.1.0-win.zip` (portable unpacked ZIP).
   - `release/AJK CodeDoctor AI Setup x64.exe` (NSIS per-user installer).
   - `release/AJK CodeDoctor AI Portable x64.exe` (single-file portable EXE).
   - `release/AJK-CodeDoctor-AI-InnoSetup-x64.exe` (Inno Setup 6 installer).
3. **Code Signing (Before Public Distribution):**
   - Sign binaries and `.exe` installers using `scripts/sign-windows.ps1` with an OV/EV Authenticode certificate and RFC 3161 timestamp server. Never ship self-signed certificates.
4. **Malware & Integrity Verification:**
   - Run Windows Defender (`MpCmdRun.exe -Scan -ScanType 3`) on `release/`.
   - Generate and publish `SHA256SUMS.txt` after the final build/signing step.
5. **Fresh Windows Host Smoke QA (Required Before Publishing Publicly):**
   - Fresh install, launch without external dev tools, run scans via Windows folder & ZIP dialogs, export HTML/JSON/CSV, verify SQLite backup & restore, upgrade preserving `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite`, and clean uninstall preserving user scan history.
