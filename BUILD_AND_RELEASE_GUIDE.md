# Build & Release Guide — AJK CodeDoctor AI Windows Desktop v0.1.0

**Product:** AJK CodeDoctor AI  
**Founder & Original Developer:** Ehtisham Ali Qadri  

This guide documents how to reproduce the Windows x64 Desktop build, NSIS installer, Inno Setup installer, Portable package, and signed release artifacts from source.

---

## 1. Prerequisites on a Windows 10/11 Release Host
- **Node.js 22 LTS** (`node -v` >= 22.x) and npm or Bun
- **Optional (for Inno Setup build):** [Inno Setup 6](https://jrsoftware.org/isinfo.php) (`iscc.exe`)
- **Optional (for Production Code Signing):** Windows 10/11 SDK Signing Tools (`signtool.exe`) plus an OV/EV Authenticode certificate (see `CODE_SIGNING_GUIDE.md`)

*(Note: When building on Linux/macOS instead of Windows, `zip` targets build natively via bundled 7-Zip, while `nsis` requires `wine` installed on Linux to run `makensis.exe`.)*

---

## 2. Clean Build Steps (Windows PowerShell)

```powershell
# 1. Install workspace dependencies
npm install

# 2. Run automated TypeScript checks and unit tests
npm run lint
npm test

# 3. Generate Windows PNG/ICO icon assets (already committed in build/)
npx tsx scripts/generate-icon.ts

# 4. Build Vite frontend + Electron main/preload + Windows x64 NSIS & Portable installers
npm run dist:win
```

Outputs generated in `release/`:
- `release\AJK-CodeDoctor-AI-Setup-x64.exe` (NSIS Windows x64 installer)
- `release\AJK-CodeDoctor-AI-Portable-x64.exe` (Single-file portable executable)
- `release\AJK CodeDoctor AI-0.1.0-win.zip` (Portable ZIP archive)
- `release\win-unpacked\` (Unpacked Windows x64 application directory)

---

## 3. Optional: Building with Inno Setup 6
If you prefer distributing the Inno Setup installer (`AJK-CodeDoctor-AI-InnoSetup-x64.exe`):

```powershell
# Ensure release\win-unpacked exists from `npm run dist:win` (or `npx electron-builder --dir --win --x64`)
& "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" installer\ajk-codedoctor-ai.iss
```

---

## 4. Authenticode Signing & SHA-256 Checksum Generation

```powershell
# Set AJK_CERT_THUMBPRINT or (AJK_CERT_PATH + AJK_CERT_PASSWORD) in your environment first
.\scripts\sign-windows.ps1

# Generate verified SHA-256 checksums for all distributed Windows artifacts
Get-FileHash release\*.exe, release\*.zip -Algorithm SHA256 |
  ForEach-Object { "$($_.Hash.ToLower())  $(Split-Path $_.Path -Leaf)" } |
  Out-File -Encoding ascii SHA256SUMS.txt
```

---

## 5. Pre-Release Windows QA Checklist
Before publishing a public release tag on GitHub:
1. Verify Authenticode signature and RFC 3161 timestamp (`signtool verify /pa /v`).
2. Test clean installation under a standard **non-admin** Windows 10/11 user account.
3. Verify Start Menu shortcut, Desktop shortcut, and **Windows Settings → Apps → Installed apps** entry.
4. Confirm offline operation with internet disconnected, folder scanning, ZIP scanning, report exports (HTML/JSON/CSV), and SQLite persistence across app restarts.
5. Verify upgrade over an older version preserves `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite`.
6. Verify clean uninstall removes program binaries and shortcuts while preserving user scan history.
7. Run Microsoft Defender full scan on the signed release artifacts.
