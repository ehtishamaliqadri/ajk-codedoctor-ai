# AJK CodeDoctor AI — Target-Host cPanel Deployment & Verification Checklist

**Product:** AJK CodeDoctor AI  
**Developer By:** Ehtisham Ali Qadri  
**Copyright:** © 2026 AJK CodeDoctor AI. All Rights Reserved.  
**Status:** CODE & LOCAL-STACK VERIFIED — PHP 8.2.37 (`php -l` 51/51), MariaDB 10.11.19 (87 tables fresh + 2x idempotent upgrade), Apache 2.4.72 (`.htaccess` HTTP 403 + 248/248 live PHP routes), `95/95` automated tests, `vite build`, and Electron CJS bundles all pass; external third-party API keys and target cPanel domain SSL/INI checks remain environment-dependent.

---

## 1. Environment Evidence Matrix (Executed Live & Static vs. External Credentials Required)

| Verification Area | Status | Evidence / Exact Scope |
| --- | --- | --- |
| Node/Express & PHP parity automated suite (`npm test`) | **PASS** | `95/95` passing (`fail: 0`, `skipped: 0`); `tsc --noEmit` 0 errors, `vite build` succeeded, `build:electron` built `dist-electron/{main.cjs,preload.cjs,sql-wasm.wasm}` with 0 warnings |
| PHP 8.2+ syntax (`php -l`) across all 51 `.php` files | **PASS (Live)** | Executed live via `PHP 8.2.37` CLI inside both direct verification and `npm test`: `51/51` `No syntax errors detected` |
| Static & live Express-to-PHP route parity | **PASS (Static + Live)** | `248/248` (`100%`) strict method + normalized path in `docs/php-api-parity.json`; `0` HTTP `501` stubs; live `248/248` sweep against Apache `2.4.72` + PHP-FPM `8.2.37` + MariaDB `10.11.19` produced `0` unexpected 5xx, `0` unmatched API 404s, and empty `php_error.log` |
| Auth, Admin/User RBAC, IDOR & package limit enforcement | **PASS (Live PHP + Node)** | Verified on both Express and live Apache/PHP-FPM/MariaDB: unauth `401`, user-on-admin `403`, cross-user project/website IDOR `403`/`404`, Free plan 2nd-website block `429`, atomic admin package update syncing immediately to `GET /api/v1/plans` |
| PHP 13-analyzer scan engine (`POST /api/scan/files`), persistence & crawl | **PASS (Live PHP + MariaDB)** | Executed real vulnerable PHP snippet (`17` checks, `17` findings returned & persisted in MySQL `GET /api/history`); `POST /api/v1/websites/:id/crawl` on `example.com` returned HTTP `200`; tampered Binance Pay webhook rejected `401` |
| MySQL/MariaDB fresh & double-run upgrade SQL migration | **PASS (Live MariaDB 10.11.19)** | Fresh import (`87` tables) and simulated pre-upgrade DB (dropped 3 SEO tables & 5 affiliate columns, seeded existing user row) executed `upgrade_migrations_mysql.sql` **twice** with `0` SQL errors: `87/87` tables restored, `1` existing user + `4` plans preserved, `3` authority seeds (`moz`/`ahrefs`/`majestic`), zero `DROP`/`TRUNCATE`/`DELIMITER` |
| Private directory `.htaccess` HTTP `403` enforcement | **PASS (Live Apache 2.4.72)** | Root `.htaccess` (`mod_filter`-guarded DEFLATE + rewrite blocks) & standalone `.htaccess` in `config/`, `uploads/`, `reports/`, `storage/` returned HTTP **`403`** on `/config/`, `/config/app.php`, `/config/app.example.php`, `/uploads/`, `/reports/`, `/storage/`, `/api/scanner-engine/`, `/installation/install_schema_mysql.sql`, `/.env` |
| Public SEO / AEO / GEO sitemaps & route `robots` tags | **PASS (Live Apache/PHP + Express)** | `/robots.txt` `200`, `27/27` public URLs in `/sitemap.xml`, `/llm.xml`, `/llms.txt`; `noindex, nofollow` on `/workbench*` & `/admin-control-center*`; `noindex, follow` on `/login` & `/register` |
| Hosting compatibility diagnostics & Cron runner | **PASS (Live)** | `/admin/diagnostics.php` gates behind admin auth and renders PHP `8.2.37` + `87` tables diagnostics after login; `cron/cron_runner.php` succeeds on CLI and token HTTP (`200`), returns `403` without token |
| Authority / PageSpeed / External JS renderer adapters | **PASS (Mocked) / CREDENTIALS NEEDED (Live APIs)** | Both Node (`npm test`) and PHP (`routes_public_ext.php`) tested against disabled, unconfigured, SSRF loopback block, mocked HTTP `200` JSON payloads (Moz DA, Ahrefs DR, Lighthouse/CrUX), and HTTP `401`/`429`/`502` error states; live API calls require user credentials entered in Admin Panel |
| Live DNS / TLS / HTTP crawl / SEO audit (`example.com`, `iana.org`) | **PASS** | Real A/AAAA/NS/MX/TXT records, `TLSv1.3`, HTTP `200`, multi-page crawl, deterministic findings & recommendations; RDAP returns honest `unavailable` where registry omits lookup |
| Live target domain cPanel SSL / MultiPHP INI / Playwright / Desktop signing | **TARGET HOST NEEDED** | Requires user's live cPanel domain (AutoSSL + php.ini 500 MB upload caps), local Chromium/Playwright if self-hosted JS rendering is desired, and native Windows/macOS/Linux OS build runners when generating signed desktop installers |

---

## 2. Pre-Deployment Checklist (cPanel Shared Hosting)

1. **Runtime Requirements**
   - PHP **8.2+** with extensions: `pdo_mysql`, `mysqli`, `curl`, `mbstring`, `openssl`, `json`, `zip`, `fileinfo`, `intl` (recommended), `gd` (optional).
   - MySQL **8.0+** or MariaDB **10.6+** (`utf8mb4` / `utf8mb4_unicode_ci`).
   - Apache **2.4+** with `mod_rewrite`, `mod_headers`, `mod_deflate`, `mod_expires`, `mod_authz_core`, and `AllowOverride All`.
   - Valid HTTPS TLS certificate (AutoSSL / Let's Encrypt) active on the domain.
2. **Upload Target**
   - Upload contents of `shared-hosting/public_html/` directly into the domain's document root (`public_html/`).
   - Do **not** upload `node_modules/`, `.env*`, SQLite files, or test fixtures.
3. **Configuration (`config/app.php`)**
   - Copy `config/app.example.php` to `config/app.php` (or run `/installation/` once).
   - Populate `app.url` (HTTPS origin), `db.*` credentials, unique 64-char hex `security.encryption_key`, and `security.cron_token`.
   - Keep `app.debug => false` in production.
   - Set file permissions: `0640` on `config/app.php`, `0750` on `storage/`, `uploads/`, `reports/`.
4. **Private Directory Protection (Defense-in-Depth)**
   - Standalone `.htaccess` files (`Require all denied`, `Deny from all`, `Options -Indexes -ExecCGI`) are present inside **`config/`**, **`uploads/`**, **`reports/`**, and **`storage/`**, in addition to the root `public_html/.htaccess` rewrite block.
   - PHP server-side filesystem access (`AJK_STORAGE_DIR`, logs, locks, release binaries, uploads, reports) continues working normally.
   - Still confirm HTTP `403` on every private directory after uploading to Apache.
5. **Fresh Install & Upgrade Migration Compatibility (MySQL 8.0+ / MariaDB 10.6+)**
   - Fresh installs run **`installation/install_schema_mysql.sql`** followed by **`installation/seed_data_mysql.sql`**.
   - Upgrades run **`installation/install_schema_mysql.sql`** (all `CREATE TABLE IF NOT EXISTS` + `INSERT IGNORE`) and **`installation/upgrade_migrations_mysql.sql`** (standard `information_schema.TABLES` / `COLUMNS` checks with `PREPARE` / `EXECUTE` / `DEALLOCATE PREPARE` — zero MariaDB-only `ADD COLUMN IF NOT EXISTS`, zero `DELIMITER`, zero `DROP`/`TRUNCATE`, safe to re-run repeatedly).
   - Both fresh and upgrade paths include identical definitions for `seo_authority_providers` (with `moz`, `ahrefs`, `majestic` seeds), `domain_intel_cache`, `domain_infra_snapshots`, `seo_automation_config`, and `seo_sitemap_history`, plus aligned `affiliate_settings` / `affiliate_payouts` columns.

---

## 3. Target-Host Verification Commands (Execute via cPanel SSH / Terminal)

Set shell variables first (do **not** commit real secrets):

```bash
export SITE_URL="https://YOUR_DOMAIN"
export APP_ROOT="/home/CPANEL_USER/public_html"
export DB_USER="CPANEL_DB_USER"
export DB_NAME="CPANEL_DB_NAME"
```

### A. PHP 8.2+ Version, Extensions & Syntax Check (All 51 `.php` Files)

```bash
php -v
php -m | grep -iE 'pdo_mysql|curl|mbstring|openssl|json|zip|fileinfo'
find "$APP_ROOT" -name '*.php' | sort | tee /tmp/ajk_php_files.txt | wc -l
FAILED=0
while IFS= read -r f; do
  php -l "$f" || FAILED=$((FAILED+1))
done < /tmp/ajk_php_files.txt
echo "PHP syntax failures: $FAILED"
```

**Pass criteria:** PHP `8.2+`, all required extensions present, `PHP syntax failures: 0`.

### B. Additive MySQL/MariaDB Schema Import & Integrity Check

```bash
# Always back up existing database and files first!
mysqldump --single-transaction --routines --triggers -u "$DB_USER" -p "$DB_NAME" > ~/backup_before_ajk_$(date +%F_%H%M).sql
tar -czf ~/backup_public_html_$(date +%F_%H%M).tar.gz -C "$(dirname "$APP_ROOT")" "$(basename "$APP_ROOT")"

# Additive import & upgrade migration (never drops or truncates tables; safe to re-run)
mysql -u "$DB_USER" -p "$DB_NAME" < "$APP_ROOT/installation/install_schema_mysql.sql"
mysql -u "$DB_USER" -p "$DB_NAME" < "$APP_ROOT/installation/upgrade_migrations_mysql.sql"
# Re-run upgrade script once to verify idempotency on MySQL 8.0+ / MariaDB 10.6+
mysql -u "$DB_USER" -p "$DB_NAME" < "$APP_ROOT/installation/upgrade_migrations_mysql.sql"

# Verify the 3 new SEO tables, affiliate upgrade columns, seeds, and preserved row counts
mysql -u "$DB_USER" -p "$DB_NAME" -e "
  SHOW TABLES LIKE 'seo_authority_providers';
  SHOW TABLES LIKE 'domain_intel_cache';
  SHOW TABLES LIKE 'domain_infra_snapshots';
  SHOW COLUMNS FROM affiliate_settings WHERE Field IN ('max_payout_cents', 'withdrawal_fee_cents');
  SHOW COLUMNS FROM affiliate_payouts WHERE Field IN ('fee_cents', 'net_amount_cents', 'idempotency_key');
  SELECT provider_key, enabled, base_url FROM seo_authority_providers ORDER BY provider_key;
  SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = DATABASE();
  SELECT COUNT(*) AS users_count FROM users;
  SELECT COUNT(*) AS plans_count FROM plans;
"
```

**Pass criteria:** Zero SQL errors on both runs, all 3 SEO tables and 5 `affiliate_*` columns exist, `moz`/`ahrefs`/`majestic` seeded with `enabled = 0`, existing `users`/`plans` row counts unchanged.

### C. Private Directory & Sensitive File Blocking (HTTP `403` / `404`)

```bash
for path in \
  "/config/" \
  "/config/app.php" \
  "/config/app.example.php" \
  "/uploads/" \
  "/reports/" \
  "/storage/" \
  "/api/scanner-engine/" \
  "/installation/install_schema_mysql.sql" \
  "/.env"
do
  code=$(curl -sS -o /dev/null -w "%{http_code}" "${SITE_URL}${path}")
  echo "$code  ${path}"
done
```

**Pass criteria:** Every path above returns **`403`** (or **`404`** for non-existent `.env`). Never `200`.

### D. Health, Auth Isolation, User/Admin Separation & Package Enforcement

```bash
# Public health & branding (expect 200)
curl -sS -i "$SITE_URL/api/health" | head -n 15
curl -sS -o /dev/null -w "branding: %{http_code}\n" "$SITE_URL/api/branding/public"
curl -sS -o /dev/null -w "plans: %{http_code}\n" "$SITE_URL/api/v1/plans"

# Unauthenticated admin & workspace access (expect 401)
for ep in \
  "/api/v1/admin/packages" \
  "/api/v1/admin/users" \
  "/api/v1/admin/analytics" \
  "/api/v1/admin/seo-intel/authority-providers" \
  "/api/seo/admin/state" \
  "/api/v1/auth/me" \
  "/api/v1/websites"
do
  code=$(curl -sS -o /dev/null -w "%{http_code}" "${SITE_URL}${ep}")
  echo "$code  $ep (unauth)"
done
```

Then sign in with **one regular user token** (`$USER_TOKEN`) and **one admin token** (`$ADMIN_TOKEN`):

```bash
# Regular user MUST receive 403 on admin endpoints (strict separation)
for ep in \
  "/api/v1/admin/packages" \
  "/api/v1/admin/users" \
  "/api/v1/admin/ai-providers" \
  "/api/v1/admin/research-providers" \
  "/api/v1/admin/seo-intel/authority-providers" \
  "/api/seo/admin/state"
do
  code=$(curl -sS -H "Authorization: Bearer $USER_TOKEN" -o /dev/null -w "%{http_code}" "${SITE_URL}${ep}")
  echo "$code  $ep (user_token -> expect 403)"
done

# Admin token MUST receive 200 on read endpoints
for ep in \
  "/api/v1/admin/packages" \
  "/api/v1/admin/users" \
  "/api/v1/admin/analytics" \
  "/api/v1/admin/ai-providers" \
  "/api/v1/admin/research-providers" \
  "/api/v1/admin/seo-intel/authority-providers" \
  "/api/v1/admin/seo-intel/rules" \
  "/api/v1/admin/entitlement-definitions"
do
  code=$(curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" -o /dev/null -w "%{http_code}" "${SITE_URL}${ep}")
  echo "$code  $ep (admin_token -> expect 200)"
done
```

Also verify in-app:
- User A cannot read/modify/delete User B's project, scan, or managed website (`404` / `403`).
- Free plan hits configured website/scan/upload limits with HTTP `402` / `403` / `413` and does not falsely succeed.
- Package edit via `PUT /api/v1/admin/packages/{id}/full` updates `plans`, `plan_features`, and `plan_duration_pricing` atomically and reflects immediately in `GET /api/v1/plans`.
- Check PHP error logs (`~/logs/` or `error_log`) after testing all 248 routes — expect zero fatal errors, zero uncaught exceptions, and zero `500` responses.

### E. Cron Runner Verification

```bash
php "$APP_ROOT/cron/cron_runner.php"
```

Configure in cPanel → Cron Jobs (every 5 minutes):

```text
php /home/CPANEL_USER/public_html/cron/cron_runner.php
```

Verify direct HTTP invocation **without** `token` returns `403`:

```bash
curl -sS -o /dev/null -w "cron_unauth: %{http_code}\n" "$SITE_URL/cron/cron_runner.php"
```

### F. Live External Integrations (After Entering Real Credentials in Admin Panel)

1. **Moz DA/PA, Ahrefs DR, Majestic TF/CF** — Configure in Admin → SEO Intel → Authority Providers, then call `POST /api/v1/admin/seo-intel/authority-providers/{key}/test` and `POST /api/v1/websites/{id}/authority-metrics/refresh`. Verify real HTTP `200` data and `domain_intel_cache` row creation.
2. **Google PageSpeed Insights** — Configure key in Admin → SEO Intel Settings, then call `POST /api/v1/admin/seo-intel/pagespeed-test` with a live HTTPS URL. Verify Lighthouse score, LCP, CLS, FCP, TTFB.
3. **External JS Rendering API** — Set `JS_RENDER_API_URL` and `JS_RENDER_API_KEY` on the runtime environment if SPA JS rendering is needed (headless Chromium is typically unavailable on shared hosting).
4. **AI Providers** — Test configured provider via `POST /api/v1/admin/ai-providers/{id}/test` and confirm no secret key is echoed in responses.
5. **SMTP Email** — Send test email via `POST /api/v1/admin/email/test`.
6. **Binance Pay / Payment Webhooks** — Verify HMAC signature rejection on tampered payloads (`401`/`400`) and real reconciliation using sandbox/live credentials.
7. **Post-Install Lock** — Remove or restrict `/installation/` after initial setup is verified.

---

## 4. Rollback Precautions (If Any Live Issue Occurs)

1. **Pause Cron First**: Temporarily disable the `cron_runner.php` entry in cPanel → Cron Jobs so no background task writes during rollback.
2. **Preserve Current Evidence**: Copy `$APP_ROOT/storage/logs/php_error.log` and record the failing HTTP status / endpoint before changing anything.
3. **Restore Previous Application Files**: Restore the pre-deployment `public_html/` backup (preserving existing `config/app.php`, `storage/`, `uploads/`, and `reports/`).
4. **Database Rollback Policy**:
   - Because all migrations in `install_schema_mysql.sql` and `upgrade_migrations_mysql.sql` are **additive only**, the previous application version normally runs cleanly against the upgraded schema without dropping any tables or columns.
   - Only restore `~/backup_before_ajk_*.sql` if unexpected data corruption occurred, and first confirm with `mysqldump` of the current state so zero newer user records are lost:
     ```bash
     mysqldump --single-transaction -u "$DB_USER" -p "$DB_NAME" > ~/backup_post_incident_$(date +%F_%H%M).sql
     mysql -u "$DB_USER" -p "$DB_NAME" < ~/backup_before_ajk_YYYY-MM-DD_HHMM.sql
     ```
5. **Post-Rollback Smoke Check**: Verify `GET /api/health` returns `200`, `config/`/`storage/`/`uploads/`/`reports/` return `403`, admin/user logins succeed, and existing row counts in `users`, `subscriptions`, and `plans` match pre-upgrade counts. Re-enable cron once verified.

---

## 5. Remaining External Credentials & Production Target Checks

All codebase, SQL migration, PHP 8.2.37 syntax (`51/51`), Apache 2.4.72 `.htaccess` `403`, and 248-route PHP/MariaDB verifications are complete locally. Only environment-owned items on your live target host require action at launch:
1. **Target cPanel Domain & INI Settings**: Confirm AutoSSL HTTPS certificate, MultiPHP **8.2+**, `upload_max_filesize` / `post_max_size` (`512M`/`520M` if offering 500 MB scans), `*/5` Cron Job, and `/installation/` removal after setup.
2. **External API Credentials (Configured via Admin Panel UI)**: Enter live/sandbox keys if you enable those integrations — **Moz**, **Ahrefs**, **Majestic**, **Google PageSpeed Insights**, **External JS Renderer API**, **AI Providers**, **SMTP**, and **Binance Pay** — then click each integration's test button.
3. **Optional Browser JS Engine & Desktop Packaging**: Install Chromium/Playwright only if self-hosting browser rendering on a Node VPS/dedicated server, and run desktop packaging on native **Windows / macOS / Linux** runners when publishing signed desktop releases.

---

*No ZIP archives, installers, Git pushes, or live deployments were performed.*
