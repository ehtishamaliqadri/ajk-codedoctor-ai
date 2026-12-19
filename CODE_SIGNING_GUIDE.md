# Windows Code Signing Guide — AJK CodeDoctor AI

**Product:** AJK CodeDoctor AI  
**Publisher Identity:** Ehtisham Ali Qadri  
**Current Build Status:** **Unsigned** (No certificate configured in sandbox build environment)

---

## 1. Why Authenticode Signing Matters for Windows Defender & SmartScreen
Microsoft Defender SmartScreen evaluates publisher identity and binary reputation before running executables downloaded from the Internet:
- **Unsigned binaries** trigger Windows SmartScreen warnings (*"Windows protected your PC"*) until signed or widely adopted.
- **Self-signed test certificates** are **untrusted** outside the local machine where they were manually installed and must never be distributed for public Windows releases.
- **OV / EV Authenticode Code Signing Certificates** issued by a Microsoft Trusted Root Program CA (or Azure Trusted Signing) verify publisher identity (`Ehtisham Ali Qadri`) and enable SmartScreen reputation building legitimately.

> **Security Policy:** Never instruct end users to disable Microsoft Defender, add antivirus folder exclusions, or bypass SmartScreen. Always resolve trust legitimately through Authenticode signing and Microsoft's Security Intelligence submission workflow.

---

## 2. Recommended Signing Options
1. **Microsoft Azure Trusted Signing** (cloud HSM-backed signing compatible with Windows SmartScreen).
2. **EV (Extended Validation) Code Signing Certificate** stored on a FIPS-compliant hardware token / cloud HSM (establishes immediate SmartScreen reputation upon issuance in many cases).
3. **OV (Organization / Individual Validation) Code Signing Certificate** (builds SmartScreen reputation across signed downloads and telemetry over time).

---

## 3. Signing Binaries with `scripts/sign-windows.ps1`
This repository includes `scripts/sign-windows.ps1`, which wraps Windows SDK `signtool.exe` with SHA-256 digests and RFC 3161 trusted timestamping (`/tr http://timestamp.digicert.com /td SHA256`).

### Important Credential Handling Rules
- Never store `.pfx`, `.p12`, or certificate passwords inside the git repository, `.env`, or `electron-builder.yml`.
- Pass credentials strictly via environment variables or CI/CD encrypted secrets (e.g., GitHub Actions Secrets).

### Option A: Using a Hardware Token / Certificate Store Thumbprint (EV / HSM)
```powershell
$env:AJK_CERT_THUMBPRINT = "<YOUR_CERT_SHA1_THUMBPRINT>"
$env:AJK_TIMESTAMP_URL = "http://timestamp.digicert.com"
.\scripts\sign-windows.ps1 -Targets @(
  "release\win-unpacked\AJK CodeDoctor AI.exe",
  "release\AJK-CodeDoctor-AI-Setup-x64.exe",
  "release\AJK-CodeDoctor-AI-Portable-x64.exe"
)
```

### Option B: Using a Password-Protected `.pfx` File in CI Secrets
```powershell
$env:AJK_CERT_PATH = "C:\secure-ci\publisher-cert.pfx"
$env:AJK_CERT_PASSWORD = "<CI_SECRET_PASSWORD>"
$env:AJK_TIMESTAMP_URL = "http://timestamp.digicert.com"
.\scripts\sign-windows.ps1
```

### Manual Verification Command
Verify both the signature and RFC 3161 timestamp before publishing:
```powershell
signtool.exe verify /pa /v "release\AJK-CodeDoctor-AI-Setup-x64.exe"
```

---

## 4. Submitting Signed Releases to Microsoft Security Intelligence (If Needed)
If a newly released signed installer ever receives an unexpected heuristic flag on Windows:
1. Confirm all binaries and installers pass `signtool.exe verify /pa /v`.
2. Recompute and publish SHA-256 hashes in `SHA256SUMS.txt`.
3. Submit the signed binary directly as a software developer through the official **Microsoft Security Intelligence** submission portal (`https://www.microsoft.com/en-us/wdsi/filesubmission`) for formal Microsoft analyst review.
