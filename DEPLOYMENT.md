# AJK CodeDoctor AI — Production Deployment Guide

**Product:** AJK CodeDoctor AI  
**Version:** 0.1.0  
**Developer By:** Ehtisham Ali Qadri  
**Copyright:** Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.

---

## 1. Hosting Requirements & Architecture Reality

AJK CodeDoctor AI is a **full-stack React 19 + Vite 8 + Express 4 + Node.js + SQLite** application with an optional Electron 45 desktop edition.

- **Required:** Node.js **22 LTS or newer** hosting (VPS, dedicated server, Cloud Run/Container, or managed Node.js PaaS) with persistent writable disk storage for SQLite databases.
- **Not Compatible with Ordinary PHP Shared Hosting:** Apache `.htaccess` **cannot** execute Node.js servers. Use `.htaccess` only as static/security rules when Apache serves `dist/` or proxies to Node.js.
- **SQLite Concurrency:** Run the web server at **1 instance** (`instances: 1` in PM2). Do not run multiple independent Node.js web instances sharing the same SQLite file without migrating to a networked database.

## 2. Server Prerequisites

- Linux server (Ubuntu 22.04/24.04 LTS or Debian 12 recommended)
- Node.js `>= 22.x` (native `node:sqlite` support; `sql.js` WASM fallback is also included)
- `npm >= 10.x`
- Reverse proxy: Nginx or Apache (`mod_proxy`, `mod_proxy_http`, `mod_headers`, `mod_rewrite`, `mod_ssl`)
- Process manager: PM2 (`npm install -g pm2`) or `systemd`
- TLS/HTTPS certificate (e.g., Let's Encrypt via `certbot`)
- Optional: PHP 8.2+ CLI (only if PHP `php -l` syntax checks are desired server-side)
- Optional: Chromium + `playwright-core` (only if headless JS rendering is required)

## 3. Extracting the Production Web Release Archive

```bash
sudo mkdir -p /var/www/ajk-codedoctor-ai
sudo mkdir -p /var/lib/ajk-codedoctor/storage/{history,seo,saas,releases}
sudo chown -R www-data:www-data /var/lib/ajk-codedoctor/storage

# Verify checksum before extracting
sha256sum -c SHA256SUMS.web.txt

# Extract clean production archive
tar -xzf ajk-codedoctor-ai-web-v0.1.0.tar.gz -C /var/www/ajk-codedoctor-ai
cd /var/www/ajk-codedoctor-ai
```

## 4. Environment Configuration

```bash
cp .env.production.example .env
chmod 600 .env
```

Generate strong secrets (never reuse dev values, never commit `.env`, never prefix secrets with `VITE_`):

```bash
node -e "console.log('AJK_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('AJK_PAYMENT_WEBHOOK_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

Configure `APP_URL`, `STORAGE_DIR` (outside `dist/`), `HISTORY_DB_PATH`, `SEO_DB_PATH`, `PLATFORM_DB_PATH`, and optional keys (`GEMINI_API_KEY`, `GA4_MEASUREMENT_ID`, `GSC_VERIFICATION_TOKEN`, `BING_VERIFICATION_TOKEN`, `INDEXNOW_KEY`).

## 5. Dependency Installation & Production Build

```bash
cd /var/www/ajk-codedoctor-ai
npm ci --omit=dev
# Note: tsx is required to run server.ts; if omitted by --omit=dev, install dependencies normally:
npm ci
npm run build
```

Verify TypeScript types cleanly before going live:

```bash
npm run lint
```

## 6. Database Initialization & Additive Migrations

The server automatically creates and runs **additive, non-destructive** migrations on first launch for all three SQLite databases:

- `codedoctor.sqlite` (scanner history)
- `seo.sqlite` (site SEO settings, overrides, redirects, audits)
- `platform.sqlite` (users, RBAC, packages, billing, affiliates, CMS, AI providers, website intelligence, scheduled monitoring queue)

No manual `DROP` or destructive reset is required.

## 7. Running with PM2 (Recommended)

Use the provided [`deploy/ecosystem.config.cjs`](./deploy/ecosystem.config.cjs) to run the web server and scheduled monitoring worker cleanly as separate processes:

```bash
pm2 start deploy/ecosystem.config.cjs --env production
pm2 save
pm2 startup
```

Check status & logs:

```bash
pm2 status
pm2 logs ajk-codedoctor-web --lines 50
pm2 logs ajk-codedoctor-monitor --lines 50
```

If you prefer a single process instead of two PM2 apps, set `MONITOR_WORKER_ENABLED="true"` in `.env` and start only `ajk-codedoctor-web`.

## 8. Scheduled Monitoring Worker via Cron (Alternative to PM2 Worker)

If `MONITOR_WORKER_ENABLED="false"` in `.env` and you are not running the PM2 worker process, add the schedule from [`deploy/cron.example`](./deploy/cron.example):

```cron
*/5 * * * * cd /var/www/ajk-codedoctor-ai && set -a && . ./.env && set +a && npx tsx scripts/run-monitor-worker.ts --once >> /var/log/ajk-monitor.log 2>&1
```

## 9. Reverse Proxy Configuration (Nginx — Recommended)

Copy [`deploy/nginx.conf.example`](./deploy/nginx.conf.example) to `/etc/nginx/sites-available/ajk-codedoctor`, replace `YOUR-DOMAIN.EXAMPLE`, enable it, test, and reload:

```bash
sudo ln -s /etc/nginx/sites-available/ajk-codedoctor /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## 10. Reverse Proxy Configuration (Apache)

If using Apache instead of Nginx, copy [`deploy/apache-vhost.conf.example`](./deploy/apache-vhost.conf.example), enable modules, validate, and reload:

```bash
sudo a2enmod proxy proxy_http headers rewrite ssl
sudo apache2ctl configtest
sudo systemctl reload apache2
```

For static SPA-only defense-in-depth inside `dist/`, use the root [`.htaccess`](./.htaccess) file (remembering `.htaccess` does not run Node.js).

## 11. HTTPS / SSL Setup

```bash
sudo certbot --nginx -d YOUR-DOMAIN.EXAMPLE -d www.YOUR-DOMAIN.EXAMPLE
# Or for Apache:
sudo certbot --apache -d YOUR-DOMAIN.EXAMPLE -d www.YOUR-DOMAIN.EXAMPLE
```

Confirm automatic HTTP → HTTPS 301 redirect and TLS 1.2/1.3.

## 12. Health Check Verification

```bash
curl -fsS https://YOUR-DOMAIN.EXAMPLE/api/health
```

Expected JSON includes `"ok": true`, `"app": "AJK CodeDoctor AI"`, `"version": "0.1.0"`, `js_renderer_available`, and `monitor_worker_enabled` — with **no secrets or internal file paths**.

## 13. First-Run Admin Account & Platform Configuration

1. Open `https://YOUR-DOMAIN.EXAMPLE/admin` and create/claim the initial administrator account (or authenticate with `AJK_ADMIN_PASSCODE` if set).
2. Review **Branding & Logo**, **SEO & Visibility** (set canonical base URL to `https://YOUR-DOMAIN.EXAMPLE`), and **CMS / Pages**.
3. Configure **Payment Gateways** (Stripe/PayPal/Binance Pay/Manual), **AI Providers**, and optional **PageSpeed Insights API Key** inside the Admin Panel (stored AES-256-GCM encrypted).
4. Review **SaaS Packages** and verify storage/scan/SEO/monitoring quotas match your commercial tiers.

## 14. Search Engine & Webmaster Setup

- Verify `https://YOUR-DOMAIN.EXAMPLE/robots.txt` and `https://YOUR-DOMAIN.EXAMPLE/sitemap.xml`.
- Set `GSC_VERIFICATION_TOKEN` / `BING_VERIFICATION_TOKEN` / `INDEXNOW_KEY` (or save them in Admin SEO Settings) and submit `/sitemap.xml`.
- Configure optional `GA4_MEASUREMENT_ID` for public pages only (private workbench & admin routes emit `X-Robots-Tag: noindex, nofollow`).

## 15. Optional Headless Chromium JS Rendering Setup

By default, crawling uses the fast SSRF-guarded raw HTTP HTML crawler (no Chromium bundled). To enable rendered DOM extraction for heavy SPAs:

```bash
npm install playwright-core
npx playwright-core install chromium
npx playwright-core install-deps chromium
```

Set `JS_RENDERING_ENABLED="true"` (and optionally `CHROMIUM_EXECUTABLE_PATH`) and restart. Verify `"js_renderer_available": true` at `/api/health` and in **Admin → SEO Intelligence → Schedules & Runtime**.

## 16. Backup & Restore Procedures

Create a verified SHA-256 backup:

```bash
npx tsx scripts/backup-db.ts /var/backups/ajk-codedoctor
```

Schedule daily backups via `crontab` (see [`deploy/cron.example`](./deploy/cron.example)).

Restore from a verified backup folder (automatically verifies SHA-256 hashes and saves `.pre-restore.<timestamp>.bak` files before replacing):

```bash
pm2 stop ajk-codedoctor-web ajk-codedoctor-monitor
npx tsx scripts/restore-db.ts /var/backups/ajk-codedoctor/backup-YYYY-MM-DDTHH-MM-SS-XXXZ
pm2 start ajk-codedoctor-web ajk-codedoctor-monitor
```

## 17. Upgrading Safely

1. Take a verified database backup (`npx tsx scripts/backup-db.ts`).
2. Verify checksum and extract the new release archive into the app directory (preserving `.env` and external `STORAGE_DIR`).
3. Run `npm ci && npm run build`.
4. Reload PM2 (`pm2 restart ajk-codedoctor-web ajk-codedoctor-monitor`).
5. Confirm `/api/health` returns `"ok": true` and inspect logs.

## 18. Security Hardening Checklist

- `NODE_ENV="production"` enabled (hides internal stack traces on 500 errors).
- `.env` permissions `0600`, stored outside `dist/` and never committed.
- `STORAGE_DIR` located outside web root and blocked in Nginx/Apache configs.
- Strong random `AJK_ENCRYPTION_KEY` and `AJK_PAYMENT_WEBHOOK_SECRET` configured.
- HTTPS enforced with HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
- SSRF guard active on crawler, backlink verifier, repository importer, and optional Chromium renderer.
- Rotate API/webhook keys immediately if suspected exposed.

## 19. Desktop Application Builds (Windows, Linux, macOS)

Web hosting serves the browser platform. Native desktop installers require matching OS runners and are automated in [`.github/workflows/windows-release.yml`](./.github/workflows/windows-release.yml):

- **Windows x64** (`zip`, `nsis`, `portable`, Inno Setup): built on `windows-latest`.
- **Linux x64** (`AppImage`, `deb`, `rpm`): built on `ubuntu-latest`.
- **macOS Universal** (`dmg`, `zip` for `x64`/`arm64`): built on `macos-latest`.

Always publish checksum files alongside downloadable desktop releases and note unsigned binary warnings until OV/EV code-signing certificates are configured.

## 20. Final Go-Live Checklist

- [ ] Node.js 22+ VPS/container provisioned with persistent storage
- [ ] Release archive SHA-256 verified before extraction
- [ ] `.env` populated (`chmod 600`) with unique production secrets
- [ ] `npm ci && npm run build && npm run lint` succeeded cleanly
- [ ] Nginx/Apache reverse proxy + HTTPS active (HTTP redirects 301 to HTTPS)
- [ ] PM2 running web server (`instances: 1`) + monitor worker (or cron)
- [ ] `/api/health` returns `200 OK` with `"ok": true`
- [ ] Initial admin account secured & default branding/canonical domain set
- [ ] `/robots.txt` and `/sitemap.xml` return live HTTPS domain URLs
- [ ] Payment gateways, AI providers, and PageSpeed key configured (if used)
- [ ] Automated daily SQLite backup cron verified and one restore test completed
- [ ] Firewall allows only 80/443 (and SSH); port 3000 bound to `127.0.0.1`
