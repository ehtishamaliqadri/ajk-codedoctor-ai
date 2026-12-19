# Installation Guide — AJK CodeDoctor AI (Windows & Local)

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

## Available Windows Packages

| Artifact | Purpose | Environment Produced |
| --- | --- | --- |
| `release/AJK CodeDoctor AI-0.1.0-win.zip` | Portable unpacked Windows x64 Electron desktop bundle (`AJK CodeDoctor AI.exe` inside) | Built & checksummed in workspace |
| `release/AJK CodeDoctor AI Setup x64.exe` | Per-user NSIS Windows x64 Installer (Desktop + Start Menu shortcuts) | Built on Windows host or GitHub Actions (`windows-latest`) |
| `release/AJK CodeDoctor AI Portable x64.exe` | Single-file Portable Windows x64 executable | Built on Windows host or GitHub Actions (`windows-latest`) |
| `release/AJK-CodeDoctor-AI-InnoSetup-x64.exe` | Inno Setup 6 Windows x64 Installer (`installer/ajk-codedoctor-ai.iss`) | Built on Windows host via `ISCC.exe` |

> **Honest Build Disclosure:** In the Linux build container (`4.19.0-gvisor`), `electron-builder --win zip --x64` produced `release/win-unpacked/AJK CodeDoctor AI.exe` and `release/AJK CodeDoctor AI-0.1.0-win.zip`. Native Windows `.exe` installer wrappers (`NSIS`, `Portable`, `Inno Setup`) require a Windows host (`wine` / `makensis` / `ISCC.exe` are absent on the Linux build container) and are configured automatically in `.github/workflows/windows-release.yml`.

## Installing on Windows 10 / 11 (x64)

### Option A: Portable ZIP Bundle (`AJK CodeDoctor AI-0.1.0-win.zip`)
1. Verify the SHA-256 hash against `SHA256SUMS.txt`:
   ```powershell
   Get-FileHash "AJK CodeDoctor AI-0.1.0-win.zip" -Algorithm SHA256
   ```
2. Extract the archive to a permanent folder such as `C:\Users\<You>\Apps\AJK-CodeDoctor-AI\`.
3. Double-click `AJK CodeDoctor AI.exe`.
4. No external Node.js, Composer, or PHP runtime is required for static analysis inside the desktop app.

### Option B: NSIS or Inno Setup Installer (When Built on Windows)
1. Download `AJK CodeDoctor AI Setup x64.exe` (or `AJK-CodeDoctor-AI-InnoSetup-x64.exe`).
2. Double-click to install per-user under `%LOCALAPPDATA%\Programs\AJK CodeDoctor AI\` (no administrator elevation required).
3. Launch **AJK CodeDoctor AI** from the Start Menu or Desktop shortcut.

> **Windows SmartScreen Notice (Unsigned Builds):** Unless signed with an OV/EV Authenticode certificate (`scripts/sign-windows.ps1`), Windows SmartScreen may display *"Windows protected your PC"*. Distribute with SHA-256 checksums or sign before public release (see `CODE_SIGNING_GUIDE.md`).

## Upgrading & Uninstalling Without Data Loss
- Scan history lives separately in `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite`.
- Both `electron-builder.yml` (`deleteAppDataOnUninstall: false`) and `installer/ajk-codedoctor-ai.iss` preserve `%APPDATA%\AJK CodeDoctor AI\` during upgrades and uninstalls.
