# Privacy Policy — AJK CodeDoctor AI

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

## Core Privacy Guarantee

AJK CodeDoctor AI is built for strictly local, offline analysis:

1. **Zero Source Code Transmission:** Project source files, ZIP archives, and `.env` configurations remain on your machine. No telemetry, analytics beacons, crash reporters, or cloud AI APIs are contacted during scans.
2. **Outbound Network Restriction (Windows Desktop Edition):** The Electron runtime blocks outbound `http://` and `https://` requests from the renderer via Chromium `webRequest.onBeforeRequest` and `connect-src 'none'`.
3. **Minimal Local Storage:**
   - **What is stored:** Scan metadata (`id`, `project_label`, `scan_mode`, summary counts, timestamps) and diagnostic findings (check ID, file relative path, line number, redacted explanation/fix) inside local SQLite (`codedoctor.sqlite`).
   - **What is NEVER stored:** Full raw project source files, ZIP buffers, unredacted `.env` values, passwords, private keys, or API tokens.
4. **Secret Redaction:** Values matching secret keys, PEM private keys, Bearer headers, embedded URL credentials, and API keys are masked before report generation (`HTML`, `JSON`, `CSV`).
5. **User Control Over History:** You may export database backups, restore backups, delete individual scans, or clear all history at any time. History resides in `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite` on Windows.
