# Windows Build Guide — AJK CodeDoctor AI

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

## Prerequisites (Windows 10 / 11 x64 Build Host)
- **Node.js 22 LTS** + **npm 10+**
- **Inno Setup 6** (`ISCC.exe`, required only for building `AJK-CodeDoctor-AI-InnoSetup-x64.exe`)
- **Windows 10/11 SDK (`signtool.exe`)** (required only when applying an Authenticode certificate)
- **PHP 8.2+ & Composer** (optional, required only if executing standalone `AJK-CodeDoctor-AI` PHPUnit checks)

## Clean Build Commands (Windows PowerShell)

```powershell
# 1. Clean build dependencies & install exact lockfile versions
npm ci

# 2. Verify TypeScript types and automated test suite
npm run lint
npm test

# 3. Build Vite UI bundle (dist/) and Electron CJS bundles + sql-wasm.wasm (dist-electron/)
npm run build
npm run build:electron

# 4. Build Windows x64 Portable ZIP, NSIS Installer & Single-File Portable Executable
npx electron-builder --config electron-builder.yml --win zip nsis portable --x64

# 5. Build Inno Setup 6 Installer (uses release\win-unpacked\)
& "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" installer\ajk-codedoctor-ai.iss
```

## Automated CI Build
See `.github/workflows/windows-release.yml` for the automated `windows-latest` build, PHPUnit, NSIS + Inno Setup packaging, optional Authenticode signing, Microsoft Defender scan, and SHA-256 checksum pipeline.
