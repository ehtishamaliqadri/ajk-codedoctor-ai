# AJK CodeDoctor AI

**Intelligent Code Analysis, Bug Detection & Deployment Readiness.**

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Version:** 0.1.0  
**License:** MIT License  
**Copyright:** Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.

---

## Overview

AJK CodeDoctor AI is an offline-first, deterministic static code analyzer, security pattern auditor, and hosting deployment readiness checker for Core PHP, Laravel, and mixed PHP + JavaScript/TypeScript web applications.

- **Zero External Code Transmission:** Scanned source code, `.env` files, and secrets are never uploaded to remote servers or external AI APIs.
- **Non-Executing Static Engine:** Scanned `.php` scripts and `composer.json` lifecycle scripts are never executed.
- **Dual Runtime Architecture:**
  - **Windows Desktop Application (Electron 45 x64 + React + Vite + WASM SQLite):** Runs offline locally via a locked-down `app://codedoctor/` protocol with strict CSP, IPC sender validation, native Windows Explorer folder/ZIP dialogs, and persistent `%APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite` history.
  - **Local Web / Express + PHP CLI Edition (`AJK-CodeDoctor-AI/`):** Includes a Node/Express local UI server (`port 3000`) and standalone PHP 8.2+ CLI & router (`AJK-CodeDoctor-AI/`).

## Key Features

- **13 Deterministic Analyzer Categories:** PHP Syntax & Delimiters, Static Bug Detection, PHP 8.2+ Compatibility, PHP Extensions, Laravel Structure & `APP_KEY`, Composer Manifest & Lock, Environment (`.env`) Safety, Database Configuration, Security Analysis (SQLi concatenation/interpolation, 1-hop XSS taint, OS command injection, path traversal, deserialization, weak password hashes, CSRF form checks, mixed JS/TS `eval` & DOM sinks), Permissions, Deployment Readiness, Code Quality, and Error Handling.
- **Context-Aware False-Positive Suppression:** Distinguishes prepared PDO statements (`->prepare()`), escaped outputs (`htmlspecialchars()`, `htmlentities()`, `(int)`), and escaped shell arguments (`escapeshellarg()`, `escapeshellcmd()`).
- **Hardened Archive & Path Security:** ZIP Slip traversal blocking, symlink blocking, Windows DOS reserved device name rejection (`CON`..`LPT9`), case-insensitive path collision detection, header compression ratio checks, and per-file (2 MB) / archive (50 MB) size limits.
- **Secret Redaction & Export Safety:** Redacts `.env` passwords, PEM private keys, Bearer tokens, database URL credentials, and API keys across HTML, JSON, and CSV exports, plus CSV spreadsheet formula injection neutralization.
- **Resilient SQLite History & Backup/Restore:** Automatic `PRAGMA quick_check` on launch, automatic `.corrupt.<timestamp>.bak` quarantine on damaged databases without silent loss, and 1-click **Backup DB** / **Restore DB** controls.

## Quick Start

### 1. Local Web Workbench (Development / Browser)

```bash
npm install
npm run dev
# Opens on http://127.0.0.1:3000
```

### 2. Automated Verification

```bash
npm run lint     # TypeScript type validation
npm test         # 17 automated security, accuracy, ZIP, and SQLite tests
```

### 3. Production Deployment (Node.js Hosting)

See [DEPLOYMENT.md](./DEPLOYMENT.md) for full VPS/container setup, Nginx & Apache reverse-proxy examples (`deploy/`), PM2 configuration, cron monitor worker, SSL, and backup/restore utilities (`scripts/backup-db.ts`, `scripts/restore-db.ts`).

### 4. Windows / Linux / macOS Desktop Packaging

See [INSTALLATION.md](./INSTALLATION.md), [WINDOWS_BUILD_GUIDE.md](./WINDOWS_BUILD_GUIDE.md), and [WINDOWS_RELEASE_GUIDE.md](./WINDOWS_RELEASE_GUIDE.md).

## Licensing & Attribution

- Original code: **MIT License** — see [`LICENSE`](./LICENSE) and [`COPYRIGHT.md`](./COPYRIGHT.md).
- Third-party dependencies & BeyondSEO MIT methodology attribution: see [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

---

Copyright © 2026 Ehtisham Ali Qadri. Developer By: Ehtisham Ali Qadri.

