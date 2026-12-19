# AJK CodeDoctor AI

**Intelligent Code Analysis, Bug Detection & Deployment Readiness.**

- **Official Product Name:** AJK CodeDoctor AI
- **Version:** v0.1.0
- **Founder & Original Developer:** Ehtisham Ali Qadri
- **License:** MIT License (Copyright © 2026 Ehtisham Ali Qadri)

## Overview

AJK CodeDoctor AI is a local-first, open-source static code analyzer, security inspector, and deployment readiness checker for **Core PHP** and **Laravel** projects. It runs completely on your workstation via PHP 8.2+ CLI or a local-only web UI (`127.0.0.1`) using SQLite PDO storage—requiring **zero paid APIs** and never transmitting source code to external servers.

## Key Capabilities

- **18 Modular PHP Classes:** `ProjectScanner`, `FileScanner`, `PhpSyntaxAnalyzer`, `PhpStaticAnalyzer`, `PhpVersionAnalyzer`, `PhpExtensionAnalyzer`, `LaravelAnalyzer`, `ComposerAnalyzer`, `EnvironmentAnalyzer`, `DatabaseConfigurationAnalyzer`, `SecurityAnalyzer`, `PermissionAnalyzer`, `DeploymentAnalyzer`, `CodeQualityAnalyzer`, `ErrorAnalyzer`, `ReportGenerator`, `ScanManager`, and `ScanHistoryManager`.
- **Safe Non-Executing Analysis:** Never executes scanned PHP files or project Composer scripts.
- **ZIP Slip & Traversal Hardening:** Validates archive entries, symlinks, compression ratios, and file size caps before extraction.
- **Secret Redaction:** Redacts passwords, tokens, and `APP_KEY` values from findings and exported HTML, JSON, and CSV reports.
- **Dual Interfaces:** Local browser dashboard (`php -S 127.0.0.1:8080 router.php`) and terminal CLI (`php cli.php scan ...`).

## Requirements

- PHP 8.2 or newer (`ext-json`, `ext-pdo`, `ext-pdo_sqlite`, `ext-tokenizer`, `ext-zip`)
- Composer (optional for PHPUnit and PHPStan; built-in PSR-4 fallback works offline)

## Quick Start

```bash
# Extract the downloaded AJK-CodeDoctor-AI-v0.1.0.zip archive (or clone from your configured repository)
cd AJK-CodeDoctor-AI
composer install
php -S 127.0.0.1:8080 router.php
```

Or run directly from the CLI:

```bash
php cli.php scan /path/to/your/php-project --mode=full --format=json --out=report.json
```

## Security & Privacy

See `SECURITY.md` and `docs/SECURITY_LIMITATIONS.md`. Online remote scanning is intentionally disabled in v0.1.0.

---
Copyright © 2026 Ehtisham Ali Qadri. Created & Developed by Ehtisham Ali Qadri.
