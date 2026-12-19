# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Security Architecture Commitments

1. AJK CodeDoctor AI binds to `127.0.0.1` by default.
2. Scanned PHP files and project Composer scripts are never executed.
3. ZIP extraction enforces ZIP Slip, symlink, file count, and compression ratio protections.
4. Secret values from `.env` or source files are never persisted in SQLite or exported in reports.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.
Report vulnerabilities privately to the maintainer (**Ehtisham Ali Qadri**) via GitHub Private Security Advisories (`Security -> Advisories -> Report a vulnerability`) or your configured private maintainer contact channel. Include:

- Affected component or file path
- Steps to reproduce or proof of concept
- Potential impact and suggested remediation
