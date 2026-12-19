# Security Boundaries & Known Limitations

Created & Developed by **Ehtisham Ali Qadri**.

## Security Guarantees
- **No Code Execution:** Scanned `.php` files are tokenized and inspected statically—never `include`d or executed.
- **No Untrusted Script Hooks:** `composer.json` scripts and Laravel `artisan` commands are never executed during scanning.
- **Local-Only Binding:** The web dashboard rejects non-localhost connections by default (`127.0.0.1`, `::1`).
- **Secret Redaction:** Values in `.env` files and matched credential literals are redacted before storage or report export.

## Known Limitations (v0.1.0)
1. Pattern-based security rules (`SEC-*`) are **heuristic** indicators and do not prove runtime exploitability or replace manual penetration testing.
2. Local file scanning cannot inspect live remote hosting settings (cPanel PHP selector, Nginx vhosts, TLS certs, or firewall rules).
3. Deep cross-file type inference requires installing PHPStan via Composer.
4. PDF export is planned for v0.2.0; HTML, JSON, and CSV are supported in v0.1.0.
