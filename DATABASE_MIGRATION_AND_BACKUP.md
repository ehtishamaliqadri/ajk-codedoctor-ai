# AJK CodeDoctor AI — Database Migration & Backup Guide

**Brand:** AJK CodeDoctor AI  
**Developer By:** Ehtisham Ali Qadri  
**Copyright:** © 2026 AJK CodeDoctor AI. All Rights Reserved.

---

## 1. Zero-Destructive Guarantee

All generated MySQL/MariaDB SQL files strictly avoid destructive statements:
- **Zero** `DROP TABLE` statements
- **Zero** `TRUNCATE TABLE` statements
- **Zero** SQLite-only keywords (`AUTOINCREMENT`, `PRAGMA`)
- **Zero** `DELIMITER` blocks (safe for standard phpMyAdmin imports)
- All tables use **InnoDB** with `utf8mb4_unicode_ci` and `CREATE TABLE IF NOT EXISTS`
- Indexed key columns use `VARCHAR(191)` for safe compatibility across MySQL 8.0+ and MariaDB 10.6+

---

## 2. Generated Migration Files

| File | Location | Contents | Purpose |
|---|---|---|---|
| `install_schema_mysql.sql` | `shared-hosting/public_html/installation/` | **87 tables** (59,064 bytes) | Fresh MySQL/MariaDB schema creation (84 exported SQLite tables + 3 SEO authority/cache/infra tables) |
| `seed_data_mysql.sql` | `shared-hosting/public_html/installation/` | **189 `INSERT IGNORE` rows** (77,161 bytes) | Non-user catalog seeds (plans, features, billing durations, CMS pages, AI/payment/ad providers, SEO defaults) |
| `upgrade_migrations_mysql.sql` | `shared-hosting/public_html/installation/` | **5 tables + 5 safe column guards** (6,783 bytes) | Idempotent additive upgrades using `information_schema.TABLES`/`COLUMNS` + `PREPARE`/`EXECUTE` checks (MySQL 8.0 & MariaDB 10.6+) |
| `schema_manifest.json` | `shared-hosting/public_html/installation/` | 84 exported SQLite tables / 189 rows manifest | SQLite export audit manifest |
| `full_data_migration_mysql.sql` | `storage/mysql-export/` *(private, gitignored)* | Full row export | Private migration export kept outside `public_html/` and excluded from Git |

### Regenerating From SQLite (Development Machine Only)

```bash
npx tsx scripts/export-sqlite-to-mysql.ts
```

This reads:
- `storage/history/codedoctor.sqlite` (2 tables, 0 rows)
- `storage/seo/seo.sqlite` (7 tables, 11 seeded rows)
- `storage/saas/platform.sqlite` (75 tables, 153 seeded rows)

---

## 3. Password Hash Compatibility Notice (Node.js `scrypt` → PHP)

Existing users created by the PHP shared-hosting runtime use PHP's native `password_hash()` (**Argon2id** or **bcrypt**), which verifies natively via `password_verify()`.

If you migrate existing user accounts from the legacy Node.js backend whose `password_hash` uses Node's `crypto.scrypt` (`salt:hex`), PHP's default extensions do not match Node's scrypt parameters (`N=16384, r=8, p=1`). Those migrated accounts must complete a **one-time password reset** on the PHP host before signing in. (In the current exported SQLite database, there are **0 real users**, so fresh cPanel installations are unaffected.)

---

## 4. Backup & Restore in cPanel (phpMyAdmin)

### Creating a Backup Before Any Upgrade
1. Open **cPanel → phpMyAdmin** and select your database.
2. Click the **Export** tab.
3. Choose **Quick → SQL** (or **Custom → Add `CREATE TABLE IF NOT EXISTS`**, disable `DROP TABLE`).
4. Download and store the `.sql` backup privately outside your repository and outside `public_html/`.

### Restoring a Backup
1. Create a fresh staging database in **cPanel → MySQL® Databases** to test restores safely first.
2. In **phpMyAdmin**, select the target database and use **Import** to upload your `.sql` backup.
3. Confirm row counts using the verification query below.

---

## 5. Post-Import Integrity Check Query

Run this in phpMyAdmin → **SQL** after importing:

```sql
SELECT
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()) AS total_tables,
  (SELECT COUNT(*) FROM plans) AS plans_count,
  (SELECT COUNT(*) FROM plan_features) AS plan_features_count,
  (SELECT COUNT(*) FROM billing_durations) AS billing_durations_count,
  (SELECT COUNT(*) FROM cms_pages) AS cms_pages_count,
  (SELECT COUNT(*) FROM ai_providers) AS ai_providers_count,
  (SELECT COUNT(*) FROM seo_redirects) AS seo_redirects_count;
```

Expected fresh-install values: `total_tables = 87`, `plans_count = 4`, `plan_features_count = 44`, `billing_durations_count = 6`, `cms_pages_count = 15`, `ai_providers_count = 13`, `seo_redirects_count = 8`.
