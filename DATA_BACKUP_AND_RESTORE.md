# Data Backup & Restore Guide — AJK CodeDoctor AI

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

---

## Where Scan History Is Stored
- **Windows Desktop (Electron):** `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite`
- **Local Web Workbench (`server.ts`):** `<project-root>/storage/history/codedoctor.sqlite`

Only scan summaries and secret-redacted findings are stored — never full project source code or `.env` secrets.

## Backing Up History
1. Open **Scan History** in the left navigation sidebar.
2. Click **Backup DB**.
   - On Windows Desktop, a native Save dialog lets you save `AJK-CodeDoctor-History-YYYY-MM-DD.sqlite` anywhere on disk.
   - In Browser/Web mode, your browser downloads `AJK-CodeDoctor-History-YYYY-MM-DD.sqlite`.

## Restoring History Safely
1. Open **Scan History** and click **Restore DB**.
2. Choose a previously exported `.sqlite` or `.db` backup file.
3. **Safety Validation Built Into Restore:**
   - Rejects files missing the `SQLite format 3` header or exceeding 100 MB.
   - Runs `PRAGMA quick_check` and confirms `scans` + `scan_findings` tables exist **in memory** before touching your active database.
   - Automatically writes a timestamped safety snapshot (`codedoctor.sqlite.pre-restore.<timestamp>.bak`) before swapping the active file.

## Automatic Corruption Quarantine
- If `codedoctor.sqlite` fails `PRAGMA quick_check` on launch, AJK CodeDoctor AI preserves the damaged file as `codedoctor.sqlite.corrupt.<timestamp>.bak`, creates a clean database so the app starts reliably, and displays a recovery banner on launch.
