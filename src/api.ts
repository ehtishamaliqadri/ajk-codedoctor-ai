/**
 * AJK CodeDoctor AI — Unified Desktop IPC + Web SaaS API Client
 * Uses secure Electron IPC when running inside the Cross-Platform Desktop app,
 * and Express /api/* + /api/v1/* endpoints in the browser platform.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import type {
  AccountDownloadsResponse,
  AccountOverviewResponse,
  AccountingOverview,
  AdminAnalyticsData,
  AdminAuditLogRecord,
  AdminOverviewMetrics,
  AffiliateDashboardData,
  AffiliateSettingsRecord,
  AiAssistResponse,
  AiProviderPublicView,
  ApiKeyRecord,
  BillingDuration,
  BinancePayAdminConfig,
  BrandingPublicBundle,
  BrandingSlotKey,
  CentralizedSettings,
  ComputedPriceBreakdown,
  CouponRecord,
  EffectiveEntitlements,
  EmailLogRecord,
  EmailSettingsAdmin,
  ExpenseRecord,
  FixtureItem,
  InvoiceRecord,
  PaymentProviderRecord,
  PaymentRecord,
  PlanDurationPricing,
  PlanFeature,
  PublicBootstrapConfig,
  ReleaseDownloadAnalytics,
  SaasUser,
  ScanHistoryItem,
  ScanMode,
  ScanReport,
  SecurityEventRecord,
  SeoAdminState,
  SeoAuditReport,
  SeoPublicConfig,
  SoftwareReleaseRecord,
  SubscriptionPlan,
  UserSubscriptionRecord,
  WebsiteContentItem,
  WebsiteDomainRecord,
  WebsiteScanJobRecord,
} from './types';
import type { SeoGlobalSettings, SeoPageOverride, SeoRedirectRule } from './seo/schemaBuilder';

interface DesktopBridge {
  isDesktop: boolean;
  platform?: string;
  getPlatformInfo?: () => Promise<{ platform: string; arch: string; version: string }>;
  getHealth: () => Promise<{
    ok: boolean;
    version: string;
    creator: string;
    php_cli_available: boolean;
    online_scanning_enabled: boolean;
    runtime?: string;
    recovery_notice?: string | null;
  }>;
  getFixtures: () => Promise<FixtureItem[]>;
  getHistory: () => Promise<ScanHistoryItem[]>;
  getScanById: (id: string) => Promise<ScanReport>;
  deleteScanById: (id: string) => Promise<{ ok: boolean }>;
  clearAllHistory: () => Promise<{ ok: boolean }>;
  backupHistory: () => Promise<{ ok: boolean; canceled?: boolean; filePath?: string }>;
  restoreHistory: () => Promise<{ ok: boolean; canceled?: boolean; restoredCount?: number }>;
  scanFixture: (fixtureId: string, scanMode: ScanMode, customCategories: string[]) => Promise<ScanReport>;
  scanFiles: (
    projectLabel: string,
    files: { relative_path: string; content: string }[],
    scanMode: ScanMode,
    customCategories: string[]
  ) => Promise<ScanReport>;
  scanZipBase64: (
    projectLabel: string,
    zipBase64: string,
    scanMode: ScanMode,
    customCategories: string[]
  ) => Promise<ScanReport>;
  pickDirectoryAndScan: (
    scanMode: ScanMode,
    customCategories: string[]
  ) => Promise<{ cancelled: boolean; scan?: ScanReport }>;
  pickZipAndScan: (
    scanMode: ScanMode,
    customCategories: string[]
  ) => Promise<{ cancelled: boolean; scan?: ScanReport }>;
  exportReport: (id: string, format: 'html' | 'json' | 'csv') => Promise<{ ok: boolean; canceled?: boolean; filePath?: string }>;
  savePhpReleaseBundle: () => Promise<{ ok: boolean; canceled?: boolean; filePath?: string }>;
  saasGetConfig?: () => Promise<{ apiBaseUrl: string; signedIn: boolean }>;
  saasSetApiBaseUrl?: (apiBaseUrl: string) => Promise<{ apiBaseUrl: string }>;
  saasLogin?: (email: string, password: string) => Promise<{
    token?: string;
    user: SaasUser;
    entitlements: EffectiveEntitlements;
  }>;
  saasLoginApiKey?: (apiKey: string) => Promise<{
    user: SaasUser;
    entitlements: EffectiveEntitlements;
  }>;
  saasLogout?: () => Promise<{ ok: boolean }>;
  saasGetProfile?: () => Promise<{
    user: SaasUser;
    entitlements: EffectiveEntitlements;
    platform?: PublicBootstrapConfig;
  }>;
  saasCheckUpdate?: () => Promise<{
    desktop_auth_enabled: boolean;
    downloads_enabled: boolean;
    current_version: string;
    latest_release: SoftwareReleaseRecord | null;
    update_available: boolean;
    authenticated: boolean;
  }>;
  saasAiAssist?: (payload: Record<string, unknown>) => Promise<AiAssistResponse>;
}

declare global {
  interface Window {
    ajkDesktop?: DesktopBridge;
  }
}

let activeSaasToken: string | null = null;

export function setSaasAuthToken(token: string | null): void {
  const clean = token && token.trim() ? token.trim() : null;
  // Never store web session credentials in localStorage; web sessions rely on HttpOnly cookies.
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem('ajk_saas_session_token');
    } catch {
      // Ignore storage failures
    }
  }
  if (!isDesktopRuntime()) {
    activeSaasToken = null;
    return;
  }
  activeSaasToken = clean;
}

export function getSaasAuthToken(): string | null {
  return activeSaasToken;
}

export function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith('ajk_csrf_token='));
  if (!match) return null;
  const raw = match.slice('ajk_csrf_token='.length).trim();
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function buildAuthHeaders(
  extra?: Record<string, string>,
  overrideToken?: string,
  method = 'GET'
): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  const tok = overrideToken || activeSaasToken;
  if (tok) {
    headers.Authorization = `Bearer ${tok}`;
  }
  const upper = method.toUpperCase();
  if (upper === 'POST' || upper === 'PUT' || upper === 'PATCH' || upper === 'DELETE') {
    const csrf = getCsrfToken();
    if (csrf && !headers['X-CSRF-Token']) {
      headers['X-CSRF-Token'] = csrf;
    }
  }
  return headers;
}

export function apiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  overrideToken?: string
): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const extraHeaders =
    init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
      ? (init.headers as Record<string, string>)
      : {};
  return fetch(input, {
    ...init,
    credentials: 'include',
    headers: buildAuthHeaders(extraHeaders, overrideToken, method),
  });
}

export class AdminLoginError extends Error {
  mfaRequired: boolean;
  constructor(message: string, mfaRequired = false) {
    super(message);
    this.name = 'AdminLoginError';
    this.mfaRequired = mfaRequired;
  }
}

export function isDesktopRuntime(): boolean {
  return Boolean(typeof window !== 'undefined' && window.ajkDesktop?.isDesktop);
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Invalid server response (${res.status})`);
  }
  if (!res.ok) {
    throw new Error(String(data?.error || `Request failed (${res.status})`));
  }
  return data as T;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function encodeUint8Base64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function fetchHealth(): Promise<{
  ok: boolean;
  version: string;
  creator: string;
  php_cli_available: boolean;
  online_scanning_enabled: boolean;
  runtime?: string;
  recovery_notice?: string | null;
}> {
  if (window.ajkDesktop) return window.ajkDesktop.getHealth();
  const res = await apiFetch('/api/health');
  return parseJson(res);
}

export async function fetchFixtures(): Promise<FixtureItem[]> {
  if (window.ajkDesktop) return window.ajkDesktop.getFixtures();
  const res = await apiFetch('/api/fixtures');
  const data = await parseJson<{ fixtures: FixtureItem[] }>(res);
  return data.fixtures;
}

export async function fetchHistory(): Promise<ScanHistoryItem[]> {
  if (window.ajkDesktop) return window.ajkDesktop.getHistory();
  const res = await apiFetch('/api/history', { headers: buildAuthHeaders() });
  const data = await parseJson<{ scans: ScanHistoryItem[] }>(res);
  return data.scans;
}

export async function fetchScanById(id: string): Promise<ScanReport> {
  if (window.ajkDesktop) return window.ajkDesktop.getScanById(id);
  const res = await apiFetch(`/api/history/${encodeURIComponent(id)}`, { headers: buildAuthHeaders() });
  const data = await parseJson<{ scan: ScanReport }>(res);
  return data.scan;
}

export async function deleteScanById(id: string): Promise<void> {
  if (window.ajkDesktop) {
    await window.ajkDesktop.deleteScanById(id);
    return;
  }
  const res = await apiFetch(`/api/history/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function clearAllHistory(): Promise<void> {
  if (window.ajkDesktop) {
    await window.ajkDesktop.clearAllHistory();
    return;
  }
  const res = await apiFetch('/api/history', { method: 'DELETE', headers: buildAuthHeaders() });
  await parseJson(res);
}

export async function runFixtureScan(
  fixtureId: string,
  scanMode: ScanMode,
  customCategories: string[],
  signal?: AbortSignal
): Promise<ScanReport> {
  if (window.ajkDesktop) {
    return window.ajkDesktop.scanFixture(fixtureId, scanMode, customCategories);
  }
  const res = await apiFetch('/api/scan/fixture', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      fixture_id: fixtureId,
      scan_mode: scanMode,
      custom_categories: customCategories,
    }),
    signal,
  });
  const data = await parseJson<{ scan: ScanReport }>(res);
  return data.scan;
}

export async function runFilesScan(
  projectLabel: string,
  files: { relative_path: string; content: string }[],
  scanMode: ScanMode,
  customCategories: string[],
  signal?: AbortSignal
): Promise<ScanReport> {
  if (window.ajkDesktop) {
    return window.ajkDesktop.scanFiles(projectLabel, files, scanMode, customCategories);
  }
  const res = await apiFetch('/api/scan/files', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      project_label: projectLabel,
      files,
      scan_mode: scanMode,
      custom_categories: customCategories,
    }),
    signal,
  });
  const data = await parseJson<{ scan: ScanReport }>(res);
  return data.scan;
}

export async function fetchScanLimits(): Promise<{
  plan_name: string;
  package_zip_bytes: number;
  effective_zip_bytes: number;
  server_ceiling_bytes: number;
  max_file_bytes: number;
  max_storage_bytes: number;
  remaining_storage_bytes: number;
}> {
  const res = await apiFetch('/api/scan/limits', {
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function runZipStreamScan(
  projectLabel: string,
  zipFile: File,
  scanMode: ScanMode,
  customCategories: string[],
  signal?: AbortSignal
): Promise<ScanReport> {
  if (window.ajkDesktop) {
    const buf = await zipFile.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return window.ajkDesktop.scanZipBase64(projectLabel, btoa(binary), scanMode, customCategories);
  }
  const params = new URLSearchParams({
    project_label: projectLabel,
    scan_mode: scanMode,
    custom_categories: customCategories.join(','),
  });
  const res = await apiFetch(`/api/scan/zip/stream?${params.toString()}`, {
    method: 'POST',
    headers: buildAuthHeaders({
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(zipFile.name),
    }),
    body: zipFile,
    signal,
  });
  const data = await parseJson<{ scan: ScanReport }>(res);
  return data.scan;
}

export async function runZipScan(
  projectLabel: string,
  zipBase64: string,
  scanMode: ScanMode,
  customCategories: string[],
  signal?: AbortSignal
): Promise<ScanReport> {
  if (window.ajkDesktop) {
    return window.ajkDesktop.scanZipBase64(projectLabel, zipBase64, scanMode, customCategories);
  }
  const res = await apiFetch('/api/scan/zip', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      project_label: projectLabel,
      zip_base64: zipBase64,
      scan_mode: scanMode,
      custom_categories: customCategories,
    }),
    signal,
  });
  const data = await parseJson<{ scan: ScanReport }>(res);
  return data.scan;
}

export async function runGitRepoScan(
  repoUrl: string,
  branch: string,
  projectLabel: string,
  scanMode: ScanMode,
  customCategories: string[],
  signal?: AbortSignal
): Promise<ScanReport> {
  const res = await apiFetch('/api/scan/git', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      repo_url: repoUrl,
      branch: branch || 'main',
      project_label: projectLabel,
      scan_mode: scanMode,
      custom_categories: customCategories,
    }),
    signal,
  });
  const data = await parseJson<{ scan: ScanReport }>(res);
  return data.scan;
}

export async function pickDesktopFolderAndScan(
  scanMode: ScanMode,
  customCategories: string[]
): Promise<{ cancelled: boolean; scan?: ScanReport }> {
  if (!window.ajkDesktop) {
    throw new Error('Native folder dialog is only available in the desktop application.');
  }
  return window.ajkDesktop.pickDirectoryAndScan(scanMode, customCategories);
}

export async function pickDesktopZipAndScan(
  scanMode: ScanMode,
  customCategories: string[]
): Promise<{ cancelled: boolean; scan?: ScanReport }> {
  if (!window.ajkDesktop) {
    throw new Error('Native ZIP dialog is only available in the desktop application.');
  }
  return window.ajkDesktop.pickZipAndScan(scanMode, customCategories);
}

export async function exportReportFile(id: string, format: 'html' | 'json' | 'csv'): Promise<void> {
  if (window.ajkDesktop) {
    await window.ajkDesktop.exportReport(id, format);
    return;
  }
  const res = await apiFetch(`/api/export/${encodeURIComponent(id)}?format=${format}`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Export failed (${res.status})`);
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, `${id}.${format}`);
}

export async function downloadPhpReleasePackage(): Promise<void> {
  if (window.ajkDesktop) {
    await window.ajkDesktop.savePhpReleaseBundle();
    return;
  }
  const res = await apiFetch('/api/download-release');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Release download failed (${res.status})`);
  }
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1] ? match[1].trim() : 'AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip';
  const blob = await res.blob();
  triggerBlobDownload(blob, fileName);
}

export async function downloadDedicatedCliPackage(): Promise<void> {
  if (window.ajkDesktop) {
    await window.ajkDesktop.savePhpReleaseBundle();
    return;
  }
  const res = await apiFetch('/api/download/php-cli');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `PHP CLI download failed (${res.status})`);
  }
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1] ? match[1].trim() : 'AJK-CodeDoctor-AI-PHP-CLI-0.1.0.zip';
  const blob = await res.blob();
  triggerBlobDownload(blob, fileName);
}

export async function downloadDeveloperSourcePackage(): Promise<void> {
  const res = await apiFetch('/api/download/source-code');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Source archive download failed (${res.status})`);
  }
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1] ? match[1].trim() : 'AJK-CodeDoctor-AI-Developer-Source-0.1.0.zip';
  const blob = await res.blob();
  triggerBlobDownload(blob, fileName);
}

export async function backupHistoryDatabase(): Promise<{ ok: boolean; canceled?: boolean; filePath?: string }> {
  if (window.ajkDesktop) {
    return window.ajkDesktop.backupHistory();
  }
  const res = await apiFetch('/api/history/backup', { headers: buildAuthHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Database backup requires administrator login (${res.status}).`);
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, `AJK-CodeDoctor-History-${new Date().toISOString().slice(0, 10)}.sqlite`);
  return { ok: true };
}

export async function restoreHistoryDatabase(file?: File): Promise<{ ok: boolean; canceled?: boolean; restoredCount?: number }> {
  if (window.ajkDesktop) {
    return window.ajkDesktop.restoreHistory();
  }
  if (!file) {
    throw new Error('Select a valid .sqlite backup file to restore.');
  }
  const buf = await file.arrayBuffer();
  const res = await apiFetch('/api/history/restore', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ sqlite_base64: encodeUint8Base64(new Uint8Array(buf)) }),
  });
  return parseJson(res);
}

// --- SEO Public Config & Admin APIs (Express Web Mode Only) ---

export async function fetchPublicSeoConfig(): Promise<SeoPublicConfig | null> {
  if (window.ajkDesktop) return null;
  const res = await apiFetch('/api/seo/public');
  return parseJson<SeoPublicConfig>(res);
}

export async function fetchSeoAuthStatus(): Promise<{ configured_via_env: boolean; passcode_claimed: boolean }> {
  const res = await apiFetch('/api/seo/admin/auth-status');
  return parseJson(res);
}

export async function claimSeoAdminPasscode(passcode: string): Promise<string> {
  const res = await apiFetch('/api/seo/admin/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await parseJson<{ token: string }>(res);
  return data.token;
}

export async function loginSeoAdmin(passcode: string): Promise<string> {
  const res = await apiFetch('/api/seo/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await parseJson<{ token: string }>(res);
  return data.token;
}

export async function logoutSeoAdmin(token?: string | null): Promise<void> {
  await apiFetch('/api/seo/admin/logout', { method: 'POST' }, token || undefined);
}

export async function fetchSeoAdminState(token?: string | null): Promise<SeoAdminState> {
  const res = await apiFetch('/api/seo/admin/state', {}, token || undefined);
  return parseJson<SeoAdminState>(res);
}

export async function saveSeoSettings(
  token: string | null | undefined,
  patch: Partial<SeoGlobalSettings>
): Promise<SeoGlobalSettings> {
  const res = await apiFetch(
    '/api/seo/admin/settings',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
    token || undefined
  );
  const data = await parseJson<{ settings: SeoGlobalSettings }>(res);
  return data.settings;
}

export async function saveSeoPageOverride(
  token: string | null | undefined,
  payload: Partial<SeoPageOverride> & { path: string; confirm_noindex_home?: boolean }
): Promise<SeoPageOverride> {
  const res = await apiFetch(
    '/api/seo/admin/page',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    token || undefined
  );
  const data = await parseJson<{ override: SeoPageOverride }>(res);
  return data.override;
}

export async function addSeoRedirect(
  token: string | null | undefined,
  sourcePath: string,
  targetPath: string,
  statusCode: 301 | 302
): Promise<SeoRedirectRule> {
  const res = await apiFetch(
    '/api/seo/admin/redirects',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source_path: sourcePath, target_path: targetPath, status_code: statusCode }),
    },
    token || undefined
  );
  const data = await parseJson<{ redirect: SeoRedirectRule }>(res);
  return data.redirect;
}

export async function deleteSeoRedirect(token: string | null | undefined, id: string): Promise<void> {
  const res = await apiFetch(
    `/api/seo/admin/redirects/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    token || undefined
  );
  await parseJson(res);
}

export async function runSeoAudit(token?: string | null): Promise<SeoAuditReport> {
  const res = await apiFetch('/api/seo/admin/audit', { method: 'POST' }, token || undefined);
  const data = await parseJson<{ audit: SeoAuditReport }>(res);
  return data.audit;
}

export async function exportSeoAuditReport(token: string | null | undefined, format: 'html' | 'json'): Promise<void> {
  const res = await apiFetch(`/api/seo/admin/audit/export?format=${format}`, {}, token || undefined);
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, `ajk-seo-audit.${format}`);
}

// --- SaaS Public Bootstrap, Plans, Pricing, Releases, Tracking & Contact ---

export async function fetchPublicBootstrap(): Promise<PublicBootstrapConfig | null> {
  if (window.ajkDesktop) return null;
  const res = await apiFetch('/api/v1/bootstrap');
  return parseJson<PublicBootstrapConfig>(res);
}

export async function trackAffiliateClick(referralCode: string, landingPath = '/'): Promise<{ recorded: boolean }> {
  const res = await apiFetch('/api/v1/affiliates/track-click', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ referral_code: referralCode, landing_path: landingPath }),
  });
  return parseJson(res);
}

export async function fetchPublicPlans(coupon?: string): Promise<{
  currency: string;
  subscriptions_enabled: boolean;
  payments_enabled: boolean;
  infrastructure_ceilings?: {
    server_max_upload_bytes: number;
    global_max_pages_per_audit: number;
    global_max_depth: number;
  };
  durations: BillingDuration[];
  plans: SubscriptionPlan[];
}> {
  const qs = coupon && coupon.trim() ? `?coupon=${encodeURIComponent(coupon.trim())}` : '';
  const res = await apiFetch(`/api/v1/plans${qs}`);
  return parseJson(res);
}

export async function previewPlanPrice(payload: {
  plan_id: string;
  duration_id: string;
  coupon_code?: string;
}): Promise<{
  plan_name: string;
  duration_label: string;
  coupon_applied: boolean;
  computed: ComputedPriceBreakdown;
}> {
  const res = await apiFetch('/api/v1/pricing/preview', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchPublicReleases(): Promise<{
  downloads_enabled: boolean;
  releases: SoftwareReleaseRecord[];
}> {
  const res = await apiFetch('/api/v1/releases');
  return parseJson(res);
}

function triggerNativeFileDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function performPrecheckedInstallerDownload(url: string, fallbackName: string): Promise<void> {
  const headRes = await apiFetch(url, { method: 'HEAD' });
  if (!headRes.ok) {
    // HEAD has no body — fetch the JSON error payload safely
    const errRes = await apiFetch(url);
    const err = await errRes.json().catch(() => ({}));
    throw new Error(String(err?.error || `Unable to download release artifact (${headRes.status}).`));
  }
  if (!activeSaasToken) {
    triggerNativeFileDownload(url, fallbackName);
    return;
  }
  const res = await apiFetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(String(err?.error || `Unable to download release artifact (${res.status}).`));
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, fallbackName);
}

export async function downloadReleaseBinary(releaseId: string, artifact: 'setup' | 'portable', fileName?: string): Promise<void> {
  const url = `/api/v1/releases/${encodeURIComponent(releaseId)}/download/${artifact}`;
  await performPrecheckedInstallerDownload(url, fileName || `ajk-codedoctor-${artifact}`);
}

export async function downloadOsReleaseBinary(releaseId: string, slot: string, fileName?: string): Promise<void> {
  const url = `/api/v1/releases/${encodeURIComponent(releaseId)}/download-os/${encodeURIComponent(slot)}`;
  await performPrecheckedInstallerDownload(url, fileName || `ajk-codedoctor-${slot}`);
}

export async function submitContactInquiry(payload: {
  email: string;
  subject?: string;
  message: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await apiFetch('/api/v1/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

// --- SaaS Unified User Panel Auth & Independent Admin Panel Auth APIs ---

export async function fetchAdminBootstrapStatus(): Promise<{ has_admin: boolean }> {
  const res = await apiFetch('/api/v1/admin/auth/bootstrap-status');
  return parseJson(res);
}

export async function fetchAdminAuthStatus(): Promise<{ has_admin: boolean }> {
  const res = await apiFetch('/api/v1/admin/auth/bootstrap-status');
  return parseJson(res);
}

export async function claimInitialAdmin(payload: {
  email: string;
  full_name: string;
  password: string;
}): Promise<{ token?: string; user: SaasUser; entitlements: EffectiveEntitlements; panel_scope?: 'admin' }> {
  const res = await apiFetch('/api/v1/admin/auth/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export const claimAdminConsole = claimInitialAdmin;

export async function loginAdminAccount(payload: {
  email: string;
  password: string;
  totp_code?: string;
}): Promise<{ user: SaasUser; entitlements: EffectiveEntitlements; panel_scope: 'admin' }> {
  const res = await apiFetch('/api/v1/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new AdminLoginError(`Invalid server response (${res.status})`, false);
  }
  if (!res.ok) {
    throw new AdminLoginError(
      String(data?.error || `Admin sign-in failed (${res.status})`),
      Boolean(data?.mfa_required)
    );
  }
  return data as { user: SaasUser; entitlements: EffectiveEntitlements; panel_scope: 'admin' };
}

export async function logoutAdminAccount(): Promise<void> {
  await apiFetch('/api/v1/admin/auth/logout', { method: 'POST' }).catch(() => {});
}

export async function fetchAdminMe(): Promise<{
  user: SaasUser;
  panel_scope: 'admin';
  last_reauth_at: string | null;
}> {
  const res = await apiFetch('/api/v1/admin/auth/me');
  return parseJson(res);
}

export async function reauthAdminSession(
  password: string,
  totpCode?: string
): Promise<{ ok: boolean; last_reauth_at: string }> {
  const res = await apiFetch('/api/v1/admin/auth/reauth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, totp_code: totpCode }),
  });
  return parseJson(res);
}

export async function setupAdminMfa(): Promise<{ secret: string; otpauth_uri: string }> {
  const res = await apiFetch('/api/v1/admin/auth/mfa/setup', { method: 'POST' });
  return parseJson(res);
}

export async function enableAdminMfa(totpCode: string): Promise<{ enabled: boolean }> {
  const res = await apiFetch('/api/v1/admin/auth/mfa/enable', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ totp_code: totpCode }),
  });
  return parseJson(res);
}

export async function disableAdminMfa(password: string, totpCode: string): Promise<{ enabled: boolean }> {
  const res = await apiFetch('/api/v1/admin/auth/mfa/disable', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, totp_code: totpCode }),
  });
  return parseJson(res);
}

export async function registerSaasAccount(payload: {
  email: string;
  full_name: string;
  phone?: string;
  password: string;
  referral_code?: string;
}): Promise<{
  token?: string;
  user: SaasUser;
  entitlements: EffectiveEntitlements;
  email_verification_required: boolean;
  verification_email_sent?: boolean;
}> {
  const res = await apiFetch('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, client_type: 'web' }),
  });
  return parseJson(res);
}

export async function loginSaasAccount(payload: {
  email: string;
  password: string;
}): Promise<{ token?: string; user: SaasUser; entitlements: EffectiveEntitlements }> {
  const res = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, client_type: 'web' }),
  });
  return parseJson(res);
}

export async function desktopLoginApiKey(apiKey: string): Promise<{ user: SaasUser; entitlements: EffectiveEntitlements }> {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey.startsWith('ajk_key_')) {
    throw new Error('Invalid Personal API Key format (must start with ajk_key_).');
  }
  if (window.ajkDesktop?.saasLoginApiKey) {
    const res = await window.ajkDesktop.saasLoginApiKey(cleanKey);
    return { user: res.user, entitlements: res.entitlements };
  }
  const res = await apiFetch('/api/v1/auth/me', { headers: { Authorization: `Bearer ${cleanKey}` } });
  const data = await parseJson<{ user: SaasUser; entitlements: EffectiveEntitlements }>(res);
  setSaasAuthToken(cleanKey);
  return data;
}

export async function logoutSaasAccount(token?: string): Promise<void> {
  if (window.ajkDesktop?.saasLogout) {
    await window.ajkDesktop.saasLogout();
    return;
  }
  await apiFetch('/api/v1/auth/logout', { method: 'POST' }, token).catch(() => {});
}

export async function verifySaasEmailToken(token: string): Promise<{ ok: boolean }> {
  const res = await apiFetch('/api/v1/auth/verify-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  return parseJson(res);
}

export async function requestSaasPasswordReset(email: string): Promise<{
  ok: boolean;
  email_sent?: boolean;
  message: string;
}> {
  const res = await apiFetch('/api/v1/auth/request-password-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return parseJson(res);
}

export async function confirmSaasPasswordReset(token: string, newPassword: string): Promise<{ ok: boolean }> {
  const res = await apiFetch('/api/v1/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  return parseJson(res);
}

export async function fetchSaasProfile(token?: string): Promise<{
  user: SaasUser;
  entitlements: EffectiveEntitlements;
  platform: PublicBootstrapConfig;
}> {
  if (window.ajkDesktop?.saasGetProfile) {
    const res = await window.ajkDesktop.saasGetProfile();
    if (!res) {
      throw new Error('Desktop account not signed in.');
    }
    return {
      user: res.user,
      entitlements: res.entitlements,
      platform: res.platform!,
    };
  }
  const res = await apiFetch('/api/v1/auth/me', {}, token);
  return parseJson(res);
}

export async function fetchAccountOverview(token?: string): Promise<AccountOverviewResponse> {
  const res = await apiFetch('/api/v1/account/overview', { headers: buildAuthHeaders({}, token) });
  return parseJson(res);
}

export async function fetchAccountDownloads(token?: string): Promise<AccountDownloadsResponse> {
  const res = await apiFetch('/api/v1/account/downloads', { headers: buildAuthHeaders({}, token) });
  return parseJson(res);
}

export async function updateOwnProfile(payload: {
  full_name?: string;
  notification_prefs?: Record<string, boolean>;
}): Promise<{ user: SaasUser }> {
  const res = await apiFetch('/api/v1/account/profile', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteOwnAccount(confirmEmail: string): Promise<{ ok: boolean }> {
  const res = await apiFetch('/api/v1/account/delete', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ confirm_email: confirmEmail }),
  });
  return parseJson(res);
}

export async function fetchUserApiKeys(): Promise<{ api_keys: ApiKeyRecord[] }> {
  const res = await apiFetch('/api/v1/account/api-keys', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function createUserApiKey(name: string, scopes: string[] = ['scan', 'history']): Promise<{
  key_record: ApiKeyRecord;
  raw_key: string;
}> {
  const res = await apiFetch('/api/v1/account/api-keys', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name, scopes }),
  });
  return parseJson(res);
}

export async function revokeUserApiKey(id: string): Promise<{ ok: boolean }> {
  const res = await apiFetch(`/api/v1/account/api-keys/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function markNotificationRead(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/account/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function markAllNotificationsRead(): Promise<void> {
  const res = await apiFetch('/api/v1/account/notifications/read-all', {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function deleteAccountProject(id: string): Promise<{ entitlements: EffectiveEntitlements }> {
  const res = await apiFetch(`/api/v1/account/projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function checkoutSubscriptionOrder(payload: {
  plan_id: string;
  duration_id: string;
  provider_key: string;
  coupon_code?: string;
  bank_reference?: string;
  payer_note?: string;
  custom_fields?: Record<string, string>;
}): Promise<{
  mode?: string;
  activated_immediately?: boolean;
  payment?: PaymentRecord;
  invoice?: InvoiceRecord;
  subscription?: UserSubscriptionRecord;
  pricing?: ComputedPriceBreakdown;
  binance_order?: {
    prepay_id?: string;
    checkout_url?: string;
    qr_content?: string;
    merchant_trade_no?: string;
    currency?: string;
  } | null;
  entitlements: EffectiveEntitlements;
}> {
  const res = await apiFetch('/api/v1/account/subscriptions/checkout', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function reconcileBinancePayment(paymentId: string): Promise<{
  status: string;
  activated: boolean;
  detail: string;
  entitlements: EffectiveEntitlements;
}> {
  const res = await apiFetch(`/api/v1/account/payments/${encodeURIComponent(paymentId)}/reconcile-binance`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function cancelActiveSubscription(): Promise<{
  subscription: UserSubscriptionRecord;
  entitlements: EffectiveEntitlements;
}> {
  const res = await apiFetch('/api/v1/account/subscriptions/cancel', {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

// --- Website Security Scanner & Domain Verifications ---

export async function fetchScannerDomains(): Promise<{ domains: WebsiteDomainRecord[] }> {
  const res = await apiFetch('/api/v1/scanner/domains', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function addScannerDomain(
  domain: string,
  verificationMethod: 'dns_txt' | 'html_file' | 'meta_tag'
): Promise<{ domain: WebsiteDomainRecord }> {
  const res = await apiFetch('/api/v1/scanner/domains', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ domain, verification_method: verificationMethod }),
  });
  return parseJson(res);
}

export async function verifyScannerDomain(
  domainId: string,
  verificationMethod?: 'dns_txt' | 'html_file' | 'meta_tag'
): Promise<{ verified: boolean; detail: string; domain: WebsiteDomainRecord }> {
  const res = await apiFetch(`/api/v1/scanner/domains/${encodeURIComponent(domainId)}/verify`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ verification_method: verificationMethod }),
  });
  return parseJson(res);
}

export async function deleteScannerDomain(domainId: string): Promise<void> {
  const res = await apiFetch(`/api/v1/scanner/domains/${encodeURIComponent(domainId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function fetchWebsiteScanJobs(limit = 50): Promise<{ jobs: WebsiteScanJobRecord[] }> {
  const res = await apiFetch(`/api/v1/scanner/jobs?limit=${limit}`, { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function startWebsiteScanJob(
  targetUrl: string,
  scanMode: 'passive' | 'verified_deep'
): Promise<{ job: WebsiteScanJobRecord }> {
  const res = await apiFetch('/api/v1/scanner/jobs', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ target_url: targetUrl, scan_mode: scanMode }),
  });
  return parseJson(res);
}

export async function fetchWebsiteScanJobDetail(jobId: string): Promise<{ job: WebsiteScanJobRecord }> {
  const res = await apiFetch(`/api/v1/scanner/jobs/${encodeURIComponent(jobId)}`, { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function cancelWebsiteScanJob(jobId: string): Promise<{ ok: boolean }> {
  const res = await apiFetch(`/api/v1/scanner/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function exportWebsiteScanReport(jobId: string, format: 'html' | 'json' | 'csv'): Promise<void> {
  const res = await apiFetch(`/api/v1/scanner/jobs/${encodeURIComponent(jobId)}/export?format=${format}`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Export failed (${res.status}).`);
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, `${jobId}.${format}`);
}

// --- Affiliate Portal APIs ---

export async function fetchAffiliateDashboard(): Promise<AffiliateDashboardData> {
  const res = await apiFetch('/api/v1/affiliates/me', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function applyForAffiliateAccount(payload: {
  preferred_code?: string;
  payout_method?: string;
  payout_details?: Record<string, unknown>;
  notes?: string;
}): Promise<{ affiliate: Record<string, unknown>; dashboard: AffiliateDashboardData }> {
  const res = await apiFetch('/api/v1/affiliates/apply', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateAffiliateReferralCode(referralCode: string): Promise<{
  ok: boolean;
  referral_code: string;
  dashboard: AffiliateDashboardData;
}> {
  const res = await apiFetch('/api/v1/affiliates/referral-code', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ referral_code: referralCode }),
  });
  return parseJson(res);
}

export async function requestAffiliatePayout(payload: {
  gateway_id?: string;
  payout_method?: string;
  payout_details?: Record<string, unknown>;
  amount_cents?: number;
  idempotency_key?: string;
}): Promise<{ payout: Record<string, unknown>; dashboard: AffiliateDashboardData }> {
  const res = await apiFetch('/api/v1/affiliates/payouts', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

// --- AI Assist Gateway (Web + Electron Desktop) ---

export async function requestAiAssist(payload: {
  action: 'explain_issue' | 'suggest_fix' | 'refactoring_guidance' | 'report_summary';
  finding_check_id?: string;
  finding_title: string;
  finding_description: string;
  finding_file_path: string;
  finding_line: number | null;
  code_snippet?: string;
  language_hint?: string;
}): Promise<AiAssistResponse> {
  if (window.ajkDesktop?.saasAiAssist) {
    return window.ajkDesktop.saasAiAssist(payload);
  }
  const res = await apiFetch('/api/v1/ai/assist', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  try {
    return JSON.parse(text) as AiAssistResponse;
  } catch {
    return { ok: false, status_code: res.status, error: 'Invalid AI gateway response.' };
  }
}

// --- Desktop Bridge Helpers ---

export async function desktopGetSaasConfig(): Promise<{ apiBaseUrl: string; signedIn: boolean } | null> {
  if (!window.ajkDesktop?.saasGetConfig) return null;
  return window.ajkDesktop.saasGetConfig();
}

export async function desktopSetApiBaseUrl(url: string): Promise<{ apiBaseUrl: string }> {
  if (!window.ajkDesktop?.saasSetApiBaseUrl) {
    throw new Error('Desktop configuration is only available in the desktop app.');
  }
  return window.ajkDesktop.saasSetApiBaseUrl(url);
}

export async function desktopLoginSaas(email: string, password: string) {
  if (!window.ajkDesktop?.saasLogin) {
    throw new Error('Desktop login is only available in the desktop app.');
  }
  return window.ajkDesktop.saasLogin(email, password);
}

export async function desktopCheckUpdate() {
  if (!window.ajkDesktop?.saasCheckUpdate) {
    throw new Error('Desktop update check is only available in the desktop app.');
  }
  return window.ajkDesktop.saasCheckUpdate();
}

// --- SaaS Admin APIs (25-Section Control Center) ---

export async function fetchAdminOverview(): Promise<{
  metrics: AdminOverviewMetrics;
  settings: CentralizedSettings;
  audit_logs: AdminAuditLogRecord[];
}> {
  const res = await apiFetch('/api/v1/admin/overview', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function fetchAdminAnalytics(): Promise<AdminAnalyticsData> {
  const res = await apiFetch('/api/v1/admin/analytics', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function updateCentralizedSettings(patch: Partial<CentralizedSettings>): Promise<CentralizedSettings> {
  const res = await apiFetch('/api/v1/admin/settings', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ settings: CentralizedSettings }>(res);
  return data.settings;
}

export async function fetchAdminUsers(search = ''): Promise<(SaasUser & { plan_name?: string; sub_status?: string; sub_expires_at?: string | null })[]> {
  const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  const res = await apiFetch(`/api/v1/admin/users${qs}`, { headers: buildAuthHeaders() });
  const data = await parseJson<{ users: (SaasUser & { plan_name?: string; sub_status?: string; sub_expires_at?: string | null })[] }>(res);
  return data.users;
}

export async function updateAdminUser(
  id: string,
  patch: Partial<{ role: 'user' | 'admin'; status: 'active' | 'suspended'; email_verified: boolean; full_name: string; quota_overrides: Record<string, unknown> }>
): Promise<SaasUser> {
  const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ user: SaasUser }>(res);
  return data.user;
}

export async function updateAdminUserDownloadAccess(
  userId: string,
  override: 'default' | 'granted' | 'revoked'
): Promise<{ ok: boolean; user: SaasUser }> {
  const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(userId)}/download-access`, {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ download_access_override: override }),
  });
  return parseJson(res);
}

export async function softDeleteAdminUser(id: string, reason?: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}/soft-delete`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason }),
  });
  await parseJson(res);
}

export async function restoreAdminUser(id: string): Promise<SaasUser> {
  const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  const data = await parseJson<{ user: SaasUser }>(res);
  return data.user;
}

export async function revokeAdminUserSessions(id: string): Promise<{ revoked_count: number }> {
  const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}/revoke-sessions`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function assignAdminUserSubscription(
  userId: string,
  payload: { plan_id: string; duration_id: string; status: string; expires_at?: string | null; notes?: string }
): Promise<{ subscription: UserSubscriptionRecord }> {
  const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(userId)}/subscription`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchAdminSubscriptions(): Promise<{ subscriptions: UserSubscriptionRecord[] }> {
  const res = await apiFetch('/api/v1/admin/subscriptions', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function fetchAdminPackages(): Promise<{
  durations: BillingDuration[];
  plans: SubscriptionPlan[];
  coupons: CouponRecord[];
  coupon_analytics?: CouponRecord[];
}> {
  const res = await apiFetch('/api/v1/admin/packages', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminDuration(payload: {
  id?: string;
  slug: string;
  label: string;
  months: number;
  sort_order?: number;
  is_active?: boolean;
}): Promise<BillingDuration> {
  const res = await apiFetch('/api/v1/admin/durations', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ duration: BillingDuration }>(res);
  return data.duration;
}

export async function deleteAdminDuration(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/durations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function saveAdminPackage(payload: {
  id?: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  badge_label: string;
  is_free: boolean;
  purchase_kind?: 'subscription' | 'one_time';
  allowed_platforms?: string[];
  download_access_enabled?: boolean;
  max_release_version?: string;
  sort_order: number;
  is_active: boolean;
}): Promise<SubscriptionPlan> {
  const res = await apiFetch('/api/v1/admin/packages', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ plan: SubscriptionPlan }>(res);
  return data.plan;
}

export async function duplicateAdminPackage(id: string): Promise<SubscriptionPlan> {
  const res = await apiFetch(`/api/v1/admin/packages/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  const data = await parseJson<{ plan: SubscriptionPlan }>(res);
  return data.plan;
}

export async function setAdminPackageLifecycle(
  id: string,
  action: 'activate' | 'deactivate' | 'archive' | 'unarchive' | 'delete'
): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/packages/${encodeURIComponent(id)}/lifecycle`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ action }),
  });
  await parseJson(res);
}

export async function saveAdminPackageFeature(
  planId: string,
  payload: {
    feature_key: string;
    feature_label: string;
    category: string;
    value_type: PlanFeature['value_type'];
    value_text: string;
    unit: string;
    sort_order: number;
  }
): Promise<PlanFeature> {
  const res = await apiFetch(`/api/v1/admin/packages/${encodeURIComponent(planId)}/features`, {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ feature: PlanFeature }>(res);
  return data.feature;
}

export async function deleteAdminPackageFeature(planId: string, featureKey: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/packages/${encodeURIComponent(planId)}/features/${encodeURIComponent(featureKey)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function saveAdminPackagePricing(
  planId: string,
  payload: {
    duration_id: string;
    base_price_cents: number;
    discount_type: 'none' | 'percent' | 'fixed';
    discount_value: number;
    promo_label?: string;
    promo_starts_at?: string | null;
    promo_ends_at?: string | null;
    requires_coupon?: boolean;
    is_available?: boolean;
  }
): Promise<PlanDurationPricing> {
  const res = await apiFetch(`/api/v1/admin/packages/${encodeURIComponent(planId)}/pricing`, {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ pricing: PlanDurationPricing }>(res);
  return data.pricing;
}

export async function saveAdminCoupon(payload: {
  id?: string;
  code: string;
  name?: string;
  description?: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  max_redemptions?: number | null;
  per_user_limit?: number | null;
  first_purchase_only?: boolean;
  min_plan_slug?: string | null;
  min_purchase_cents?: number;
  max_discount_cents?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
  is_active: boolean;
}): Promise<CouponRecord> {
  const res = await apiFetch('/api/v1/admin/coupons', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ coupon: CouponRecord }>(res);
  return data.coupon;
}

export async function deleteAdminCoupon(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/coupons/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function fetchAdminPayments(): Promise<{
  payments: PaymentRecord[];
  providers: PaymentProviderRecord[];
}> {
  const res = await apiFetch('/api/v1/admin/payments', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminPaymentProvider(payload: Partial<PaymentProviderRecord> & {
  provider_key: string;
  display_name: string;
  provider_type: PaymentProviderRecord['provider_type'];
  is_enabled: boolean;
  instructions_text: string;
}): Promise<PaymentProviderRecord> {
  const res = await apiFetch('/api/v1/admin/payment-providers', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ provider: PaymentProviderRecord }>(res);
  return data.provider;
}

export async function deleteAdminPaymentProvider(idOrKey: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/payment-providers/${encodeURIComponent(idOrKey)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function fetchAdminBinancePay(): Promise<{ config: BinancePayAdminConfig }> {
  const res = await apiFetch('/api/v1/admin/binance-pay', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminBinancePay(payload: {
  is_enabled?: boolean;
  merchant_id?: string;
  api_key?: string;
  secret_key?: string;
  certificate_sn?: string;
  webhook_public_cert_pem?: string;
  api_base_url?: string;
  default_pay_currency?: string;
  instructions_text?: string;
}): Promise<{ config: BinancePayAdminConfig }> {
  const res = await apiFetch('/api/v1/admin/binance-pay', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function testAdminBinancePay(): Promise<{ ok: boolean; message: string }> {
  const res = await apiFetch('/api/v1/admin/binance-pay/test', {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function reconcileAdminBinancePayment(paymentId: string): Promise<{ status: string; activated: boolean; detail: string }> {
  const res = await apiFetch(`/api/v1/admin/payments/${encodeURIComponent(paymentId)}/reconcile-binance`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function approveAdminPayment(id: string, externalRef?: string): Promise<PaymentRecord> {
  const res = await apiFetch(`/api/v1/admin/payments/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ external_ref: externalRef || 'admin_verified' }),
  });
  const data = await parseJson<{ payment: PaymentRecord }>(res);
  return data.payment;
}

export async function rejectAdminPayment(id: string, reason: string): Promise<PaymentRecord> {
  const res = await apiFetch(`/api/v1/admin/payments/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason }),
  });
  const data = await parseJson<{ payment: PaymentRecord }>(res);
  return data.payment;
}

export async function refundAdminPayment(id: string, reason: string): Promise<PaymentRecord> {
  const res = await apiFetch(`/api/v1/admin/payments/${encodeURIComponent(id)}/refund`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason }),
  });
  const data = await parseJson<{ payment: PaymentRecord }>(res);
  return data.payment;
}

export async function fetchAdminInvoices(): Promise<{ invoices: InvoiceRecord[] }> {
  const res = await apiFetch('/api/v1/admin/invoices', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function fetchAdminAccounting(): Promise<{
  accounting: AccountingOverview;
  expenses: ExpenseRecord[];
  refunds: Record<string, unknown>[];
}> {
  const res = await apiFetch('/api/v1/admin/accounting', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminExpense(payload: {
  id?: string;
  title: string;
  category: string;
  amount_cents: number;
  currency?: string;
  incurred_at?: string;
  notes?: string;
}): Promise<{ expense: ExpenseRecord }> {
  const res = await apiFetch('/api/v1/admin/expenses', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteAdminExpense(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/expenses/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function fetchAdminAffiliates(): Promise<{
  affiliates: Record<string, unknown>[];
  settings: AffiliateSettingsRecord;
  commissions: Record<string, unknown>[];
  payouts: Record<string, unknown>[];
}> {
  const res = await apiFetch('/api/v1/admin/affiliates', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminAffiliateSettings(patch: Partial<AffiliateSettingsRecord>): Promise<{ settings: AffiliateSettingsRecord }> {
  const res = await apiFetch('/api/v1/admin/affiliates/settings', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function updateAdminAffiliate(
  id: string,
  patch: Partial<{
    status: 'pending' | 'approved' | 'suspended' | 'rejected';
    commission_type: 'percent' | 'fixed';
    first_commission_rate: number;
    renewal_commission_rate: number;
    notes: string;
  }>
): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/affiliates/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  await parseJson(res);
}

export async function updateAdminCommissionStatus(
  id: string,
  status: 'approved' | 'payable' | 'paid' | 'reversed' | 'rejected',
  notes?: string
): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/commissions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status, notes }),
  });
  await parseJson(res);
}

export async function processAdminAffiliatePayout(
  id: string,
  action: 'approve' | 'mark_paid' | 'reject',
  transactionReference?: string,
  adminNotes?: string
): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/payouts/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ transaction_reference: transactionReference, admin_notes: adminNotes }),
  });
  await parseJson(res);
}

export async function fetchAdminWebsiteScans(): Promise<{
  jobs: WebsiteScanJobRecord[];
  domains: WebsiteDomainRecord[];
  analytics: AdminAnalyticsData['website_scanner'];
  settings: Record<string, unknown>;
}> {
  const res = await apiFetch('/api/v1/admin/website-scans', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function deleteAdminDomain(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/domains/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function saveAdminScannerSettings(patch: Record<string, unknown>): Promise<{ settings: Record<string, unknown> }> {
  const res = await apiFetch('/api/v1/admin/scanner-settings', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function fetchAdminBranding(): Promise<{ branding: BrandingPublicBundle }> {
  const res = await apiFetch('/api/v1/admin/branding', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function uploadAdminBrandingSlot(
  slotKey: BrandingSlotKey,
  dataUrl: string
): Promise<{ branding: BrandingPublicBundle }> {
  const res = await apiFetch('/api/v1/admin/branding/slot', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ slot_key: slotKey, data_url: dataUrl }),
  });
  return parseJson(res);
}

export async function resetAdminBrandingSlot(slotKey: BrandingSlotKey): Promise<{ branding: BrandingPublicBundle }> {
  const res = await apiFetch(`/api/v1/admin/branding/slot/${encodeURIComponent(slotKey)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function saveAdminBrandingMeta(patch: {
  brand_name?: string;
  tagline?: string;
  footer_copyright?: string;
  primary_accent_hex?: string;
}): Promise<{ branding: BrandingPublicBundle }> {
  const res = await apiFetch('/api/v1/admin/branding/meta', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function fetchAdminWebsiteContent(): Promise<{ items: WebsiteContentItem[] }> {
  const res = await apiFetch('/api/v1/admin/website-content', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminWebsiteContent(payload: Partial<WebsiteContentItem> & { title: string }): Promise<{ item: WebsiteContentItem }> {
  const res = await apiFetch('/api/v1/admin/website-content', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function deleteAdminWebsiteContent(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/website-content/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function fetchAdminEmailSettings(): Promise<{
  settings: EmailSettingsAdmin;
  logs: EmailLogRecord[];
}> {
  const res = await apiFetch('/api/v1/admin/email', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminEmailSettings(patch: {
  enabled?: boolean;
  smtp_host?: string;
  smtp_port?: number;
  smtp_secure?: boolean;
  smtp_user?: string;
  smtp_pass?: string;
  clear_smtp_pass?: boolean;
  from_name?: string;
  from_email?: string;
  reply_to?: string;
}): Promise<{ settings: EmailSettingsAdmin }> {
  const res = await apiFetch('/api/v1/admin/email', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function sendAdminTestEmail(recipient: string): Promise<{ ok: boolean; status: string; error?: string }> {
  const res = await apiFetch('/api/v1/admin/email/test', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ recipient }),
  });
  return parseJson(res);
}

export async function fetchAdminReleases(): Promise<{
  releases: SoftwareReleaseRecord[];
  download_logs: Record<string, unknown>[];
  analytics?: ReleaseDownloadAnalytics;
}> {
  const res = await apiFetch('/api/v1/admin/releases', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminRelease(payload: Partial<SoftwareReleaseRecord> & { version: string; title: string }): Promise<SoftwareReleaseRecord> {
  const res = await apiFetch('/api/v1/admin/releases', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }, undefined, 'POST'),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ release: SoftwareReleaseRecord }>(res);
  return data.release;
}

export async function deleteAdminRelease(releaseId: string): Promise<{ ok: boolean }> {
  const res = await apiFetch(`/api/v1/admin/releases/${encodeURIComponent(releaseId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(undefined, undefined, 'DELETE'),
  });
  return parseJson(res);
}

export async function toggleAdminReleaseArtifact(
  releaseId: string,
  slot: string,
  enabled: boolean
): Promise<{ artifact: Record<string, unknown>; release?: SoftwareReleaseRecord }> {
  const res = await apiFetch(`/api/v1/admin/releases/${encodeURIComponent(releaseId)}/artifacts/${encodeURIComponent(slot)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }, undefined, 'PATCH'),
    body: JSON.stringify({ enabled }),
  });
  return parseJson(res);
}

async function uploadInstallerToEndpoint(url: string, file: File): Promise<Response> {
  if (file.size > 20 * 1024 * 1024) {
    return apiFetch(url, {
      method: 'POST',
      headers: buildAuthHeaders(
        {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
          'X-File-Mime': file.type || 'application/octet-stream',
        },
        undefined,
        'POST'
      ),
      body: file,
    });
  }
  const buf = await file.arrayBuffer();
  return apiFetch(url, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }, undefined, 'POST'),
    body: JSON.stringify({ file_name: file.name, content_base64: encodeUint8Base64(new Uint8Array(buf)) }),
  });
}

export async function uploadAdminReleaseBinary(
  releaseId: string,
  artifact: 'setup' | 'portable',
  file: File
): Promise<SoftwareReleaseRecord> {
  const res = await uploadInstallerToEndpoint(
    `/api/v1/admin/releases/${encodeURIComponent(releaseId)}/upload/${artifact}`,
    file
  );
  const data = await parseJson<{ release: SoftwareReleaseRecord }>(res);
  return data.release;
}

export async function uploadAdminMultiOsBinary(
  releaseId: string,
  osSlot: string,
  file: File
): Promise<{ artifact: Record<string, unknown>; release: SoftwareReleaseRecord }> {
  const res = await uploadInstallerToEndpoint(
    `/api/v1/admin/releases/${encodeURIComponent(releaseId)}/upload-os/${encodeURIComponent(osSlot)}`,
    file
  );
  return parseJson(res);
}

export async function fetchAdminAiProviders(): Promise<{
  providers: AiProviderPublicView[];
  presets?: import('./types').AiProviderPreset[];
  models?: import('./types').AiModelRecord[];
  usage_logs: Record<string, unknown>[];
  budget_counts: { daily_used: number; monthly_used: number };
}> {
  const res = await apiFetch('/api/v1/admin/ai-providers', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminAiProvider(payload: {
  id?: string;
  provider_key: string;
  display_name: string;
  api_format: import('./types').AiApiFormat;
  base_url: string;
  api_key?: string;
  clear_api_key?: boolean;
  org_id?: string;
  api_version?: string;
  temperature?: number;
  default_model: string;
  fallback_model?: string;
  timeout_ms: number;
  max_input_tokens: number;
  max_output_tokens: number;
  daily_budget_requests: number;
  monthly_budget_requests: number;
  priority?: number;
  allow_local_endpoint?: boolean;
  is_enabled: boolean;
  is_primary: boolean;
  is_archived?: boolean;
}): Promise<AiProviderPublicView> {
  const res = await apiFetch('/api/v1/admin/ai-providers', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ provider: AiProviderPublicView }>(res);
  return data.provider;
}

export async function testAdminAiProvider(
  id: string,
  draftOverride?: Record<string, unknown>
): Promise<import('./types').AiConnectionTestResult> {
  const res = await apiFetch(`/api/v1/admin/ai-providers/${encodeURIComponent(id)}/test`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(draftOverride ?? {}),
  });
  return parseJson(res);
}

export async function testAdminAiProviderDraft(
  draft: Record<string, unknown>
): Promise<import('./types').AiConnectionTestResult> {
  const res = await apiFetch('/api/v1/admin/ai-providers/test-draft', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(draft),
  });
  return parseJson(res);
}

export async function deleteAdminAiProvider(id: string): Promise<{ ok: boolean; deleted: boolean; archived: boolean }> {
  const res = await apiFetch(`/api/v1/admin/ai-providers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

// --- Dynamic AI Model Management ---
export async function fetchAdminAiModels(providerKey?: string): Promise<{ models: import('./types').AiModelRecord[] }> {
  const qs = providerKey ? `?provider_key=${encodeURIComponent(providerKey)}` : '';
  const res = await apiFetch(`/api/v1/admin/ai-models${qs}`, { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminAiModel(payload: Partial<import('./types').AiModelRecord> & {
  provider_id: string;
  model_id: string;
  display_name: string;
}): Promise<import('./types').AiModelRecord> {
  const res = await apiFetch('/api/v1/admin/ai-models', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ model: import('./types').AiModelRecord }>(res);
  return data.model;
}

export async function deleteAdminAiModel(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/ai-models/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

// --- Research Providers ---
export async function fetchAdminResearchProviders(): Promise<{
  providers: import('./types').ResearchProviderPublicView[];
  presets: import('./types').ResearchProviderPreset[];
  usage_logs: Record<string, unknown>[];
}> {
  const res = await apiFetch('/api/v1/admin/research-providers', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminResearchProvider(
  payload: Record<string, unknown>
): Promise<import('./types').ResearchProviderPublicView> {
  const res = await apiFetch('/api/v1/admin/research-providers', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ provider: import('./types').ResearchProviderPublicView }>(res);
  return data.provider;
}

export async function testAdminResearchProvider(
  id: string,
  draftOverride?: Record<string, unknown>
): Promise<import('./types').ResearchQueryResult> {
  const res = await apiFetch(`/api/v1/admin/research-providers/${encodeURIComponent(id)}/test`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(draftOverride ?? {}),
  });
  return parseJson(res);
}

export async function testAdminResearchProviderDraft(
  draft: Record<string, unknown>
): Promise<import('./types').ResearchQueryResult> {
  const res = await apiFetch('/api/v1/admin/research-providers/test-draft', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(draft),
  });
  return parseJson(res);
}

export async function deleteAdminResearchProvider(id: string): Promise<{ ok: boolean; deleted: boolean; archived: boolean }> {
  const res = await apiFetch(`/api/v1/admin/research-providers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

// --- Full Atomic Package Editor ---
export async function updateFullAdminPackage(
  planId: string,
  payload: Record<string, unknown>
): Promise<SubscriptionPlan> {
  const res = await apiFetch(`/api/v1/admin/packages/${encodeURIComponent(planId)}/full`, {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ plan: SubscriptionPlan }>(res);
  return data.plan;
}

// --- Admin Notifications ---
export async function fetchAdminNotifications(unreadOnly = false): Promise<{
  notifications: import('./types').AdminNotificationRecord[];
  unread_count: number;
  prefs: import('./types').AdminNotificationPrefs;
}> {
  const res = await apiFetch(`/api/v1/admin/notifications${unreadOnly ? '?unread=1' : ''}`, {
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function markAdminNotificationRead(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function markAllAdminNotificationsRead(): Promise<void> {
  const res = await apiFetch('/api/v1/admin/notifications/read-all', {
    method: 'POST',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function updateAdminNotificationPrefs(
  patch: Partial<import('./types').AdminNotificationPrefs>
): Promise<import('./types').AdminNotificationPrefs> {
  const res = await apiFetch('/api/v1/admin/notifications/prefs', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ prefs: import('./types').AdminNotificationPrefs }>(res);
  return data.prefs;
}

// --- Public & Admin CMS Pages + Developer Profile ---
export async function fetchPublicCmsPage(slug: string): Promise<import('./types').CmsPageRecord | null> {
  const res = await apiFetch(`/api/v1/public/cms/pages/${encodeURIComponent(slug)}`);
  if (!res.ok) return null;
  const data = await res.json();
  return data.page ?? null;
}

export async function fetchPublicDeveloperProfile(): Promise<import('./types').DeveloperProfileRecord | null> {
  const res = await apiFetch('/api/v1/public/developer-profile');
  if (!res.ok) return null;
  const data = await res.json();
  return data.profile ?? null;
}

export async function fetchPublicAiCapabilities(): Promise<import('./types').PublicAiCapabilities | null> {
  const res = await apiFetch('/api/v1/public/ai-capabilities');
  if (!res.ok) return null;
  return res.json();
}

export async function fetchAdminCmsPages(): Promise<{ pages: import('./types').CmsPageRecord[] }> {
  const res = await apiFetch('/api/v1/admin/cms/pages', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminCmsPage(
  payload: Partial<import('./types').CmsPageRecord> & { slug: string; title: string }
): Promise<import('./types').CmsPageRecord> {
  const res = await apiFetch('/api/v1/admin/cms/pages', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ page: import('./types').CmsPageRecord }>(res);
  return data.page;
}

export async function deleteAdminCmsPage(id: string): Promise<void> {
  const res = await apiFetch(`/api/v1/admin/cms/pages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJson(res);
}

export async function fetchAdminCmsPageVersions(
  id: string
): Promise<{ versions: import('./types').CmsPageVersionRecord[] }> {
  const res = await apiFetch(`/api/v1/admin/cms/pages/${encodeURIComponent(id)}/versions`, {
    headers: buildAuthHeaders(),
  });
  return parseJson(res);
}

export async function restoreAdminCmsPageVersion(
  pageId: string,
  versionId: string
): Promise<import('./types').CmsPageRecord> {
  const res = await apiFetch(
    `/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}/restore/${encodeURIComponent(versionId)}`,
    { method: 'POST', headers: buildAuthHeaders() }
  );
  const data = await parseJson<{ page: import('./types').CmsPageRecord }>(res);
  return data.page;
}

export async function fetchAdminDeveloperProfile(): Promise<{ profile: import('./types').DeveloperProfileRecord }> {
  const res = await apiFetch('/api/v1/admin/developer-profile', { headers: buildAuthHeaders() });
  return parseJson(res);
}

export async function saveAdminDeveloperProfile(
  patch: Partial<import('./types').DeveloperProfileRecord>
): Promise<import('./types').DeveloperProfileRecord> {
  const res = await apiFetch('/api/v1/admin/developer-profile', {
    method: 'PUT',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ profile: import('./types').DeveloperProfileRecord }>(res);
  return data.profile;
}

export async function fetchAdminSecurityEvents(): Promise<{ events: SecurityEventRecord[] }> {
  const res = await apiFetch('/api/v1/admin/security-events', { headers: buildAuthHeaders() });
  return parseJson(res);
}
