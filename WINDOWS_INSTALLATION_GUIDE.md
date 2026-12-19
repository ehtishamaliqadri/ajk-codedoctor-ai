# Windows Installation Guide — AJK CodeDoctor AI v0.1.0

**Product:** AJK CodeDoctor AI  
**Version:** 0.1.0  
**Supported OS:** Windows 10 (version 1809 / build 17763 or later, 64-bit) and Windows 11 (64-bit)  
**Founder & Original Developer:** Ehtisham Ali Qadri  

---

## 1. System Requirements
- **Operating System:** Windows 10 x64 or Windows 11 x64
- **Processor:** 64-bit x86_64 processor
- **Memory:** 4 GB RAM minimum (8 GB recommended for large repositories)
- **Disk Space:** ~320 MB free space for installation plus local scan history
- **External Runtimes:** **None required.** Node.js, npm, PHP, and Composer do not need to be installed to run AJK CodeDoctor AI. *(Optional: if `php.exe` is installed on Windows `PATH`, native `php -l` linting runs automatically in addition to built-in static analyzers.)*

---

## 2. Verifying Download Integrity (Recommended)
Before running any downloaded package, verify its SHA-256 checksum against `SHA256SUMS.txt` in PowerShell:

```powershell
Get-FileHash .\AJK-CodeDoctor-AI-Setup-x64.exe -Algorithm SHA256
# Or for the portable ZIP release:
Get-FileHash ".\AJK CodeDoctor AI-0.1.0-win.zip" -Algorithm SHA256
```

Compare the uppercase hex digest against the corresponding line in `SHA256SUMS.txt`.

---

## 3. Installing via Windows Installer (`AJK-CodeDoctor-AI-Setup-x64.exe`)
*(Produced when running `npm run dist:win` or the Inno Setup script on a Windows release host.)*

1. Double-click `AJK-CodeDoctor-AI-Setup-x64.exe`.
2. **No Administrator Privileges Required:** By default, the installer runs per-user (`%LOCALAPPDATA%\Programs\AJK CodeDoctor AI`) without requiring a UAC elevation prompt.
3. Choose the installation folder if desired, optionally keep or toggle the Desktop shortcut, and select **Install**.
4. Wait for the installation progress bar to finish, then click **Finish** to launch **AJK CodeDoctor AI**.
5. Future launches are available from the **Start Menu** (`AJK CodeDoctor AI`) and (if enabled) your **Desktop** shortcut.

### Note on Unsigned Test Builds and SmartScreen
- Production releases distributed publicly should be signed with a trusted OV/EV Authenticode certificate (see `CODE_SIGNING_GUIDE.md`).
- If you are testing an **unsigned internal/CI build** before production signing, Windows SmartScreen will display an **"Unknown Publisher"** prompt because no valid Authenticode signature is present. Do not disable Windows Defender or modify antivirus exclusions; obtain the signed production release from the official release channel once published.

---

## 4. Using the Portable Windows x64 Package (`AJK CodeDoctor AI-0.1.0-win.zip`)
1. Right-click `AJK CodeDoctor AI-0.1.0-win.zip` and choose **Extract All...**.
2. Extract to a user-writable folder such as `C:\Users\<YourUser>\Apps\AJK-CodeDoctor-AI\`.
3. Open the extracted folder and double-click **`AJK CodeDoctor AI.exe`**.

---

## 5. Where Your Scan History Is Saved
Scan summaries and redacted findings are stored separately from the application binaries at:

```text
%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite
```

Because user data lives in `%APPDATA%` rather than the installation directory:
- Upgrading AJK CodeDoctor AI to a newer version preserves your existing scan history automatically.
- Uninstalling the application preserves your scan history by default so accidental or maintenance uninstalls do not destroy audit records.
