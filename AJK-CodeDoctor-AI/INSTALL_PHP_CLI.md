# AJK CodeDoctor AI — PHP 8.2+ CLI Engine Setup Guide

This package contains the standalone **PHP 8.2+ CLI & Local Web Workbench Engine** (`AJK-CodeDoctor-AI`).
It is separate from the compiled Electron Desktop Installer/Portable packages.

## Requirements

- PHP 8.2 or newer (`php -v`)
- Required PHP extensions: `json`, `pdo`, `pdo_sqlite`, `tokenizer`, `mbstring`, `zip`
- Composer 2.x (recommended for running the PHPUnit suite)

## Quick Start (CLI)

```bash
cd AJK-CodeDoctor-AI
cp .env.example .env
php cli.php --help
php cli.php scan /path/to/your-project
```

## Optional PHPUnit Test Verification

```bash
cd AJK-CodeDoctor-AI
composer install --no-interaction --prefer-dist
vendor/bin/phpunit -c tests/phpunit.xml
```

---
Developer By: Ehtisham Ali Qadri
Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
