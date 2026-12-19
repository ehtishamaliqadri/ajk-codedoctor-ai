/**
 * AJK CodeDoctor AI — Frontend API Client for Expanded Modules
 * Independent Admin Shell Config, Deposit/Withdrawal Gateway Builders,
 * Dynamic Form Requests, Wallet Balance, Ads (Free Users Only), and SEO Automation.
 */

import { apiFetch } from './api';

export interface AdminMenuItemConfig {
  id: string;
  label: string;
  group: string;
  order: number;
  enabled: boolean;
}

export interface AdminDashboardConfig {
  admin_base_path: string;
  previous_paths: string[];
  admin_brand_title: string;
  sidebar_default_theme: 'dark' | 'light';
  menu_items: AdminMenuItemConfig[];
  dashboard_widgets: string[];
  updated_at: string;
}

export type GatewayKind = 'deposit' | 'withdrawal';
export type DynamicFieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'phone'
  | 'number'
  | 'url'
  | 'password'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'date'
  | 'datetime'
  | 'file'
  | 'image'
  | 'screenshot'
  | 'transaction_id'
  | 'wallet_address'
  | 'reference_number'
  | 'bank_account'
  | 'country'
  | 'currency'
  | 'message'
  | 'hidden';

export interface GatewayFieldRecord {
  id?: string;
  field_key: string;
  field_label: string;
  field_type: DynamicFieldType;
  placeholder: string;
  help_text: string;
  default_value: string;
  options: string[];
  is_required: boolean;
  min_length: number | null;
  max_length: number | null;
  min_value: number | null;
  max_value: number | null;
  accepted_formats: string;
  max_file_bytes: number;
  display_order: number;
  is_enabled: boolean;
}

export interface FinanceGatewayRecord {
  id?: string;
  kind: GatewayKind;
  slug?: string;
  name: string;
  logo_data_url: string;
  country: string;
  currency_name: string;
  currency_code: string;
  base_currency: string;
  exchange_rate: number;
  rate_direction: 'base_to_gateway' | 'gateway_to_base';
  decimal_precision: number;
  rate_source: 'manual' | 'api';
  rate_updated_at?: string;
  is_default_currency: boolean;
  min_amount: number;
  max_amount: number;
  fee_fixed_enabled: boolean;
  fee_fixed_amount: number;
  fee_percent_enabled: boolean;
  fee_percent_rate: number;
  fee_direction: 'add' | 'deduct';
  instructions_html_safe: string;
  display_order: number;
  is_enabled: boolean;
  fields: GatewayFieldRecord[];
}

export interface FinanceCalculationBreakdown {
  base_currency: string;
  gateway_currency: string;
  requested_amount_base: number;
  exchange_rate: number;
  rate_direction: 'base_to_gateway' | 'gateway_to_base';
  decimal_precision: number;
  converted_amount_gateway: number;
  fee_fixed_amount: number;
  fee_percent_rate: number;
  fee_percent_amount: number;
  total_fee_amount_gateway: number;
  fee_direction: 'add' | 'deduct';
  final_amount_gateway: number;
}

export interface FinanceRequestRecord {
  id: string;
  request_type: GatewayKind;
  user_id: string;
  user_email?: string;
  user_name?: string;
  gateway_id: string;
  gateway_name: string;
  currency_code: string;
  base_currency: string;
  requested_amount_base: number;
  exchange_rate_snapshot: number;
  rate_direction_snapshot: 'base_to_gateway' | 'gateway_to_base';
  converted_amount_gateway: number;
  fee_fixed_snapshot: number;
  fee_percent_snapshot: number;
  total_fee_amount: number;
  final_amount: number;
  form_data: Record<string, string>;
  attachments: { field_key: string; field_label: string; file_name: string; mime_type: string; size_bytes: number; data_url: string }[];
  status: 'pending' | 'processing' | 'approved' | 'paid' | 'rejected';
  tx_reference: string;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

export interface AdProviderRecord {
  id: string;
  provider_key: string;
  display_name: string;
  provider_type: 'house_banner' | 'adsense' | 'custom_safe';
  client_id: string;
  integration_status: 'not_configured' | 'pending_approval' | 'configured';
  is_enabled: boolean;
  notes: string;
  updated_at: string;
}

export interface AdCampaignRecord {
  id: string;
  name: string;
  provider_id: string;
  provider_type?: 'house_banner' | 'adsense' | 'custom_safe';
  provider_client_id?: string;
  placement: 'top' | 'bottom' | 'left' | 'right' | 'dashboard_inline' | 'public_banner';
  headline: string;
  body_text: string;
  cta_label: string;
  cta_url: string;
  image_data_url: string;
  adsense_slot_id: string;
  eligible_plan_scope: 'free_only' | 'expired_as_free';
  device_visibility: 'all' | 'desktop' | 'mobile';
  starts_at: string | null;
  ends_at: string | null;
  is_enabled: boolean;
  display_order: number;
}

export interface SitemapAutomationStatus {
  sitemap_enabled: boolean;
  auto_refresh_enabled: boolean;
  refresh_interval_ms: number;
  last_checked_at: string | null;
  last_generated_at: string | null;
  last_trigger: string;
  url_count: number;
  content_hash: string;
  refresh_count: number;
  llm_xml_enabled: boolean;
  llms_txt_enabled: boolean;
  llm_xml_note: string;
}

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status}).`);
  }
  return data as T;
}

export async function checkAdminShellRoute(pathname: string): Promise<{
  is_admin_route: boolean;
  is_retired_route: boolean;
  brand_title?: string;
}> {
  return reqJson(`/api/v1/admin-shell/match?path=${encodeURIComponent(pathname)}`);
}

export async function fetchAdminShellConfig(): Promise<AdminDashboardConfig> {
  const res = await reqJson<{ config: AdminDashboardConfig }>('/api/v1/admin/shell-config');
  return res.config;
}

export async function saveAdminShellConfig(patch: Partial<AdminDashboardConfig>): Promise<AdminDashboardConfig> {
  const res = await reqJson<{ config: AdminDashboardConfig }>('/api/v1/admin/shell-config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return res.config;
}

// Finance Gateways & Requests
export async function fetchPublicFinanceGateways(kind?: GatewayKind): Promise<FinanceGatewayRecord[]> {
  const q = kind ? `?kind=${kind}` : '';
  const res = await reqJson<{ gateways: FinanceGatewayRecord[] }>(`/api/v1/finance/gateways${q}`);
  return res.gateways;
}

export async function calculateFinanceAmount(gatewayId: string, amountBase: number): Promise<FinanceCalculationBreakdown> {
  const res = await reqJson<{ breakdown: FinanceCalculationBreakdown }>('/api/v1/finance/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gateway_id: gatewayId, amount_base: amountBase }),
  });
  return res.breakdown;
}

export async function fetchUserWallet(): Promise<{
  wallet: { available_cents: number; total_deposited_cents: number; total_withdrawn_cents: number; pending_withdrawal_cents: number };
  requests: FinanceRequestRecord[];
}> {
  return reqJson('/api/v1/finance/wallet');
}

export async function submitUserFinanceRequest(payload: {
  request_type: GatewayKind;
  gateway_id: string;
  amount_base: number;
  form_data: Record<string, string>;
  attachments: { field_key: string; file_name: string; mime_type: string; size_bytes: number; data_url: string }[];
  idempotency_key: string;
}): Promise<{ request: FinanceRequestRecord; wallet: { available_cents: number } }> {
  return reqJson('/api/v1/finance/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminFinanceGateways(kind?: GatewayKind): Promise<FinanceGatewayRecord[]> {
  const q = kind ? `?kind=${kind}` : '';
  const res = await reqJson<{ gateways: FinanceGatewayRecord[] }>(`/api/v1/admin/finance/gateways${q}`);
  return res.gateways;
}

export async function saveAdminFinanceGateway(gateway: FinanceGatewayRecord): Promise<FinanceGatewayRecord> {
  const method = gateway.id ? 'PUT' : 'POST';
  const url = gateway.id ? `/api/v1/admin/finance/gateways/${gateway.id}` : '/api/v1/admin/finance/gateways';
  const res = await reqJson<{ gateway: FinanceGatewayRecord }>(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(gateway),
  });
  return res.gateway;
}

export async function deleteAdminFinanceGateway(id: string): Promise<void> {
  await reqJson(`/api/v1/admin/finance/gateways/${id}`, { method: 'DELETE' });
}

export async function sanitizeAdminHtmlPreview(html: string): Promise<string> {
  const res = await reqJson<{ safe_html: string }>('/api/v1/admin/finance/sanitize-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ html }),
  });
  return res.safe_html;
}

export async function fetchAdminFinanceRequests(kind?: GatewayKind, status = 'all'): Promise<FinanceRequestRecord[]> {
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (status) params.set('status', status);
  const res = await reqJson<{ requests: FinanceRequestRecord[] }>(`/api/v1/admin/finance/requests?${params.toString()}`);
  return res.requests;
}

export async function processAdminFinanceRequest(
  id: string,
  action: 'processing' | 'approve' | 'paid' | 'reject',
  payload: { tx_reference?: string; admin_notes?: string }
): Promise<FinanceRequestRecord> {
  const res = await reqJson<{ request: FinanceRequestRecord }>(`/api/v1/admin/finance/requests/${id}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.request;
}

// Ads
export async function fetchActiveAds(surface: 'public' | 'dashboard' | 'admin', placement?: string): Promise<{
  eligible: boolean;
  reason: string;
  ads: AdCampaignRecord[];
}> {
  const params = new URLSearchParams({ surface });
  if (placement) params.set('placement', placement);
  return reqJson(`/api/v1/ads/active?${params.toString()}`);
}

export async function fetchAdminAds(): Promise<{ providers: AdProviderRecord[]; campaigns: AdCampaignRecord[] }> {
  return reqJson('/api/v1/admin/ads');
}

export async function saveAdminAdProvider(provider: Partial<AdProviderRecord> & { provider_key: string; display_name: string; provider_type: AdProviderRecord['provider_type'] }): Promise<AdProviderRecord> {
  const res = await reqJson<{ provider: AdProviderRecord }>('/api/v1/admin/ads/providers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(provider),
  });
  return res.provider;
}

export async function saveAdminAdCampaign(campaign: Partial<AdCampaignRecord> & { name: string; provider_id: string; placement: AdCampaignRecord['placement'] }): Promise<AdCampaignRecord> {
  const method = campaign.id ? 'PUT' : 'POST';
  const url = campaign.id ? `/api/v1/admin/ads/campaigns/${campaign.id}` : '/api/v1/admin/ads/campaigns';
  const res = await reqJson<{ campaign: AdCampaignRecord }>(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(campaign),
  });
  return res.campaign;
}

export async function deleteAdminAdCampaign(id: string): Promise<void> {
  await reqJson(`/api/v1/admin/ads/campaigns/${id}`, { method: 'DELETE' });
}

export interface SitemapHistoryEntry {
  id: string;
  trigger: string;
  url_count: number;
  content_hash: string;
  generated_at: string;
}

// SEO Automation
export async function fetchAdminSeoAutomationStatus(): Promise<{
  status: SitemapAutomationStatus;
  history: SitemapHistoryEntry[];
  robots_settings: { canonical_base_url: string; robots_disallow_paths: string[] };
  robots_preview: string;
  llm_xml_preview: string;
  llms_txt_preview: string;
}> {
  return reqJson('/api/v1/admin/seo-automation/status');
}

export async function saveAdminSeoAutomationConfig(patch: Partial<SitemapAutomationStatus>): Promise<SitemapAutomationStatus> {
  const res = await reqJson<{ status: SitemapAutomationStatus }>('/api/v1/admin/seo-automation/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return res.status;
}

export async function saveAdminRobotsSettings(patch: {
  canonical_base_url?: string;
  robots_disallow_paths?: string[];
}): Promise<{
  robots_settings: { canonical_base_url: string; robots_disallow_paths: string[] };
  robots_preview: string;
}> {
  return reqJson('/api/v1/admin/seo-automation/robots', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
}

export async function triggerAdminSitemapRefresh(): Promise<{
  changed: boolean;
  status: SitemapAutomationStatus;
  history: SitemapHistoryEntry[];
}> {
  return reqJson('/api/v1/admin/seo-automation/refresh-sitemap', { method: 'POST' });
}
