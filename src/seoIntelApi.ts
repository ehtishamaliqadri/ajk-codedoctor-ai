/**
 * AJK CodeDoctor AI — Website Intelligence, SEO, AEO, GEO & AI Visibility Frontend API Client
 * Uses the in-memory SaaS Bearer token from src/api.ts.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { apiFetch } from './api';

export type SeoScanMode =
  | 'homepage_quick'
  | 'priority_pages'
  | 'standard_seo'
  | 'full_crawl'
  | 'custom_url'
  | 'deep_verified'
  | 'security_only'
  | 'seo_only'
  | 'seo_plus_security';

export interface WebsiteBusinessProfile {
  business_name?: string;
  business_summary?: string;
  industry?: string;
  services_products?: string[];
  target_audience?: string;
  target_countries?: string[];
  target_locations?: string[];
  languages?: string[];
  primary_keywords?: string[];
  secondary_keywords?: string[];
  search_intent_notes?: string;
  competitor_notes?: string;
  business_goals?: string[];
  content_strategy?: string;
  local_nap?: {
    name?: string;
    address?: string;
    city?: string;
    region?: string;
    postal_code?: string;
    country?: string;
    phone?: string;
    email?: string;
  };
  organization_entity?: {
    legal_name?: string;
    brand_name?: string;
    official_url?: string;
    logo_url?: string;
    same_as?: string[];
    description?: string;
  };
  author_eeat?: {
    author_name?: string;
    author_role?: string;
    editorial_policy_url?: string;
    review_process?: string;
  };
  backlink_notes?: string;
  integrations_meta?: {
    gsc_property?: string;
    ga4_measurement_id?: string;
    bing_verified?: boolean;
    indexnow_key_configured?: boolean;
  };
  report_preferences?: {
    include_security?: boolean;
    include_ai_notes?: boolean;
    brand_footer?: string;
  };
}

export interface ManagedWebsite {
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

export interface AuditRunItem {
  id: string;
  website_id: string;
  job_id: string | null;
  security_job_id: string | null;
  scan_mode: string;
  scores: Record<string, number | null>;
  score_explanations: Record<string, {
    discipline: string;
    score: number | null;
    status: string;
    formula: string;
    measured_items: number;
    deductions: string[];
    unavailable_data: string[];
  }>;
  summary: {
    pages_inspected?: number;
    pages_discovered?: number;
    pages_blocked?: number;
    pages_incomplete?: number;
    critical_count?: number;
    high_count?: number;
    medium_count?: number;
    low_count?: number;
    info_count?: number;
    schema_types_found?: string[];
    extracted_keywords?: { phrase: string; count: number; source: string }[];
    orphan_page_candidates?: string[];
    is_partial_sample?: boolean;
  };
  limitations: string[];
  providers_used: string[];
  app_version: string;
  created_at: string;
}

export interface AuditFindingItem {
  id: string;
  run_id: string;
  website_id: string;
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
  created_at: string;
}

export interface CrawlJobItem {
  id: string;
  website_id: string;
  scan_mode: SeoScanMode;
  target_url: string;
  status: string;
  page_limit: number;
  max_depth: number;
  pages_inspected: number;
  pages_blocked: number;
  pages_incomplete: number;
  pages_discovered: number;
  error_message: string;
  warnings: string[];
  state: { queue: { url: string }[]; sitemap_urls: string[]; indexnow_detected: boolean; robots: { fetched: boolean; status: number } };
  created_at: string;
  completed_at: string | null;
}

export interface KeywordItem {
  id: string;
  keyword: string;
  category: string;
  intent: string;
  target_url: string;
  country: string;
  language: string;
  search_volume: number | null;
  difficulty: number | null;
  current_position: number | null;
  data_source: string;
  confidence: string;
  created_at: string;
}

export interface CompetitorItem {
  id: string;
  name: string;
  domain: string;
  url: string;
  selection_reason: string;
  notes: string;
  last_audit: Record<string, unknown> | null;
  created_at: string;
}

export interface BacklinkItem {
  id: string;
  source_url: string;
  target_url: string;
  anchor_text: string;
  rel_attr: string;
  status_code: number | null;
  link_status: 'verified_backlink' | 'verified_mention' | 'prospect' | 'unverified' | 'inaccessible' | 'broken';
  source_type: string;
  independence_score: number;
  notes: string;
  evidence: string;
  verified_at: string | null;
  created_at: string;
}

export interface ReputationSummary {
  score: number | null;
  confidence: 'insufficient' | 'low' | 'moderate' | 'strong';
  verified_backlinks: number;
  verified_mentions: number;
  prospects_unverified: number;
  inaccessible_or_broken: number;
  unique_referring_domains: number;
  formula: string;
  note: string;
}

export interface RecommendationItem {
  id: string;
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
}

export interface AiVisibilityTestItem {
  id: string;
  created_at: string;
  queries_count?: number;
  providers_used: string[];
  metrics: {
    total_queries: number;
    actual_observed_count: number;
    simulated_count: number;
    unavailable_count: number;
    brand_mention_rate: number | null;
    website_citation_rate: number | null;
    query_coverage_rate: number;
    formula_note: string;
  };
  observations: {
    query: string;
    topic: string;
    intent: string;
    observation_type: 'actual_observed' | 'simulated_model_test' | 'provider_estimate' | 'unavailable';
    platform: string;
    model: string;
    brand_mentioned: boolean;
    website_cited: boolean;
    cited_urls: string[];
    competitors_mentioned: string[];
    response_excerpt: string;
    missing_info: string;
    recommendation: string;
    error_message?: string;
  }[];
}

export interface ReportListItem {
  id: string;
  website_id?: string;
  run_id: string;
  format: string;
  title: string;
  extension: string;
  size_bytes: number;
  created_at: string;
}

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(url, {
    ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...((init?.headers as Record<string, string>) ?? {}) },
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try { data = text ? JSON.parse(text) : {}; } catch { /* ignore */ }
  if (!res.ok) throw new Error(String(data.error || `Request failed (${res.status})`));
  return data as T;
}

export const seoIntelApi = {
  listWebsites: () =>
    reqJson<{ websites: ManagedWebsite[]; entitlements: Record<string, unknown>; usage: Record<string, number> }>('/api/v1/websites'),
  createWebsite: (payload: { name: string; primary_url: string; category?: string; business_type?: string }) =>
    reqJson<{ website: ManagedWebsite }>('/api/v1/websites', { method: 'POST', body: JSON.stringify(payload) }),
  updateWebsite: (id: string, payload: Partial<{ name: string; primary_url: string; category: string; business_type: string; status: 'active' | 'archived' }>) =>
    reqJson<{ website: ManagedWebsite }>(`/api/v1/websites/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateProfile: (id: string, profile: WebsiteBusinessProfile) =>
    reqJson<{ website: ManagedWebsite }>(`/api/v1/websites/${encodeURIComponent(id)}/profile`, { method: 'PUT', body: JSON.stringify(profile) }),
  deleteWebsite: (id: string) =>
    reqJson<{ ok: boolean }>(`/api/v1/websites/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getDashboard: (id: string) =>
    reqJson<{
      website: ManagedWebsite;
      domain_verified: boolean;
      latest_audit: AuditRunItem | null;
      recent_audits: AuditRunItem[];
      findings_summary: Record<string, number>;
      latest_crawl: CrawlJobItem | null;
      counts: Record<string, number>;
      reputation: ReputationSummary;
      guidance_note: string;
    }>(`/api/v1/websites/${encodeURIComponent(id)}/dashboard`),
  runCrawl: (id: string, payload: { scan_mode: SeoScanMode; custom_url?: string; page_limit?: number; include_pagespeed?: boolean }) =>
    reqJson<{ crawl_job?: CrawlJobItem; audit_run?: AuditRunItem; warnings?: string[]; security_job_id?: string | null; message?: string }>(
      `/api/v1/websites/${encodeURIComponent(id)}/crawl`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  listCrawls: (id: string) => reqJson<{ crawls: CrawlJobItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/crawls`),
  resumeCrawl: (jobId: string) => reqJson<{ job: CrawlJobItem; added_pages?: number }>(`/api/v1/crawls/${encodeURIComponent(jobId)}/resume`, { method: 'POST' }),
  cancelCrawl: (jobId: string) => reqJson<{ job: CrawlJobItem }>(`/api/v1/crawls/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' }),
  listAudits: (id: string) => reqJson<{ audits: AuditRunItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/audits`),
  compareAudits: (id: string, baselineId?: string, currentId?: string) => {
    const qs = new URLSearchParams();
    if (baselineId) qs.set('baseline_id', baselineId);
    if (currentId) qs.set('current_id', currentId);
    return reqJson<{ comparison: { score_deltas: Record<string, number | null>; new_issues: { rule_id: string; title: string; severity: string; affected_url: string }[]; resolved_issues: { rule_id: string; title: string; severity: string; affected_url: string }[]; unchanged_count: number; coverage_delta: { inspected_delta: number; baseline_inspected: number; current_inspected: number } }; baseline_date: string; current_date: string }>(
      `/api/v1/websites/${encodeURIComponent(id)}/audits/compare?${qs.toString()}`
    );
  },
  listFindings: (id: string, params?: { run_id?: string; discipline?: string; severity?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.run_id) qs.set('run_id', params.run_id);
    if (params?.discipline) qs.set('discipline', params.discipline);
    if (params?.severity) qs.set('severity', params.severity);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    return reqJson<{ findings: AuditFindingItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/findings?${qs.toString()}`);
  },
  updateFindingStatus: (findingId: string, status: AuditFindingItem['status']) =>
    reqJson<{ ok: boolean }>(`/api/v1/findings/${encodeURIComponent(findingId)}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
  listKeywords: (id: string) => reqJson<{ keywords: KeywordItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/keywords`),
  addKeyword: (id: string, payload: { keyword: string; category?: string; intent?: string; target_url?: string; country?: string; language?: string }) =>
    reqJson<{ keyword: KeywordItem }>(`/api/v1/websites/${encodeURIComponent(id)}/keywords`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteKeyword: (id: string, kwId: string) => reqJson<{ ok: boolean }>(`/api/v1/websites/${encodeURIComponent(id)}/keywords/${encodeURIComponent(kwId)}`, { method: 'DELETE' }),
  listCompetitors: (id: string) => reqJson<{ competitors: CompetitorItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/competitors`),
  addCompetitor: (id: string, payload: { name: string; url: string; selection_reason?: string; notes?: string; run_snapshot?: boolean }) =>
    reqJson<{ competitor: CompetitorItem }>(`/api/v1/websites/${encodeURIComponent(id)}/competitors`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteCompetitor: (id: string, compId: string) => reqJson<{ ok: boolean }>(`/api/v1/websites/${encodeURIComponent(id)}/competitors/${encodeURIComponent(compId)}`, { method: 'DELETE' }),
  listBacklinks: (id: string) => reqJson<{ backlinks: BacklinkItem[]; reputation: ReputationSummary }>(`/api/v1/websites/${encodeURIComponent(id)}/backlinks`),
  addBacklink: (id: string, payload: { source_url: string; target_url?: string; source_type?: string; notes?: string }) =>
    reqJson<{ backlink: BacklinkItem }>(`/api/v1/websites/${encodeURIComponent(id)}/backlinks`, { method: 'POST', body: JSON.stringify(payload) }),
  verifyBacklink: (id: string, blId: string) =>
    reqJson<{ backlink: BacklinkItem }>(`/api/v1/websites/${encodeURIComponent(id)}/backlinks/${encodeURIComponent(blId)}/verify`, { method: 'POST' }),
  deleteBacklink: (id: string, blId: string) => reqJson<{ ok: boolean }>(`/api/v1/websites/${encodeURIComponent(id)}/backlinks/${encodeURIComponent(blId)}`, { method: 'DELETE' }),
  listAiVisibility: (id: string) => reqJson<{ tests: AiVisibilityTestItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/ai-visibility`),
  runAiVisibility: (id: string, payload: { custom_queries?: string[]; max_queries?: number; allow_simulated_fallback?: boolean }) =>
    reqJson<{ test: AiVisibilityTestItem }>(`/api/v1/websites/${encodeURIComponent(id)}/ai-visibility/run`, { method: 'POST', body: JSON.stringify(payload) }),
  askAiAssist: (id: string, payload: { title: string; description: string; affected_url?: string; action?: 'explain_issue' | 'suggest_fix' | 'refactoring_guidance' | 'report_summary' }) =>
    reqJson<{ ok: boolean; response_markdown?: string; provider_name?: string; model_used?: string; error?: string }>(
      `/api/v1/websites/${encodeURIComponent(id)}/ai-assist`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  listRecommendations: (id: string) => reqJson<{ recommendations: RecommendationItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/recommendations`),
  updateRecommendationStatus: (recId: string, status: RecommendationItem['status']) =>
    reqJson<{ ok: boolean }>(`/api/v1/recommendations/${encodeURIComponent(recId)}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
  listReports: (id: string) => reqJson<{ reports: ReportListItem[] }>(`/api/v1/websites/${encodeURIComponent(id)}/reports`),
  generateReport: (id: string, payload: { format: 'html' | 'json' | 'csv' | 'pdf_html'; run_id?: string }) =>
    reqJson<{ report: ReportListItem }>(`/api/v1/websites/${encodeURIComponent(id)}/reports/generate`, { method: 'POST', body: JSON.stringify(payload) }),
  downloadReportBlob: async (reportId: string, filename: string) => {
    const res = await apiFetch(`/api/v1/reports/${encodeURIComponent(reportId)}/download`);
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  // Admin
  adminGetOverview: () =>
    reqJson<{
      stats: Record<string, unknown>;
      settings: Record<string, unknown>;
      rules_count: number;
      beyondseo_license_notice: string;
      google_ai_guidance: string;
    }>('/api/v1/admin/seo-intel/overview'),
  adminUpdateSettings: (patch: Record<string, unknown>) =>
    reqJson<{ settings: Record<string, unknown> }>('/api/v1/admin/seo-intel/settings', { method: 'PUT', body: JSON.stringify(patch) }),
  adminListWebsites: () => reqJson<{ websites: ManagedWebsite[] }>('/api/v1/admin/seo-intel/websites'),
  adminListJobs: () => reqJson<{ jobs: CrawlJobItem[] }>('/api/v1/admin/seo-intel/jobs'),
  adminListAudits: () => reqJson<{ audits: AuditRunItem[] }>('/api/v1/admin/seo-intel/audits'),
  adminListReports: () => reqJson<{ reports: ReportListItem[] }>('/api/v1/admin/seo-intel/reports'),
  adminListRules: () =>
    reqJson<{
      rules: { rule_id: string; discipline: string; category: string; title: string; description: string; source_reference: string; last_reviewed_at: string; severity: string; version: string }[];
      beyondseo_capabilities: { capability: string; discipline: string; integration_status: string; implementation_module: string; notes: string }[];
    }>('/api/v1/admin/seo-intel/rules'),
  adminTestPageSpeed: (payload: { url: string; api_key?: string; strategy?: 'mobile' | 'desktop' | 'both' }) =>
    reqJson<{ result: { available: boolean; note: string; performance_score: number | null; field_data_present: boolean; strategy?: string }; comparison?: { mobile: unknown; desktop: unknown } }>('/api/v1/admin/seo-intel/pagespeed-test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listSchedules: (websiteId: string) =>
    reqJson<{ schedules: MonitorScheduleItem[]; runs: MonitorRunItem[] }>(`/api/v1/websites/${encodeURIComponent(websiteId)}/schedules`),
  createSchedule: (websiteId: string, payload: { scan_mode: SeoScanMode; interval_minutes: number; timezone: string; enabled?: boolean; notify_on_failure?: boolean }) =>
    reqJson<{ schedule: MonitorScheduleItem }>(`/api/v1/websites/${encodeURIComponent(websiteId)}/schedules`, { method: 'POST', body: JSON.stringify(payload) }),
  updateSchedule: (scheduleId: string, payload: Partial<{ scan_mode: SeoScanMode; interval_minutes: number; timezone: string; enabled: boolean; notify_on_failure: boolean }>) =>
    reqJson<{ schedule: MonitorScheduleItem }>(`/api/v1/schedules/${encodeURIComponent(scheduleId)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSchedule: (scheduleId: string) =>
    reqJson<{ ok: boolean }>(`/api/v1/schedules/${encodeURIComponent(scheduleId)}`, { method: 'DELETE' }),
  runScheduleNow: (scheduleId: string) =>
    reqJson<{ summary: Record<string, unknown>; schedule: MonitorScheduleItem }>(`/api/v1/schedules/${encodeURIComponent(scheduleId)}/run-now`, { method: 'POST' }),
  adminListSchedules: () =>
    reqJson<{ schedules: MonitorScheduleItem[]; runs: MonitorRunItem[] }>('/api/v1/admin/seo-intel/schedules'),
  adminTickSchedules: () =>
    reqJson<{ summary: Record<string, unknown> }>('/api/v1/admin/seo-intel/schedules/tick', { method: 'POST' }),
  adminGetCapabilities: () =>
    reqJson<{
      js_renderer: { available: boolean; engine: string; executable_path: string | null; external_api_configured?: boolean; reason: string };
      monitor_worker_enabled: boolean;
      crawl_queue?: CrawlQueueSnapshot;
    }>('/api/v1/admin/seo-intel/capabilities'),
  // Domain Infrastructure (DNS / TLS / Canonical / RDAP)
  getInfrastructure: (websiteId: string) =>
    reqJson<{ domain: string; snapshot: DomainInfrastructureSnapshot | null }>(`/api/v1/websites/${encodeURIComponent(websiteId)}/infrastructure`),
  refreshInfrastructure: (websiteId: string, includeRdap = true) =>
    reqJson<{ snapshot: DomainInfrastructureSnapshot }>(`/api/v1/websites/${encodeURIComponent(websiteId)}/infrastructure/refresh`, {
      method: 'POST',
      body: JSON.stringify({ include_rdap: includeRdap }),
    }),
  // Authority Metrics (Moz / Ahrefs / Majestic)
  getAuthorityMetrics: (websiteId: string) =>
    reqJson<{ domain: string; providers: AuthorityProviderSnapshotItem[] }>(`/api/v1/websites/${encodeURIComponent(websiteId)}/authority-metrics`),
  refreshAuthorityMetrics: (websiteId: string, forceRefresh = false) =>
    reqJson<{ domain: string; providers: AuthorityProviderSnapshotItem[] }>(`/api/v1/websites/${encodeURIComponent(websiteId)}/authority-metrics/refresh`, {
      method: 'POST',
      body: JSON.stringify({ force_refresh: forceRefresh }),
    }),
  getCrawlQueueStatus: () =>
    reqJson<{ global_concurrency: number; per_user_concurrency: number; running_count: number; queued_count: number; my_jobs: CrawlQueueJobItem[] }>('/api/v1/crawl-queue/status'),
  adminGetCrawlQueue: () =>
    reqJson<{ queue: CrawlQueueSnapshot }>('/api/v1/admin/seo-intel/crawl-queue'),
  adminListAuthorityProviders: () =>
    reqJson<{ providers: AuthorityProviderConfigItem[] }>('/api/v1/admin/seo-intel/authority-providers'),
  adminUpdateAuthorityProvider: (
    key: 'moz' | 'ahrefs' | 'majestic',
    patch: Partial<{ enabled: boolean; api_key: string; clear_api_key: boolean; base_url: string; use_free_endpoint: boolean; cache_ttl_hours: number; daily_limit: number }>
  ) =>
    reqJson<{ provider: AuthorityProviderConfigItem }>(`/api/v1/admin/seo-intel/authority-providers/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  adminTestAuthorityProvider: (key: 'moz' | 'ahrefs' | 'majestic', payload: { domain?: string; api_key?: string; use_free_endpoint?: boolean }) =>
    reqJson<{ result: AuthorityProviderSnapshotItem; provider: AuthorityProviderConfigItem }>(`/api/v1/admin/seo-intel/authority-providers/${encodeURIComponent(key)}/test`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export interface CrawlQueueJobItem {
  job_id: string;
  user_id: string;
  website_id: string;
  priority: 'high' | 'normal' | 'low';
  status: string;
  attempts: number;
  position: number;
  enqueued_at: string;
}

export interface CrawlQueueSnapshot {
  global_concurrency: number;
  per_user_concurrency: number;
  running_count: number;
  queued_count: number;
  completed_count: number;
  failed_count: number;
  queue: CrawlQueueJobItem[];
}

export interface AuthorityProviderConfigItem {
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

export interface AuthorityProviderSnapshotItem {
  provider: 'moz' | 'ahrefs' | 'majestic';
  provider_name: string;
  status: string;
  target: string;
  endpoint_used: string;
  retrieved_at: string;
  cached: boolean;
  http_status: number | null;
  error_message?: string;
  attribution: string;
  metrics: {
    metric_key: string;
    metric_label: string;
    value: number | string | null;
    status: string;
    attribution: string;
    limitation: string;
  }[];
}

export interface DomainInfrastructureSnapshot {
  target_url: string;
  domain: string;
  observed_at: string;
  dns: {
    domain: string;
    resolved: boolean;
    a: string[];
    aaaa: string[];
    cname: string[];
    mx: { exchange: string; priority: number }[];
    ns: string[];
    txt: string[];
    errors: string[];
    source: string;
    limitation: string;
  };
  tls: {
    host: string;
    port: number;
    available: boolean;
    valid: boolean;
    hostname_match: boolean;
    protocol: string | null;
    issuer: string | null;
    subject: string | null;
    valid_from: string | null;
    valid_to: string | null;
    days_remaining: number | null;
    expired: boolean;
    error?: string;
  };
  canonical_checks: {
    http_redirects_to_https: boolean | null;
    http_status: number | null;
    http_final_url: string | null;
    www_consistent: boolean | null;
    www_final_url: string | null;
    apex_final_url: string | null;
    response_ms: number | null;
  };
  rdap: {
    available: boolean;
    status: string;
    registrar: string | null;
    registered_at: string | null;
    expires_at: string | null;
    estimated_age_years: number | null;
    domain_statuses: string[];
    note: string;
  };
  limitations: string[];
}

export interface MonitorScheduleItem {
  id: string;
  website_id: string;
  user_id: string;
  scan_mode: SeoScanMode;
  interval_minutes: number;
  timezone: string;
  enabled: boolean;
  next_run_at: string;
  last_run_at: string | null;
  last_status: string;
  last_error: string;
  retry_count: number;
  max_retries: number;
  failure_count: number;
  notify_on_failure: boolean;
  created_at: string;
}

export interface MonitorRunItem {
  id: string;
  schedule_id: string;
  website_id: string;
  audit_run_id: string | null;
  status: string;
  attempt: number;
  error_message: string;
  started_at: string;
  completed_at: string | null;
}

