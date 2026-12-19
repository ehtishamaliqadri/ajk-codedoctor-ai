# Known Limitations — AJK CodeDoctor AI v0.1.0

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

1. **Static Analysis vs. Dynamic Execution:** AJK CodeDoctor AI never executes scanned PHP/JS files or `composer.json` scripts. Multi-file runtime reflection, complex dynamic dispatch, and deep cross-file taint chains require manual security review. Heuristic rules are explicitly labeled `HEURISTIC`.
2. **Zend Engine (`php -l`) Scope:** In environments without an installed `php` binary (including the Windows Desktop standalone Electron build when PHP CLI is absent from `PATH`), lexical structural syntax checks still run cleanly while native `php -l` is marked `SKIPPED` — never falsely `PASS`.
3. **Remote Server Boundary:** Local folder or ZIP scans cannot inspect live hosting settings (cPanel PHP handler, Nginx `try_files`, PHP-FPM memory/opcache, TLS certificates, or database firewalls); `DEP-SERVER-SCOPE` reports this honestly as `SKIPPED`.
4. **Build Container Platform Limits (Sandbox Verification):**
   - `release/AJK CodeDoctor AI-0.1.0-win.zip` and `release/win-unpacked/AJK CodeDoctor AI.exe` were built and checksummed in Linux.
   - NSIS (`AJK-CodeDoctor-AI-Setup-x64.exe`), single-file Portable (`AJK-CodeDoctor-AI-Portable-x64.exe`), and Inno Setup (`AJK-CodeDoctor-AI-InnoSetup-x64.exe`) installers, Windows 10/11 UI install/uninstall tests, Microsoft Defender scans, Authenticode signing, and standalone PHPUnit runs were **NOT RUN** inside this Linux container and must run on a Windows host or via `.github/workflows/windows-release.yml`.
5. **Size & Scope Guardrails:** Maximum ZIP archive size is 50 MB, maximum extracted project size is 50 MB, maximum single source file size is 2 MB, maximum file count is 3000, and maximum header compression ratio above 1 MB is 100:1.
