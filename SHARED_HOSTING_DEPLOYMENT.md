# AJK CodeDoctor AI — cPanel Shared Hosting Deployment Guide

**Brand:** AJK CodeDoctor AI  
**Developer By:** Ehtisham Ali Qadri  
**Copyright:** © 2026 AJK CodeDoctor AI. All Rights Reserved.

This release runs directly on standard **cPanel shared hosting** (`public_html/` + Apache `.htaccess` + PHP 8.2+ + MySQL/MariaDB via phpMyAdmin). **No Node.js, npm, Express, tsx, Nginx, Docker, VPS, or SSH terminal commands are required on your hosting server.**

---

## Requirements on Your Hosting Account

- **PHP 8.2+** (recommended: PHP 8.2 or 8.3 via cPanel → *MultiPHP Manager*)
- **MySQL 8.0+ or MariaDB 10.6+**
- **Apache** with `mod_rewrite`, `mod_headers`, `mod_deflate`, `mod_expires` (standard on cPanel)
- **PHP Extensions:** `pdo_mysql`, `pdo_sqlite` (for bundled scanner engine local history), `curl`, `zip`, `mbstring`, `openssl`, `json`, `dom`, `fileinfo` (recommended: `gd`, `intl`)
- **Active HTTPS / SSL certificate** (AutoSSL / Let's Encrypt in cPanel)

---

## 6-Step Installation (No Terminal Needed)

### Step 1 — Package & Upload `shared-hosting/public_html/` into `public_html`
1. Package the contents of **`shared-hosting/public_html/`** locally (or upload the files directly via **cPanel → File Manager** / SFTP).
2. Open **`public_html/`** (make sure *Show Hidden Files* is enabled in File Manager settings so root and directory `.htaccess` files are visible).
3. Upload the archive or files into **`public_html/`**.

### Step 2 — Extract & Verify Directory Layout
1. If you uploaded a `.zip` archive, right-click it in `public_html/` and click **Extract**.
2. Confirm files appear directly inside `public_html/` (`index.php`, `index.html`, `.htaccess`, `seo.php`, `api/`, `admin/`, `config/`, `cron/`, `installation/`, `assets/`, `brand/`, `storage/`, `uploads/`, `reports/`).
3. Delete any temporary `.zip` file from `public_html/` afterward.

### Step 3 — Create a MySQL Database and User in cPanel
1. Open **cPanel → MySQL® Databases**.
2. Create a new database (for example `cpaneluser_codedoctor`).
3. Create a new database user with a strong password (for example `cpaneluser_dbuser`).
4. Under **Add User to Database**, assign that user to your new database with **ALL PRIVILEGES**.

### Step 4 — Import SQL Schema (or Let the Browser Installer Do It)
- **Option A — Browser Installer (easiest):** Skip manual import and go straight to Step 6 by opening `https://yourdomain.com/installation/`. It creates all 87 MySQL tables (`CREATE TABLE IF NOT EXISTS`), imports safe catalog seeds (`INSERT IGNORE`), creates your initial admin account, writes `config/app.php` (`0600`), and locks itself with `storage/installed.lock`.
- **Option B — Manual phpMyAdmin Import:** Open **cPanel → phpMyAdmin**, select your new database, and import:
  1. `installation/install_schema_mysql.sql` (87 tables, zero `DROP`/`TRUNCATE`)
  2. `installation/seed_data_mysql.sql` (safe catalog seed rows, `INSERT IGNORE`)
  3. *(Existing upgrades only)* `installation/upgrade_migrations_mysql.sql` (idempotent additive column/table checks compatible with both MySQL 8.0 and MariaDB 10.6+)

### Step 5 — Configure `config/app.php` (if using Option B)
1. Copy `config/app.example.php` to `config/app.php`.
2. Fill in your MySQL host (`localhost`), database name, username, password, site HTTPS URL, a unique random `security.encryption_key`, and a unique random `security.cron_token`.
3. Optionally configure `smtp` settings and `services.gemini_api_key` (leave blank if not using Gemini AI assist — the endpoint returns an honest `503 BLOCKED` when unconfigured).
4. Set file permissions on `config/app.php` to **`0600`** and ensure `storage/`, `uploads/`, and `reports/` are writable (`0750` or `0755`).

### Step 6 — Open Your Domain & Complete Post-Install Cleanup
1. Visit `https://yourdomain.com` in your browser.
2. Visit `https://yourdomain.com/admin/diagnostics.php` and sign in with your administrator email and password to verify PHP version, extensions, MySQL table count (87+), upload ceilings, HTTPS, and writable directories.
3. **Delete or rename `public_html/installation/`** in cPanel File Manager once confirmed working.

---

## Background Tasks (cPanel Cron Job)

Shared hosting cannot keep background Node.js workers running. Add a standard cron job in **cPanel → Cron Jobs** (select **Once Per Five Minutes**):

```text
php /home/YOUR_CPANEL_USER/public_html/cron/cron_runner.php
```

This script:
1. Transitions expired active/trial subscriptions to `expired`.
2. Purges revoked/expired sessions older than 30 days.
3. Removes stale temporary scan directories older than 2 hours.
4. Updates `seo_automation_config.last_checked_at` and logs to `storage/logs/cron.log`.

If your host disables PHP CLI cron, call the token-protected HTTP endpoint instead:
```text
curl -fsS "https://yourdomain.com/cron/cron_runner.php?token=YOUR_CRON_TOKEN" >/dev/null
```

---

## Upload Limits (50 MB vs 500 MB Packages)

In cPanel → **MultiPHP INI Editor**, set the following as high as your hosting plan allows:
- `upload_max_filesize = 512M`
- `post_max_size = 520M`
- `memory_limit = 512M`
- `max_execution_time = 120`
- `max_input_time = 120`

If your hosting provider enforces a lower server-level limit (for example 64 MB or 128 MB), AJK CodeDoctor AI **automatically detects it** and returns a clear infrastructure limit error (`INFRA_LIMIT_EXCEEDED`, HTTP `413`) instead of falsely blaming your package limit.

---

## Protected Directories & Files

Apache `.htaccess` blocks direct browser access to:
- `config/`, `storage/`, `uploads/`, `reports/`, `api/scanner-engine/`
- `.env*`, `.sql`, `.sqlite*`, `.bak`, `.log`, `.map`, `.lock`, `composer.*`, `package*.json`, `tsconfig.json`

Dynamic SEO routes served directly from MySQL via `seo.php`:
- `/sitemap.xml`, `/robots.txt`, `/llm.xml`, `/llms.txt`
