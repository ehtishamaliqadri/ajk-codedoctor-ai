/**
 * AJK CodeDoctor AI — Workspace Dashboard & Projects API Client
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { apiFetch } from './api';
import type {
  EffectiveEntitlements,
  PublicAiCapabilities,
  UserProjectRecord,
  WebsiteScanJobRecord,
} from './types';

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...((init?.headers as Record<string, string>) || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string })?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface DashboardAuditRow {
  id: string;
  website_id: string;
  website_name?: string;
  domain?: string;
  scan_mode: string;
  scores_json: string;
  summary_json: string;
  created_at: string;
}

export interface DashboardSeoReportRow {
  id: string;
  website_id: string;
  website_name?: string;
  domain?: string;
  run_id: string;
  format: string;
  title: string;
  extension: string;
  created_at: string;
}

export interface DashboardCrawlRow {
  id: string;
  website_id: string;
  website_name?: string;
  domain?: string;
  scan_mode: string;
  target_url: string;
  status: string;
  pages_inspected: number;
  pages_blocked: number;
  pages_discovered: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface DashboardAiVisRow {
  id: string;
  website_id: string;
  website_name?: string;
  domain?: string;
  queries_count: number;
  metrics_json: string;
  providers_used_json: string;
  created_at: string;
}

export interface UnifiedDashboardSummary {
  entitlements: EffectiveEntitlements;
  counts: {
    total_projects: number;
    registered_websites: number;
    files_scanned: number;
    websites_scanned: number;
    code_scans: number;
    seo_audits: number;
    security_scans: number;
    website_security_scans: number;
    ai_analysis_ops: number;
  };
  projects: UserProjectRecord[];
  website_scans: WebsiteScanJobRecord[];
  crawl_jobs: DashboardCrawlRow[];
  seo_audits: DashboardAuditRow[];
  seo_reports: DashboardSeoReportRow[];
  ai_visibility_tests: DashboardAiVisRow[];
  ai_capabilities: PublicAiCapabilities;
}

export const workspaceApi = {
  fetchDashboardSummary: () =>
    reqJson<UnifiedDashboardSummary>('/api/v1/account/dashboard-summary'),

  createProject: (payload: {
    name: string;
    source_type?: string;
    description?: string;
    website_url?: string;
  }) =>
    reqJson<{ project: UserProjectRecord; entitlements: EffectiveEntitlements }>(
      '/api/v1/account/projects',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateProject: (
    id: string,
    payload: {
      name?: string;
      source_type?: string;
      description?: string;
      website_url?: string;
      status?: 'active' | 'archived';
    }
  ) =>
    reqJson<{ project: UserProjectRecord }>(
      `/api/v1/account/projects/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  deleteProject: (id: string) =>
    reqJson<{ ok: boolean; entitlements: EffectiveEntitlements }>(
      `/api/v1/account/projects/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
};
