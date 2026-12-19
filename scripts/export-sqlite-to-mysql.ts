/**
 * AJK CodeDoctor AI — Safe SQLite → MySQL/MariaDB Schema & Data Exporter
 * Inspects codedoctor.sqlite, seo.sqlite, and platform.sqlite read-only and generates:
 *   1. install_schema_mysql.sql  (non-destructive CREATE TABLE IF NOT EXISTS, zero DROP/TRUNCATE)
 *   2. seed_data_mysql.sql       (safe INSERT IGNORE of non-user seeded configuration & catalog data)
 *   3. full_data_migration_mysql.sql (optional complete row export preserving hashes, users, records)
 *   4. upgrade_migrations_mysql.sql  (safe additive column/table guard reference)
 *
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Developer By: Ehtisham Ali Qadri
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

interface PragmaColumn {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

interface PragmaIndex {
  seq: number;
  name: string;
  unique: number;
  origin: string;
  partial: number;
}

interface PragmaIndexInfo {
  seqno: number;
  cid: number;
  name: string;
}

interface PragmaFk {
  id: number;
  seq: number;
  table: string;
  from: string;
  to: string;
  on_update: string;
  on_delete: string;
}

const OUT_DIR = path.resolve(process.cwd(), 'shared-hosting/public_html/installation');
const SOURCES = [
  { key: 'codedoctor', file: path.resolve(process.cwd(), 'storage/history/codedoctor.sqlite') },
  { key: 'seo', file: path.resolve(process.cwd(), 'storage/seo/seo.sqlite') },
  { key: 'platform', file: path.resolve(process.cwd(), 'storage/saas/platform.sqlite') },
];

// Tables that hold user/runtime private records (excluded from public seed_data_mysql.sql)
const PRIVATE_OR_RUNTIME_TABLES = new Set([
  'users',
  'user_sessions',
  'user_notifications',
  'api_keys',
  'admin_auth',
  'admin_audit_logs',
  'admin_notifications',
  'security_events',
  'contact_inquiries',
  'email_logs',
  'payments',
  'payment_webhooks',
  'invoices',
  'refunds',
  'expenses',
  'wallet_ledger',
  'finance_requests',
  'affiliates',
  'affiliate_clicks',
  'affiliate_commissions',
  'affiliate_payouts',
  'affiliate_referrals',
  'coupon_redemptions',
  'subscriptions',
  'subscription_history',
  'projects',
  'uploaded_files',
  'usage_events',
  'scans',
  'scan_findings',
  'software_download_logs',
  'ai_usage_logs',
  'research_usage_logs',
  'managed_websites',
  'website_domains',
  'website_scan_jobs',
  'website_crawl_jobs',
  'website_crawl_pages',
  'website_audit_runs',
  'website_audit_findings',
  'website_audit_reports',
  'website_keywords',
  'website_competitors',
  'website_backlink_observations',
  'website_business_profiles',
  'website_ai_visibility_tests',
  'website_ai_visibility_observations',
  'website_recommendations',
  'website_monitor_schedules',
  'website_monitor_runs',
  'website_usage_counters',
  'seo_audits',
]);

// Columns commonly used as PRIMARY KEY / UNIQUE / FK / INDEX in InnoDB utf8mb4
function mysqlType(col: PragmaColumn, isIndexedKey: boolean): string {
  const raw = (col.type || 'TEXT').toUpperCase().trim();
  if (raw.includes('INT')) {
    return col.pk > 0 && raw === 'INTEGER' ? 'BIGINT' : 'BIGINT';
  }
  if (raw.includes('REAL') || raw.includes('FLOA') || raw.includes('DOUB')) {
    return 'DOUBLE';
  }
  if (raw.includes('BLOB')) {
    return 'LONGBLOB';
  }
  if (raw.includes('CHAR') || raw.includes('VARCHAR')) {
    const m = raw.match(/\((\d+)\)/);
    const len = m ? Math.min(255, Number(m[1])) : 191;
    return `VARCHAR(${isIndexedKey ? Math.min(len, 191) : len})`;
  }
  if (isIndexedKey) {
    return 'VARCHAR(191)';
  }
  // Use LONGTEXT for JSON / HTML / large payload fields
  const lower = col.name.toLowerCase();
  if (
    lower.includes('json') ||
    lower.includes('html') ||
    lower.includes('data_url') ||
    lower.includes('body') ||
    lower.includes('content') ||
    lower.includes('cert') ||
    lower.includes('pem') ||
    lower.includes('summary') ||
    lower.includes('description') ||
    lower.includes('notes') ||
    lower.includes('message') ||
    lower.includes('report')
  ) {
    return 'LONGTEXT';
  }
  return 'TEXT';
}

function escapeSqlValue(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') {
    return Number.isFinite(v) ? String(v) : '0';
  }
  if (typeof v === 'bigint') {
    return v.toString();
  }
  if (v instanceof Uint8Array) {
    return `X'${Buffer.from(v).toString('hex')}'`;
  }
  const s = String(v)
    .replace(/\\/g, '\\\\')
    .replace(/\u0000/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\x1a/g, '\\Z')
    .replace(/'/g, "\\'");
  return `'${s}'`;
}

function mysqlDefault(col: PragmaColumn, typeStr: string): string {
  if (col.dflt_value === null || col.dflt_value === undefined) return '';
  const d = col.dflt_value.trim();
  // MySQL cannot have non-expression DEFAULT on TEXT/BLOB/LONGTEXT
  if (typeStr === 'TEXT' || typeStr === 'LONGTEXT' || typeStr === 'LONGBLOB') {
    return '';
  }
  if (d.toUpperCase() === 'NULL') return ' DEFAULT NULL';
  if (/^-?\d+(\.\d+)?$/.test(d)) return ` DEFAULT ${d}`;
  if (d.startsWith("'") && d.endsWith("'")) return ` DEFAULT ${d}`;
  return '';
}

function quoteId(name: string): string {
  return '`' + name.replace(/`/g, '``') + '`';
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const schemaLines: string[] = [
  '-- ============================================================================',
  '-- AJK CodeDoctor AI — Shared Hosting MySQL 8.0+ / MariaDB 10.6+ Schema',
  '-- Generated safely from codedoctor.sqlite, seo.sqlite, and platform.sqlite',
  '-- Developer By: Ehtisham Ali Qadri',
  '-- Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.',
  '--',
  '-- NON-DESTRUCTIVE: Uses CREATE TABLE IF NOT EXISTS only.',
  '-- Contains ZERO DROP or TRUNCATE statements.',
  '-- ============================================================================',
  '',
  'SET NAMES utf8mb4;',
  'SET FOREIGN_KEY_CHECKS = 0;',
  '',
];

const seedLines: string[] = [
  '-- ============================================================================',
  '-- AJK CodeDoctor AI — Safe Initial Catalog & Configuration Seed Data',
  '-- Uses INSERT IGNORE so existing production records are NEVER overwritten.',
  '-- Excludes all user accounts, sessions, scans, payments, and private logs.',
  '-- ============================================================================',
  '',
  'SET NAMES utf8mb4;',
  'SET FOREIGN_KEY_CHECKS = 0;',
  '',
];

const fullDataLines: string[] = [
  '-- ============================================================================',
  '-- AJK CodeDoctor AI — Complete SQLite → MySQL Data Export (Private Backup)',
  '-- DO NOT COMMIT THIS FILE TO PUBLIC GITHUB REPOSITORIES.',
  '-- Preserves all existing records, password hashes, relationships & timestamps.',
  '-- ============================================================================',
  '',
  'SET NAMES utf8mb4;',
  'SET FOREIGN_KEY_CHECKS = 0;',
  '',
];

const manifestTables: Array<{ source: string; table: string; rows: number; columns: number }> = [];
const allCreatedTables = new Set<string>();
const pendingFkStatements: string[] = [];

for (const src of SOURCES) {
  if (!fs.existsSync(src.file)) {
    schemaLines.push(`-- WARNING: Source SQLite missing at ${src.key}: ${src.file}`);
    continue;
  }
  const db = new DatabaseSync(src.file, { readOnly: true });
  const tables = db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all() as Array<{ name: string; sql: string }>;

  schemaLines.push(`-- ----------------------------------------------------------------------------`);
  schemaLines.push(`-- Source database: ${src.key}.sqlite (${tables.length} tables)`);
  schemaLines.push(`-- ----------------------------------------------------------------------------`);
  schemaLines.push('');

  for (const t of tables) {
    if (allCreatedTables.has(t.name)) continue;
    allCreatedTables.add(t.name);

    const cols = db.prepare(`PRAGMA table_info(${quoteId(t.name)})`).all() as unknown as PragmaColumn[];
    const idxs = db.prepare(`PRAGMA index_list(${quoteId(t.name)})`).all() as unknown as PragmaIndex[];
    const fks = db.prepare(`PRAGMA foreign_key_list(${quoteId(t.name)})`).all() as unknown as PragmaFk[];

    const indexedCols = new Set<string>();
    const uniqueConstraints: string[] = [];
    const regularIndexes: string[] = [];

    for (const c of cols) {
      if (c.pk > 0) indexedCols.add(c.name);
    }
    for (const fk of fks) {
      indexedCols.add(fk.from);
    }
    for (const idx of idxs) {
      if (idx.partial) continue;
      const idxInfo = db.prepare(`PRAGMA index_info(${quoteId(idx.name)})`).all() as unknown as PragmaIndexInfo[];
      const ordered = idxInfo.sort((a, b) => a.seqno - b.seqno).map((i) => i.name).filter(Boolean);
      if (ordered.length === 0) continue;
      for (const colName of ordered) indexedCols.add(colName);
      if (idx.origin === 'pk') continue;
      const safeName = idx.name.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 60);
      if (idx.unique) {
        uniqueConstraints.push(`  UNIQUE KEY ${quoteId(safeName)} (${ordered.map(quoteId).join(', ')})`);
      } else {
        regularIndexes.push(`  KEY ${quoteId(safeName)} (${ordered.map(quoteId).join(', ')})`);
      }
    }

    const pkCols = cols
      .filter((c) => c.pk > 0)
      .sort((a, b) => a.pk - b.pk)
      .map((c) => c.name);

    const colDefs: string[] = [];
    for (const c of cols) {
      const mType = mysqlType(c, indexedCols.has(c.name));
      const notNull = c.notnull || c.pk > 0 ? ' NOT NULL' : ' NULL';
      const autoInc =
        pkCols.length === 1 &&
        pkCols[0] === c.name &&
        (c.type || '').toUpperCase().trim() === 'INTEGER' &&
        /AUTOINCREMENT/i.test(t.sql || '')
          ? ' AUTO_INCREMENT'
          : '';
      const def = autoInc ? '' : mysqlDefault(c, mType);
      colDefs.push(`  ${quoteId(c.name)} ${mType}${notNull}${def}${autoInc}`);
    }

    if (pkCols.length > 0) {
      colDefs.push(`  PRIMARY KEY (${pkCols.map(quoteId).join(', ')})`);
    }
    colDefs.push(...uniqueConstraints, ...regularIndexes);

    schemaLines.push(`CREATE TABLE IF NOT EXISTS ${quoteId(t.name)} (`);
    schemaLines.push(colDefs.join(',\n'));
    schemaLines.push(') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;');
    schemaLines.push('');

    // Group composite foreign keys safely as post-create ALTER reference comment
    if (fks.length > 0) {
      const byId = new Map<number, PragmaFk[]>();
      for (const fk of fks) {
        const list = byId.get(fk.id) ?? [];
        list.push(fk);
        byId.set(fk.id, list);
      }
      for (const [, fkGroup] of byId.entries()) {
        const sorted = fkGroup.sort((a, b) => a.seq - b.seq);
        const fromCols = sorted.map((f) => quoteId(f.from)).join(', ');
        const toTable = sorted[0].table;
        const toCols = sorted.map((f) => quoteId(f.to)).join(', ');
        const onDel = ['CASCADE', 'SET NULL', 'RESTRICT', 'NO ACTION'].includes((sorted[0].on_delete || '').toUpperCase())
          ? sorted[0].on_delete.toUpperCase()
          : 'NO ACTION';
        pendingFkStatements.push(
          `-- FK reference: ${t.name}(${sorted.map((f) => f.from).join(',')}) -> ${toTable}(${sorted.map((f) => f.to).join(',')}) ON DELETE ${onDel} (${fromCols} REFERENCES ${quoteId(toTable)} (${toCols}))`
        );
      }
    }

    const rows = db.prepare(`SELECT * FROM ${quoteId(t.name)}`).all() as Record<string, unknown>[];
    manifestTables.push({ source: src.key, table: t.name, rows: rows.length, columns: cols.length });

    if (rows.length > 0) {
      const colNames = cols.map((c) => quoteId(c.name)).join(', ');
      const inserts = rows.map((row) => {
        const vals = cols.map((c) => escapeSqlValue(row[c.name])).join(', ');
        return `INSERT IGNORE INTO ${quoteId(t.name)} (${colNames}) VALUES (${vals});`;
      });

      fullDataLines.push(`-- Table: ${t.name} (${rows.length} rows from ${src.key}.sqlite)`);
      fullDataLines.push(...inserts, '');

      if (!PRIVATE_OR_RUNTIME_TABLES.has(t.name)) {
        seedLines.push(`-- Seed table: ${t.name} (${rows.length} rows from ${src.key}.sqlite)`);
        seedLines.push(...inserts, '');
      }
    }
  }

  db.close();
}

schemaLines.push('SET FOREIGN_KEY_CHECKS = 1;', '');
if (pendingFkStatements.length > 0) {
  schemaLines.push('-- Documented Logical Foreign Key Relationships (from SQLite schemas):');
  schemaLines.push(...pendingFkStatements, '');
}
seedLines.push('SET FOREIGN_KEY_CHECKS = 1;', '');
fullDataLines.push('SET FOREIGN_KEY_CHECKS = 1;', '');

// Write safe upgrade migration SQL
const upgradeSql = [
  '-- ============================================================================',
  '-- AJK CodeDoctor AI — Safe Additive Upgrade Migrations (MySQL/MariaDB)',
  '-- Never executes DROP or TRUNCATE. Safe to re-run via installer or phpMyAdmin.',
  '-- ============================================================================',
  '',
  'SET NAMES utf8mb4;',
  '',
  '-- 1. Ensure affiliate withdrawal limit, fee, and idempotency columns exist (MySQL 8.0+ / MariaDB 10.6+)',
  'ALTER TABLE `affiliate_settings`',
  '  ADD COLUMN IF NOT EXISTS `max_payout_cents` BIGINT NOT NULL DEFAULT 0,',
  '  ADD COLUMN IF NOT EXISTS `withdrawal_fee_cents` BIGINT NOT NULL DEFAULT 0;',
  '',
  'ALTER TABLE `affiliate_payouts`',
  '  ADD COLUMN IF NOT EXISTS `fee_cents` BIGINT NOT NULL DEFAULT 0,',
  '  ADD COLUMN IF NOT EXISTS `net_amount_cents` BIGINT NOT NULL DEFAULT 0,',
  "  ADD COLUMN IF NOT EXISTS `idempotency_key` VARCHAR(191) NOT NULL DEFAULT '';",
  '',
  '-- 2. Ensure SEO automation persistence & sitemap history tables exist',
  'CREATE TABLE IF NOT EXISTS `seo_automation_config` (',
  '  `id` BIGINT NOT NULL,',
  '  `auto_refresh_enabled` BIGINT NOT NULL DEFAULT 1,',
  '  `llm_xml_enabled` BIGINT NOT NULL DEFAULT 1,',
  '  `llms_txt_enabled` BIGINT NOT NULL DEFAULT 1,',
  '  `llm_xml_note` TEXT NOT NULL,',
  '  `last_checked_at` TEXT NULL,',
  '  `last_generated_at` TEXT NULL,',
  "  `last_trigger` VARCHAR(64) NOT NULL DEFAULT 'startup',",
  '  `url_count` BIGINT NOT NULL DEFAULT 0,',
  "  `content_hash` VARCHAR(191) NOT NULL DEFAULT '',",
  '  `refresh_count` BIGINT NOT NULL DEFAULT 0,',
  '  `updated_at` VARCHAR(64) NOT NULL,',
  '  PRIMARY KEY (`id`)',
  ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;',
  '',
  'CREATE TABLE IF NOT EXISTS `seo_sitemap_history` (',
  '  `id` VARCHAR(191) NOT NULL,',
  '  `trigger` VARCHAR(64) NOT NULL,',
  '  `url_count` BIGINT NOT NULL,',
  '  `content_hash` VARCHAR(191) NOT NULL,',
  '  `generated_at` VARCHAR(64) NOT NULL,',
  '  PRIMARY KEY (`id`)',
  ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;',
  '',
].join('\n');

fs.writeFileSync(path.join(OUT_DIR, 'install_schema_mysql.sql'), schemaLines.join('\n'), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, 'seed_data_mysql.sql'), seedLines.join('\n'), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, 'upgrade_migrations_mysql.sql'), upgradeSql, 'utf8');

// Keep private full export inside ignored storage/backups/ instead of public GitHub source
const privateExportDir = path.resolve(process.cwd(), 'storage/mysql-export');
fs.mkdirSync(privateExportDir, { recursive: true });
fs.writeFileSync(path.join(privateExportDir, 'full_data_migration_mysql.sql'), fullDataLines.join('\n'), 'utf8');

fs.writeFileSync(
  path.join(OUT_DIR, 'schema_manifest.json'),
  JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      total_tables: manifestTables.length,
      total_rows: manifestTables.reduce((a, b) => a + b.rows, 0),
      tables: manifestTables,
    },
    null,
    2
  ),
  'utf8'
);

console.log(`Exported ${manifestTables.length} MySQL tables (${manifestTables.reduce((a, b) => a + b.rows, 0)} total rows) to ${OUT_DIR}`);
console.log(`Private full row export saved outside public web root at ${privateExportDir}/full_data_migration_mysql.sql`);
