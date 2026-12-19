/**
 * AJK CodeDoctor AI — Website Intelligence, SEO, AEO, GEO, AI Visibility & Reports SQLite Store
 * Additive, migration-safe domain store attached to PlatformSqliteStore as `store.seoIntel`.
 * Reuses existing `website_domains` and `website_scan_jobs` tables without duplicating auth/billing.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { decryptSecret, encryptSecret, generateToken, maskSecret } from '../saas/cryptoUtils.ts';
import type { DbAdapter } from '../saas/platformExtensions.ts';
import type { WebsiteBusinessProfile, AuditFindingDraft, AuditEngineOutput, BacklinkEvidenceItem } from './auditEngine.ts';
import type { CrawledPageData, CrawlStateSnapshot } from './crawlerEngine.ts';
import type { VisibilityObservationResult, VisibilityMetricsSummary } from './aiVisibilityService.ts';
import {
  AUTHORITY_PROVIDER_DEFAULTS,
  type AuthorityProviderConfig,
  type AuthorityProviderSnapshot,
  type DomainInfrastructureReport,
} from './domainIntelService.ts';

export interface AuthorityProviderPublicRecord {
  provider_key: 'moz' | 'ahrefs' | 'majestic';
  display_name: string;
  enabled: boolean;
  has_api_key: boolean;
  api_key_masked: string;
  base_url: string;
  use_free_endpoint: boolean;
  cache_ttl_hours: number;
  daily_limit: number;
  pricing_note: string;
  docs_url: string;
  attribution_note: string;
  last_tested_at: string | null;
  last_status: string;
  last_error: string;
  updated_at: string;
}

function makeId(prefix: string): string {
  return `${prefix}_${generateToken(8)}`;
}

export type ScanMode =
  | 'homepage_quick'
  | 'priority_pages'
  | 'standard_seo'
  | 'full_crawl'
  | 'custom_url'
  | 'deep_verified'
  | 'security_only'
  | 'seo_only'
  | 'seo_plus_security';

export interface ManagedWebsiteRecord {
  id: string;
  user_id: string;
  domain_id: string | null;
  name: string;
  domain: string;
  primary_url: string;
  category: string;
  business_type: string;
  status: 'active' | 'archived';
  latest_scores: Record<string, number | null>;
  last_scanned_at: string | null;
  last_audit_run_id: string | null;
  profile: WebsiteBusinessProfile;
  created_at: string;
  updated_at: string;
}

export interface CrawlJobRecord {
  id: string;
  website_id: string;
  user_id: string;
  scan_mode: ScanMode;
  target_url: string;
  status: 'pending' | 'running' | 'paused' | 'completed' | 'completed_with_warnings' | 'failed' | 'cancelled';
  page_limit: number;
  max_depth: number;
  pages_inspected: number;
  pages_blocked: number;
  pages_incomplete: number;
  pages_discovered: number;
  state: CrawlStateSnapshot;
  cancel_requested: boolean;
  error_message: string;
  warnings: string[];
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditRunRecord {
  id: string;
  website_id: string;
  user_id: string;
  job_id: string | null;
  security_job_id: string | null;
  scan_mode: string;
  scores: Record<string, number | null>;
  score_explanations: Record<string, unknown>;
  summary: Record<string, unknown>;
  limitations: string[];
  providers_used: string[];
  app_version: string;
  created_at: string;
}

export interface AuditFindingRecord {
  id: string;
  run_id: string;
  website_id: string;
  user_id: string;
  rule_id: string;
  discipline: string;
  category: string;
  severity: string;
  affected_url: string;
  title: string;
  evidence: string;
  explanation: string;
  business_impact: string;
  recommended_fix: string;
  verification_method: string;
  status: 'open' | 'planned' | 'in_progress' | 'fixed' | 'verified' | 'dismissed';
  effort: string;
  priority_score: number;
  is_ai_generated: boolean;
  fingerprint: string;
  created_at: string;
  updated_at: string;
}

export interface SeoIntelSettingsRecord {
  crawler_enabled: boolean;
  global_max_pages_per_audit: number;
  global_max_depth: number;
  crawl_timeout_ms: number;
  crawl_delay_ms: number;
  max_concurrent_jobs: number;
  default_scan_mode: ScanMode;
  report_retention_days: number;
  seo_module_enabled: boolean;
  aeo_module_enabled: boolean;
  geo_module_enabled: boolean;
  ai_visibility_module_enabled: boolean;
  competitor_module_enabled: boolean;
  backlink_module_enabled: boolean;
  local_seo_module_enabled: boolean;
  scheduled_monitoring_enabled: boolean;
  pagespeed_api_key_masked: string;
  has_pagespeed_api_key: boolean;
  updated_at: string;
}

export interface WebsiteKeywordRecord {
  id: string;
  website_id: string;
  user_id: string;
  keyword: string;
  category: string;
  intent: string;
  target_url: string;
  country: string;
  language: string;
  search_volume: number | null;
  difficulty: number | null;
  current_position: number | null;
  ranking_url: string;
  data_source: string;
  confidence: string;
  observed_at: string | null;
  created_at: string;
}

export interface WebsiteCompetitorRecord {
  id: string;
  website_id: string;
  user_id: string;
  name: string;
  domain: string;
  url: string;
  selection_reason: string;
  notes: string;
  last_audit: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface WebsiteBacklinkRecord {
  id: string;
  website_id: string;
  user_id: string;
  source_url: string;
  target_url: string;
  anchor_text: string;
  rel_attr: string;
  status_code: number | null;
  link_status: BacklinkEvidenceItem['link_status'];
  source_type: string;
  independence_score: number;
  notes: string;
  evidence: string;
  verified_at: string | null;
  created_at: string;
}

export interface WebsiteRecommendationRecord {
  id: string;
  website_id: string;
  run_id: string;
  phase: '30d' | '60d' | '90d';
  priority: number;
  effort: string;
  title: string;
  affected_url: string;
  evidence: string;
  recommendation: string;
  reasoning: string;
  acceptance_criteria: string;
  is_ai_generated: boolean;
  status: 'open' | 'planned' | 'in_progress' | 'done' | 'dismissed';
  created_at: string;
  updated_at: string;
}

export interface MonitorScheduleRecord {
  id: string;
  website_id: string;
  user_id: string;
  scan_mode: ScanMode;
  interval_minutes: number;
  timezone: string;
  enabled: boolean;
  next_run_at: string;
  last_run_at: string | null;
  last_status: string;
  last_error: string;
  locked_by: string | null;
  locked_until: string | null;
  retry_count: number;
  max_retries: number;
  failure_count: number;
  notify_on_failure: boolean;
  created_at: string;
  updated_at: string;
}

export interface MonitorRunRecord {
  id: string;
  schedule_id: string;
  website_id: string;
  user_id: string;
  audit_run_id: string | null;
  status: 'running' | 'completed' | 'retrying' | 'failed' | 'skipped_quota' | 'cancelled';
  attempt: number;
  idempotency_key: string;
  error_message: string;
  started_at: string;
  completed_at: string | null;
}

export function ensureSeoIntelMigrations(db: DbAdapter): void {
  db.execRaw(`
    CREATE TABLE IF NOT EXISTS managed_websites (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      domain_id TEXT,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      primary_url TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      business_type TEXT NOT NULL DEFAULT 'website',
      status TEXT NOT NULL DEFAULT 'active',
      latest_scores_json TEXT NOT NULL DEFAULT '{}',
      last_scanned_at TEXT,
      last_audit_run_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_managed_websites_user ON managed_websites(user_id, status);

    CREATE TABLE IF NOT EXISTS website_business_profiles (
      website_id TEXT PRIMARY KEY,
      profile_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_competitors (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      url TEXT NOT NULL,
      selection_reason TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      last_audit_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_keywords (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      keyword TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'primary',
      intent TEXT NOT NULL DEFAULT 'informational',
      target_url TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'en',
      search_volume INTEGER,
      difficulty INTEGER,
      current_position INTEGER,
      ranking_url TEXT NOT NULL DEFAULT '',
      data_source TEXT NOT NULL DEFAULT 'manual',
      confidence TEXT NOT NULL DEFAULT 'unmeasured',
      observed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_crawl_jobs (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      scan_mode TEXT NOT NULL,
      target_url TEXT NOT NULL,
      status TEXT NOT NULL,
      page_limit INTEGER NOT NULL,
      max_depth INTEGER NOT NULL,
      pages_inspected INTEGER NOT NULL DEFAULT 0,
      pages_blocked INTEGER NOT NULL DEFAULT 0,
      pages_incomplete INTEGER NOT NULL DEFAULT 0,
      pages_discovered INTEGER NOT NULL DEFAULT 0,
      state_json TEXT NOT NULL DEFAULT '{}',
      cancel_requested INTEGER NOT NULL DEFAULT 0,
      error_message TEXT NOT NULL DEFAULT '',
      warnings_json TEXT NOT NULL DEFAULT '[]',
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_crawl_pages (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      website_id TEXT NOT NULL,
      url TEXT NOT NULL,
      canonical_url TEXT NOT NULL DEFAULT '',
      status_code INTEGER NOT NULL,
      page_json TEXT NOT NULL,
      crawl_depth INTEGER NOT NULL DEFAULT 0,
      fetched_at TEXT NOT NULL,
      FOREIGN KEY (job_id) REFERENCES website_crawl_jobs(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_crawl_pages_job ON website_crawl_pages(job_id);

    CREATE TABLE IF NOT EXISTS website_audit_runs (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      job_id TEXT,
      security_job_id TEXT,
      scan_mode TEXT NOT NULL,
      scores_json TEXT NOT NULL DEFAULT '{}',
      score_explanations_json TEXT NOT NULL DEFAULT '{}',
      summary_json TEXT NOT NULL DEFAULT '{}',
      limitations_json TEXT NOT NULL DEFAULT '[]',
      providers_used_json TEXT NOT NULL DEFAULT '[]',
      app_version TEXT NOT NULL DEFAULT '0.1.0',
      created_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_audit_findings (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      rule_id TEXT NOT NULL,
      discipline TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      affected_url TEXT NOT NULL,
      title TEXT NOT NULL,
      evidence TEXT NOT NULL DEFAULT '',
      explanation TEXT NOT NULL DEFAULT '',
      business_impact TEXT NOT NULL DEFAULT '',
      recommended_fix TEXT NOT NULL DEFAULT '',
      verification_method TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      effort TEXT NOT NULL DEFAULT 'medium',
      priority_score INTEGER NOT NULL DEFAULT 50,
      is_ai_generated INTEGER NOT NULL DEFAULT 0,
      fingerprint TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES website_audit_runs(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_audit_findings_website ON website_audit_findings(website_id, run_id, severity);

    CREATE TABLE IF NOT EXISTS website_ai_visibility_tests (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      metrics_json TEXT NOT NULL DEFAULT '{}',
      providers_used_json TEXT NOT NULL DEFAULT '[]',
      queries_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_ai_visibility_observations (
      id TEXT PRIMARY KEY,
      test_id TEXT NOT NULL,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      query_text TEXT NOT NULL,
      topic TEXT NOT NULL,
      intent TEXT NOT NULL,
      observation_type TEXT NOT NULL,
      platform TEXT NOT NULL,
      model TEXT NOT NULL,
      brand_mentioned INTEGER NOT NULL DEFAULT 0,
      website_cited INTEGER NOT NULL DEFAULT 0,
      cited_urls_json TEXT NOT NULL DEFAULT '[]',
      competitors_mentioned_json TEXT NOT NULL DEFAULT '[]',
      response_excerpt TEXT NOT NULL DEFAULT '',
      missing_info TEXT NOT NULL DEFAULT '',
      recommendation TEXT NOT NULL DEFAULT '',
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (test_id) REFERENCES website_ai_visibility_tests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_backlink_observations (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      source_url TEXT NOT NULL,
      target_url TEXT NOT NULL,
      anchor_text TEXT NOT NULL DEFAULT '',
      rel_attr TEXT NOT NULL DEFAULT '',
      status_code INTEGER,
      link_status TEXT NOT NULL DEFAULT 'prospect',
      source_type TEXT NOT NULL DEFAULT 'manual',
      independence_score REAL NOT NULL DEFAULT 0.7,
      notes TEXT NOT NULL DEFAULT '',
      evidence TEXT NOT NULL DEFAULT '',
      verified_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_recommendations (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      run_id TEXT NOT NULL,
      phase TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 50,
      effort TEXT NOT NULL DEFAULT 'medium',
      title TEXT NOT NULL,
      affected_url TEXT NOT NULL,
      evidence TEXT NOT NULL DEFAULT '',
      recommendation TEXT NOT NULL DEFAULT '',
      reasoning TEXT NOT NULL DEFAULT '',
      acceptance_criteria TEXT NOT NULL DEFAULT '',
      is_ai_generated INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS website_audit_reports (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      run_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      format TEXT NOT NULL,
      title TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      extension TEXT NOT NULL,
      content_text TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS seo_intel_settings (
      id TEXT PRIMARY KEY,
      settings_json TEXT NOT NULL DEFAULT '{}',
      pagespeed_api_key_enc TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS website_usage_counters (
      user_id TEXT NOT NULL,
      period_key TEXT NOT NULL,
      metric_key TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, period_key, metric_key)
    );

    CREATE TABLE IF NOT EXISTS website_monitor_schedules (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      scan_mode TEXT NOT NULL DEFAULT 'standard_seo',
      interval_minutes INTEGER NOT NULL DEFAULT 1440,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      enabled INTEGER NOT NULL DEFAULT 1,
      next_run_at TEXT NOT NULL,
      last_run_at TEXT,
      last_status TEXT NOT NULL DEFAULT 'idle',
      last_error TEXT NOT NULL DEFAULT '',
      locked_by TEXT,
      locked_until TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      max_retries INTEGER NOT NULL DEFAULT 2,
      failure_count INTEGER NOT NULL DEFAULT 0,
      notify_on_failure INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_monitor_schedules_due ON website_monitor_schedules(enabled, next_run_at);

    CREATE TABLE IF NOT EXISTS website_monitor_runs (
      id TEXT PRIMARY KEY,
      schedule_id TEXT NOT NULL,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      audit_run_id TEXT,
      status TEXT NOT NULL,
      attempt INTEGER NOT NULL DEFAULT 1,
      idempotency_key TEXT NOT NULL UNIQUE,
      error_message TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      completed_at TEXT,
      FOREIGN KEY (schedule_id) REFERENCES website_monitor_schedules(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_monitor_runs_schedule ON website_monitor_runs(schedule_id, started_at DESC);
  `);

  const existing = db.queryOne('SELECT id FROM seo_intel_settings WHERE id = ? LIMIT 1', ['default']);
  if (!existing) {
    const now = new Date().toISOString();
    db.runStmt(
      'INSERT INTO seo_intel_settings (id, settings_json, pagespeed_api_key_enc, updated_at) VALUES (?, ?, ?, ?)',
      [
        'default',
        JSON.stringify({
          crawler_enabled: true,
          global_max_pages_per_audit: 50,
          global_max_depth: 4,
          crawl_timeout_ms: 8000,
          crawl_delay_ms: 150,
          max_concurrent_jobs: 2,
          default_scan_mode: 'standard_seo',
          report_retention_days: 90,
          seo_module_enabled: true,
          aeo_module_enabled: true,
          geo_module_enabled: true,
          ai_visibility_module_enabled: true,
          competitor_module_enabled: true,
          backlink_module_enabled: true,
          local_seo_module_enabled: true,
          scheduled_monitoring_enabled: false,
        }),
        '',
        now,
      ]
    );
  }

  // Additive tables for official authority metrics providers, TTL cache, and DNS/TLS/RDAP snapshots
  db.execRaw(`
    CREATE TABLE IF NOT EXISTS seo_authority_providers (
      provider_key TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      api_key_enc TEXT NOT NULL DEFAULT '',
      base_url TEXT NOT NULL,
      use_free_endpoint INTEGER NOT NULL DEFAULT 0,
      cache_ttl_hours INTEGER NOT NULL DEFAULT 72,
      daily_limit INTEGER NOT NULL DEFAULT 50,
      last_tested_at TEXT,
      last_status TEXT NOT NULL DEFAULT 'not_configured',
      last_error TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS domain_intel_cache (
      cache_key TEXT PRIMARY KEY,
      domain TEXT NOT NULL,
      provider TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      retrieved_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_domain_intel_cache_exp ON domain_intel_cache(expires_at);

    CREATE TABLE IF NOT EXISTS domain_infra_snapshots (
      id TEXT PRIMARY KEY,
      website_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      domain TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      observed_at TEXT NOT NULL,
      FOREIGN KEY (website_id) REFERENCES managed_websites(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_domain_infra_site ON domain_infra_snapshots(website_id, observed_at DESC);
  `);

  const seedNow = new Date().toISOString();
  for (const key of ['moz', 'ahrefs', 'majestic'] as const) {
    const def = AUTHORITY_PROVIDER_DEFAULTS[key];
    db.runStmt(
      `INSERT OR IGNORE INTO seo_authority_providers
        (provider_key, enabled, api_key_enc, base_url, use_free_endpoint, cache_ttl_hours, daily_limit, last_status, last_error, updated_at)
       VALUES (?, 0, '', ?, ?, ?, ?, 'not_configured', '', ?)`,
      [key, def.base_url, def.use_free_endpoint ? 1 : 0, def.cache_ttl_hours ?? 72, def.daily_limit ?? 50, seedNow]
    );
  }
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function extractDomainFromUrl(rawUrl: string): { primaryUrl: string; domain: string } {
  const trimmed = rawUrl.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const u = new URL(withScheme);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  const domain = u.hostname.toLowerCase().replace(/^www\./, '');
  u.hash = '';
  return { primaryUrl: u.toString(), domain };
}

export class WebsiteIntelStore {
  constructor(private readonly db: DbAdapter) {}

  // ---- Usage Counters (Daily/Monthly) ----
  getUsageCounter(userId: string, metricKey: string, periodType: 'daily' | 'monthly' = 'monthly'): number {
    const now = new Date();
    const periodKey =
      periodType === 'daily'
        ? now.toISOString().slice(0, 10)
        : now.toISOString().slice(0, 7);
    const row = this.db.queryOne(
      'SELECT count FROM website_usage_counters WHERE user_id = ? AND period_key = ? AND metric_key = ? LIMIT 1',
      [userId, periodKey, metricKey]
    );
    return Number(row?.count ?? 0);
  }

  incrementUsageCounter(userId: string, metricKey: string, delta = 1, periodType: 'daily' | 'monthly' = 'monthly'): number {
    const now = new Date();
    const periodKey =
      periodType === 'daily'
        ? now.toISOString().slice(0, 10)
        : now.toISOString().slice(0, 7);
    const existing = this.db.queryOne(
      'SELECT count FROM website_usage_counters WHERE user_id = ? AND period_key = ? AND metric_key = ? LIMIT 1',
      [userId, periodKey, metricKey]
    );
    if (existing) {
      const next = Number(existing.count) + delta;
      this.db.runStmt(
        'UPDATE website_usage_counters SET count = ? WHERE user_id = ? AND period_key = ? AND metric_key = ?',
        [next, userId, periodKey, metricKey]
      );
      return next;
    }
    this.db.runStmt(
      'INSERT INTO website_usage_counters (user_id, period_key, metric_key, count) VALUES (?, ?, ?, ?)',
      [userId, periodKey, metricKey, delta]
    );
    return delta;
  }

  countRegisteredWebsites(userId: string): number {
    const row = this.db.queryOne(
      `SELECT COUNT(*) AS cnt FROM managed_websites WHERE user_id = ? AND status = 'active'`,
      [userId]
    );
    return Number(row?.cnt ?? 0);
  }

  countDistinctScannedWebsites(userId: string, periodType: 'daily' | 'monthly' = 'monthly'): number {
    const prefix = periodType === 'daily' ? new Date().toISOString().slice(0, 10) : new Date().toISOString().slice(0, 7);
    const row = this.db.queryOne(
      `SELECT COUNT(DISTINCT website_id) AS cnt FROM website_audit_runs WHERE user_id = ? AND substr(created_at, 1, ?) = ?`,
      [userId, prefix.length, prefix]
    );
    return Number(row?.cnt ?? 0);
  }

  countActiveCrawlJobs(userId: string): number {
    const row = this.db.queryOne(
      `SELECT COUNT(*) AS cnt FROM website_crawl_jobs WHERE user_id = ? AND status IN ('pending', 'running')`,
      [userId]
    );
    return Number(row?.cnt ?? 0);
  }

  // ---- Admin Settings ----
  getSettings(): SeoIntelSettingsRecord {
    const row = this.db.queryOne('SELECT * FROM seo_intel_settings WHERE id = ? LIMIT 1', ['default']);
    const data = safeJson<Partial<SeoIntelSettingsRecord>>(row?.settings_json, {});
    const enc = String(row?.pagespeed_api_key_enc || '');
    const dec = enc ? decryptSecret(enc) : '';
    return {
      crawler_enabled: data.crawler_enabled !== false,
      global_max_pages_per_audit: Number(data.global_max_pages_per_audit ?? 50),
      global_max_depth: Number(data.global_max_depth ?? 4),
      crawl_timeout_ms: Number(data.crawl_timeout_ms ?? 8000),
      crawl_delay_ms: Number(data.crawl_delay_ms ?? 150),
      max_concurrent_jobs: Number(data.max_concurrent_jobs ?? 2),
      default_scan_mode: (data.default_scan_mode as ScanMode) || 'standard_seo',
      report_retention_days: Number(data.report_retention_days ?? 90),
      seo_module_enabled: data.seo_module_enabled !== false,
      aeo_module_enabled: data.aeo_module_enabled !== false,
      geo_module_enabled: data.geo_module_enabled !== false,
      ai_visibility_module_enabled: data.ai_visibility_module_enabled !== false,
      competitor_module_enabled: data.competitor_module_enabled !== false,
      backlink_module_enabled: data.backlink_module_enabled !== false,
      local_seo_module_enabled: data.local_seo_module_enabled !== false,
      scheduled_monitoring_enabled: Boolean(data.scheduled_monitoring_enabled),
      pagespeed_api_key_masked: dec ? maskSecret(dec) : '',
      has_pagespeed_api_key: Boolean(dec),
      updated_at: String(row?.updated_at || new Date().toISOString()),
    };
  }

  getPageSpeedApiKeyServerOnly(): string {
    const row = this.db.queryOne('SELECT pagespeed_api_key_enc FROM seo_intel_settings WHERE id = ? LIMIT 1', ['default']);
    const enc = String(row?.pagespeed_api_key_enc || '');
    return enc ? decryptSecret(enc) : '';
  }

  updateSettings(patch: Partial<SeoIntelSettingsRecord> & { pagespeed_api_key?: string }): SeoIntelSettingsRecord {
    const current = this.getSettings();
    const merged = {
      crawler_enabled: patch.crawler_enabled ?? current.crawler_enabled,
      global_max_pages_per_audit: Math.max(1, Math.min(2000, Number(patch.global_max_pages_per_audit ?? current.global_max_pages_per_audit))),
      global_max_depth: Math.max(0, Math.min(10, Number(patch.global_max_depth ?? current.global_max_depth))),
      crawl_timeout_ms: Math.max(2000, Math.min(25000, Number(patch.crawl_timeout_ms ?? current.crawl_timeout_ms))),
      crawl_delay_ms: Math.max(0, Math.min(2000, Number(patch.crawl_delay_ms ?? current.crawl_delay_ms))),
      max_concurrent_jobs: Math.max(1, Math.min(10, Number(patch.max_concurrent_jobs ?? current.max_concurrent_jobs))),
      default_scan_mode: patch.default_scan_mode ?? current.default_scan_mode,
      report_retention_days: Math.max(7, Math.min(3650, Number(patch.report_retention_days ?? current.report_retention_days))),
      seo_module_enabled: patch.seo_module_enabled ?? current.seo_module_enabled,
      aeo_module_enabled: patch.aeo_module_enabled ?? current.aeo_module_enabled,
      geo_module_enabled: patch.geo_module_enabled ?? current.geo_module_enabled,
      ai_visibility_module_enabled: patch.ai_visibility_module_enabled ?? current.ai_visibility_module_enabled,
      competitor_module_enabled: patch.competitor_module_enabled ?? current.competitor_module_enabled,
      backlink_module_enabled: patch.backlink_module_enabled ?? current.backlink_module_enabled,
      local_seo_module_enabled: patch.local_seo_module_enabled ?? current.local_seo_module_enabled,
      scheduled_monitoring_enabled: patch.scheduled_monitoring_enabled ?? current.scheduled_monitoring_enabled,
    };
    const now = new Date().toISOString();
    if (patch.pagespeed_api_key !== undefined) {
      const enc = patch.pagespeed_api_key.trim() ? encryptSecret(patch.pagespeed_api_key.trim()) : '';
      this.db.runStmt(
        'UPDATE seo_intel_settings SET settings_json = ?, pagespeed_api_key_enc = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(merged), enc, now, 'default']
      );
    } else {
      this.db.runStmt(
        'UPDATE seo_intel_settings SET settings_json = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(merged), now, 'default']
      );
    }
    return this.getSettings();
  }

  // ---- Managed Websites CRUD ----
  private hydrateWebsite(row: Record<string, unknown>): ManagedWebsiteRecord {
    const profRow = this.db.queryOne(
      'SELECT profile_json FROM website_business_profiles WHERE website_id = ? LIMIT 1',
      [row.id]
    );
    return {
      id: String(row.id),
      user_id: String(row.user_id),
      domain_id: row.domain_id ? String(row.domain_id) : null,
      name: String(row.name),
      domain: String(row.domain),
      primary_url: String(row.primary_url),
      category: String(row.category || 'general'),
      business_type: String(row.business_type || 'website'),
      status: (row.status === 'archived' ? 'archived' : 'active'),
      latest_scores: safeJson<Record<string, number | null>>(row.latest_scores_json, {}),
      last_scanned_at: row.last_scanned_at ? String(row.last_scanned_at) : null,
      last_audit_run_id: row.last_audit_run_id ? String(row.last_audit_run_id) : null,
      profile: safeJson<WebsiteBusinessProfile>(profRow?.profile_json, {}),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  createWebsite(userId: string, input: {
    name: string;
    primary_url: string;
    category?: string;
    business_type?: string;
    domain_id?: string | null;
    profile?: WebsiteBusinessProfile;
  }): ManagedWebsiteRecord {
    const { primaryUrl, domain } = extractDomainFromUrl(input.primary_url);
    const id = makeId('web');
    const now = new Date().toISOString();
    const name = input.name.trim() || domain;
    this.db.runStmt(
      `INSERT INTO managed_websites
        (id, user_id, domain_id, name, domain, primary_url, category, business_type, status, latest_scores_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', '{}', ?, ?)`,
      [id, userId, input.domain_id || null, name, domain, primaryUrl, input.category?.trim() || 'general', input.business_type?.trim() || 'website', now, now]
    );
    const defaultProfile: WebsiteBusinessProfile = {
      business_name: name,
      organization_entity: { brand_name: name, official_url: primaryUrl },
      ...(input.profile ?? {}),
    };
    this.db.runStmt(
      'INSERT INTO website_business_profiles (website_id, profile_json, updated_at) VALUES (?, ?, ?)',
      [id, JSON.stringify(defaultProfile), now]
    );
    return this.getWebsiteById(id)!;
  }

  listWebsitesByUser(userId: string, includeArchived = false): ManagedWebsiteRecord[] {
    const rows = includeArchived
      ? this.db.queryAll('SELECT * FROM managed_websites WHERE user_id = ? ORDER BY updated_at DESC', [userId])
      : this.db.queryAll(`SELECT * FROM managed_websites WHERE user_id = ? AND status = 'active' ORDER BY updated_at DESC`, [userId]);
    return rows.map((r) => this.hydrateWebsite(r));
  }

  listAllWebsitesAdmin(limit = 200): ManagedWebsiteRecord[] {
    const rows = this.db.queryAll('SELECT * FROM managed_websites ORDER BY updated_at DESC LIMIT ?', [Math.min(500, Math.max(1, limit))]);
    return rows.map((r) => this.hydrateWebsite(r));
  }

  getWebsiteById(websiteId: string, ownerUserId?: string): ManagedWebsiteRecord | null {
    const row = ownerUserId
      ? this.db.queryOne('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [websiteId, ownerUserId])
      : this.db.queryOne('SELECT * FROM managed_websites WHERE id = ? LIMIT 1', [websiteId]);
    return row ? this.hydrateWebsite(row) : null;
  }

  updateWebsite(websiteId: string, userId: string, patch: {
    name?: string;
    primary_url?: string;
    category?: string;
    business_type?: string;
    status?: 'active' | 'archived';
    domain_id?: string | null;
  }): ManagedWebsiteRecord | null {
    const existing = this.getWebsiteById(websiteId, userId);
    if (!existing) return null;
    let primaryUrl = existing.primary_url;
    let domain = existing.domain;
    if (patch.primary_url) {
      const parsed = extractDomainFromUrl(patch.primary_url);
      primaryUrl = parsed.primaryUrl;
      domain = parsed.domain;
    }
    const now = new Date().toISOString();
    this.db.runStmt(
      `UPDATE managed_websites
       SET name = ?, domain = ?, primary_url = ?, category = ?, business_type = ?, status = ?, domain_id = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        patch.name?.trim() || existing.name,
        domain,
        primaryUrl,
        patch.category?.trim() || existing.category,
        patch.business_type?.trim() || existing.business_type,
        patch.status ?? existing.status,
        patch.domain_id !== undefined ? patch.domain_id : existing.domain_id,
        now,
        websiteId,
        userId,
      ]
    );
    return this.getWebsiteById(websiteId, userId);
  }

  updateWebsiteProfile(websiteId: string, userId: string, profile: WebsiteBusinessProfile): ManagedWebsiteRecord | null {
    const existing = this.getWebsiteById(websiteId, userId);
    if (!existing) return null;
    const merged: WebsiteBusinessProfile = { ...existing.profile, ...profile };
    const now = new Date().toISOString();
    const hasProf = this.db.queryOne('SELECT website_id FROM website_business_profiles WHERE website_id = ? LIMIT 1', [websiteId]);
    if (hasProf) {
      this.db.runStmt('UPDATE website_business_profiles SET profile_json = ?, updated_at = ? WHERE website_id = ?', [
        JSON.stringify(merged),
        now,
        websiteId,
      ]);
    } else {
      this.db.runStmt('INSERT INTO website_business_profiles (website_id, profile_json, updated_at) VALUES (?, ?, ?)', [
        websiteId,
        JSON.stringify(merged),
        now,
      ]);
    }
    this.db.runStmt('UPDATE managed_websites SET updated_at = ? WHERE id = ?', [now, websiteId]);
    return this.getWebsiteById(websiteId, userId);
  }

  deleteWebsite(websiteId: string, userId: string): boolean {
    const existing = this.getWebsiteById(websiteId, userId);
    if (!existing) return false;
    this.db.runStmt('DELETE FROM managed_websites WHERE id = ? AND user_id = ?', [websiteId, userId]);
    return true;
  }

  // ---- Crawl Jobs ----
  private hydrateCrawlJob(row: Record<string, unknown>): CrawlJobRecord {
    return {
      id: String(row.id),
      website_id: String(row.website_id),
      user_id: String(row.user_id),
      scan_mode: String(row.scan_mode) as ScanMode,
      target_url: String(row.target_url),
      status: String(row.status) as CrawlJobRecord['status'],
      page_limit: Number(row.page_limit),
      max_depth: Number(row.max_depth),
      pages_inspected: Number(row.pages_inspected),
      pages_blocked: Number(row.pages_blocked),
      pages_incomplete: Number(row.pages_incomplete),
      pages_discovered: Number(row.pages_discovered),
      state: safeJson<CrawlStateSnapshot>(row.state_json, {
        queue: [],
        visited: [],
        blocked_urls: [],
        incomplete_urls: [],
        discovered_urls: [],
        sitemap_urls: [],
        robots: { fetched: false, status: 0, disallow_paths: [], allow_paths: [], sitemaps: [], raw_excerpt: '' },
        indexnow_detected: false,
        broken_links_sample: [],
      }),
      cancel_requested: Boolean(row.cancel_requested),
      error_message: String(row.error_message || ''),
      warnings: safeJson<string[]>(row.warnings_json, []),
      started_at: row.started_at ? String(row.started_at) : null,
      completed_at: row.completed_at ? String(row.completed_at) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  createCrawlJob(params: {
    website_id: string;
    user_id: string;
    scan_mode: ScanMode;
    target_url: string;
    page_limit: number;
    max_depth: number;
  }): CrawlJobRecord {
    const id = makeId('crawl');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_crawl_jobs
        (id, website_id, user_id, scan_mode, target_url, status, page_limit, max_depth, state_json, warnings_json, started_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'running', ?, ?, '{}', '[]', ?, ?, ?)`,
      [id, params.website_id, params.user_id, params.scan_mode, params.target_url, params.page_limit, params.max_depth, now, now, now]
    );
    return this.getCrawlJobById(id)!;
  }

  getCrawlJobById(jobId: string, ownerUserId?: string): CrawlJobRecord | null {
    const row = ownerUserId
      ? this.db.queryOne('SELECT * FROM website_crawl_jobs WHERE id = ? AND user_id = ? LIMIT 1', [jobId, ownerUserId])
      : this.db.queryOne('SELECT * FROM website_crawl_jobs WHERE id = ? LIMIT 1', [jobId]);
    return row ? this.hydrateCrawlJob(row) : null;
  }

  isCrawlCancelRequested(jobId: string): boolean {
    const row = this.db.queryOne('SELECT cancel_requested FROM website_crawl_jobs WHERE id = ? LIMIT 1', [jobId]);
    return Boolean(row?.cancel_requested);
  }

  requestCancelCrawlJob(jobId: string, userId: string): CrawlJobRecord | null {
    const job = this.getCrawlJobById(jobId, userId);
    if (!job) return null;
    const now = new Date().toISOString();
    this.db.runStmt(
      `UPDATE website_crawl_jobs SET cancel_requested = 1, status = CASE WHEN status IN ('pending','running') THEN 'cancelled' ELSE status END, updated_at = ? WHERE id = ?`,
      [now, jobId]
    );
    return this.getCrawlJobById(jobId, userId);
  }

  saveCrawlJobResult(jobId: string, update: {
    status: CrawlJobRecord['status'];
    pages_inspected: number;
    pages_blocked: number;
    pages_incomplete: number;
    pages_discovered: number;
    state: CrawlStateSnapshot;
    warnings: string[];
    error_message?: string;
    pages?: CrawledPageData[];
  }): void {
    const now = new Date().toISOString();
    const isTerminal = ['completed', 'completed_with_warnings', 'failed', 'cancelled'].includes(update.status);
    this.db.runStmt(
      `UPDATE website_crawl_jobs
       SET status = ?, pages_inspected = ?, pages_blocked = ?, pages_incomplete = ?, pages_discovered = ?,
           state_json = ?, warnings_json = ?, error_message = ?, completed_at = ?, updated_at = ?
       WHERE id = ?`,
      [
        update.status,
        update.pages_inspected,
        update.pages_blocked,
        update.pages_incomplete,
        update.pages_discovered,
        JSON.stringify(update.state),
        JSON.stringify(update.warnings),
        update.error_message || '',
        isTerminal ? now : null,
        now,
        jobId,
      ]
    );
    if (update.pages && update.pages.length > 0) {
      const job = this.getCrawlJobById(jobId);
      if (job) {
        this.db.runStmt('DELETE FROM website_crawl_pages WHERE job_id = ?', [jobId]);
        for (const p of update.pages) {
          this.db.runStmt(
            `INSERT INTO website_crawl_pages (id, job_id, website_id, url, canonical_url, status_code, page_json, crawl_depth, fetched_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [makeId('pg'), jobId, job.website_id, p.url, p.canonical_url, p.status_code, JSON.stringify(p), p.crawl_depth, p.fetched_at]
          );
        }
      }
    }
  }

  getCrawlPages(jobId: string): CrawledPageData[] {
    const rows = this.db.queryAll('SELECT page_json FROM website_crawl_pages WHERE job_id = ? ORDER BY crawl_depth ASC, fetched_at ASC', [jobId]);
    return rows.map((r) => safeJson<CrawledPageData | null>(r.page_json, null)).filter((p): p is CrawledPageData => p !== null);
  }

  listCrawlJobsByWebsite(websiteId: string, userId: string): CrawlJobRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_crawl_jobs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 40',
      [websiteId, userId]
    );
    return rows.map((r) => this.hydrateCrawlJob(r));
  }

  listAllCrawlJobsAdmin(limit = 100): CrawlJobRecord[] {
    const rows = this.db.queryAll('SELECT * FROM website_crawl_jobs ORDER BY created_at DESC LIMIT ?', [Math.min(300, limit)]);
    return rows.map((r) => this.hydrateCrawlJob(r));
  }

  // ---- Audit Runs, Findings & Recommendations ----
  saveAuditRun(params: {
    website_id: string;
    user_id: string;
    job_id: string | null;
    security_job_id?: string | null;
    scan_mode: string;
    output: AuditEngineOutput;
    providers_used: string[];
    app_version: string;
  }): AuditRunRecord {
    const runId = makeId('arun');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_audit_runs
        (id, website_id, user_id, job_id, security_job_id, scan_mode, scores_json, score_explanations_json, summary_json, limitations_json, providers_used_json, app_version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        runId,
        params.website_id,
        params.user_id,
        params.job_id,
        params.security_job_id || null,
        params.scan_mode,
        JSON.stringify(params.output.scores),
        JSON.stringify(params.output.score_explanations),
        JSON.stringify(params.output.summary),
        JSON.stringify(params.output.limitations),
        JSON.stringify(params.providers_used),
        params.app_version,
        now,
      ]
    );

    for (const f of params.output.findings) {
      this.insertFinding(runId, params.website_id, params.user_id, f, now);
    }

    for (const r of params.output.recommendations) {
      this.db.runStmt(
        `INSERT INTO website_recommendations
          (id, website_id, run_id, phase, priority, effort, title, affected_url, evidence, recommendation, reasoning, acceptance_criteria, is_ai_generated, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
        [
          makeId('rec'),
          params.website_id,
          runId,
          r.phase,
          r.priority,
          r.effort,
          r.title,
          r.affected_url,
          r.evidence,
          r.recommendation,
          r.reasoning,
          r.acceptance_criteria,
          r.is_ai_generated ? 1 : 0,
          now,
          now,
        ]
      );
    }

    this.db.runStmt(
      'UPDATE managed_websites SET latest_scores_json = ?, last_scanned_at = ?, last_audit_run_id = ?, updated_at = ? WHERE id = ?',
      [JSON.stringify(params.output.scores), now, runId, now, params.website_id]
    );

    return this.getAuditRunById(runId)!;
  }

  private insertFinding(runId: string, websiteId: string, userId: string, f: AuditFindingDraft, now: string): void {
    this.db.runStmt(
      `INSERT INTO website_audit_findings
        (id, run_id, website_id, user_id, rule_id, discipline, category, severity, affected_url, title, evidence, explanation, business_impact, recommended_fix, verification_method, status, effort, priority_score, is_ai_generated, fingerprint, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?)`,
      [
        makeId('fnd'),
        runId,
        websiteId,
        userId,
        f.rule_id,
        f.discipline,
        f.category,
        f.severity,
        f.affected_url,
        f.title,
        f.evidence,
        f.explanation,
        f.business_impact,
        f.recommended_fix,
        f.verification_method,
        f.effort,
        f.priority_score,
        f.is_ai_generated ? 1 : 0,
        f.fingerprint,
        now,
        now,
      ]
    );
  }

  private hydrateAuditRun(row: Record<string, unknown>): AuditRunRecord {
    return {
      id: String(row.id),
      website_id: String(row.website_id),
      user_id: String(row.user_id),
      job_id: row.job_id ? String(row.job_id) : null,
      security_job_id: row.security_job_id ? String(row.security_job_id) : null,
      scan_mode: String(row.scan_mode),
      scores: safeJson<Record<string, number | null>>(row.scores_json, {}),
      score_explanations: safeJson<Record<string, unknown>>(row.score_explanations_json, {}),
      summary: safeJson<Record<string, unknown>>(row.summary_json, {}),
      limitations: safeJson<string[]>(row.limitations_json, []),
      providers_used: safeJson<string[]>(row.providers_used_json, []),
      app_version: String(row.app_version || '0.1.0'),
      created_at: String(row.created_at),
    };
  }

  getAuditRunById(runId: string, ownerUserId?: string): AuditRunRecord | null {
    const row = ownerUserId
      ? this.db.queryOne('SELECT * FROM website_audit_runs WHERE id = ? AND user_id = ? LIMIT 1', [runId, ownerUserId])
      : this.db.queryOne('SELECT * FROM website_audit_runs WHERE id = ? LIMIT 1', [runId]);
    return row ? this.hydrateAuditRun(row) : null;
  }

  listAuditRunsByWebsite(websiteId: string, userId: string): AuditRunRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_audit_runs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 50',
      [websiteId, userId]
    );
    return rows.map((r) => this.hydrateAuditRun(r));
  }

  listAllAuditRunsAdmin(limit = 100): AuditRunRecord[] {
    const rows = this.db.queryAll('SELECT * FROM website_audit_runs ORDER BY created_at DESC LIMIT ?', [Math.min(300, limit)]);
    return rows.map((r) => this.hydrateAuditRun(r));
  }

  listFindings(params: {
    website_id: string;
    user_id: string;
    run_id?: string;
    discipline?: string;
    severity?: string;
    status?: string;
    search?: string;
  }): AuditFindingRecord[] {
    const where = ['website_id = ?', 'user_id = ?'];
    const args: unknown[] = [params.website_id, params.user_id];
    if (params.run_id) { where.push('run_id = ?'); args.push(params.run_id); }
    if (params.discipline && params.discipline !== 'all') { where.push('discipline = ?'); args.push(params.discipline); }
    if (params.severity && params.severity !== 'all') { where.push('severity = ?'); args.push(params.severity); }
    if (params.status && params.status !== 'all') { where.push('status = ?'); args.push(params.status); }
    if (params.search?.trim()) {
      where.push('(title LIKE ? OR affected_url LIKE ? OR rule_id LIKE ?)');
      const pat = `%${params.search.trim()}%`;
      args.push(pat, pat, pat);
    }
    const rows = this.db.queryAll(
      `SELECT * FROM website_audit_findings WHERE ${where.join(' AND ')} ORDER BY priority_score DESC, created_at DESC LIMIT 300`,
      args
    );
    return rows.map((r) => ({
      id: String(r.id),
      run_id: String(r.run_id),
      website_id: String(r.website_id),
      user_id: String(r.user_id),
      rule_id: String(r.rule_id),
      discipline: String(r.discipline),
      category: String(r.category),
      severity: String(r.severity),
      affected_url: String(r.affected_url),
      title: String(r.title),
      evidence: String(r.evidence || ''),
      explanation: String(r.explanation || ''),
      business_impact: String(r.business_impact || ''),
      recommended_fix: String(r.recommended_fix || ''),
      verification_method: String(r.verification_method || ''),
      status: String(r.status) as AuditFindingRecord['status'],
      effort: String(r.effort || 'medium'),
      priority_score: Number(r.priority_score || 50),
      is_ai_generated: Boolean(r.is_ai_generated),
      fingerprint: String(r.fingerprint),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  updateFindingStatus(findingId: string, userId: string, status: AuditFindingRecord['status']): boolean {
    const allowed: AuditFindingRecord['status'][] = ['open', 'planned', 'in_progress', 'fixed', 'verified', 'dismissed'];
    if (!allowed.includes(status)) throw new Error('Invalid finding status.');
    const row = this.db.queryOne('SELECT id FROM website_audit_findings WHERE id = ? AND user_id = ? LIMIT 1', [findingId, userId]);
    if (!row) return false;
    this.db.runStmt('UPDATE website_audit_findings SET status = ?, updated_at = ? WHERE id = ?', [status, new Date().toISOString(), findingId]);
    return true;
  }

  listRecommendations(websiteId: string, userId: string, runId?: string): WebsiteRecommendationRecord[] {
    const sql = runId
      ? `SELECT r.* FROM website_recommendations r JOIN managed_websites w ON w.id = r.website_id WHERE r.website_id = ? AND w.user_id = ? AND r.run_id = ? ORDER BY r.priority DESC`
      : `SELECT r.* FROM website_recommendations r JOIN managed_websites w ON w.id = r.website_id WHERE r.website_id = ? AND w.user_id = ? ORDER BY r.created_at DESC, r.priority DESC LIMIT 100`;
    const list = this.db.queryAll(sql, runId ? [websiteId, userId, runId] : [websiteId, userId]);
    return list.map((r) => ({
      id: String(r.id),
      website_id: String(r.website_id),
      run_id: String(r.run_id),
      phase: (String(r.phase) as '30d' | '60d' | '90d') || '30d',
      priority: Number(r.priority || 50),
      effort: String(r.effort || 'medium'),
      title: String(r.title),
      affected_url: String(r.affected_url),
      evidence: String(r.evidence || ''),
      recommendation: String(r.recommendation || ''),
      reasoning: String(r.reasoning || ''),
      acceptance_criteria: String(r.acceptance_criteria || ''),
      is_ai_generated: Boolean(r.is_ai_generated),
      status: String(r.status) as WebsiteRecommendationRecord['status'],
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  updateRecommendationStatus(recId: string, userId: string, status: WebsiteRecommendationRecord['status']): boolean {
    const row = this.db.queryOne(
      'SELECT r.id FROM website_recommendations r JOIN managed_websites w ON w.id = r.website_id WHERE r.id = ? AND w.user_id = ? LIMIT 1',
      [recId, userId]
    );
    if (!row) return false;
    this.db.runStmt('UPDATE website_recommendations SET status = ?, updated_at = ? WHERE id = ?', [status, new Date().toISOString(), recId]);
    return true;
  }

  // ---- Keywords ----
  addKeyword(websiteId: string, userId: string, input: Partial<WebsiteKeywordRecord> & { keyword: string }): WebsiteKeywordRecord {
    const id = makeId('kw');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_keywords
        (id, website_id, user_id, keyword, category, intent, target_url, country, language, search_volume, difficulty, current_position, ranking_url, data_source, confidence, observed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        websiteId,
        userId,
        input.keyword.trim(),
        input.category || 'primary',
        input.intent || 'informational',
        input.target_url || '',
        input.country || '',
        input.language || 'en',
        input.search_volume ?? null,
        input.difficulty ?? null,
        input.current_position ?? null,
        input.ranking_url || '',
        input.data_source || 'manual',
        input.confidence || 'unmeasured',
        input.observed_at || null,
        now,
      ]
    );
    return this.listKeywords(websiteId, userId).find((k) => k.id === id)!;
  }

  listKeywords(websiteId: string, userId: string): WebsiteKeywordRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_keywords WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC',
      [websiteId, userId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      website_id: String(r.website_id),
      user_id: String(r.user_id),
      keyword: String(r.keyword),
      category: String(r.category),
      intent: String(r.intent),
      target_url: String(r.target_url || ''),
      country: String(r.country || ''),
      language: String(r.language || 'en'),
      search_volume: r.search_volume !== null && r.search_volume !== undefined ? Number(r.search_volume) : null,
      difficulty: r.difficulty !== null && r.difficulty !== undefined ? Number(r.difficulty) : null,
      current_position: r.current_position !== null && r.current_position !== undefined ? Number(r.current_position) : null,
      ranking_url: String(r.ranking_url || ''),
      data_source: String(r.data_source || 'manual'),
      confidence: String(r.confidence || 'unmeasured'),
      observed_at: r.observed_at ? String(r.observed_at) : null,
      created_at: String(r.created_at),
    }));
  }

  deleteKeyword(keywordId: string, userId: string): boolean {
    const row = this.db.queryOne('SELECT id FROM website_keywords WHERE id = ? AND user_id = ? LIMIT 1', [keywordId, userId]);
    if (!row) return false;
    this.db.runStmt('DELETE FROM website_keywords WHERE id = ?', [keywordId]);
    return true;
  }

  // ---- Competitors ----
  addCompetitor(websiteId: string, userId: string, input: { name: string; url: string; selection_reason?: string; notes?: string }): WebsiteCompetitorRecord {
    const { primaryUrl, domain } = extractDomainFromUrl(input.url);
    const id = makeId('cmp');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_competitors (id, website_id, user_id, name, domain, url, selection_reason, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, websiteId, userId, input.name.trim() || domain, domain, primaryUrl, input.selection_reason || '', input.notes || '', now, now]
    );
    return this.listCompetitors(websiteId, userId).find((c) => c.id === id)!;
  }

  listCompetitors(websiteId: string, userId: string): WebsiteCompetitorRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_competitors WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC',
      [websiteId, userId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      website_id: String(r.website_id),
      user_id: String(r.user_id),
      name: String(r.name),
      domain: String(r.domain),
      url: String(r.url),
      selection_reason: String(r.selection_reason || ''),
      notes: String(r.notes || ''),
      last_audit: safeJson<Record<string, unknown> | null>(r.last_audit_json, null),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  updateCompetitorAudit(competitorId: string, userId: string, audit: Record<string, unknown>): void {
    this.db.runStmt(
      'UPDATE website_competitors SET last_audit_json = ?, updated_at = ? WHERE id = ? AND user_id = ?',
      [JSON.stringify(audit), new Date().toISOString(), competitorId, userId]
    );
  }

  deleteCompetitor(competitorId: string, userId: string): boolean {
    const row = this.db.queryOne('SELECT id FROM website_competitors WHERE id = ? AND user_id = ? LIMIT 1', [competitorId, userId]);
    if (!row) return false;
    this.db.runStmt('DELETE FROM website_competitors WHERE id = ?', [competitorId]);
    return true;
  }

  // ---- Backlinks & Reputation Evidence ----
  addBacklink(websiteId: string, userId: string, input: {
    source_url: string;
    target_url: string;
    anchor_text?: string;
    rel_attr?: string;
    link_status?: BacklinkEvidenceItem['link_status'];
    source_type?: string;
    independence_score?: number;
    notes?: string;
  }): WebsiteBacklinkRecord {
    const id = makeId('bl');
    const now = new Date().toISOString();
    const status = input.link_status || 'prospect';
    this.db.runStmt(
      `INSERT INTO website_backlink_observations
        (id, website_id, user_id, source_url, target_url, anchor_text, rel_attr, link_status, source_type, independence_score, notes, evidence, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)`,
      [
        id,
        websiteId,
        userId,
        input.source_url.trim(),
        input.target_url.trim(),
        input.anchor_text || '',
        input.rel_attr || '',
        status,
        input.source_type || 'manual',
        Math.max(0.1, Math.min(1, Number(input.independence_score ?? 0.7))),
        input.notes || '',
        now,
      ]
    );
    return this.listBacklinks(websiteId, userId).find((b) => b.id === id)!;
  }

  listBacklinks(websiteId: string, userId: string): WebsiteBacklinkRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_backlink_observations WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC',
      [websiteId, userId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      website_id: String(r.website_id),
      user_id: String(r.user_id),
      source_url: String(r.source_url),
      target_url: String(r.target_url),
      anchor_text: String(r.anchor_text || ''),
      rel_attr: String(r.rel_attr || ''),
      status_code: r.status_code !== null && r.status_code !== undefined ? Number(r.status_code) : null,
      link_status: String(r.link_status) as WebsiteBacklinkRecord['link_status'],
      source_type: String(r.source_type || 'manual'),
      independence_score: Number(r.independence_score ?? 0.7),
      notes: String(r.notes || ''),
      evidence: String(r.evidence || ''),
      verified_at: r.verified_at ? String(r.verified_at) : null,
      created_at: String(r.created_at),
    }));
  }

  updateBacklinkVerification(backlinkId: string, userId: string, result: {
    status_code: number | null;
    link_status: WebsiteBacklinkRecord['link_status'];
    anchor_text?: string;
    rel_attr?: string;
    evidence: string;
  }): WebsiteBacklinkRecord | null {
    const row = this.db.queryOne('SELECT id, website_id FROM website_backlink_observations WHERE id = ? AND user_id = ? LIMIT 1', [backlinkId, userId]);
    if (!row) return null;
    const now = new Date().toISOString();
    this.db.runStmt(
      `UPDATE website_backlink_observations
       SET status_code = ?, link_status = ?, anchor_text = COALESCE(NULLIF(?, ''), anchor_text), rel_attr = COALESCE(NULLIF(?, ''), rel_attr), evidence = ?, verified_at = ?
       WHERE id = ? AND user_id = ?`,
      [result.status_code, result.link_status, result.anchor_text || '', result.rel_attr || '', result.evidence, now, backlinkId, userId]
    );
    return this.listBacklinks(String(row.website_id), userId).find((b) => b.id === backlinkId) ?? null;
  }

  deleteBacklink(backlinkId: string, userId: string): boolean {
    const row = this.db.queryOne('SELECT id FROM website_backlink_observations WHERE id = ? AND user_id = ? LIMIT 1', [backlinkId, userId]);
    if (!row) return false;
    this.db.runStmt('DELETE FROM website_backlink_observations WHERE id = ?', [backlinkId]);
    return true;
  }

  // ---- AI Visibility ----
  saveAiVisibilityTest(params: {
    website_id: string;
    user_id: string;
    observations: VisibilityObservationResult[];
    metrics: VisibilityMetricsSummary;
    providers_used: string[];
  }): { id: string; created_at: string } {
    const testId = makeId('aiv');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_ai_visibility_tests (id, website_id, user_id, metrics_json, providers_used_json, queries_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [testId, params.website_id, params.user_id, JSON.stringify(params.metrics), JSON.stringify(params.providers_used), params.observations.length, now]
    );
    for (const o of params.observations) {
      this.db.runStmt(
        `INSERT INTO website_ai_visibility_observations
          (id, test_id, website_id, user_id, query_text, topic, intent, observation_type, platform, model, brand_mentioned, website_cited, cited_urls_json, competitors_mentioned_json, response_excerpt, missing_info, recommendation, error_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          makeId('obs'),
          testId,
          params.website_id,
          params.user_id,
          o.query,
          o.topic,
          o.intent,
          o.observation_type,
          o.platform,
          o.model,
          o.brand_mentioned ? 1 : 0,
          o.website_cited ? 1 : 0,
          JSON.stringify(o.cited_urls),
          JSON.stringify(o.competitors_mentioned),
          o.response_excerpt,
          o.missing_info,
          o.recommendation,
          o.error_message || '',
          o.created_at,
        ]
      );
    }
    return { id: testId, created_at: now };
  }

  listAiVisibilityTests(websiteId: string, userId: string): Array<{
    id: string;
    metrics: VisibilityMetricsSummary;
    providers_used: string[];
    queries_count: number;
    created_at: string;
    observations: VisibilityObservationResult[];
  }> {
    const tests = this.db.queryAll(
      'SELECT * FROM website_ai_visibility_tests WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20',
      [websiteId, userId]
    );
    return tests.map((t) => {
      const obsRows = this.db.queryAll(
        'SELECT * FROM website_ai_visibility_observations WHERE test_id = ? ORDER BY created_at ASC',
        [t.id]
      );
      return {
        id: String(t.id),
        metrics: safeJson<VisibilityMetricsSummary>(t.metrics_json, {
          total_queries: 0,
          actual_observed_count: 0,
          simulated_count: 0,
          unavailable_count: 0,
          brand_mention_rate: null,
          website_citation_rate: null,
          query_coverage_rate: 0,
          topic_visibility: [],
          competitor_mention_share: [],
          citation_url_distribution: [],
          formula_note: '',
        }),
        providers_used: safeJson<string[]>(t.providers_used_json, []),
        queries_count: Number(t.queries_count || 0),
        created_at: String(t.created_at),
        observations: obsRows.map((o) => ({
          query: String(o.query_text),
          topic: String(o.topic),
          intent: String(o.intent) as VisibilityObservationResult['intent'],
          observation_type: String(o.observation_type) as VisibilityObservationResult['observation_type'],
          platform: String(o.platform),
          model: String(o.model),
          brand_mentioned: Boolean(o.brand_mentioned),
          website_cited: Boolean(o.website_cited),
          cited_urls: safeJson<string[]>(o.cited_urls_json, []),
          competitors_mentioned: safeJson<string[]>(o.competitors_mentioned_json, []),
          response_excerpt: String(o.response_excerpt || ''),
          missing_info: String(o.missing_info || ''),
          recommendation: String(o.recommendation || ''),
          error_message: o.error_message ? String(o.error_message) : undefined,
          created_at: String(o.created_at),
        })),
      };
    });
  }

  // ---- Reports ----
  saveReport(params: {
    website_id: string;
    run_id: string;
    user_id: string;
    format: 'html' | 'json' | 'csv' | 'pdf_html';
    title: string;
    mime_type: string;
    extension: string;
    content_text: string;
    metadata?: Record<string, unknown>;
  }): { id: string; format: string; title: string; extension: string; created_at: string } {
    const id = makeId('rpt');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_audit_reports
        (id, website_id, run_id, user_id, format, title, mime_type, extension, content_text, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, params.website_id, params.run_id, params.user_id, params.format, params.title, params.mime_type, params.extension, params.content_text, JSON.stringify(params.metadata ?? {}), now]
    );
    return { id, format: params.format, title: params.title, extension: params.extension, created_at: now };
  }

  listReportsByWebsite(websiteId: string, userId: string): Array<{
    id: string; run_id: string; format: string; title: string; extension: string; size_bytes: number; created_at: string;
  }> {
    const rows = this.db.queryAll(
      'SELECT id, run_id, format, title, extension, length(content_text) AS size_bytes, created_at FROM website_audit_reports WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 50',
      [websiteId, userId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      run_id: String(r.run_id),
      format: String(r.format),
      title: String(r.title),
      extension: String(r.extension),
      size_bytes: Number(r.size_bytes || 0),
      created_at: String(r.created_at),
    }));
  }

  getReportById(reportId: string, ownerUserId?: string): {
    id: string; website_id: string; title: string; mime_type: string; extension: string; content_text: string; format: string; created_at: string;
  } | null {
    const row = ownerUserId
      ? this.db.queryOne('SELECT * FROM website_audit_reports WHERE id = ? AND user_id = ? LIMIT 1', [reportId, ownerUserId])
      : this.db.queryOne('SELECT * FROM website_audit_reports WHERE id = ? LIMIT 1', [reportId]);
    if (!row) return null;
    return {
      id: String(row.id),
      website_id: String(row.website_id),
      title: String(row.title),
      mime_type: String(row.mime_type),
      extension: String(row.extension),
      content_text: String(row.content_text),
      format: String(row.format),
      created_at: String(row.created_at),
    };
  }

  // ---- Admin Overview Analytics ----
  getAdminOverviewStats(): Record<string, unknown> {
    const count = (sql: string) => Number(this.db.queryOne(sql)?.cnt ?? 0);
    return {
      registered_websites: count(`SELECT COUNT(*) AS cnt FROM managed_websites WHERE status = 'active'`),
      archived_websites: count(`SELECT COUNT(*) AS cnt FROM managed_websites WHERE status = 'archived'`),
      verified_domains: count(`SELECT COUNT(*) AS cnt FROM website_domains WHERE status = 'verified'`),
      total_crawl_jobs: count('SELECT COUNT(*) AS cnt FROM website_crawl_jobs'),
      running_crawl_jobs: count(`SELECT COUNT(*) AS cnt FROM website_crawl_jobs WHERE status IN ('pending','running')`),
      total_audit_runs: count('SELECT COUNT(*) AS cnt FROM website_audit_runs'),
      total_pages_crawled: count('SELECT COUNT(*) AS cnt FROM website_crawl_pages'),
      total_open_findings: count(`SELECT COUNT(*) AS cnt FROM website_audit_findings WHERE status = 'open'`),
      total_ai_visibility_tests: count('SELECT COUNT(*) AS cnt FROM website_ai_visibility_tests'),
      total_keywords: count('SELECT COUNT(*) AS cnt FROM website_keywords'),
      total_competitors: count('SELECT COUNT(*) AS cnt FROM website_competitors'),
      total_backlink_observations: count('SELECT COUNT(*) AS cnt FROM website_backlink_observations'),
      verified_backlinks: count(`SELECT COUNT(*) AS cnt FROM website_backlink_observations WHERE link_status = 'verified_backlink'`),
      total_reports: count('SELECT COUNT(*) AS cnt FROM website_audit_reports'),
      recent_audits: this.listAllAuditRunsAdmin(10),
    };
  }

  listAllReportsAdmin(limit = 50): Array<{ id: string; website_id: string; format: string; title: string; created_at: string }> {
    const rows = this.db.queryAll(
      'SELECT id, website_id, format, title, created_at FROM website_audit_reports ORDER BY created_at DESC LIMIT ?',
      [Math.min(200, limit)]
    );
    return rows.map((r) => ({
      id: String(r.id),
      website_id: String(r.website_id),
      format: String(r.format),
      title: String(r.title),
      created_at: String(r.created_at),
    }));
  }

  // ---- Scheduled Monitoring Schedules & Execution Queue ----
  private hydrateMonitorSchedule(row: Record<string, unknown>): MonitorScheduleRecord {
    return {
      id: String(row.id),
      website_id: String(row.website_id),
      user_id: String(row.user_id),
      scan_mode: String(row.scan_mode || 'standard_seo') as ScanMode,
      interval_minutes: Number(row.interval_minutes || 1440),
      timezone: String(row.timezone || 'UTC'),
      enabled: Boolean(row.enabled),
      next_run_at: String(row.next_run_at),
      last_run_at: row.last_run_at ? String(row.last_run_at) : null,
      last_status: String(row.last_status || 'idle'),
      last_error: String(row.last_error || ''),
      locked_by: row.locked_by ? String(row.locked_by) : null,
      locked_until: row.locked_until ? String(row.locked_until) : null,
      retry_count: Number(row.retry_count || 0),
      max_retries: Number(row.max_retries ?? 2),
      failure_count: Number(row.failure_count || 0),
      notify_on_failure: Boolean(row.notify_on_failure),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  private hydrateMonitorRun(row: Record<string, unknown>): MonitorRunRecord {
    return {
      id: String(row.id),
      schedule_id: String(row.schedule_id),
      website_id: String(row.website_id),
      user_id: String(row.user_id),
      audit_run_id: row.audit_run_id ? String(row.audit_run_id) : null,
      status: String(row.status) as MonitorRunRecord['status'],
      attempt: Number(row.attempt || 1),
      idempotency_key: String(row.idempotency_key),
      error_message: String(row.error_message || ''),
      started_at: String(row.started_at),
      completed_at: row.completed_at ? String(row.completed_at) : null,
    };
  }

  countActiveMonitorSchedules(userId: string): number {
    const row = this.db.queryOne(
      'SELECT COUNT(*) AS cnt FROM website_monitor_schedules WHERE user_id = ? AND enabled = 1',
      [userId]
    );
    return Number(row?.cnt ?? 0);
  }

  createMonitorSchedule(params: {
    website_id: string;
    user_id: string;
    scan_mode: ScanMode;
    interval_minutes: number;
    timezone: string;
    enabled?: boolean;
    next_run_at: string;
    max_retries?: number;
    notify_on_failure?: boolean;
  }): MonitorScheduleRecord {
    const id = makeId('msch');
    const now = new Date().toISOString();
    const safeInterval = Math.max(15, Math.min(43200, Math.round(params.interval_minutes)));
    this.db.runStmt(
      `INSERT INTO website_monitor_schedules
        (id, website_id, user_id, scan_mode, interval_minutes, timezone, enabled, next_run_at, max_retries, notify_on_failure, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        params.website_id,
        params.user_id,
        params.scan_mode || 'standard_seo',
        safeInterval,
        params.timezone || 'UTC',
        params.enabled === false ? 0 : 1,
        params.next_run_at,
        Math.max(0, Math.min(5, Number(params.max_retries ?? 2))),
        params.notify_on_failure === false ? 0 : 1,
        now,
        now,
      ]
    );
    return this.getMonitorScheduleById(id)!;
  }

  getMonitorScheduleById(id: string, ownerUserId?: string): MonitorScheduleRecord | null {
    const row = ownerUserId
      ? this.db.queryOne('SELECT * FROM website_monitor_schedules WHERE id = ? AND user_id = ? LIMIT 1', [id, ownerUserId])
      : this.db.queryOne('SELECT * FROM website_monitor_schedules WHERE id = ? LIMIT 1', [id]);
    return row ? this.hydrateMonitorSchedule(row) : null;
  }

  listMonitorSchedulesByWebsite(websiteId: string, userId: string): MonitorScheduleRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_monitor_schedules WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC',
      [websiteId, userId]
    );
    return rows.map((r) => this.hydrateMonitorSchedule(r));
  }

  listAllMonitorSchedulesAdmin(limit = 100): MonitorScheduleRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_monitor_schedules ORDER BY updated_at DESC LIMIT ?',
      [Math.min(300, Math.max(1, limit))]
    );
    return rows.map((r) => this.hydrateMonitorSchedule(r));
  }

  updateMonitorSchedule(
    id: string,
    userId: string,
    patch: Partial<{
      scan_mode: ScanMode;
      interval_minutes: number;
      timezone: string;
      enabled: boolean;
      next_run_at: string;
      max_retries: number;
      notify_on_failure: boolean;
    }>
  ): MonitorScheduleRecord | null {
    const existing = this.getMonitorScheduleById(id, userId);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db.runStmt(
      `UPDATE website_monitor_schedules
       SET scan_mode = ?, interval_minutes = ?, timezone = ?, enabled = ?, next_run_at = ?, max_retries = ?, notify_on_failure = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        patch.scan_mode ?? existing.scan_mode,
        Math.max(15, Math.min(43200, Math.round(patch.interval_minutes ?? existing.interval_minutes))),
        patch.timezone ?? existing.timezone,
        (patch.enabled ?? existing.enabled) ? 1 : 0,
        patch.next_run_at ?? existing.next_run_at,
        Math.max(0, Math.min(5, Number(patch.max_retries ?? existing.max_retries))),
        (patch.notify_on_failure ?? existing.notify_on_failure) ? 1 : 0,
        now,
        id,
        userId,
      ]
    );
    return this.getMonitorScheduleById(id, userId);
  }

  deleteMonitorSchedule(id: string, userId: string): boolean {
    const existing = this.getMonitorScheduleById(id, userId);
    if (!existing) return false;
    this.db.runStmt('DELETE FROM website_monitor_schedules WHERE id = ? AND user_id = ?', [id, userId]);
    return true;
  }

  claimDueMonitorSchedules(params: {
    workerId: string;
    limit: number;
    leaseSeconds: number;
    nowIso: string;
  }): MonitorScheduleRecord[] {
    const dueRows = this.db.queryAll(
      `SELECT * FROM website_monitor_schedules
       WHERE enabled = 1
         AND next_run_at <= ?
         AND (locked_until IS NULL OR locked_until <= ?)
       ORDER BY next_run_at ASC
       LIMIT ?`,
      [params.nowIso, params.nowIso, Math.max(1, Math.min(20, params.limit))]
    );
    const leaseUntil = new Date(new Date(params.nowIso).getTime() + params.leaseSeconds * 1000).toISOString();
    const claimed: MonitorScheduleRecord[] = [];
    for (const row of dueRows) {
      const id = String(row.id);
      this.db.runStmt(
        `UPDATE website_monitor_schedules
         SET locked_by = ?, locked_until = ?, updated_at = ?
         WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)`,
        [params.workerId, leaseUntil, params.nowIso, id, params.nowIso]
      );
      const refreshed = this.db.queryOne('SELECT * FROM website_monitor_schedules WHERE id = ? AND locked_by = ? LIMIT 1', [id, params.workerId]);
      if (refreshed) claimed.push(this.hydrateMonitorSchedule(refreshed));
    }
    return claimed;
  }

  releaseMonitorScheduleLock(
    scheduleId: string,
    workerId: string,
    update: Partial<{
      enabled: boolean;
      next_run_at: string;
      last_run_at: string;
      last_status: string;
      last_error: string;
      retry_count: number;
      failure_count: number;
    }>
  ): void {
    const existing = this.getMonitorScheduleById(scheduleId);
    if (!existing) return;
    const now = new Date().toISOString();
    this.db.runStmt(
      `UPDATE website_monitor_schedules
       SET locked_by = NULL, locked_until = NULL,
           enabled = ?, next_run_at = ?, last_run_at = ?, last_status = ?, last_error = ?,
           retry_count = ?, failure_count = ?, updated_at = ?
       WHERE id = ? AND (locked_by = ? OR locked_by IS NULL)`,
      [
        (update.enabled ?? existing.enabled) ? 1 : 0,
        update.next_run_at ?? existing.next_run_at,
        update.last_run_at ?? existing.last_run_at,
        update.last_status ?? existing.last_status,
        update.last_error ?? existing.last_error,
        update.retry_count ?? existing.retry_count,
        update.failure_count ?? existing.failure_count,
        now,
        scheduleId,
        workerId,
      ]
    );
  }

  createMonitorRun(params: {
    schedule_id: string;
    website_id: string;
    user_id: string;
    status: MonitorRunRecord['status'];
    attempt: number;
    idempotency_key: string;
  }): MonitorRunRecord {
    const id = makeId('mrun');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_monitor_runs
        (id, schedule_id, website_id, user_id, status, attempt, idempotency_key, error_message, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)`,
      [id, params.schedule_id, params.website_id, params.user_id, params.status, params.attempt, params.idempotency_key, now]
    );
    return this.hydrateMonitorRun(this.db.queryOne('SELECT * FROM website_monitor_runs WHERE id = ? LIMIT 1', [id])!);
  }

  getMonitorRunByIdempotencyKey(key: string): MonitorRunRecord | null {
    const row = this.db.queryOne('SELECT * FROM website_monitor_runs WHERE idempotency_key = ? LIMIT 1', [key]);
    return row ? this.hydrateMonitorRun(row) : null;
  }

  finishMonitorRun(runId: string, status: MonitorRunRecord['status'], auditRunId: string | null, errorMessage: string): void {
    const now = new Date().toISOString();
    this.db.runStmt(
      'UPDATE website_monitor_runs SET status = ?, audit_run_id = ?, error_message = ?, completed_at = ? WHERE id = ?',
      [status, auditRunId, errorMessage, now, runId]
    );
  }

  listMonitorRunsByWebsite(websiteId: string, userId: string, limit = 30): MonitorRunRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_monitor_runs WHERE website_id = ? AND user_id = ? ORDER BY started_at DESC LIMIT ?',
      [websiteId, userId, Math.min(100, Math.max(1, limit))]
    );
    return rows.map((r) => this.hydrateMonitorRun(r));
  }

  listRecentMonitorRunsAdmin(limit = 50): MonitorRunRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM website_monitor_runs ORDER BY started_at DESC LIMIT ?',
      [Math.min(200, Math.max(1, limit))]
    );
    return rows.map((r) => this.hydrateMonitorRun(r));
  }

  pruneOldMonitorRuns(retentionDays: number): number {
    const safeDays = Math.max(7, Math.min(3650, Math.round(retentionDays)));
    const cutoff = new Date(Date.now() - safeDays * 86_400_000).toISOString();
    const row = this.db.queryOne('SELECT COUNT(*) AS cnt FROM website_monitor_runs WHERE started_at < ?', [cutoff]);
    const count = Number(row?.cnt ?? 0);
    if (count > 0) {
      this.db.runStmt('DELETE FROM website_monitor_runs WHERE started_at < ?', [cutoff]);
    }
    return count;
  }

  // ---- Official Authority Metrics Providers (Moz / Ahrefs / Majestic) ----
  private hydrateAuthorityProviderPublic(row: Record<string, unknown>): AuthorityProviderPublicRecord {
    const key = String(row.provider_key) as 'moz' | 'ahrefs' | 'majestic';
    const def = AUTHORITY_PROVIDER_DEFAULTS[key];
    const enc = String(row.api_key_enc || '');
    const decrypted = enc ? decryptSecret(enc) : '';
    return {
      provider_key: key,
      display_name: def.display_name,
      enabled: Boolean(row.enabled),
      has_api_key: Boolean(decrypted),
      api_key_masked: decrypted ? maskSecret(decrypted) : '',
      base_url: String(row.base_url || def.base_url),
      use_free_endpoint: Boolean(row.use_free_endpoint),
      cache_ttl_hours: Number(row.cache_ttl_hours ?? def.cache_ttl_hours ?? 72),
      daily_limit: Number(row.daily_limit ?? def.daily_limit ?? 50),
      pricing_note: def.pricing_note,
      docs_url: def.docs_url,
      attribution_note: def.attribution_note,
      last_tested_at: row.last_tested_at ? String(row.last_tested_at) : null,
      last_status: String(row.last_status || (decrypted ? 'configured' : 'not_configured')),
      last_error: String(row.last_error || ''),
      updated_at: String(row.updated_at || ''),
    };
  }

  listAuthorityProvidersPublic(): AuthorityProviderPublicRecord[] {
    const rows = this.db.queryAll('SELECT * FROM seo_authority_providers ORDER BY provider_key ASC');
    const byKey = new Map(rows.map((r) => [String(r.provider_key), r]));
    return (['moz', 'ahrefs', 'majestic'] as const).map((key) => {
      const r = byKey.get(key);
      if (r) return this.hydrateAuthorityProviderPublic(r);
      const def = AUTHORITY_PROVIDER_DEFAULTS[key];
      return {
        provider_key: key,
        display_name: def.display_name,
        enabled: false,
        has_api_key: false,
        api_key_masked: '',
        base_url: def.base_url,
        use_free_endpoint: Boolean(def.use_free_endpoint),
        cache_ttl_hours: def.cache_ttl_hours ?? 72,
        daily_limit: def.daily_limit ?? 50,
        pricing_note: def.pricing_note,
        docs_url: def.docs_url,
        attribution_note: def.attribution_note,
        last_tested_at: null,
        last_status: 'not_configured',
        last_error: '',
        updated_at: '',
      };
    });
  }

  getAuthorityProviderServerOnly(key: 'moz' | 'ahrefs' | 'majestic'): AuthorityProviderConfig {
    const def = AUTHORITY_PROVIDER_DEFAULTS[key];
    const row = this.db.queryOne('SELECT * FROM seo_authority_providers WHERE provider_key = ? LIMIT 1', [key]);
    if (!row) return { ...def, enabled: false, api_key: '' };
    const enc = String(row.api_key_enc || '');
    return {
      provider_key: key,
      display_name: def.display_name,
      enabled: Boolean(row.enabled),
      api_key: enc ? decryptSecret(enc) : '',
      base_url: String(row.base_url || def.base_url),
      use_free_endpoint: Boolean(row.use_free_endpoint),
      cache_ttl_hours: Number(row.cache_ttl_hours ?? def.cache_ttl_hours ?? 72),
      daily_limit: Number(row.daily_limit ?? def.daily_limit ?? 50),
      pricing_note: def.pricing_note,
      docs_url: def.docs_url,
      attribution_note: def.attribution_note,
    };
  }

  listAuthorityProvidersServerOnly(): AuthorityProviderConfig[] {
    return (['moz', 'ahrefs', 'majestic'] as const).map((k) => this.getAuthorityProviderServerOnly(k));
  }

  upsertAuthorityProvider(
    key: 'moz' | 'ahrefs' | 'majestic',
    patch: {
      enabled?: boolean;
      api_key?: string;
      clear_api_key?: boolean;
      base_url?: string;
      use_free_endpoint?: boolean;
      cache_ttl_hours?: number;
      daily_limit?: number;
    }
  ): AuthorityProviderPublicRecord {
    const def = AUTHORITY_PROVIDER_DEFAULTS[key];
    const existing = this.db.queryOne('SELECT * FROM seo_authority_providers WHERE provider_key = ? LIMIT 1', [key]);
    const now = new Date().toISOString();

    let nextEnc = existing ? String(existing.api_key_enc || '') : '';
    if (patch.clear_api_key) {
      nextEnc = '';
    } else if (typeof patch.api_key === 'string' && patch.api_key.trim().length > 0) {
      nextEnc = encryptSecret(patch.api_key.trim());
    }

    const nextEnabled = patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : existing ? Number(existing.enabled) : 0;
    const nextUseFree = patch.use_free_endpoint !== undefined ? (patch.use_free_endpoint ? 1 : 0) : existing ? Number(existing.use_free_endpoint) : def.use_free_endpoint ? 1 : 0;
    const nextBaseUrl =
      typeof patch.base_url === 'string' && patch.base_url.trim().length > 0
        ? patch.base_url.trim()
        : key === 'ahrefs' && patch.use_free_endpoint !== undefined
          ? patch.use_free_endpoint
            ? 'https://api.ahrefs.com/v3/public/domain-rating-free'
            : 'https://api.ahrefs.com/v3/site-explorer/domain-rating'
          : existing
            ? String(existing.base_url || def.base_url)
            : def.base_url;
    const nextTtl = Math.max(1, Math.min(720, Math.round(Number(patch.cache_ttl_hours ?? existing?.cache_ttl_hours ?? def.cache_ttl_hours ?? 72))));
    const nextLimit = Math.max(1, Math.min(10000, Math.round(Number(patch.daily_limit ?? existing?.daily_limit ?? def.daily_limit ?? 50))));
    const nextStatus = nextEnc ? (existing?.last_status === 'available' ? 'available' : 'configured') : 'not_configured';

    if (existing) {
      this.db.runStmt(
        `UPDATE seo_authority_providers
         SET enabled = ?, api_key_enc = ?, base_url = ?, use_free_endpoint = ?, cache_ttl_hours = ?, daily_limit = ?, last_status = ?, updated_at = ?
         WHERE provider_key = ?`,
        [nextEnabled, nextEnc, nextBaseUrl, nextUseFree, nextTtl, nextLimit, nextStatus, now, key]
      );
    } else {
      this.db.runStmt(
        `INSERT INTO seo_authority_providers
          (provider_key, enabled, api_key_enc, base_url, use_free_endpoint, cache_ttl_hours, daily_limit, last_status, last_error, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?)`,
        [key, nextEnabled, nextEnc, nextBaseUrl, nextUseFree, nextTtl, nextLimit, nextStatus, now]
      );
    }

    const row = this.db.queryOne('SELECT * FROM seo_authority_providers WHERE provider_key = ? LIMIT 1', [key])!;
    return this.hydrateAuthorityProviderPublic(row);
  }

  updateAuthorityProviderTestStatus(key: 'moz' | 'ahrefs' | 'majestic', status: string, errorMessage = ''): void {
    const now = new Date().toISOString();
    this.db.runStmt(
      'UPDATE seo_authority_providers SET last_tested_at = ?, last_status = ?, last_error = ?, updated_at = ? WHERE provider_key = ?',
      [now, status, errorMessage.slice(0, 400), now, key]
    );
  }

  // ---- Domain Intelligence TTL Cache ----
  getCachedDomainIntel<T = AuthorityProviderSnapshot>(domain: string, provider: string): T | null {
    const cacheKey = `${domain.toLowerCase().trim()}:${provider.toLowerCase().trim()}`;
    const row = this.db.queryOne('SELECT payload_json, expires_at FROM domain_intel_cache WHERE cache_key = ? LIMIT 1', [cacheKey]);
    if (!row) return null;
    if (String(row.expires_at) <= new Date().toISOString()) return null;
    return safeJson<T | null>(row.payload_json, null);
  }

  saveCachedDomainIntel(domain: string, provider: string, payload: unknown, ttlHours = 72): void {
    const cacheKey = `${domain.toLowerCase().trim()}:${provider.toLowerCase().trim()}`;
    const now = Date.now();
    const retrievedAt = new Date(now).toISOString();
    const safeTtl = Math.max(1, Math.min(720, ttlHours));
    const expiresAt = new Date(now + safeTtl * 3600 * 1000).toISOString();
    this.db.runStmt(
      `INSERT INTO domain_intel_cache (cache_key, domain, provider, payload_json, retrieved_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, retrieved_at = excluded.retrieved_at, expires_at = excluded.expires_at`,
      [cacheKey, domain.toLowerCase().trim(), provider.toLowerCase().trim(), JSON.stringify(payload), retrievedAt, expiresAt]
    );
  }

  // ---- Domain Infrastructure Snapshots (DNS / TLS / Canonical / RDAP) ----
  saveDomainInfraSnapshot(websiteId: string, userId: string, domain: string, snapshot: DomainInfrastructureReport): { id: string; observed_at: string } {
    const id = makeId('inf');
    const observedAt = snapshot.observed_at || new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO domain_infra_snapshots (id, website_id, user_id, domain, snapshot_json, observed_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, websiteId, userId, domain.toLowerCase(), JSON.stringify(snapshot), observedAt]
    );
    return { id, observed_at: observedAt };
  }

  getLatestDomainInfraSnapshot(websiteId: string, userId: string): DomainInfrastructureReport | null {
    const row = this.db.queryOne(
      'SELECT snapshot_json FROM domain_infra_snapshots WHERE website_id = ? AND user_id = ? ORDER BY observed_at DESC LIMIT 1',
      [websiteId, userId]
    );
    return row ? safeJson<DomainInfrastructureReport | null>(row.snapshot_json, null) : null;
  }
}
