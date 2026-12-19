# Installation & Offline Setup — AJK CodeDoctor AI

Created & Developed by **Ehtisham Ali Qadri**.

## Requirements
- PHP 8.2 or newer
- Extensions: `json`, `pdo`, `pdo_sqlite`, `tokenizer`, `zip`
- Composer (optional; only required to install PHPUnit and PHPStan dev tools)

## Standard Installation
```bash
# Extract the downloaded AJK-CodeDoctor-AI-v0.1.0.zip archive (or clone from your configured repository)
cd AJK-CodeDoctor-AI
composer install
```

## Offline Installation (No Internet Access)
`bootstrap.php` includes a native PSR-4 fallback autoloader for `AjkCodeDoctor\\`.
If you do not have internet access for `composer install`, you can run both the CLI and local web UI immediately after extracting the archive:
```bash
php cli.php version
php -S 127.0.0.1:8080 router.php
```
Note: PHPStan deep type inference and PHPUnit tests require `vendor/` from `composer install` (or a pre-bundled `vendor/` archive transferred offline).
