/**
 * AJK CodeDoctor AI — Persistent SEO Configuration, Redirects, Admin Auth & Audit Store
 * Uses dedicated SQLite storage (storage/seo/seo.sqlite) cleanly isolated from scan history.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import type {
  SeoGlobalSettings,
  SeoPageOverride,
  SeoRedirectRule,
} from '../../src/seo/schemaBuilder.ts';
import {
  DEFAULT_SEO_REDIRECTS,
  normalizePublicPath,
  PRODUCT_FACTS,
  PUBLIC_PAGE_BY_PATH,
} from '../../src/seo/siteCatalog.ts';

export interface SeoAuditFinding {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  category: 'Indexing' | 'Metadata' | 'Structured Data' | 'Links' | 'AEO & GEO' | 'Security & Headers';
  url: string;
  message: string;
  recommendation: string;
}

export interface SeoCrawledPageResult {
  path: string;
  url: string;
  status: number;
  redirected_to: string | null;
  title: string;
  title_length: number;
  description: string;
  description_length: number;
  canonical: string | null;
  canonical_matches: boolean;
  robots_meta: string | null;
  x_robots_tag: string | null;
  h1_count: number;
  h1_text: string;
  html_lang: string | null;
  og_complete: boolean;
  jsonld_count: number;
  jsonld_valid: boolean;
  jsonld_types: string[];
  images_missing_alt: number;
  internal_links_count: number;
  broken_internal_links: string[];
  founder_attributed: boolean;
  product_attributed: boolean;
  word_count: number;
  response_ms: number;
}

export interface SeoAuditReport {
  id: string;
  target_origin: string;
  created_at: string;
  duration_ms: number;
  robots_txt_ok: boolean;
  robots_txt_status: number;
  sitemap_xml_ok: boolean;
  sitemap_xml_status: number;
  sitemap_url_count: number;
  pages_crawled: number;
  pages_ok: number;
  duplicate_titles: string[];
  duplicate_descriptions: string[];
  findings: SeoAuditFinding[];
  pages: SeoCrawledPageResult[];
  limitations: string[];
}

const SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  PRAGMA user_version = 1;

  CREATE TABLE IF NOT EXISTS seo_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS seo_page_overrides (
    path TEXT PRIMARY KEY,
    custom_title TEXT NOT NULL DEFAULT '',
    custom_description TEXT NOT NULL DEFAULT '',
    canonical_override TEXT NOT NULL DEFAULT '',
    og_title TEXT NOT NULL DEFAULT '',
    og_description TEXT NOT NULL DEFAULT '',
    robots_directive TEXT NOT NULL DEFAULT 'index, follow',
    published INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS seo_redirects (
    id TEXT PRIMARY KEY,
    source_path TEXT NOT NULL UNIQUE,
    target_path TEXT NOT NULL,
    status_code INTEGER NOT NULL DEFAULT 301,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS seo_audits (
    id TEXT PRIMARY KEY,
    target_origin TEXT NOT NULL,
    pages_crawled INTEGER NOT NULL,
    report_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    passcode_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS seo_automation_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    auto_refresh_enabled INTEGER NOT NULL DEFAULT 1,
    llm_xml_enabled INTEGER NOT NULL DEFAULT 1,
    llms_txt_enabled INTEGER NOT NULL DEFAULT 1,
    llm_xml_note TEXT NOT NULL DEFAULT '',
    last_checked_at TEXT,
    last_generated_at TEXT,
    last_trigger TEXT NOT NULL DEFAULT 'startup',
    url_count INTEGER NOT NULL DEFAULT 0,
    content_hash TEXT NOT NULL DEFAULT '',
    refresh_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS seo_sitemap_history (
    id TEXT PRIMARY KEY,
    trigger TEXT NOT NULL,
    url_count INTEGER NOT NULL,
    content_hash TEXT NOT NULL,
    generated_at TEXT NOT NULL
  );
`;

interface NativeSqliteDb {
  exec(sql: string): void;
  close?: () => void;
  prepare(sql: string): {
    run(...params: unknown[]): { changes?: number | bigint };
    all(...params: unknown[]): Record<string, unknown>[];
    get(...params: unknown[]): Record<string, unknown> | undefined;
  };
}

export function buildDefaultSeoSettings(defaultOrigin = ''): SeoGlobalSettings {
  return {
    site_name: PRODUCT_FACTS.productName,
    title_suffix: PRODUCT_FACTS.productName,
    default_description:
      'Analyze Core PHP, Laravel, and JS/TS projects locally with AJK CodeDoctor AI by Ehtisham Ali Qadri. Static bug, security, and deploy checks.',
    canonical_base_url: defaultOrigin,
    organization_name: PRODUCT_FACTS.productName,
    founder_name: PRODUCT_FACTS.founderName,
    founder_role: PRODUCT_FACTS.founderRole,
    founder_bio:
      'Ehtisham Ali Qadri is the founder and original developer of AJK CodeDoctor AI, a local-first PHP, Laravel, and code security analyzer.',
    social_profiles: [],
    github_repo: PRODUCT_FACTS.defaultGithubRepo,
    google_site_verification: process.env.GSC_VERIFICATION_TOKEN || '',
    bing_site_verification: process.env.BING_VERIFICATION_TOKEN || '',
    ga4_measurement_id: process.env.GA4_MEASUREMENT_ID || '',
    indexnow_key: process.env.INDEXNOW_KEY || '',
    sitemap_enabled: true,
    sitemap_changefreq: 'weekly',
    robots_disallow_paths: ['/workbench', '/workbench/', '/api/', '/storage/'],
    og_default_image: '/src/assets/images/codedoctor_hero_workstation_1797598576201.jpg',
    updated_at: new Date().toISOString(),
  };
}

export class SeoSqliteStore {
  private readonly dbPath: string;
  private nativeDb: NativeSqliteDb | null = null;
  private sqlJsStatic: SqlJsStatic | null = null;
  private sqlJsDb: SqlJsDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private readonly activeTokens = new Map<string, number>();

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    try {
      const req = typeof require === 'function' ? require : createRequire(import.meta.url);
      const mod = req('node:sqlite') as { DatabaseSync: new (p: string) => NativeSqliteDb };
      const db = new mod.DatabaseSync(this.dbPath);
      db.exec('PRAGMA busy_timeout = 5000;');
      db.exec(SCHEMA_SQL);
      this.nativeDb = db;
      this.seedDefaults();
      return;
    } catch {
      // Fallback to sql.js if native sqlite is unavailable
    }

    this.initPromise = this.initSqlJs();
  }

  private async initSqlJs(): Promise<void> {
    const sqlMod = (await import('sql.js')) as {
      default?: (cfg?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>;
    };
    const initSqlJs =
      typeof sqlMod.default === 'function'
        ? sqlMod.default
        : (sqlMod as unknown as (cfg?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>);

    this.sqlJsStatic = await initSqlJs({
      locateFile: (file: string) => {
        const currentDir = typeof __dirname !== 'undefined'
          ? __dirname
          : path.dirname(fileURLToPath(import.meta.url));
        const sibling = path.join(currentDir, file);
        if (fs.existsSync(sibling)) return sibling;
        return path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file);
      },
    });
    const existing = fs.existsSync(this.dbPath) ? fs.readFileSync(this.dbPath) : undefined;
    const db = existing ? new this.sqlJsStatic.Database(existing) : new this.sqlJsStatic.Database();
    db.exec(SCHEMA_SQL);
    this.sqlJsDb = db;
    this.seedDefaults();
    this.persistSqlJs();
  }

  async ensureReady(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  private persistSqlJs(): void {
    if (!this.sqlJsDb) return;
    const data = this.sqlJsDb.export();
    const tmp = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmp, Buffer.from(data));
    fs.renameSync(tmp, this.dbPath);
  }

  private queryAll(sql: string, params: unknown[] = []): Record<string, unknown>[] {
    if (this.nativeDb) {
      return this.nativeDb.prepare(sql).all(...params);
    }
    if (!this.sqlJsDb) throw new Error('SEO store not initialized.');
    const stmt = this.sqlJsDb.prepare(sql);
    try {
      if (params.length > 0) stmt.bind(params as (string | number | null | Uint8Array)[]);
      const rows: Record<string, unknown>[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as Record<string, unknown>);
      return rows;
    } finally {
      stmt.free();
    }
  }

  private runStmt(sql: string, params: unknown[] = []): number {
    if (this.nativeDb) {
      const info = this.nativeDb.prepare(sql).run(...params);
      return Number(info.changes ?? 0);
    }
    if (!this.sqlJsDb) throw new Error('SEO store not initialized.');
    this.sqlJsDb.run(sql, params as (string | number | null | Uint8Array)[]);
    return this.sqlJsDb.getRowsModified();
  }

  private seedDefaults(): void {
    const existingSettings = this.queryAll('SELECT id FROM seo_settings WHERE id = 1');
    if (existingSettings.length === 0) {
      const def = buildDefaultSeoSettings(process.env.APP_URL && !process.env.APP_URL.includes('MY_APP_URL') ? process.env.APP_URL : '');
      this.runStmt(
        'INSERT INTO seo_settings (id, payload_json, updated_at) VALUES (1, ?, ?)',
        [JSON.stringify(def), def.updated_at]
      );
    }

    const existingRedirects = this.queryAll('SELECT id FROM seo_redirects LIMIT 1');
    if (existingRedirects.length === 0) {
      const now = new Date().toISOString();
      for (const r of DEFAULT_SEO_REDIRECTS) {
        const id = `redir_${crypto.createHash('sha1').update(r.source_path).digest('hex').slice(0, 10)}`;
        this.runStmt(
          'INSERT OR IGNORE INTO seo_redirects (id, source_path, target_path, status_code, enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)',
          [id, r.source_path, r.target_path, r.status_code, now]
        );
      }
    }
  }

  // --- Admin Auth (Server-side scrypt + in-memory Bearer token) ---

  getAuthStatus(): { configured_via_env: boolean; passcode_claimed: boolean } {
    const envCode = (process.env.AJK_ADMIN_PASSCODE || '').trim();
    const rows = this.queryAll('SELECT id FROM admin_auth WHERE id = 1');
    return {
      configured_via_env: envCode.length > 0,
      passcode_claimed: envCode.length > 0 || rows.length > 0,
    };
  }

  claimInitialPasscode(passcode: string): string {
    const status = this.getAuthStatus();
    if (status.configured_via_env) {
      throw new Error('Admin passcode is managed via AJK_ADMIN_PASSCODE environment secret.');
    }
    if (status.passcode_claimed) {
      throw new Error('Admin passcode has already been claimed. Sign in with your existing passcode.');
    }
    const clean = passcode.trim();
    if (clean.length < 8) {
      throw new Error('Admin passcode must be at least 8 characters long.');
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(clean, salt, 64).toString('hex');
    this.runStmt(
      'INSERT INTO admin_auth (id, passcode_hash, salt, updated_at) VALUES (1, ?, ?, ?)',
      [hash, salt, new Date().toISOString()]
    );
    this.persistSqlJs();
    return this.issueSessionToken();
  }

  verifyAndLogin(passcode: string): string | null {
    const clean = passcode.trim();
    if (!clean) return null;
    const envCode = (process.env.AJK_ADMIN_PASSCODE || '').trim();
    if (envCode.length > 0) {
      const a = Buffer.from(clean);
      const b = Buffer.from(envCode);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return this.issueSessionToken();
      }
      return null;
    }

    const rows = this.queryAll('SELECT passcode_hash, salt FROM admin_auth WHERE id = 1');
    if (rows.length === 0) return null;
    const storedHash = Buffer.from(String(rows[0].passcode_hash), 'hex');
    const derived = crypto.scryptSync(clean, String(rows[0].salt), 64);
    if (storedHash.length === derived.length && crypto.timingSafeEqual(storedHash, derived)) {
      return this.issueSessionToken();
    }
    return null;
  }

  private issueSessionToken(): string {
    const token = crypto.randomBytes(32).toString('hex');
    this.activeTokens.set(token, Date.now() + 4 * 60 * 60 * 1000);
    return token;
  }

  isTokenValid(authHeader: string | undefined): boolean {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const token = authHeader.slice(7).trim();
    const exp = this.activeTokens.get(token);
    if (!exp) return false;
    if (Date.now() > exp) {
      this.activeTokens.delete(token);
      return false;
    }
    return true;
  }

  revokeToken(authHeader: string | undefined): void {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return;
    this.activeTokens.delete(authHeader.slice(7).trim());
  }

  // --- Global Settings ---

  getSettings(): SeoGlobalSettings {
    const rows = this.queryAll('SELECT payload_json FROM seo_settings WHERE id = 1');
    const base = buildDefaultSeoSettings();
    if (rows.length === 0) return base;
    try {
      const parsed = JSON.parse(String(rows[0].payload_json)) as Partial<SeoGlobalSettings>;
      return {
        ...base,
        ...parsed,
        // Never lose env verification tokens if DB field is empty
        google_site_verification: parsed.google_site_verification || base.google_site_verification,
        bing_site_verification: parsed.bing_site_verification || base.bing_site_verification,
        ga4_measurement_id: parsed.ga4_measurement_id || base.ga4_measurement_id,
        indexnow_key: parsed.indexnow_key || base.indexnow_key,
      };
    } catch {
      return base;
    }
  }

  updateSettings(patch: Partial<SeoGlobalSettings>): SeoGlobalSettings {
    const cur = this.getSettings();
    const canonicalBase = (patch.canonical_base_url ?? cur.canonical_base_url).trim();
    if (canonicalBase && !/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(canonicalBase.replace(/\/+$/, ''))) {
      throw new Error('Canonical base URL must be a valid http:// or https:// origin (e.g., https://ajkcodedoctor.example).');
    }

    const social = Array.isArray(patch.social_profiles)
      ? patch.social_profiles.map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s)).slice(0, 12)
      : cur.social_profiles;

    const disallows = Array.isArray(patch.robots_disallow_paths)
      ? patch.robots_disallow_paths.map((p) => p.trim()).filter((p) => p.startsWith('/')).slice(0, 25)
      : cur.robots_disallow_paths;

    const next: SeoGlobalSettings = {
      ...cur,
      site_name: String(patch.site_name ?? cur.site_name).trim() || PRODUCT_FACTS.productName,
      title_suffix: String(patch.title_suffix ?? cur.title_suffix).trim() || PRODUCT_FACTS.productName,
      default_description: String(patch.default_description ?? cur.default_description).trim(),
      canonical_base_url: canonicalBase.replace(/\/+$/, ''),
      organization_name: String(patch.organization_name ?? cur.organization_name).trim() || PRODUCT_FACTS.productName,
      founder_name: String(patch.founder_name ?? cur.founder_name).trim() || PRODUCT_FACTS.founderName,
      founder_role: String(patch.founder_role ?? cur.founder_role).trim() || PRODUCT_FACTS.founderRole,
      founder_bio: String(patch.founder_bio ?? cur.founder_bio).trim(),
      social_profiles: social,
      github_repo: String(patch.github_repo ?? cur.github_repo).trim(),
      google_site_verification: String(patch.google_site_verification ?? cur.google_site_verification).trim(),
      bing_site_verification: String(patch.bing_site_verification ?? cur.bing_site_verification).trim(),
      ga4_measurement_id: String(patch.ga4_measurement_id ?? cur.ga4_measurement_id).trim(),
      indexnow_key: String(patch.indexnow_key ?? cur.indexnow_key).trim(),
      sitemap_enabled: typeof patch.sitemap_enabled === 'boolean' ? patch.sitemap_enabled : cur.sitemap_enabled,
      sitemap_changefreq: patch.sitemap_changefreq === 'monthly' ? 'monthly' : 'weekly',
      robots_disallow_paths: disallows,
      og_default_image: String(patch.og_default_image ?? cur.og_default_image).trim() || cur.og_default_image,
      updated_at: new Date().toISOString(),
    };

    this.runStmt(
      'INSERT OR REPLACE INTO seo_settings (id, payload_json, updated_at) VALUES (1, ?, ?)',
      [JSON.stringify(next), next.updated_at]
    );
    this.persistSqlJs();
    return next;
  }

  // --- Page-Level Overrides ---

  listPageOverrides(): SeoPageOverride[] {
    const rows = this.queryAll('SELECT * FROM seo_page_overrides ORDER BY path ASC');
    return rows.map((r) => ({
      path: String(r.path),
      custom_title: String(r.custom_title || ''),
      custom_description: String(r.custom_description || ''),
      canonical_override: String(r.canonical_override || ''),
      og_title: String(r.og_title || ''),
      og_description: String(r.og_description || ''),
      robots_directive: (r.robots_directive === 'noindex, follow' || r.robots_directive === 'noindex, nofollow'
        ? r.robots_directive
        : 'index, follow') as SeoPageOverride['robots_directive'],
      published: Boolean(r.published),
      updated_at: String(r.updated_at),
    }));
  }

  upsertPageOverride(input: Partial<SeoPageOverride> & { path: string; confirm_noindex_home?: boolean }): SeoPageOverride {
    const cleanPath = normalizePublicPath(input.path);
    if (!PUBLIC_PAGE_BY_PATH.has(cleanPath)) {
      throw new Error(`Unknown public page path: ${cleanPath}`);
    }
    const directive = input.robots_directive === 'noindex, follow' || input.robots_directive === 'noindex, nofollow'
      ? input.robots_directive
      : 'index, follow';

    if (cleanPath === '/' && directive.includes('noindex') && !input.confirm_noindex_home) {
      throw new Error('Safety validation blocked accidental noindex on the homepage (/). Confirm explicitly if intentional.');
    }

    const canonical = String(input.canonical_override || '').trim();
    if (canonical && !canonical.startsWith('/') && !/^https?:\/\//i.test(canonical)) {
      throw new Error('Canonical override must start with "/" or "https://".');
    }

    const now = new Date().toISOString();
    const record: SeoPageOverride = {
      path: cleanPath,
      custom_title: String(input.custom_title || '').trim().slice(0, 120),
      custom_description: String(input.custom_description || '').trim().slice(0, 320),
      canonical_override: canonical,
      og_title: String(input.og_title || '').trim().slice(0, 120),
      og_description: String(input.og_description || '').trim().slice(0, 320),
      robots_directive: directive,
      published: typeof input.published === 'boolean' ? input.published : true,
      updated_at: now,
    };

    this.runStmt(
      `INSERT OR REPLACE INTO seo_page_overrides
       (path, custom_title, custom_description, canonical_override, og_title, og_description, robots_directive, published, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.path,
        record.custom_title,
        record.custom_description,
        record.canonical_override,
        record.og_title,
        record.og_description,
        record.robots_directive,
        record.published ? 1 : 0,
        record.updated_at,
      ]
    );
    this.persistSqlJs();
    return record;
  }

  // --- Redirect Rules ---

  listRedirects(): SeoRedirectRule[] {
    const rows = this.queryAll('SELECT * FROM seo_redirects ORDER BY source_path ASC');
    return rows.map((r) => ({
      id: String(r.id),
      source_path: String(r.source_path),
      target_path: String(r.target_path),
      status_code: Number(r.status_code) === 302 ? 302 : 301,
      enabled: Boolean(r.enabled),
      created_at: String(r.created_at),
    }));
  }

  addRedirect(sourceRaw: string, targetRaw: string, statusCode: 301 | 302 = 301): SeoRedirectRule {
    const source = normalizePublicPath(sourceRaw);
    const target = normalizePublicPath(targetRaw);
    if (source === '/' || source.startsWith('/api') || source.startsWith('/workbench')) {
      throw new Error('Cannot create redirect from /, /api, or /workbench.');
    }
    if (source === target) {
      throw new Error('Redirect loop blocked: source and target paths cannot match.');
    }
    const existing = this.listRedirects();
    if (existing.some((r) => r.source_path === target && r.target_path === source)) {
      throw new Error('Redirect cycle detected against an existing rule.');
    }

    const id = `redir_${crypto.randomBytes(5).toString('hex')}`;
    const createdAt = new Date().toISOString();
    this.runStmt(
      'INSERT OR REPLACE INTO seo_redirects (id, source_path, target_path, status_code, enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      [id, source, target, statusCode === 302 ? 302 : 301, createdAt]
    );
    this.persistSqlJs();
    return { id, source_path: source, target_path: target, status_code: statusCode === 302 ? 302 : 301, enabled: true, created_at: createdAt };
  }

  deleteRedirect(id: string): boolean {
    const changes = this.runStmt('DELETE FROM seo_redirects WHERE id = ?', [id]);
    if (changes > 0) this.persistSqlJs();
    return changes > 0;
  }

  // --- SEO Audit Reports ---

  saveAudit(report: SeoAuditReport): void {
    this.runStmt(
      'INSERT OR REPLACE INTO seo_audits (id, target_origin, pages_crawled, report_json, created_at) VALUES (?, ?, ?, ?, ?)',
      [report.id, report.target_origin, report.pages_crawled, JSON.stringify(report), report.created_at]
    );
    this.persistSqlJs();
  }

  listAudits(): Omit<SeoAuditReport, 'pages' | 'findings'>[] {
    const rows = this.queryAll('SELECT report_json FROM seo_audits ORDER BY created_at DESC LIMIT 20');
    return rows.map((r) => {
      const parsed = JSON.parse(String(r.report_json)) as SeoAuditReport;
      return {
        id: parsed.id,
        target_origin: parsed.target_origin,
        created_at: parsed.created_at,
        duration_ms: parsed.duration_ms,
        robots_txt_ok: parsed.robots_txt_ok,
        robots_txt_status: parsed.robots_txt_status,
        sitemap_xml_ok: parsed.sitemap_xml_ok,
        sitemap_xml_status: parsed.sitemap_xml_status,
        sitemap_url_count: parsed.sitemap_url_count,
        pages_crawled: parsed.pages_crawled,
        pages_ok: parsed.pages_ok,
        duplicate_titles: parsed.duplicate_titles,
        duplicate_descriptions: parsed.duplicate_descriptions,
        limitations: parsed.limitations,
      };
    });
  }

  getLatestAudit(): SeoAuditReport | null {
    const rows = this.queryAll('SELECT report_json FROM seo_audits ORDER BY created_at DESC LIMIT 1');
    if (rows.length === 0) return null;
    try {
      return JSON.parse(String(rows[0].report_json)) as SeoAuditReport;
    } catch {
      return null;
    }
  }

  // --- SEO Automation Config & Sitemap History ---

  getAutomationState(): {
    auto_refresh_enabled: boolean;
    llm_xml_enabled: boolean;
    llms_txt_enabled: boolean;
    llm_xml_note: string;
    last_checked_at: string | null;
    last_generated_at: string | null;
    last_trigger: string;
    url_count: number;
    content_hash: string;
    refresh_count: number;
  } | null {
    try {
      const rows = this.queryAll('SELECT * FROM seo_automation_config WHERE id = 1 LIMIT 1');
      if (rows.length === 0) return null;
      const r = rows[0];
      return {
        auto_refresh_enabled: Boolean(r.auto_refresh_enabled),
        llm_xml_enabled: Boolean(r.llm_xml_enabled),
        llms_txt_enabled: Boolean(r.llms_txt_enabled),
        llm_xml_note: String(r.llm_xml_note || ''),
        last_checked_at: r.last_checked_at ? String(r.last_checked_at) : null,
        last_generated_at: r.last_generated_at ? String(r.last_generated_at) : null,
        last_trigger: String(r.last_trigger || 'startup'),
        url_count: Number(r.url_count || 0),
        content_hash: String(r.content_hash || ''),
        refresh_count: Number(r.refresh_count || 0),
      };
    } catch {
      return null;
    }
  }

  saveAutomationState(state: {
    auto_refresh_enabled: boolean;
    llm_xml_enabled: boolean;
    llms_txt_enabled: boolean;
    llm_xml_note: string;
    last_checked_at: string | null;
    last_generated_at: string | null;
    last_trigger: string;
    url_count: number;
    content_hash: string;
    refresh_count: number;
  }): void {
    this.runStmt(
      `INSERT OR REPLACE INTO seo_automation_config (
        id, auto_refresh_enabled, llm_xml_enabled, llms_txt_enabled, llm_xml_note,
        last_checked_at, last_generated_at, last_trigger, url_count, content_hash, refresh_count, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        state.auto_refresh_enabled ? 1 : 0,
        state.llm_xml_enabled ? 1 : 0,
        state.llms_txt_enabled ? 1 : 0,
        String(state.llm_xml_note || '').slice(0, 500),
        state.last_checked_at,
        state.last_generated_at,
        String(state.last_trigger || 'startup').slice(0, 40),
        Math.max(0, Math.floor(Number(state.url_count || 0))),
        String(state.content_hash || '').slice(0, 128),
        Math.max(0, Math.floor(Number(state.refresh_count || 0))),
        new Date().toISOString(),
      ]
    );
    this.persistSqlJs();
  }

  recordSitemapHistory(entry: { trigger: string; url_count: number; content_hash: string; generated_at: string }): void {
    const id = `smh_${crypto.randomBytes(5).toString('hex')}`;
    this.runStmt(
      'INSERT INTO seo_sitemap_history (id, trigger, url_count, content_hash, generated_at) VALUES (?, ?, ?, ?, ?)',
      [id, entry.trigger.slice(0, 40), Math.max(0, Math.floor(entry.url_count)), entry.content_hash.slice(0, 128), entry.generated_at]
    );
    this.runStmt(
      'DELETE FROM seo_sitemap_history WHERE id NOT IN (SELECT id FROM seo_sitemap_history ORDER BY generated_at DESC LIMIT 50)'
    );
    this.persistSqlJs();
  }

  listSitemapHistory(limit = 20): { id: string; trigger: string; url_count: number; content_hash: string; generated_at: string }[] {
    try {
      const rows = this.queryAll(
        'SELECT id, trigger, url_count, content_hash, generated_at FROM seo_sitemap_history ORDER BY generated_at DESC LIMIT ?',
        [Math.max(1, Math.min(50, limit))]
      );
      return rows.map((r) => ({
        id: String(r.id),
        trigger: String(r.trigger),
        url_count: Number(r.url_count || 0),
        content_hash: String(r.content_hash || ''),
        generated_at: String(r.generated_at),
      }));
    } catch {
      return [];
    }
  }

  close(): void {
    try {
      this.persistSqlJs();
    } catch {
      // Ignore flush error
    }
    this.sqlJsDb?.close();
    this.sqlJsDb = null;
    try {
      this.nativeDb?.close?.();
    } catch {
      // Ignore close error
    }
    this.nativeDb = null;
  }
}
