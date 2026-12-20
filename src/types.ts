/**
 * AJK CodeDoctor AI — Frontend Shared Types
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import type { SeoGlobalSettings, SeoPageOverride, SeoRedirectRule } from './seo/schemaBuilder';

export type CheckStatus = 'PASS' | 'FAIL' | 'WARNING' | 'INFO' | 'SKIPPED' | 'ERROR';
export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type VerificationStatus = 'CONFIRMED' | 'HEURISTIC' | 'UNVERIFIED';
export type ScanMode = 'quick' | 'full' | 'php' | 'laravel' | 'security' | 'deployment' | 'custom';

export interface ScanFinding {
  check_id: string;
  check_name: string;
  category: string;
  status: CheckStatus;
  severity: SeverityLevel;
  file_path: string;
  line_number: number | null;
  error_description: string;
  technical_explanation: string;
  suggested_fix: string;
  verification_status: VerificationStatus;
  scanner_name: string;
}

export interface ScanSummary {
  files_examined: number;
  files_skipped: number;
  total_checks: number;
  passed_count: number;
  failed_count: number;
  warning_count: number;
  info_count: number;
  skipped_count: number;
  error_count: number;
  critical_count: number;
}

export interface FileSecuritySummary {
  file_path: string;
  total_findings: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  highest_severity: SeverityLevel;
}

export interface ScanReport {
  id: string;
  project_label: string;
  scan_mode: ScanMode;
  status: 'COMPLETED' | 'CANCELLED';
  app_version: string;
  is_laravel: boolean;
  duration_ms: number;
  created_at: string;
  summary: ScanSummary;
  findings: ScanFinding[];
  file_breakdown?: FileSecuritySummary[];
  limitations: string[];
}

export interface ScanHistoryItem {
  id: string;
  project_label: string;
  scan_mode: ScanMode;
  status: 'COMPLETED' | 'CANCELLED';
  app_version: string;
  is_laravel: boolean;
  duration_ms: number;
  created_at: string;
  summary: ScanSummary;
}

export interface FixtureItem {
  id: string;
  label: string;
  description: string;
}

export type WorkbenchSection =
  | 'dashboard'
  | 'new-scan'
  | 'projects'
  | 'websites'
  | 'seo-intel'
  | 'ai-intel'
  | 'security-center'
  | 'results'
  | 'security'
  | 'php'
  | 'laravel'
  | 'deployment'
  | 'website-scanner'
  | 'affiliate'
  | 'history'
  | 'reports'
  | 'account'
  | 'settings'
  | 'docs'
  | 'about'
  | 'website';

export interface SeoPublicConfig {
  settings: Pick<
    SeoGlobalSettings,
    | 'site_name'
    | 'title_suffix'
    | 'default_description'
    | 'canonical_base_url'
    | 'organization_name'
    | 'founder_name'
    | 'founder_role'
    | 'founder_bio'
    | 'social_profiles'
    | 'github_repo'
    | 'og_default_image'
  >;
  overrides: SeoPageOverride[];
  redirects: SeoRedirectRule[];
}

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

export interface SeoAdminState {
  settings: SeoGlobalSettings;
  overrides: SeoPageOverride[];
  redirects: SeoRedirectRule[];
  audits: Omit<SeoAuditReport, 'pages' | 'findings'>[];
  latest_audit: SeoAuditReport | null;
}

// --- SaaS Platform Shared Models ---

export type FeatureValueType = 'numeric' | 'boolean' | 'text' | 'unlimited' | 'configurable';
export type DiscountType = 'none' | 'percent' | 'fixed';

export interface SaasUser {
  id: string;
  email: string;
  full_name: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  email_verified: boolean;
  deleted_at?: string | null;
  notification_prefs?: Record<string, boolean>;
  referred_by_affiliate_id?: string | null;
  referral_code_used?: string | null;
  quota_overrides: Record<string, unknown>;
  download_access_override?: 'default' | 'granted' | 'revoked';
  admin_mfa_enabled?: boolean;
  last_login_ip?: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BillingDuration {
  id: string;
  slug: string;
  label: string;
  months: number;
  sort_order: number;
  is_active: boolean;
}

export interface PlanFeature {
  id: string;
  plan_id: string;
  feature_key: string;
  feature_label: string;
  category: string;
  value_type: FeatureValueType;
  value_text: string;
  unit: string;
  sort_order: number;
}

export interface ComputedPriceBreakdown {
  base_price_cents: number;
  plan_discount_cents: number;
  coupon_discount_cents: number;
  total_discount_cents: number;
  final_price_cents: number;
  promo_active: boolean;
  effective_monthly_cents: number;
  coupon_applied?: boolean;
  coupon_rejection_reason?: string;
}

export interface PlanDurationPricing {
  id: string;
  plan_id: string;
  duration_id: string;
  duration_slug?: string;
  duration_label?: string;
  months?: number;
  base_price_cents: number;
  discount_type: DiscountType;
  discount_value: number;
  promo_label: string;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
  requires_coupon: boolean;
  is_available: boolean;
  computed?: ComputedPriceBreakdown;
}

export interface SubscriptionPlan {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  badge_label: string;
  is_recommended_default: boolean;
  is_free: boolean;
  purchase_kind?: 'subscription' | 'one_time';
  allowed_platforms?: string[];
  download_access_enabled?: boolean;
  max_release_version?: string;
  sort_order: number;
  is_active: boolean;
  is_archived: boolean;
  features: PlanFeature[];
  pricing: PlanDurationPricing[];
}

export interface UserSubscriptionRecord {
  id: string;
  user_id: string;
  plan_id: string;
  plan_slug: string;
  plan_name: string;
  duration_id: string;
  duration_label: string;
  months: number;
  status: string;
  started_at: string;
  expires_at: string | null;
  auto_renew: boolean;
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
  price_paid_cents: number;
  currency: string;
  user_email?: string;
  user_name?: string;
}

export interface EffectiveEntitlements {
  user: SaasUser;
  plan: SubscriptionPlan;
  subscription: UserSubscriptionRecord | null;
  account_active: boolean;
  ai_allowed: boolean;
  ai_monthly_limit: number;
  ai_used_month: number;
  desktop_sync_allowed: boolean;
  exports_allowed: boolean;
  max_projects: number;
  max_storage_bytes: number;
  max_file_bytes: number;
  max_zip_bytes: number;
  max_files_per_project: number;
  daily_scans_limit: number;
  monthly_scans_limit?: number;
  daily_uploads_limit: number;
  website_scans_daily_limit: number;
  website_deep_scan_allowed: boolean;
  verified_domains_limit: number;
  ai_monthly_tokens?: number;
  history_retention_days?: number;
  remaining_storage_bytes?: number;
  storage_display_label?: string;
  package_change_policy?: 'new_only' | 'all_active' | 'at_renewal';
  ads_enabled?: boolean;
  download_access_allowed?: boolean;
  download_access_override?: 'default' | 'granted' | 'revoked';
  allowed_platforms?: string[];
  max_release_version?: string;
  server_max_upload_bytes?: number;
  allowed_extensions: string[];
  blocked_extensions: string[];
  usage: {
    projects_count: number;
    storage_bytes_used: number;
    scans_today: number;
    uploads_today: number;
    scans_month: number;
    ai_requests_month: number;
    website_scans_today: number;
  };
}

export interface AccountDownloadSlotStatus {
  slot: string;
  label: string;
  category: string;
  os: string;
  arch: string;
  format: string;
  file_name: string;
  sha256: string;
  size_bytes: number;
  available: boolean;
  allowed: boolean;
  reason?: string;
  download_url: string;
}

export interface AccountDownloadsResponse {
  downloads_enabled: boolean;
  account_active: boolean;
  download_access_override: 'default' | 'granted' | 'revoked';
  subscription_status: string;
  payment_verified: boolean;
  plan: {
    id: string;
    slug: string;
    name: string;
    is_free: boolean;
    purchase_kind: 'subscription' | 'one_time';
    download_access_enabled: boolean;
    allowed_platforms: string[];
    max_release_version: string;
  };
  expires_at: string | null;
  releases: {
    id: string;
    version: string;
    title: string;
    channel: string;
    access_level: string;
    min_plan_slug: string | null;
    is_latest: boolean;
    release_date: string;
    slots: AccountDownloadSlotStatus[];
  }[];
}

export interface MultiOsArtifactEntry {
  slot: string;
  file_name: string;
  storage_name?: string;
  sha256: string;
  size_bytes: number;
  uploaded_at: string;
  enabled?: boolean;
  available?: boolean;
}

export interface ReleaseDownloadAnalytics {
  total_downloads: number;
  failed_downloads: number;
  by_os: { os_platform: string; artifact_type: string; download_count: number }[];
  by_release: { version: string; title: string; download_count: number }[];
}

export interface SoftwareReleaseRecord {
  id: string;
  version: string;
  title: string;
  notes: string;
  channel: 'stable' | 'beta' | 'preview';
  architecture: string;
  min_os: string;
  os_platform?: string;
  setup_file_name: string;
  setup_sha256: string;
  setup_size_bytes: number;
  setup_available: boolean;
  portable_file_name: string;
  portable_sha256: string;
  portable_size_bytes: number;
  portable_available: boolean;
  artifacts?: Record<string, MultiOsArtifactEntry>;
  access_level: 'public' | 'login' | 'subscription';
  min_plan_slug: string | null;
  is_latest: boolean;
  published: boolean;
  archived: boolean;
  release_date?: string;
  created_at: string;
  updated_at: string;
}

export type BrandingSlotKey =
  | 'website_logo_light'
  | 'website_logo_dark'
  | 'favicon'
  | 'desktop_icon'
  | 'dashboard_logo'
  | 'invoice_logo'
  | 'email_header_logo'
  | 'og_image';

export interface BrandingSlotInfo {
  slot_key: BrandingSlotKey;
  label: string;
  recommended_size: string;
  mime_type: string;
  data_url: string;
  is_custom: boolean;
  public_url: string;
  updated_at: string;
}

export interface BrandingPublicBundle {
  brand_name: string;
  tagline: string;
  footer_copyright: string;
  primary_accent_hex: string;
  slots: Record<BrandingSlotKey, BrandingSlotInfo>;
}

export interface WebsiteContentItem {
  id: string;
  content_type: 'slider' | 'banner' | 'announcement' | 'faq';
  title: string;
  subtitle: string;
  cta_label: string;
  cta_url: string;
  image_data_url: string;
  placement: string;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentProviderField {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'email';
  required?: boolean;
  placeholder?: string;
}

export interface BinanceCheckoutOrder {
  prepay_id?: string;
  checkout_url?: string;
  qr_content?: string;
  merchant_trade_no?: string;
  currency?: string;
}

export interface PaymentProviderRecord {
  id: string;
  provider_key: string;
  display_name: string;
  provider_type: 'webhook' | 'manual_bank' | 'binance_pay' | 'custom_manual' | 'gateway';
  is_enabled: boolean;
  instructions_text: string;
  config_json: string;
  countries: string[];
  currencies: string[];
  min_amount_cents: number;
  max_amount_cents: number;
  fee_type: 'none' | 'percent' | 'fixed';
  fee_value: number;
  logo_data_url: string;
  icon_data_url: string;
  checkout_description: string;
  required_fields: PaymentProviderField[];
  display_order: number;
  updated_at: string;
}

export interface PublicBootstrapConfig {
  platform_name: string;
  support_email: string;
  billing_currency: string;
  maintenance_mode: boolean;
  maintenance_message: string;
  registration_enabled: boolean;
  login_enabled: boolean;
  email_verification_required: boolean;
  password_reset_enabled: boolean;
  user_dashboard_enabled: boolean;
  desktop_auth_enabled: boolean;
  subscriptions_enabled: boolean;
  payments_enabled: boolean;
  manual_bank_transfer_enabled: boolean;
  ai_system_enabled: boolean;
  downloads_enabled: boolean;
  affiliate_enabled: boolean;
  website_scanner_enabled: boolean;
  package_change_policy?: 'new_only' | 'all_active' | 'at_renewal';
  developer_profile?: DeveloperProfileRecord;
  branding: BrandingPublicBundle;
  website_content: WebsiteContentItem[];
  latest_release: SoftwareReleaseRecord | null;
  enabled_payment_providers: {
    provider_key: string;
    display_name: string;
    provider_type: PaymentProviderRecord['provider_type'];
    instructions_text: string;
    checkout_description: string;
    required_fields: PaymentProviderField[];
    fee_type: 'none' | 'percent' | 'fixed';
    fee_value: number;
    logo_data_url: string;
    icon_data_url: string;
    currencies: string[];
  }[];
}

export interface CouponRecord {
  id: string;
  code: string;
  name?: string;
  description?: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  currency?: string;
  max_redemptions: number | null;
  per_user_limit?: number | null;
  first_purchase_only?: boolean;
  redemptions_count: number;
  min_plan_slug: string | null;
  min_purchase_cents?: number;
  max_discount_cents?: number | null;
  starts_at?: string | null;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
  verified_redemptions?: number;
  total_discount_given_cents?: number;
  revenue_generated_cents?: number;
}

export interface CentralizedSettings {
  platform_name: string;
  support_email: string;
  billing_currency: string;
  maintenance_mode: boolean;
  maintenance_message: string;
  registration_enabled: boolean;
  login_enabled: boolean;
  email_verification_required: boolean;
  password_reset_enabled: boolean;
  user_dashboard_enabled: boolean;
  desktop_auth_enabled: boolean;
  subscriptions_enabled: boolean;
  payments_enabled: boolean;
  manual_bank_transfer_enabled: boolean;
  ai_system_enabled: boolean;
  downloads_enabled: boolean;
  default_trial_days: number;
  session_ttl_hours: number;
  max_failed_logins: number;
  lockout_minutes: number;
  default_max_file_bytes: number;
  default_max_zip_bytes: number;
  default_max_storage_bytes: number;
  default_max_files_per_project: number;
  default_allowed_extensions: string;
  default_blocked_extensions: string;
  package_change_policy?: 'new_only' | 'all_active' | 'at_renewal';
}

export type AiApiFormat = 'openai_compatible' | 'gemini_rest' | 'anthropic_messages' | 'cohere_v2';

export interface AiProviderPublicView {
  id: string;
  provider_key: string;
  display_name: string;
  api_format: AiApiFormat;
  base_url: string;
  api_key_configured: boolean;
  api_key_masked: string;
  org_id?: string;
  api_version?: string;
  temperature?: number;
  default_model: string;
  fallback_model: string;
  timeout_ms: number;
  max_input_tokens: number;
  max_output_tokens: number;
  daily_budget_requests: number;
  monthly_budget_requests: number;
  priority?: number;
  allow_local_endpoint: boolean;
  is_enabled: boolean;
  is_primary: boolean;
  is_archived?: boolean;
  health_status?: 'unknown' | 'connected' | 'error' | 'disabled';
  last_test_status?: string;
  last_test_http_status?: number | null;
  last_test_latency_ms?: number | null;
  last_test_at?: string | null;
  last_error_message?: string;
  updated_at: string;
}

export interface AiProviderPreset {
  provider_key: string;
  display_name: string;
  api_format: AiApiFormat;
  base_url: string;
  default_model: string;
  suggested_models: string[];
}

export interface AiConnectionTestResult {
  ok: boolean;
  provider?: string;
  model?: string;
  model_used?: string;
  http_status?: number | null;
  latency_ms: number;
  timestamp?: string;
  error_category?: string;
  message: string;
  sample_text?: string;
}

export interface AiModelRecord {
  id: string;
  provider_id: string;
  model_id: string;
  display_name: string;
  capabilities: string[];
  max_input_tokens: number;
  max_output_tokens: number;
  priority: number;
  fallback_order: number;
  input_price_per_1m: number | null;
  output_price_per_1m: number | null;
  is_enabled: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResearchProviderPublicView {
  id: string;
  provider_key: string;
  display_name: string;
  engine_type: 'perplexity' | 'tavily' | 'brave' | 'exa' | 'serpapi' | 'custom';
  base_url: string;
  api_key_configured: boolean;
  api_key_masked: string;
  default_model: string;
  search_depth: 'basic' | 'advanced';
  max_results: number;
  timeout_ms: number;
  language: string;
  region: string;
  include_domains: string[];
  exclude_domains: string[];
  freshness: string;
  daily_limit: number;
  monthly_limit: number;
  priority: number;
  is_enabled: boolean;
  is_default: boolean;
  is_archived: boolean;
  health_status: 'unknown' | 'connected' | 'error' | 'disabled';
  last_test_status: string;
  last_test_http_status: number | null;
  last_test_latency_ms: number | null;
  last_test_at: string | null;
  last_error_message: string;
  updated_at: string;
}

export interface ResearchProviderPreset {
  provider_key: string;
  display_name: string;
  engine_type: ResearchProviderPublicView['engine_type'];
  base_url: string;
  default_model: string;
}

export interface ResearchQueryResult {
  ok: boolean;
  provider_key: string;
  provider_name: string;
  http_status: number | null;
  latency_ms: number;
  sources: { title: string; url: string; snippet: string; published_date?: string; source: string }[];
  provider_summary?: string;
  error_category?: string;
  error_message?: string;
  timestamp: string;
}

export interface PublicAiCapabilities {
  any_ai_enabled: boolean;
  any_ai_verified: boolean;
  ai_providers: {
    provider_key: string;
    display_name: string;
    model: string;
    wire_format: string;
    is_primary: boolean;
    health_status: string;
    last_test_status: string;
    verified_connected: boolean;
  }[];
  any_research_enabled: boolean;
  research_providers: {
    provider_key: string;
    display_name: string;
    is_default: boolean;
    health_status: string;
    verified_connected: boolean;
  }[];
}

export interface CmsSectionBlock {
  id: string;
  section_type:
    | 'hero'
    | 'about'
    | 'developer'
    | 'features'
    | 'languages'
    | 'website_scanner'
    | 'ai_features'
    | 'desktop_software'
    | 'pricing'
    | 'how_it_works'
    | 'faq'
    | 'content'
    | 'cta';
  title: string;
  subtitle?: string;
  body?: string;
  image_url?: string;
  cta_label?: string;
  cta_url?: string;
  items?: { title: string; description: string; status?: string }[];
  is_visible: boolean;
  sort_order: number;
}

export interface CmsPageRecord {
  id: string;
  slug: string;
  route_path: string;
  title: string;
  description: string;
  status: 'draft' | 'published';
  seo_title: string;
  seo_description: string;
  canonical_url: string;
  og_image: string;
  banner_image: string;
  is_system: boolean;
  sections: CmsSectionBlock[];
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CmsPageVersionRecord {
  id: string;
  page_id: string;
  version_number: number;
  title: string;
  description: string;
  status: string;
  sections: CmsSectionBlock[];
  saved_by: string | null;
  created_at: string;
}

export interface DeveloperProfileRecord {
  name: string;
  role_title: string;
  image_data_url: string;
  short_bio: string;
  detailed_bio: string;
  website_url: string;
  social_links: { label: string; url: string }[];
  is_visible: boolean;
  updated_at: string;
}

export interface AdminNotificationRecord {
  id: string;
  event_key: string | null;
  category: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface AdminNotificationPrefs {
  new_user: boolean;
  payment: boolean;
  subscription: boolean;
  coupon: boolean;
  affiliate: boolean;
  security_scan: boolean;
  ai_failure: boolean;
  api_error: boolean;
  release: boolean;
  system_error: boolean;
  contact: boolean;
  updated_at: string;
}

export interface UserProjectRecord {
  id: string;
  user_id: string;
  name?: string;
  project_label?: string;
  source_type?: string;
  description?: string;
  website_url?: string;
  status?: 'active' | 'archived';
  scan_id?: string;
  last_scan_id?: string | null;
  total_files?: number;
  file_count?: number;
  total_bytes: number;
  created_at: string;
  updated_at?: string;
}

export interface PaymentRecord {
  id: string;
  user_id: string;
  user_email?: string;
  user_name?: string;
  plan_id: string;
  plan_name?: string;
  duration_id: string;
  duration_label?: string;
  provider_key: string;
  base_amount_cents: number;
  discount_amount_cents: number;
  final_amount_cents: number;
  fee_cents?: number;
  net_amount_cents?: number;
  currency: string;
  coupon_code: string | null;
  status: 'pending' | 'succeeded' | 'failed' | 'rejected' | 'refunded';
  external_ref: string;
  bank_reference: string;
  payer_note: string;
  admin_note: string;
  merchant_trade_no?: string;
  checkout_url?: string;
  qr_content?: string;
  binance_prepay_id?: string;
  custom_fields_json?: string;
  created_at: string;
  updated_at: string;
}

export interface InvoiceRecord {
  id: string;
  invoice_number: string;
  user_id: string;
  user_email?: string;
  user_name?: string;
  payment_id: string;
  plan_name: string;
  duration_label: string;
  subtotal_cents?: number;
  amount_cents?: number;
  discount_cents: number;
  total_cents: number;
  currency: string;
  status: 'unpaid' | 'issued' | 'paid' | 'void' | 'refunded';
  issued_at: string;
  paid_at: string | null;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  category: string;
  title: string;
  message: string;
  body?: string;
  is_read: boolean;
  created_at: string;
}

export interface WebsiteDomainRecord {
  id: string;
  user_id: string;
  user_email?: string;
  domain: string;
  verification_method: 'dns_txt' | 'html_file' | 'meta_tag';
  verification_token: string;
  status: 'unverified' | 'verified' | 'failed';
  verified_at: string | null;
  last_checked_at: string | null;
  last_error: string;
  created_at: string;
  updated_at: string;
}

export interface WebsiteSecurityFinding {
  id: string;
  category: string;
  title: string;
  severity: SeverityLevel;
  confidence: 'CONFIRMED' | 'POTENTIAL' | 'WARNING' | 'INFO';
  url: string;
  evidence: string;
  recommendation: string;
}

export interface WebsiteSeoCheck {
  id: string;
  check_name: string;
  status: 'PASS' | 'WARNING' | 'FAIL';
  details: string;
  recommendation: string;
}

export interface WebsiteScanReportPayload {
  job_id: string;
  target_url: string;
  final_url: string;
  hostname: string;
  scan_mode: 'passive' | 'verified_deep';
  domain_verified: boolean;
  http_status: number;
  response_ms: number;
  redirect_chain: string[];
  risk_score: number;
  tls: {
    checked: boolean;
    https: boolean;
    protocol: string;
    cipher: string;
    subject: string;
    issuer: string;
    valid_from: string;
    valid_to: string;
    days_remaining: number | null;
    authorized: boolean;
    authorization_error: string;
  };
  headers_summary: Record<string, string | null>;
  cookies_audited: { name: string; secure: boolean; httpOnly: boolean; sameSite: string | null }[];
  tech_stack: string[];
  crawled_pages: { url: string; status: number; title: string; response_ms: number }[];
  security_findings: WebsiteSecurityFinding[];
  seo_checks: WebsiteSeoCheck[];
  limitations: string[];
  generated_at: string;
}

export interface WebsiteScanJobRecord {
  id: string;
  user_id: string;
  user_email?: string;
  target_url: string;
  hostname: string;
  scan_mode: 'passive' | 'verified_deep';
  domain_verified: boolean;
  status: 'pending' | 'running' | 'completed' | 'completed_with_warnings' | 'failed' | 'cancelled';
  progress_pct: number;
  current_stage: string;
  risk_score: number;
  findings_count: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  result?: WebsiteScanReportPayload | null;
  error_message: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface ApiKeyRecord {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  scopes_json: string;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface AffiliateSettingsRecord {
  enabled: boolean;
  auto_approve_affiliates: boolean;
  commission_type: 'percent' | 'fixed';
  default_first_rate: number;
  default_renewal_rate: number;
  recurring_enabled: boolean;
  min_payout_cents: number;
  max_payout_cents?: number;
  withdrawal_fee_cents?: number;
  hold_days: number;
  cookie_days: number;
  allow_self_referral: boolean;
  per_plan_rates: Record<string, number>;
}

export interface AffiliatePackageRateRecord {
  plan_id: string;
  plan_slug: string;
  plan_name: string;
  commission_type: 'percent' | 'fixed';
  first_rate: number;
  renewal_rate: number;
  has_override: boolean;
}

export interface AffiliatePackageEarningRecord {
  plan_id: string;
  plan_slug: string;
  plan_name: string;
  sales_count: number;
  buyers_count: number;
  gross_sales_cents: number;
  earned_cents: number;
}

export interface AffiliateDashboardData {
  enrolled: boolean;
  settings: AffiliateSettingsRecord;
  detected_base_url?: string;
  referral_base_url?: string;
  package_rates?: AffiliatePackageRateRecord[];
  withdrawal_gateways?: import('./expandedApi').FinanceGatewayRecord[];
  affiliate: {
    id: string;
    user_id: string;
    referral_code: string;
    status: 'pending' | 'approved' | 'suspended' | 'rejected';
    commission_type: 'percent' | 'fixed';
    first_commission_rate: number;
    renewal_commission_rate: number;
    payout_method: string;
    payout_details: Record<string, unknown>;
    notes: string;
    created_at: string;
  } | null;
  stats: {
    clicks: number;
    signups: number;
    account_only_count?: number;
    conversions: number;
    paid_conversions_count?: number;
    conversion_rate_pct: number;
    pending_cents: number;
    payable_cents: number;
    available_for_payout_cents: number;
    paid_cents: number;
    reversed_cents: number;
    total_earned_cents?: number;
  } | null;
  referrals: {
    id: string;
    referred_user_id?: string;
    referral_code: string;
    fraud_flag: number;
    created_at: string;
    referred_email: string;
    referred_name: string;
    stage?: 'purchased' | 'account_created';
    orders_count?: number;
    purchased_packages?: string;
    total_order_cents?: number;
    total_earned_cents?: number;
  }[];
  package_earnings?: AffiliatePackageEarningRecord[];
  commissions: {
    id: string;
    referral_code?: string;
    referred_user_email?: string;
    referred_user_name?: string;
    plan_name?: string;
    plan_slug?: string;
    commission_kind: string;
    order_amount_cents: number;
    commission_rate: number;
    commission_amount_cents: number;
    currency: string;
    status: string;
    hold_until: string | null;
    notes: string;
    created_at: string;
  }[];
  payouts: {
    id: string;
    amount_cents: number;
    fee_cents?: number;
    net_amount_cents?: number;
    currency: string;
    payout_method: string;
    payout_details?: Record<string, unknown>;
    status: string;
    transaction_reference: string;
    admin_notes: string;
    created_at: string;
  }[];
}

export interface AccountOverviewResponse {
  entitlements: EffectiveEntitlements;
  projects: UserProjectRecord[];
  payments: PaymentRecord[];
  invoices: InvoiceRecord[];
  notifications: NotificationRecord[];
  available_plans: SubscriptionPlan[];
  durations: BillingDuration[];
  payment_providers: PaymentProviderRecord[];
  website_scans?: WebsiteScanJobRecord[];
  recent_website_scans?: WebsiteScanJobRecord[];
  verified_domains?: WebsiteDomainRecord[];
  website_scans_summary?: {
    total_website_scans: number;
    verified_domains: number;
  };
  api_keys?: ApiKeyRecord[];
  code_scans_summary?: {
    total_code_scans: number;
    total_security_findings: number;
    critical_findings: number;
    recent_scans: ScanHistoryItem[];
  };
}

export interface AdminOverviewMetrics {
  total_users: number;
  active_subscriptions: number;
  paid_subscriptions: number;
  pending_payments: number;
  verified_revenue_cents: number;
  total_projects: number;
  total_storage_bytes: number;
  total_scans_recorded: number;
  total_ai_calls: number;
  total_downloads: number;
  active_plans: number;
  published_releases: number;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount_cents: number;
  currency: string;
  incurred_at: string;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountingOverview {
  gross_revenue_cents: number;
  completed_revenue_cents: number;
  pending_payments_cents: number;
  refunds_total_cents: number;
  processing_fees_cents: number;
  affiliate_commissions_cents: number;
  affiliate_paid_cents: number;
  ai_provider_cost_cents: number;
  other_expenses_cents: number;
  expenses_total_cents: number;
  net_profit_cents: number;
  ai_prompt_tokens: number;
  ai_completion_tokens: number;
  ai_calls_success: number;
  by_provider: { provider_key: string; order_count: number; revenue_cents: number; fees_cents: number }[];
  by_plan: { plan_name: string; plan_slug: string; order_count: number; revenue_cents: number }[];
  monthly_breakdown: { month: string; revenue_cents: number; refunded_cents: number; fees_cents: number; total_orders: number }[];
}

export interface BinancePayAdminConfig {
  is_enabled: boolean;
  merchant_id_configured: boolean;
  merchant_id_masked: string;
  api_key_configured: boolean;
  api_key_masked: string;
  secret_key_configured: boolean;
  secret_key_masked: string;
  certificate_sn: string;
  webhook_cert_configured: boolean;
  api_base_url: string;
  default_pay_currency: string;
  instructions_text: string;
  updated_at: string;
}

export interface EmailSettingsAdmin {
  enabled: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_pass_configured: boolean;
  smtp_pass_masked: string;
  from_name: string;
  from_email: string;
  reply_to: string;
  updated_at?: string;
}

export interface EmailLogRecord {
  id: string;
  recipient: string;
  subject: string;
  template_key: string;
  status: string;
  error_message: string;
  created_at: string;
}

export interface SecurityEventRecord {
  id: string;
  event_type: string;
  severity: string;
  user_id: string | null;
  user_email?: string;
  ip_address: string;
  target: string;
  details_json: string;
  created_at: string;
}

export interface AdminAnalyticsData {
  overview: AdminOverviewMetrics;
  accounting: AccountingOverview;
  website_scanner: {
    total_website_scans: number;
    verified_domains: number;
    failed_website_scans: number;
    total_website_findings: number;
    critical_findings: number;
    high_findings: number;
    average_risk_score: number;
  };
  downloads: {
    total_downloads: number;
    failed_downloads: number;
    by_os: { os_platform: string; artifact_type: string; download_count: number }[];
    by_release: { version: string; title: string; download_count: number }[];
  };
  users_summary: {
    total: number;
    active: number;
    suspended: number;
    deleted: number;
    verified: number;
  };
  code_scanner: {
    total_scans: number;
    total_findings: number;
    critical_findings: number;
    laravel_scans: number;
  };
  ai_budget: { daily_used: number; monthly_used: number };
}

export interface AdminAuditLogRecord {
  id: string;
  admin_user_id: string;
  admin_email?: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string;
  created_at: string;
}

export interface AiAssistResponse {
  ok: boolean;
  status_code: number;
  code?: string;
  response_markdown?: string;
  provider_name?: string;
  model_used?: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    latency_ms: number;
  };
  error?: string;
}
