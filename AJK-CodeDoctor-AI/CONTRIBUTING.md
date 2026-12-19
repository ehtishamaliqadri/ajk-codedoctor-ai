# Contributing to AJK CodeDoctor AI

Thank you for contributing to **AJK CodeDoctor AI**, created by **Ehtisham Ali Qadri**.

## Contribution Standards

1. Preserve local-first privacy: never add external telemetry or upload user source code.
2. Never execute scanned PHP files or project Composer scripts.
3. Follow PHP 8.2+ `declare(strict_types=1);` and PSR-12 coding standards.
4. Add PHPUnit tests in `tests/` using isolated fixtures for every new analyzer rule.
5. Run `composer test` and `composer analyse` before opening a Pull Request.
