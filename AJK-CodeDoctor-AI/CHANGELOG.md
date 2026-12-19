# Changelog

All notable changes to **AJK CodeDoctor AI** are documented in this file.
Created & Developed by **Ehtisham Ali Qadri**.

## [0.1.0] - 2026-12-18

### Added
- Initial open-source release of AJK CodeDoctor AI.
- Modular 18-class PHP 8.2+ scanning engine (`ProjectScanner`, `FileScanner`, `PhpSyntaxAnalyzer`, `PhpStaticAnalyzer`, `PhpVersionAnalyzer`, `PhpExtensionAnalyzer`, `LaravelAnalyzer`, `ComposerAnalyzer`, `EnvironmentAnalyzer`, `DatabaseConfigurationAnalyzer`, `SecurityAnalyzer`, `PermissionAnalyzer`, `DeploymentAnalyzer`, `CodeQualityAnalyzer`, `ErrorAnalyzer`, `ReportGenerator`, `ScanManager`, `ScanHistoryManager`).
- Local web dashboard bound to `127.0.0.1` with CSRF protection, rate limiting, and dark/light modes.
- Terminal CLI interface (`cli.php`) with `scan`, `history`, `clear-history`, and `version` commands.
- SQLite PDO scan history storage without persisting raw source code or secrets.
- HTML, JSON, and CSV report exporters with automatic secret redaction.
- Official PHP product website (`website/index.php`) with online scanning disabled by design.
- PHPUnit unit, integration, and security tests with isolated fixture projects.
- GitHub Actions CI workflow and issue/PR templates.
