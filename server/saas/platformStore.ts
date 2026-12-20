/**
 * AJK CodeDoctor AI — Unified SaaS Platform SQLite Store
 * Manages Users, Sessions, RBAC, Dynamic Packages, Multi-Year Durations, Discounts,
 * Coupons, Subscriptions, Payments, Invoices, Releases, AI Providers, Usage, and Settings.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import {
  buildTotpOtpAuthUri,
  decryptSecret,
  encryptSecret,
  generateToken,
  generateTotpSecret,
  hashPassword,
  hashToken,
  isStrongAdminPassword,
  isValidEmail,
  maskSecret,
  sanitizeEmail,
  verifyPassword,
  verifyTotpCode,
} from './cryptoUtils.ts';
import {
  addDurationMonths,
  calculateSubscriptionPrice,
  computeTransactionFeeCents,
  validateCouponEligibility,
  validatePricingRuleInput,
  type CouponRuleInput,
  type DiscountType,
} from './pricingEngine.ts';
import { ensureAdditiveMigrations, PlatformExtensions } from './platformExtensions.ts';
import { CmsAndAdminExtensions, ensureCmsAndAdminMigrations } from './cmsAndAdminExtensions.ts';
import { ensureSeoIntelMigrations, WebsiteIntelStore } from '../seo-intel/websiteIntelStore.ts';
import { PlatformAdminConfigStore } from './platformAdminConfig.ts';
import { GatewayBuilderStore } from './gatewayBuilderStore.ts';
import { AdManagementStore } from './adManagementStore.ts';
import { formatStorageBytes } from '../../shared/productIdentity.ts';
import {
  ENTITLEMENT_DEFINITION_MAP,
  ENTITLEMENT_DEFINITIONS,
  getDefaultEntitlementValue,
  resolveTierBucket,
} from '../../shared/entitlementRegistry.ts';
import { backfillMissingPlanFeatures, ensureEntitlementMigrations } from './entitlementMigrations.ts';
import type { AiApiFormat } from './aiGateway.ts';
import { RELEASE_SLOT_SPECS, getPlatformForSlot } from '../../shared/releaseSlots.ts';

export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type FeatureValueType = 'numeric' | 'boolean' | 'text' | 'unlimited' | 'configurable';
export type SubscriptionStatus =
  | 'pending'
  | 'active'
  | 'trial'
  | 'past_due'
  | 'cancelled'
  | 'expired'
  | 'suspended'
  | 'refunded';

export interface SaasUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  status: UserStatus;
  email_verified: boolean;
  quota_overrides: Record<string, unknown>;
  download_access_override?: 'default' | 'granted' | 'revoked';
  notification_prefs?: Record<string, boolean>;
  referred_by_affiliate_id?: string | null;
  referral_code_used?: string | null;
  admin_mfa_enabled?: boolean;
  last_login_ip?: string;
  deleted_at?: string | null;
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
  created_at: string;
  updated_at: string;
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
  computed?: ReturnType<typeof calculateSubscriptionPrice>;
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
  purchase_kind: 'subscription' | 'one_time';
  allowed_platforms: string[];
  download_access_enabled: boolean;
  max_release_version: string;
  sort_order: number;
  is_active: boolean;
  is_archived: boolean;
  features: PlanFeature[];
  pricing: PlanDurationPricing[];
  created_at: string;
  updated_at: string;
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
  redemptions_count: number;
  per_user_limit?: number | null;
  first_purchase_only?: boolean;
  min_plan_slug: string | null;
  applicable_plan_ids?: string[];
  applicable_duration_ids?: string[];
  min_purchase_cents?: number;
  max_discount_cents?: number | null;
  starts_at?: string | null;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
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
  status: SubscriptionStatus;
  started_at: string;
  expires_at: string | null;
  auto_renew: boolean;
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
  price_paid_cents: number;
  currency: string;
  notes: string;
  created_at: string;
  updated_at: string;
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
  package_change_policy: 'new_only' | 'all_active' | 'at_renewal';
}

export interface EffectiveEntitlements {
  user: SaasUser;
  plan: SubscriptionPlan;
  subscription: UserSubscriptionRecord | null;
  account_active: boolean;
  ai_allowed: boolean;
  ai_monthly_limit: number; // -1 = unlimited, 0 = disabled
  ai_used_month: number;
  desktop_sync_allowed: boolean;
  exports_allowed: boolean;
  max_projects: number; // -1 = unlimited
  max_storage_bytes: number; // -1 = unlimited
  remaining_storage_bytes: number; // -1 = unlimited
  storage_display_label: string;
  max_file_bytes: number;
  max_zip_bytes: number;
  max_files_per_project: number; // -1 = unlimited
  daily_scans_limit: number; // -1 = unlimited
  monthly_scans_limit: number; // -1 = unlimited
  daily_uploads_limit: number; // -1 = unlimited
  website_scans_daily_limit: number; // -1 = unlimited
  website_deep_scan_allowed: boolean;
  verified_domains_limit: number;
  ai_monthly_tokens: number; // -1 = unlimited
  history_retention_days: number; // -1 = unlimited
  package_change_policy: 'new_only' | 'all_active' | 'at_renewal';
  // Extended Website Intelligence, SEO, AEO, GEO & AI Visibility Entitlements
  max_registered_websites: number; // -1 = unlimited
  max_websites_scanned_daily: number; // -1 = unlimited
  max_websites_scanned_monthly: number; // -1 = unlimited
  max_pages_per_audit: number; // -1 = unlimited
  max_pages_per_month: number; // -1 = unlimited
  max_concurrent_crawl_jobs: number; // -1 = unlimited
  max_seo_audits_monthly: number; // -1 = unlimited
  max_security_scans_monthly: number; // -1 = unlimited
  max_deep_audits_monthly: number; // -1 = unlimited
  max_ai_visibility_tests_monthly: number; // -1 = unlimited
  max_ai_visibility_queries_monthly: number; // -1 = unlimited
  max_competitor_analyses_monthly: number; // -1 = unlimited
  max_backlink_checks_monthly: number; // -1 = unlimited
  seo_enabled: boolean;
  aeo_enabled: boolean;
  geo_enabled: boolean;
  ai_visibility_enabled: boolean;
  keyword_research_enabled: boolean;
  competitor_analysis_enabled: boolean;
  backlink_analysis_enabled: boolean;
  local_seo_enabled: boolean;
  international_seo_enabled: boolean;
  scheduled_monitoring_enabled: boolean;
  max_monitor_schedules: number; // -1 = unlimited
  js_rendering_enabled: boolean;
  max_research_api_calls_monthly: number; // -1 = unlimited
  pdf_reports_enabled: boolean;
  html_reports_enabled: boolean;
  json_exports_enabled: boolean;
  csv_exports_enabled: boolean;
  report_retention_days: number; // -1 = unlimited
  // Extended Website / URL / PHP / Source Code / SEO / AI / Report limits (authoritative DB-driven)
  max_active_website_projects: number; // -1 = unlimited
  max_unique_urls: number; // -1 = unlimited
  max_url_analyses_daily: number; // -1 = unlimited
  max_url_analyses_monthly: number; // -1 = unlimited
  max_pages_per_website: number; // -1 = unlimited
  max_website_monitoring_projects: number; // -1 = unlimited
  max_php_projects: number; // -1 = unlimited
  max_source_code_projects: number; // -1 = unlimited
  max_projects_created_monthly: number; // -1 = unlimited
  max_files_per_scan: number; // -1 = unlimited
  max_extracted_zip_bytes: number; // -1 = unlimited
  max_total_source_bytes: number; // -1 = unlimited
  max_directory_depth: number; // -1 = unlimited
  max_archive_nesting_depth: number; // -1 = unlimited
  max_compression_ratio: number; // -1 = unlimited
  max_concurrent_code_scans: number; // -1 = unlimited
  max_scan_history_records: number; // -1 = unlimited
  max_seo_projects: number; // -1 = unlimited
  max_seo_domains: number; // -1 = unlimited
  max_active_seo_websites: number; // -1 = unlimited
  max_seo_domains_analyzed_monthly: number; // -1 = unlimited
  max_seo_audits_daily: number; // -1 = unlimited
  max_crawl_depth: number; // -1 = unlimited
  max_tracked_keywords: number; // -1 = unlimited
  max_keyword_research_requests_monthly: number; // -1 = unlimited
  max_competitor_websites: number; // -1 = unlimited
  max_monitor_frequency_min_minutes: number;
  ai_daily_requests: number; // -1 = unlimited
  ai_code_analysis_requests: number; // -1 = unlimited
  ai_code_explanation_requests: number; // -1 = unlimited
  ai_debugging_requests: number; // -1 = unlimited
  ai_optimization_requests: number; // -1 = unlimited
  ai_security_analysis_requests: number; // -1 = unlimited
  ai_seo_analysis_requests: number; // -1 = unlimited
  ai_allowed_providers: string[]; // ['*'] = all enabled
  ai_allowed_models: string[]; // ['*'] = provider default
  max_report_history: number; // -1 = unlimited
  max_report_storage_bytes: number; // -1 = unlimited
  max_report_generation_requests_monthly: number; // -1 = unlimited
  code_analysis_enabled: boolean;
  php_analysis_enabled: boolean;
  supported_languages: string;
  zip_scanning_enabled: boolean;
  git_scanning_enabled: boolean;
  technical_seo_enabled: boolean;
  onpage_seo_enabled: boolean;
  content_seo_enabled: boolean;
  deep_scans_enabled: boolean;
  priority_processing_enabled: boolean;
  ads_enabled: boolean; // true for free-plan users eligible for platform ads, false for paid/ad-free
  download_access_allowed: boolean;
  download_access_override: 'default' | 'granted' | 'revoked';
  allowed_platforms: string[];
  max_release_version: string;
  server_max_upload_bytes: number;
  allowed_extensions: string[];
  blocked_extensions: string[];
  usage: {
    projects_count: number;
    php_projects_count: number;
    source_code_projects_count: number;
    projects_created_month: number;
    storage_bytes_used: number;
    scans_today: number;
    uploads_today: number;
    scans_month: number;
    website_scans_today: number;
    ai_requests_today: number;
    ai_requests_month: number;
    ai_tokens_month: number;
    registered_websites_count: number;
    distinct_seo_domains_count: number;
    websites_scanned_today: number;
    websites_scanned_month: number;
    url_analyses_today: number;
    url_analyses_month: number;
    unique_urls_submitted: number;
    pages_crawled_month: number;
    seo_audits_today: number;
    seo_audits_month: number;
    security_scans_month: number;
    deep_audits_month: number;
    ai_visibility_tests_month: number;
    ai_visibility_queries_month: number;
    tracked_keywords_count: number;
    keyword_research_requests_month: number;
    competitor_analyses_month: number;
    backlink_checks_month: number;
    active_monitor_schedules_count: number;
    monitored_websites_count: number;
    research_api_calls_month: number;
    stored_reports_count: number;
    stored_reports_bytes: number;
    report_generations_month: number;
  };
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
  artifacts?: Record<string, { slot: string; file_name: string; sha256: string; size_bytes: number; available: boolean; uploaded_at?: string; enabled?: boolean }>;
  access_level: 'public' | 'login' | 'subscription';
  min_plan_slug: string | null;
  is_latest: boolean;
  published: boolean;
  archived: boolean;
  release_date?: string;
  created_at: string;
  updated_at: string;
}

export interface AiProviderPublicView {
  id: string;
  provider_key: string;
  display_name: string;
  api_format: AiApiFormat;
  base_url: string;
  api_key_configured: boolean;
  api_key_masked: string;
  org_id: string;
  api_version: string;
  temperature: number;
  default_model: string;
  fallback_model: string;
  timeout_ms: number;
  max_input_tokens: number;
  max_output_tokens: number;
  daily_budget_requests: number;
  monthly_budget_requests: number;
  priority: number;
  allow_local_endpoint: boolean;
  is_enabled: boolean;
  is_primary: boolean;
  is_archived: boolean;
  health_status: 'unknown' | 'connected' | 'error' | 'disabled';
  last_test_status: string;
  last_test_http_status: number | null;
  last_test_latency_ms: number | null;
  last_test_at: string | null;
  last_error_message: string;
  updated_at: string;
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
  required_fields: { key: string; label: string; required?: boolean; placeholder?: string }[];
  display_order: number;
  updated_at: string;
}

export const DEFAULT_SETTINGS: CentralizedSettings = {
  platform_name: 'AJK CodeDoctor AI',
  support_email: 'support@ajkcodedoctor.example',
  billing_currency: 'USD',
  maintenance_mode: false,
  maintenance_message: 'Scheduled maintenance is underway. Existing signed-in administrators remain accessible.',
  registration_enabled: true,
  login_enabled: true,
  email_verification_required: false,
  password_reset_enabled: true,
  user_dashboard_enabled: true,
  desktop_auth_enabled: true,
  subscriptions_enabled: true,
  payments_enabled: true,
  manual_bank_transfer_enabled: true,
  ai_system_enabled: true,
  downloads_enabled: true,
  default_trial_days: 0,
  session_ttl_hours: 48,
  max_failed_logins: 5,
  lockout_minutes: 15,
  default_max_file_bytes: 5 * 1024 * 1024,
  default_max_zip_bytes: 50 * 1024 * 1024,
  default_max_storage_bytes: 250 * 1024 * 1024,
  default_max_files_per_project: 1500,
  default_allowed_extensions: 'php,phtml,inc,json,lock,env,example,htaccess,conf,yml,yaml,xml,sql,md,js,mjs,cjs,ts,tsx,jsx,blade.php,py,html,htm,css,scss',
  default_blocked_extensions: 'exe,dll,so,bat,cmd,ps1,msi,phar,sh',
  package_change_policy: 'new_only',
};

const SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  PRAGMA user_version = 1;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'active',
    email_verified INTEGER NOT NULL DEFAULT 1,
    verification_token_hash TEXT NOT NULL DEFAULT '',
    reset_token_hash TEXT NOT NULL DEFAULT '',
    reset_expires_at TEXT,
    failed_login_count INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    quota_overrides_json TEXT NOT NULL DEFAULT '{}',
    last_login_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

  CREATE TABLE IF NOT EXISTS user_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    client_type TEXT NOT NULL DEFAULT 'web',
    user_agent TEXT NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_token ON user_sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);

  CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_durations (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    months INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    tagline TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    badge_label TEXT NOT NULL DEFAULT '',
    is_recommended_default INTEGER NOT NULL DEFAULT 0,
    is_free INTEGER NOT NULL DEFAULT 0,
    purchase_kind TEXT NOT NULL DEFAULT 'subscription',
    allowed_platforms_json TEXT NOT NULL DEFAULT '["*"]',
    download_access_enabled INTEGER NOT NULL DEFAULT 1,
    max_release_version TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS plan_features (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL,
    feature_key TEXT NOT NULL,
    feature_label TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    value_type TEXT NOT NULL DEFAULT 'text',
    value_text TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE,
    UNIQUE(plan_id, feature_key)
  );
  CREATE INDEX IF NOT EXISTS idx_plan_features_plan ON plan_features(plan_id);

  CREATE TABLE IF NOT EXISTS plan_duration_pricing (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL,
    duration_id TEXT NOT NULL,
    base_price_cents INTEGER NOT NULL DEFAULT 0,
    discount_type TEXT NOT NULL DEFAULT 'none',
    discount_value REAL NOT NULL DEFAULT 0,
    promo_label TEXT NOT NULL DEFAULT '',
    promo_starts_at TEXT,
    promo_ends_at TEXT,
    requires_coupon INTEGER NOT NULL DEFAULT 0,
    is_available INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE,
    FOREIGN KEY (duration_id) REFERENCES billing_durations(id) ON DELETE CASCADE,
    UNIQUE(plan_id, duration_id)
  );

  CREATE TABLE IF NOT EXISTS coupons (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_value REAL NOT NULL DEFAULT 0,
    max_redemptions INTEGER,
    redemptions_count INTEGER NOT NULL DEFAULT 0,
    min_plan_slug TEXT,
    expires_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    duration_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    started_at TEXT NOT NULL,
    expires_at TEXT,
    auto_renew INTEGER NOT NULL DEFAULT 1,
    cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
    cancelled_at TEXT,
    price_paid_cents INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (plan_id) REFERENCES plans(id),
    FOREIGN KEY (duration_id) REFERENCES billing_durations(id)
  );
  CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions(user_id);

  CREATE TABLE IF NOT EXISTS subscription_history (
    id TEXT PRIMARY KEY,
    subscription_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    action TEXT NOT NULL,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    actor_user_id TEXT,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'files',
    total_files INTEGER NOT NULL DEFAULT 0,
    total_bytes INTEGER NOT NULL DEFAULT 0,
    last_scan_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id);

  CREATE TABLE IF NOT EXISTS uploaded_files (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    relative_path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS usage_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    bytes_delta INTEGER NOT NULL DEFAULT 0,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_usage_user_date ON usage_events(user_id, created_at);

  CREATE TABLE IF NOT EXISTS payment_providers (
    id TEXT PRIMARY KEY,
    provider_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    provider_type TEXT NOT NULL,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    instructions_text TEXT NOT NULL DEFAULT '',
    config_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subscription_id TEXT,
    plan_id TEXT NOT NULL,
    duration_id TEXT NOT NULL,
    provider_key TEXT NOT NULL,
    coupon_code TEXT,
    base_amount_cents INTEGER NOT NULL,
    discount_amount_cents INTEGER NOT NULL,
    final_amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'pending',
    external_ref TEXT,
    bank_reference TEXT,
    payer_note TEXT,
    reviewed_by TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);

  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    payment_id TEXT NOT NULL,
    subscription_id TEXT,
    plan_name TEXT NOT NULL,
    duration_label TEXT NOT NULL,
    subtotal_cents INTEGER NOT NULL,
    discount_cents INTEGER NOT NULL,
    total_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'paid',
    issued_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS refunds (
    id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    reason TEXT NOT NULL,
    processed_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS software_releases (
    id TEXT PRIMARY KEY,
    version TEXT NOT NULL,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL DEFAULT 'stable',
    architecture TEXT NOT NULL DEFAULT 'x64',
    min_os TEXT NOT NULL DEFAULT 'Windows 10 / 11 (x64)',
    setup_file_name TEXT NOT NULL DEFAULT '',
    setup_storage_name TEXT NOT NULL DEFAULT '',
    setup_sha256 TEXT NOT NULL DEFAULT '',
    setup_size_bytes INTEGER NOT NULL DEFAULT 0,
    portable_file_name TEXT NOT NULL DEFAULT '',
    portable_storage_name TEXT NOT NULL DEFAULT '',
    portable_sha256 TEXT NOT NULL DEFAULT '',
    portable_size_bytes INTEGER NOT NULL DEFAULT 0,
    access_level TEXT NOT NULL DEFAULT 'public',
    min_plan_slug TEXT,
    is_latest INTEGER NOT NULL DEFAULT 0,
    published INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS software_download_logs (
    id TEXT PRIMARY KEY,
    release_id TEXT NOT NULL,
    artifact_type TEXT NOT NULL,
    user_id TEXT,
    ip_address TEXT NOT NULL DEFAULT '',
    client_type TEXT NOT NULL DEFAULT 'web',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_providers (
    id TEXT PRIMARY KEY,
    provider_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    api_format TEXT NOT NULL DEFAULT 'openai_compatible',
    base_url TEXT NOT NULL,
    encrypted_api_key TEXT NOT NULL DEFAULT '',
    default_model TEXT NOT NULL,
    fallback_model TEXT NOT NULL DEFAULT '',
    timeout_ms INTEGER NOT NULL DEFAULT 25000,
    max_input_tokens INTEGER NOT NULL DEFAULT 4000,
    max_output_tokens INTEGER NOT NULL DEFAULT 1200,
    daily_budget_requests INTEGER NOT NULL DEFAULT 500,
    monthly_budget_requests INTEGER NOT NULL DEFAULT 10000,
    allow_local_endpoint INTEGER NOT NULL DEFAULT 0,
    is_enabled INTEGER NOT NULL DEFAULT 0,
    is_primary INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_usage_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    model TEXT NOT NULL,
    action_type TEXT NOT NULL,
    status TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_ai_usage_user ON ai_usage_logs(user_id, created_at);

  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    admin_user_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'system',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS contact_inquiries (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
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

function makeId(prefix: string): string {
  return `${prefix}_${generateToken(8)}`;
}

export class PlatformSqliteStore {
  private readonly dbPath: string;
  readonly storageDir: string;
  readonly releasesDir: string;
  readonly ext: PlatformExtensions;
  readonly cms: CmsAndAdminExtensions;
  readonly seoIntel: WebsiteIntelStore;
  readonly adminConfig: PlatformAdminConfigStore;
  readonly gateways: GatewayBuilderStore;
  readonly ads: AdManagementStore;
  private nativeDb: NativeSqliteDb | null = null;
  private sqlJsStatic: SqlJsStatic | null = null;
  private sqlJsDb: SqlJsDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    this.storageDir = path.dirname(dbPath);
    this.releasesDir = path.resolve(this.storageDir, '..', 'releases');
    if (!fs.existsSync(this.storageDir)) fs.mkdirSync(this.storageDir, { recursive: true });
    if (!fs.existsSync(this.releasesDir)) fs.mkdirSync(this.releasesDir, { recursive: true });

    const adapter = this.createDbAdapter();
    this.ext = new PlatformExtensions(adapter);
    this.cms = new CmsAndAdminExtensions(adapter);
    this.seoIntel = new WebsiteIntelStore(adapter);
    this.adminConfig = new PlatformAdminConfigStore(adapter);
    this.gateways = new GatewayBuilderStore(adapter);
    this.ads = new AdManagementStore(adapter);

    try {
      const req = typeof require === 'function' ? require : createRequire(import.meta.url);
      const mod = req('node:sqlite') as { DatabaseSync: new (p: string) => NativeSqliteDb };
      const db = new mod.DatabaseSync(this.dbPath);
      db.exec('PRAGMA busy_timeout = 5000;');
      db.exec(SCHEMA_SQL);
      this.nativeDb = db;
      ensureAdditiveMigrations(adapter);
      ensureCmsAndAdminMigrations(adapter);
      ensureSeoIntelMigrations(adapter);
      ensureEntitlementMigrations(adapter);
      this.adminConfig.initSchema();
      this.gateways.initSchema();
      this.ads.initSchema();
      this.seedRecommendedStarterData();
      backfillMissingPlanFeatures(adapter);
      return;
    } catch {
      // Fallback cleanly to sql.js
    }

    this.initPromise = this.initSqlJs();
  }

  private createDbAdapter() {
    return {
      storageDir: this.storageDir,
      releasesDir: this.releasesDir,
      execRaw: (sql: string) => this.execRaw(sql),
      queryAll: (sql: string, params?: unknown[]) => this.queryAll(sql, params),
      queryOne: (sql: string, params?: unknown[]) => this.queryOne(sql, params),
      runStmt: (sql: string, params?: unknown[]) => this.runStmt(sql, params),
      persistSqlJs: () => this.persistSqlJs(),
      insertAuditStmt: (adminId: string, action: string, targetType: string, targetId: string, details: unknown) =>
        this.insertAuditStmt(adminId, action, targetType, targetId, details),
      createNotificationInternal: (uid: string, title: string, msg: string, cat: string) =>
        this.createNotificationInternal(uid, title, msg, cat),
    };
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
        const currentDir = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));
        const sibling = path.join(currentDir, file);
        if (fs.existsSync(sibling)) return sibling;
        return path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file);
      },
    });
    const existing = fs.existsSync(this.dbPath) ? fs.readFileSync(this.dbPath) : undefined;
    const db = existing ? new this.sqlJsStatic.Database(existing) : new this.sqlJsStatic.Database();
    db.exec(SCHEMA_SQL);
    this.sqlJsDb = db;
    const adapter = this.createDbAdapter();
    ensureAdditiveMigrations(adapter);
    ensureCmsAndAdminMigrations(adapter);
    ensureSeoIntelMigrations(adapter);
    ensureEntitlementMigrations(adapter);
    this.adminConfig.initSchema();
    this.gateways.initSchema();
    this.ads.initSchema();
    this.seedRecommendedStarterData();
    backfillMissingPlanFeatures(adapter);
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

  private execRaw(sql: string): void {
    if (this.nativeDb) this.nativeDb.exec(sql);
    else if (this.sqlJsDb) this.sqlJsDb.exec(sql);
  }

  private queryAll(sql: string, params: unknown[] = []): Record<string, unknown>[] {
    if (this.nativeDb) {
      return this.nativeDb.prepare(sql).all(...params);
    }
    if (!this.sqlJsDb) throw new Error('Platform DB not initialized.');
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

  private queryOne(sql: string, params: unknown[] = []): Record<string, unknown> | null {
    return this.queryAll(sql, params)[0] ?? null;
  }

  private runStmt(sql: string, params: unknown[] = []): number {
    if (this.nativeDb) {
      return Number(this.nativeDb.prepare(sql).run(...params).changes ?? 0);
    }
    if (!this.sqlJsDb) throw new Error('Platform DB not initialized.');
    this.sqlJsDb.run(sql, params as (string | number | null | Uint8Array)[]);
    return this.sqlJsDb.getRowsModified();
  }

  private seedRecommendedStarterData(): void {
    const now = new Date().toISOString();

    // 1. Centralized settings (insert missing keys only)
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      this.runStmt(
        'INSERT OR IGNORE INTO system_settings (key, value_json, updated_at) VALUES (?, ?, ?)',
        [k, JSON.stringify(v), now]
      );
    }

    // 2. Billing Durations (Admin-Recommended Starter Config)
    const hasDurations = this.queryOne('SELECT id FROM billing_durations LIMIT 1');
    if (!hasDurations) {
      const durations = [
        { id: 'dur_monthly', slug: 'monthly', label: 'Monthly', months: 1, sort_order: 1 },
        { id: 'dur_1y', slug: '1y', label: '1 Year', months: 12, sort_order: 2 },
        { id: 'dur_2y', slug: '2y', label: '2 Years', months: 24, sort_order: 3 },
        { id: 'dur_3y', slug: '3y', label: '3 Years', months: 36, sort_order: 4 },
        { id: 'dur_5y', slug: '5y', label: '5 Years', months: 60, sort_order: 5 },
        { id: 'dur_10y', slug: '10y', label: '10 Years', months: 120, sort_order: 6 },
        { id: 'dur_lifetime', slug: 'lifetime', label: 'Lifetime (One-Time)', months: 0, sort_order: 7 },
      ];
      for (const d of durations) {
        this.runStmt(
          `INSERT INTO billing_durations (id, slug, label, months, sort_order, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          [d.id, d.slug, d.label, d.months, d.sort_order, now, now]
        );
      }
    } else {
      this.runStmt(
        `INSERT OR IGNORE INTO billing_durations (id, slug, label, months, sort_order, is_active, created_at, updated_at)
         VALUES ('dur_lifetime', 'lifetime', 'Lifetime (One-Time)', 0, 7, 1, ?, ?)`,
        [now, now]
      );
    }

    // 3. Recommended Starter Packages + Dynamic Features + Multi-Year Pricing (ONLY if empty)
    const hasPlans = this.queryOne('SELECT id FROM plans LIMIT 1');
    if (!hasPlans) {
      const starterPlans = [
        {
          id: 'plan_free',
          slug: 'free',
          name: 'Free Local Core',
          tagline: 'Recommended starter tier for individual local PHP & Laravel analysis.',
          description:
            'Includes all 13 deterministic static analyzers offline and entry cloud quota. Editable or archivable by Administrator.',
          badge_label: 'Admin-Recommended Default',
          is_recommended_default: 0,
          is_free: 1,
          sort_order: 1,
          monthly_cents: 0,
          features: [
            ['max_projects', 'Max Projects', 'Limits', 'numeric', '3', 'projects', 1],
            ['max_storage_mb', 'Max Storage', 'Limits', 'numeric', '5', 'MB', 2],
            ['max_file_size_kb', 'Max Single File Size', 'Uploads', 'numeric', '512', 'KB', 3],
            ['max_zip_size_mb', 'Max ZIP Size', 'Uploads', 'numeric', '3', 'MB', 4],
            ['max_files_per_project', 'Max Files / Project', 'Uploads', 'numeric', '200', 'files', 5],
            ['daily_scans_limit', 'Daily Scans', 'Usage', 'numeric', '5', 'scans/day', 6],
            ['daily_uploads_limit', 'Daily Uploads', 'Usage', 'numeric', '5', 'uploads/day', 7],
            ['ai_enabled', 'AI Code Explanation & Fix Suggestions', 'AI', 'boolean', 'false', '', 8],
            ['ai_monthly_requests', 'Monthly AI Assists', 'AI', 'numeric', '0', 'requests', 9],
            ['desktop_sync', 'Windows Desktop Account Sync', 'Desktop', 'boolean', 'true', '', 10],
            ['exports_enabled', 'HTML / JSON / CSV Reports', 'Reports', 'boolean', 'true', '', 11],
          ],
        },
        {
          id: 'plan_starter',
          slug: 'starter',
          name: 'Starter Pro',
          tagline: 'Recommended starter paid tier with AI issue explanations & higher upload caps.',
          description:
            'Designed for freelance PHP/Laravel developers needing AI code guidance and multi-project tracking. Fully editable by Administrator.',
          badge_label: 'Starter Config',
          is_recommended_default: 0,
          is_free: 0,
          sort_order: 2,
          monthly_cents: 1200,
          features: [
            ['max_projects', 'Max Projects', 'Limits', 'numeric', '15', 'projects', 1],
            ['max_storage_mb', 'Max Storage', 'Limits', 'numeric', '100', 'MB', 2],
            ['max_file_size_kb', 'Max Single File Size', 'Uploads', 'numeric', '2048', 'KB', 3],
            ['max_zip_size_mb', 'Max ZIP Size', 'Uploads', 'numeric', '25', 'MB', 4],
            ['max_files_per_project', 'Max Files / Project', 'Uploads', 'numeric', '1500', 'files', 5],
            ['daily_scans_limit', 'Daily Scans', 'Usage', 'numeric', '50', 'scans/day', 6],
            ['daily_uploads_limit', 'Daily Uploads', 'Usage', 'numeric', '25', 'uploads/day', 7],
            ['ai_enabled', 'AI Code Explanation & Fix Suggestions', 'AI', 'boolean', 'true', '', 8],
            ['ai_monthly_requests', 'Monthly AI Assists', 'AI', 'numeric', '40', 'requests', 9],
            ['desktop_sync', 'Windows Desktop Account Sync', 'Desktop', 'boolean', 'true', '', 10],
            ['exports_enabled', 'HTML / JSON / CSV Reports', 'Reports', 'boolean', 'true', '', 11],
          ],
        },
        {
          id: 'plan_professional',
          slug: 'professional',
          name: 'Professional Studio',
          tagline: 'Recommended full-stack engineering tier for production Laravel teams.',
          description:
            'Recommended configuration offering unlimited daily scans, 500 MB workspace storage, and higher AI assistance volume.',
          badge_label: 'Most Popular Config',
          is_recommended_default: 1,
          is_free: 0,
          sort_order: 3,
          monthly_cents: 2900,
          features: [
            ['max_projects', 'Max Projects', 'Limits', 'numeric', '60', 'projects', 1],
            ['max_storage_mb', 'Max Storage', 'Limits', 'numeric', '500', 'MB', 2],
            ['max_file_size_kb', 'Max Single File Size', 'Uploads', 'numeric', '5120', 'KB', 3],
            ['max_zip_size_mb', 'Max ZIP Size', 'Uploads', 'numeric', '50', 'MB', 4],
            ['max_files_per_project', 'Max Files / Project', 'Uploads', 'numeric', '5000', 'files', 5],
            ['daily_scans_limit', 'Daily Scans', 'Usage', 'unlimited', 'unlimited', 'scans/day', 6],
            ['daily_uploads_limit', 'Daily Uploads', 'Usage', 'unlimited', 'unlimited', 'uploads/day', 7],
            ['ai_enabled', 'AI Code Explanation & Fix Suggestions', 'AI', 'boolean', 'true', '', 8],
            ['ai_monthly_requests', 'Monthly AI Assists', 'AI', 'numeric', '250', 'requests', 9],
            ['desktop_sync', 'Windows Desktop Account Sync', 'Desktop', 'boolean', 'true', '', 10],
            ['exports_enabled', 'HTML / JSON / CSV Reports', 'Reports', 'boolean', 'true', '', 11],
          ],
        },
        {
          id: 'plan_business',
          slug: 'business',
          name: 'Business Unlimited',
          tagline: 'Recommended agency tier with unlimited projects, unlimited file counts, and high AI volume.',
          description:
            'Recommended multi-year organization tier with expanded upload ceilings and multi-year discounts. Fully customizable.',
          badge_label: 'Agency Config',
          is_recommended_default: 0,
          is_free: 0,
          sort_order: 4,
          monthly_cents: 7900,
          features: [
            ['max_projects', 'Max Projects', 'Limits', 'unlimited', 'unlimited', 'projects', 1],
            ['max_storage_mb', 'Max Storage', 'Limits', 'numeric', '2048', 'MB', 2],
            ['max_file_size_kb', 'Max Single File Size', 'Uploads', 'numeric', '10240', 'KB', 3],
            ['max_zip_size_mb', 'Max ZIP Size', 'Uploads', 'numeric', '100', 'MB', 4],
            ['max_files_per_project', 'Max Files / Project', 'Uploads', 'unlimited', 'unlimited', 'files', 5],
            ['daily_scans_limit', 'Daily Scans', 'Usage', 'unlimited', 'unlimited', 'scans/day', 6],
            ['daily_uploads_limit', 'Daily Uploads', 'Usage', 'unlimited', 'unlimited', 'uploads/day', 7],
            ['ai_enabled', 'AI Code Explanation & Fix Suggestions', 'AI', 'boolean', 'true', '', 8],
            ['ai_monthly_requests', 'Monthly AI Assists', 'AI', 'numeric', '1500', 'requests', 9],
            ['desktop_sync', 'Windows Desktop Account Sync', 'Desktop', 'boolean', 'true', '', 10],
            ['exports_enabled', 'HTML / JSON / CSV Reports', 'Reports', 'boolean', 'true', '', 11],
          ],
        },
      ] as const;

      const discountByDurationSlug: Record<string, number> = {
        monthly: 0,
        '1y': 15,
        '2y': 25,
        '3y': 30,
        '5y': 40,
        '10y': 50,
      };
      const monthsByDurationSlug: Record<string, { id: string; months: number }> = {
        monthly: { id: 'dur_monthly', months: 1 },
        '1y': { id: 'dur_1y', months: 12 },
        '2y': { id: 'dur_2y', months: 24 },
        '3y': { id: 'dur_3y', months: 36 },
        '5y': { id: 'dur_5y', months: 60 },
        '10y': { id: 'dur_10y', months: 120 },
      };

      for (const p of starterPlans) {
        this.runStmt(
          `INSERT INTO plans (
            id, slug, name, tagline, description, badge_label, is_recommended_default, is_free, sort_order, is_active, is_archived, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
          [
            p.id,
            p.slug,
            p.name,
            p.tagline,
            p.description,
            p.badge_label,
            p.is_recommended_default,
            p.is_free,
            p.sort_order,
            now,
            now,
          ]
        );

        for (const [fKey, fLabel, cat, vType, vText, unit, order] of p.features) {
          this.runStmt(
            `INSERT INTO plan_features (id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [`feat_${p.slug}_${fKey}`, p.id, fKey, fLabel, cat, vType, vText, unit, order]
          );
        }

        for (const [dSlug, dInfo] of Object.entries(monthsByDurationSlug)) {
          const base = p.is_free ? 0 : p.monthly_cents * dInfo.months;
          const pct = p.is_free ? 0 : discountByDurationSlug[dSlug] ?? 0;
          this.runStmt(
            `INSERT INTO plan_duration_pricing (
              id, plan_id, duration_id, base_price_cents, discount_type, discount_value, promo_label, requires_coupon, is_available
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)`,
            [
              `price_${p.slug}_${dSlug}`,
              p.id,
              dInfo.id,
              base,
              pct > 0 ? 'percent' : 'none',
              pct,
              pct > 0 ? `Save ${pct}%` : '',
            ]
          );
        }
      }
    }

    // 4. Default Payment Providers
    const hasManualBank = this.queryOne("SELECT id FROM payment_providers WHERE provider_key = 'manual_bank' LIMIT 1");
    if (!hasManualBank) {
      this.runStmt(
        `INSERT INTO payment_providers (id, provider_key, display_name, provider_type, is_enabled, instructions_text, config_json, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, '{}', ?)`,
        [
          'prov_manual_bank',
          'manual_bank',
          'Manual Bank Transfer / Invoice Verification',
          'manual_bank',
          'Transfer the invoice total to your administrator-configured bank account and enter your transfer reference ID. Subscriptions activate upon admin confirmation.',
          now,
        ]
      );
    }
    const hasWebhookProvider = this.queryOne("SELECT id FROM payment_providers WHERE provider_key = 'stripe_compatible_webhook' LIMIT 1");
    if (!hasWebhookProvider) {
      this.runStmt(
        `INSERT INTO payment_providers (id, provider_key, display_name, provider_type, is_enabled, instructions_text, config_json, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, '{"webhook_header":"x-ajk-signature"}', ?)`,
        [
          'prov_online_webhook',
          'stripe_compatible_webhook',
          'Online Gateway (Signed Webhook Provider)',
          'webhook',
          'Configure AJK_PAYMENT_WEBHOOK_SECRET in server environment variables and enable this provider when connecting a payment gateway.',
          now,
        ]
      );
    }

    // 5. Default AI Provider (Disabled by default until admin configures real endpoint & API key)
    const hasAi = this.queryOne('SELECT id FROM ai_providers LIMIT 1');
    if (!hasAi) {
      this.runStmt(
        `INSERT INTO ai_providers (
          id, provider_key, display_name, api_format, base_url, encrypted_api_key,
          default_model, fallback_model, timeout_ms, max_input_tokens, max_output_tokens,
          daily_budget_requests, monthly_budget_requests, allow_local_endpoint, is_enabled, is_primary, updated_at
        ) VALUES (?, ?, ?, ?, ?, '', ?, ?, 25000, 4000, 1200, 500, 10000, 0, 0, 1, ?)`,
        [
          'ai_primary',
          'openai_compatible',
          'Primary OpenAI-Compatible Provider',
          'openai_compatible',
          'https://api.openai.com/v1/chat/completions',
          'gpt-4o-mini',
          'gpt-4.1-mini',
          now,
        ]
      );
    }

    // 6. Seed Default Release Entry reflecting the real MIT PHP CLI package (never fake .exe!)
    const hasRel = this.queryOne('SELECT id FROM software_releases LIMIT 1');
    if (!hasRel) {
      this.runStmt(
        `INSERT INTO software_releases (
          id, version, title, notes, channel, architecture, min_os,
          setup_file_name, setup_storage_name, setup_sha256, setup_size_bytes,
          portable_file_name, portable_storage_name, portable_sha256, portable_size_bytes,
          access_level, min_plan_slug, is_latest, published, archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '', '', '', 0, '', '', '', 0, 'public', NULL, 1, 1, 0, ?, ?)`,
        [
          'rel_v0_1_0',
          '0.1.0',
          'AJK CodeDoctor AI v0.1.0',
          'Initial hardened release by Ehtisham Ali Qadri. Windows x64 installer binaries can be uploaded directly by the Administrator in the Software Releases panel; the MIT PHP 8.2+ CLI package is ready for download.',
          'stable',
          'x64',
          'Windows 10 / 11 (x64) or PHP 8.2+ CLI',
          now,
          now,
        ]
      );
    }
  }

  // --- Centralized System Settings ---

  getAllSettings(): CentralizedSettings {
    const rows = this.queryAll('SELECT key, value_json FROM system_settings');
    const result: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      const k = String(r.key);
      if (k in result) {
        try {
          result[k] = JSON.parse(String(r.value_json));
        } catch {
          // Keep default if corrupt JSON
        }
      }
    }
    return result as unknown as CentralizedSettings;
  }

  updateSettings(patch: Partial<CentralizedSettings>, adminUserId?: string): CentralizedSettings {
    const cur = this.getAllSettings();
    const now = new Date().toISOString();
    const allowedKeys = new Set(Object.keys(DEFAULT_SETTINGS));
    this.execRaw('BEGIN');
    try {
      for (const [k, rawVal] of Object.entries(patch)) {
        if (!allowedKeys.has(k) || rawVal === undefined) continue;
        const curVal = (cur as unknown as Record<string, unknown>)[k];
        let normalized: unknown = rawVal;
        if (typeof curVal === 'boolean') normalized = Boolean(rawVal);
        else if (typeof curVal === 'number') {
          const n = Number(rawVal);
          if (!Number.isFinite(n) || n < 0) throw new Error(`Invalid numeric setting for ${k}.`);
          normalized = Math.floor(n);
        } else {
          normalized = String(rawVal).trim().slice(0, 500);
        }
        this.runStmt(
          'INSERT OR REPLACE INTO system_settings (key, value_json, updated_at) VALUES (?, ?, ?)',
          [k, JSON.stringify(normalized), now]
        );
      }
      if (adminUserId) {
        this.insertAuditStmt(adminUserId, 'update_settings', 'system_settings', 'global', patch);
      }
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.getAllSettings();
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  getPublicBootstrap(): Record<string, unknown> {
    const s = this.getAllSettings();
    const latestRelease = this.getLatestPublishedRelease();
    const providers = this.listPaymentProviders().filter((p) => p.is_enabled);
    const branding = this.ext.getBrandingBundle();
    const websiteContent = this.ext.listWebsiteContent(true);
    const affiliateSettings = this.ext.getAffiliateSettings();
    const scannerSettings = this.ext.getScannerSettings();
    return {
      platform_name: s.platform_name,
      support_email: s.support_email,
      billing_currency: s.billing_currency,
      maintenance_mode: s.maintenance_mode,
      maintenance_message: s.maintenance_message,
      registration_enabled: s.registration_enabled,
      login_enabled: s.login_enabled,
      email_verification_required: s.email_verification_required,
      password_reset_enabled: s.password_reset_enabled,
      user_dashboard_enabled: s.user_dashboard_enabled,
      desktop_auth_enabled: s.desktop_auth_enabled,
      subscriptions_enabled: s.subscriptions_enabled,
      payments_enabled: s.payments_enabled,
      manual_bank_transfer_enabled: s.manual_bank_transfer_enabled,
      ai_system_enabled: s.ai_system_enabled,
      downloads_enabled: s.downloads_enabled,
      affiliate_enabled: Boolean(affiliateSettings.enabled),
      website_scanner_enabled: Boolean(scannerSettings.website_scanner_enabled),
      branding,
      website_content: websiteContent,
      developer_profile: this.cms.getDeveloperProfile(),
      package_change_policy: s.package_change_policy,
      latest_release: latestRelease,
      enabled_payment_providers: providers.map((p) => ({
        provider_key: p.provider_key,
        display_name: p.display_name,
        provider_type: p.provider_type,
        instructions_text: p.instructions_text,
        checkout_description: p.checkout_description,
        countries: p.countries,
        currencies: p.currencies,
        min_amount_cents: p.min_amount_cents,
        max_amount_cents: p.max_amount_cents,
        fee_type: p.fee_type,
        fee_value: p.fee_value,
        logo_data_url: p.logo_data_url,
        icon_data_url: p.icon_data_url,
        required_fields: p.required_fields,
      })),
    };
  }

  // --- Users, Unified RBAC & Authentication ---

  private mapUserRow(r: Record<string, unknown>): SaasUser {
    let overrides: Record<string, unknown> = {};
    let notifPrefs: Record<string, boolean> = {};
    try {
      overrides = JSON.parse(String(r.quota_overrides_json || '{}'));
    } catch {
      overrides = {};
    }
    try {
      notifPrefs = JSON.parse(String(r.notification_prefs_json || '{}'));
    } catch {
      notifPrefs = {};
    }
    const rawDlOverride = String(overrides.download_access_override || 'default');
    const dlOverride: 'default' | 'granted' | 'revoked' =
      rawDlOverride === 'granted' || rawDlOverride === 'revoked' ? rawDlOverride : 'default';
    return {
      id: String(r.id),
      email: String(r.email),
      full_name: String(r.full_name),
      role: String(r.role) === 'admin' ? 'admin' : 'user',
      status: String(r.status) === 'suspended' ? 'suspended' : 'active',
      email_verified: Boolean(r.email_verified),
      quota_overrides: overrides,
      download_access_override: dlOverride,
      notification_prefs: notifPrefs,
      referred_by_affiliate_id: r.referred_by_affiliate_id ? String(r.referred_by_affiliate_id) : null,
      referral_code_used: r.referral_code_used ? String(r.referral_code_used) : null,
      admin_mfa_enabled: Boolean(r.admin_mfa_enabled),
      last_login_ip: r.last_login_ip ? String(r.last_login_ip) : '',
      deleted_at: r.deleted_at ? String(r.deleted_at) : null,
      last_login_at: r.last_login_at ? String(r.last_login_at) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }

  getAdminBootstrapStatus(): { has_admin: boolean; env_passcode_set: boolean } {
    const row = this.queryOne("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    return {
      has_admin: Boolean(row),
      env_passcode_set: Boolean((process.env.AJK_ADMIN_PASSCODE || '').trim()),
    };
  }

  claimInitialAdmin(input: {
    email: string;
    full_name: string;
    password: string;
    user_agent?: string;
    ip_address?: string;
  }): { user: SaasUser; token: string } {
    const boot = this.getAdminBootstrapStatus();
    if (boot.has_admin) {
      throw new Error('Administrator account already exists. Please sign in.');
    }
    const email = sanitizeEmail(input.email);
    const name = input.full_name.trim().slice(0, 120) || 'Platform Administrator';
    if (!isValidEmail(email)) throw new Error('Enter a valid administrator email address.');
    const pwCheck = isStrongAdminPassword(input.password);
    if (!pwCheck.ok) throw new Error(pwCheck.error || 'Weak administrator password.');

    const existing = this.queryOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) throw new Error('An account with this email already exists.');

    const now = new Date().toISOString();
    const { hash, salt } = hashPassword(input.password);
    const userId = makeId('usr');
    const ipAddress = String(input.ip_address || '').slice(0, 80);

    this.execRaw('BEGIN');
    try {
      this.runStmt(
        `INSERT INTO users (
          id, email, full_name, password_hash, password_salt, role, status, email_verified,
          quota_overrides_json, last_login_at, last_login_ip, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'admin', 'active', 1, '{}', ?, ?, ?, ?)`,
        [userId, email, name, hash, salt, now, ipAddress, now, now]
      );
      this.assignDefaultFreeSubscriptionInternal(userId, 'Administrator account default free tier');
      this.insertAuditStmt(userId, 'claim_initial_admin', 'admin', userId, { email, ip_address: ipAddress });
      this.execRaw('COMMIT');
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }

    const token = this.createSession(userId, 'web', input.user_agent || '', ipAddress, 'admin');
    this.persistSqlJs();
    return { user: this.getUserById(userId)!, token };
  }

  registerUser(input: {
    email: string;
    full_name: string;
    phone?: string;
    password: string;
    referral_code?: string;
    client_type?: 'web' | 'desktop';
    user_agent?: string;
    ip_address?: string;
  }): { user: SaasUser; token: string | null; verification_token: string | null; requires_verification: boolean } {
    const settings = this.getAllSettings();
    if (!settings.registration_enabled) {
      throw new Error('User registration is currently disabled by the administrator.');
    }
    if (settings.maintenance_mode) {
      throw new Error(settings.maintenance_message || 'Platform is under maintenance.');
    }
    const email = sanitizeEmail(input.email);
    const fullName = input.full_name.trim().slice(0, 120);
    const phone = String(input.phone || '').trim().slice(0, 40);
    if (!isValidEmail(email)) throw new Error('Please enter a valid email address.');
    if (fullName.length < 2) throw new Error('Full name must be at least 2 characters.');
    if (!input.password || input.password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }
    const existing = this.queryOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      throw new Error('An account with this email address already exists.');
    }

    const now = new Date().toISOString();
    const { hash, salt } = hashPassword(input.password);
    const userId = makeId('usr');
    const requiresVerif = settings.email_verification_required;
    const rawVerifToken = requiresVerif ? generateToken(20) : '';
    const verifHash = rawVerifToken ? hashToken(rawVerifToken) : '';

    this.execRaw('BEGIN');
    try {
      this.runStmt(
        `INSERT INTO users (
          id, email, full_name, phone, password_hash, password_salt, role, status, email_verified,
          verification_token_hash, quota_overrides_json, last_login_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'user', 'active', ?, ?, '{}', ?, ?, ?)`,
        [userId, email, fullName, phone, hash, salt, requiresVerif ? 0 : 1, verifHash, requiresVerif ? null : now, now, now]
      );
      this.assignDefaultFreeSubscriptionInternal(userId, 'Initial free plan on registration');
      this.createNotificationInternal(
        userId,
        'Welcome to AJK CodeDoctor AI',
        requiresVerif
          ? 'Your account has been created. Complete verification before signing in.'
          : 'Your account is active on the Free Local Core plan.',
        'account'
      );
      this.execRaw('COMMIT');
      this.persistSqlJs();
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }

    if (input.referral_code && input.referral_code.trim()) {
      this.ext.applyReferralAttribution(userId, input.referral_code.trim());
    }

    const user = this.getUserById(userId)!;
    this.cms.notifyAdmins({
      event_key: `new_user_${user.id}`,
      category: 'new_user',
      severity: 'info',
      title: 'New User Registered',
      message: `${user.full_name} (${user.email}) created an account.`,
      metadata: { user_id: user.id },
    });
    const token = requiresVerif
      ? null
      : this.createSession(userId, input.client_type || 'web', input.user_agent || '', input.ip_address || '');
    return {
      user,
      token,
      verification_token: requiresVerif ? rawVerifToken : null,
      requires_verification: requiresVerif,
    };
  }

  loginUser(input: {
    email: string;
    password: string;
    client_type?: 'web' | 'desktop';
    user_agent?: string;
    ip_address?: string;
  }): { user: SaasUser; token: string } {
    const settings = this.getAllSettings();
    const clientType = input.client_type === 'desktop' ? 'desktop' : 'web';
    const email = sanitizeEmail(input.email);
    const row = this.queryOne('SELECT * FROM users WHERE email = ?', [email]);

    if (!row) {
      throw new Error('Invalid email or password.');
    }

    const role = String(row.role) === 'admin' ? 'admin' : 'user';
    if (!settings.login_enabled && role !== 'admin') {
      throw new Error('User sign-in is currently disabled by the administrator.');
    }
    if (settings.maintenance_mode && role !== 'admin') {
      throw new Error(settings.maintenance_message || 'System maintenance is currently active.');
    }
    if (clientType === 'desktop' && !settings.desktop_auth_enabled && role !== 'admin') {
      throw new Error('Desktop app authentication is currently disabled by the administrator.');
    }

    if (row.locked_until && Date.now() < Date.parse(String(row.locked_until))) {
      throw new Error('Account temporarily locked due to repeated failed login attempts. Try again later.');
    }

    const ok = verifyPassword(input.password, String(row.password_hash), String(row.password_salt));
    if (!ok) {
      const fails = Number(row.failed_login_count || 0) + 1;
      const shouldLock = fails >= Math.max(3, settings.max_failed_logins);
      const lockedUntil = shouldLock
        ? new Date(Date.now() + Math.max(1, settings.lockout_minutes) * 60_000).toISOString()
        : null;
      this.runStmt(
        'UPDATE users SET failed_login_count = ?, locked_until = ?, updated_at = ? WHERE id = ?',
        [shouldLock ? 0 : fails, lockedUntil, new Date().toISOString(), String(row.id)]
      );
      this.persistSqlJs();
      throw new Error('Invalid email or password.');
    }

    // Strict Panel Separation: web user sign-in never mints a session for admin accounts
    if (role === 'admin' && clientType === 'web') {
      this.ext.recordSecurityEvent('admin_login_blocked_on_user_panel', 'WARNING', String(row.id), input.ip_address || '', email, {
        reason: 'Attempted admin login on public/user panel',
      });
      throw new Error('Administrator accounts must sign in through the independent Admin Console.');
    }

    if (row.deleted_at) {
      throw new Error('This account has been deleted. Contact an administrator if restoration is required.');
    }
    if (String(row.status) === 'suspended') {
      throw new Error('This account has been suspended by an administrator.');
    }
    if (settings.email_verification_required && !Boolean(row.email_verified) && role !== 'admin') {
      throw new Error('Email address verification is required before signing in.');
    }

    const now = new Date().toISOString();
    const currIp = String(input.ip_address || '').slice(0, 80);
    this.runStmt(
      'UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, last_login_ip = ?, updated_at = ? WHERE id = ?',
      [now, currIp, now, String(row.id)]
    );
    const token = this.createSession(String(row.id), clientType, input.user_agent || '', currIp, 'user');
    this.persistSqlJs();
    return { user: this.getUserById(String(row.id))!, token };
  }

  loginAdmin(input: {
    email: string;
    password: string;
    totp_code?: string;
    user_agent?: string;
    ip_address?: string;
  }): { user: SaasUser; token: string } {
    const settings = this.getAllSettings();
    const email = sanitizeEmail(input.email);
    const currIp = String(input.ip_address || '').slice(0, 80);
    const row = this.queryOne('SELECT * FROM users WHERE email = ?', [email]);

    if (!row) {
      throw new Error('Invalid administrator credentials.');
    }

    if (row.locked_until && Date.now() < Date.parse(String(row.locked_until))) {
      throw new Error('Administrator account temporarily locked due to repeated failed attempts. Try again later.');
    }

    const ok = verifyPassword(input.password, String(row.password_hash), String(row.password_salt));
    if (!ok) {
      const fails = Number(row.failed_login_count || 0) + 1;
      const shouldLock = fails >= Math.max(3, settings.max_failed_logins);
      const lockedUntil = shouldLock
        ? new Date(Date.now() + Math.max(1, settings.lockout_minutes) * 60_000).toISOString()
        : null;
      this.runStmt(
        'UPDATE users SET failed_login_count = ?, locked_until = ?, updated_at = ? WHERE id = ?',
        [shouldLock ? 0 : fails, lockedUntil, new Date().toISOString(), String(row.id)]
      );
      this.ext.recordSecurityEvent('admin_login_failed', 'HIGH', String(row.id), currIp, email, {
        failed_count: fails,
        locked: shouldLock,
      });
      this.persistSqlJs();
      throw new Error('Invalid administrator credentials.');
    }

    if (String(row.role) !== 'admin') {
      this.ext.recordSecurityEvent('non_admin_login_blocked_on_admin_panel', 'HIGH', String(row.id), currIp, email, {});
      throw new Error('Access denied. Administrator role is required for this console.');
    }
    if (row.deleted_at || String(row.status) === 'suspended') {
      throw new Error('Administrator account is suspended or inactive.');
    }

    if (Boolean(row.admin_mfa_enabled)) {
      const secret = decryptSecret(String(row.admin_mfa_secret_enc || ''));
      const code = String(input.totp_code || '').trim();
      if (!code) {
        throw new Error('MFA_REQUIRED: Enter the 6-digit code from your authenticator app.');
      }
      if (!secret || !verifyTotpCode(secret, code)) {
        this.ext.recordSecurityEvent('admin_mfa_failed', 'HIGH', String(row.id), currIp, email, {});
        this.persistSqlJs();
        throw new Error('Invalid 2FA authenticator code.');
      }
    }

    const prevIp = String(row.last_login_ip || '');
    if (prevIp && currIp && prevIp !== currIp) {
      this.ext.recordSecurityEvent('admin_new_ip_login', 'WARNING', String(row.id), currIp, email, {
        previous_ip: prevIp,
        new_ip: currIp,
      });
      this.cms.notifyAdmins({
        event_key: `admin_ip_${Date.now()}`,
        category: 'security_scan',
        severity: 'warning',
        title: 'Admin Sign-In from New IP Address',
        message: `${email} signed into the Admin Console from ${currIp} (previous IP: ${prevIp}).`,
        metadata: { previous_ip: prevIp, new_ip: currIp },
      });
    }

    const now = new Date().toISOString();
    this.runStmt(
      'UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, last_login_ip = ?, updated_at = ? WHERE id = ?',
      [now, currIp, now, String(row.id)]
    );
    const token = this.createSession(String(row.id), 'web', input.user_agent || '', currIp, 'admin');
    this.insertAuditStmt(String(row.id), 'admin_login_success', 'session', 'admin', { ip_address: currIp });
    this.persistSqlJs();
    return { user: this.getUserById(String(row.id))!, token };
  }

  setupAdminMfa(adminUserId: string): { secret: string; otpauth_uri: string; already_enabled: boolean } {
    const row = this.queryOne("SELECT id, email, role, status, admin_mfa_enabled FROM users WHERE id = ? AND role = 'admin' LIMIT 1", [adminUserId]);
    if (!row || String(row.status) !== 'active') throw new Error('Active administrator account not found.');
    const secret = generateTotpSecret();
    const enc = encryptSecret(secret);
    this.runStmt('UPDATE users SET admin_mfa_secret_enc = ?, updated_at = ? WHERE id = ?', [enc, new Date().toISOString(), adminUserId]);
    this.insertAuditStmt(adminUserId, 'setup_admin_mfa', 'admin', adminUserId, {});
    this.persistSqlJs();
    return {
      secret,
      otpauth_uri: buildTotpOtpAuthUri(String(row.email), secret),
      already_enabled: Boolean(row.admin_mfa_enabled),
    };
  }

  enableAdminMfa(adminUserId: string, totpCode: string): { enabled: boolean } {
    const row = this.queryOne("SELECT id, admin_mfa_secret_enc FROM users WHERE id = ? AND role = 'admin' LIMIT 1", [adminUserId]);
    if (!row) throw new Error('Administrator account not found.');
    const secret = decryptSecret(String(row.admin_mfa_secret_enc || ''));
    if (!secret) throw new Error('Generate an MFA setup secret first.');
    if (!verifyTotpCode(secret, totpCode)) {
      throw new Error('Invalid verification code. Confirm your authenticator clock and code.');
    }
    this.runStmt('UPDATE users SET admin_mfa_enabled = 1, updated_at = ? WHERE id = ?', [new Date().toISOString(), adminUserId]);
    this.insertAuditStmt(adminUserId, 'enable_admin_mfa', 'admin', adminUserId, {});
    this.persistSqlJs();
    return { enabled: true };
  }

  disableAdminMfa(adminUserId: string, password: string, totpCode: string): { enabled: boolean } {
    const row = this.queryOne("SELECT * FROM users WHERE id = ? AND role = 'admin' LIMIT 1", [adminUserId]);
    if (!row) throw new Error('Administrator account not found.');
    if (!verifyPassword(password, String(row.password_hash), String(row.password_salt))) {
      throw new Error('Current administrator password is incorrect.');
    }
    if (Boolean(row.admin_mfa_enabled)) {
      const secret = decryptSecret(String(row.admin_mfa_secret_enc || ''));
      if (!secret || !verifyTotpCode(secret, totpCode)) {
        throw new Error('Valid 6-digit authenticator code required to disable 2FA.');
      }
    }
    this.runStmt("UPDATE users SET admin_mfa_enabled = 0, admin_mfa_secret_enc = '', updated_at = ? WHERE id = ?", [
      new Date().toISOString(),
      adminUserId,
    ]);
    this.insertAuditStmt(adminUserId, 'disable_admin_mfa', 'admin', adminUserId, {});
    this.persistSqlJs();
    return { enabled: false };
  }

  reauthenticateAdminSession(
    sessionId: string,
    adminUserId: string,
    password: string,
    totpCode?: string
  ): { reauthenticated_at: string } {
    const row = this.queryOne("SELECT * FROM users WHERE id = ? AND role = 'admin' LIMIT 1", [adminUserId]);
    if (!row || String(row.status) !== 'active') throw new Error('Administrator account not found.');
    if (!verifyPassword(password, String(row.password_hash), String(row.password_salt))) {
      throw new Error('Administrator password verification failed.');
    }
    if (Boolean(row.admin_mfa_enabled)) {
      const secret = decryptSecret(String(row.admin_mfa_secret_enc || ''));
      if (!secret || !verifyTotpCode(secret, String(totpCode || ''))) {
        throw new Error('Valid 6-digit authenticator code is required.');
      }
    }
    const now = new Date().toISOString();
    this.runStmt('UPDATE user_sessions SET last_reauth_at = ? WHERE id = ? AND user_id = ?', [now, sessionId, adminUserId]);
    this.insertAuditStmt(adminUserId, 'admin_reauth', 'session', sessionId, {});
    this.persistSqlJs();
    return { reauthenticated_at: now };
  }

  private createSession(
    userId: string,
    clientType: 'web' | 'desktop',
    userAgent: string,
    ipAddress: string,
    panelScope: 'user' | 'admin' = 'user'
  ): string {
    const settings = this.getAllSettings();
    const rawToken = `ajk_tok_${generateToken(28)}`;
    const now = new Date();
    const ttlHours = panelScope === 'admin' ? Math.min(8, Math.max(1, settings.session_ttl_hours)) : Math.max(1, settings.session_ttl_hours);
    const exp = new Date(now.getTime() + ttlHours * 3600_000).toISOString();
    const nowIso = now.toISOString();
    this.runStmt(
      `INSERT INTO user_sessions (id, user_id, token_hash, client_type, panel_scope, user_agent, ip_address, expires_at, last_reauth_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('ses'),
        userId,
        hashToken(rawToken),
        clientType,
        panelScope,
        userAgent.slice(0, 180),
        ipAddress.slice(0, 80),
        exp,
        panelScope === 'admin' ? nowIso : null,
        nowIso,
      ]
    );
    this.persistSqlJs();
    return rawToken;
  }

  verifyRawToken(
    rawTokenInput: string | undefined
  ): { user: SaasUser; session_id: string; client_type: 'web' | 'desktop'; panel_scope: 'user' | 'admin'; last_reauth_at: string | null } | null {
    const rawToken = String(rawTokenInput || '').trim();
    if (!rawToken) return null;

    // Support user-issued API keys (`ajk_key_...`) strictly scoped to 'user' workspace
    if (rawToken.startsWith('ajk_key_')) {
      const apiRow = this.queryOne(
        `SELECT k.id AS key_id, k.expires_at, k.revoked_at, u.*
         FROM api_keys k JOIN users u ON u.id = k.user_id
         WHERE k.key_hash = ? LIMIT 1`,
        [hashToken(rawToken)]
      );
      if (!apiRow || apiRow.revoked_at || apiRow.deleted_at || String(apiRow.status) === 'suspended') return null;
      if (apiRow.expires_at && Date.now() > Date.parse(String(apiRow.expires_at))) return null;
      this.runStmt('UPDATE api_keys SET last_used_at = ? WHERE id = ?', [new Date().toISOString(), String(apiRow.key_id)]);
      return {
        user: this.mapUserRow(apiRow),
        session_id: String(apiRow.key_id),
        client_type: 'web',
        panel_scope: 'user',
        last_reauth_at: null,
      };
    }

    const row = this.queryOne(
      `SELECT s.id AS session_id, s.client_type, s.panel_scope, s.last_reauth_at, s.expires_at, s.revoked_at, u.*
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? LIMIT 1`,
      [hashToken(rawToken)]
    );
    if (!row) return null;
    if (row.revoked_at) return null;
    if (row.deleted_at) return null;
    if (Date.now() > Date.parse(String(row.expires_at))) return null;
    if (String(row.status) === 'suspended') return null;
    const role = String(row.role) === 'admin' ? 'admin' : 'user';
    const panelScope = String(row.panel_scope) === 'admin' ? 'admin' : 'user';
    if (panelScope === 'admin' && role !== 'admin') return null;
    const settings = this.getAllSettings();
    if (settings.email_verification_required && !Boolean(row.email_verified) && role !== 'admin') return null;
    return {
      user: this.mapUserRow(row),
      session_id: String(row.session_id),
      client_type: String(row.client_type) === 'desktop' ? 'desktop' : 'web',
      panel_scope: panelScope,
      last_reauth_at: row.last_reauth_at ? String(row.last_reauth_at) : null,
    };
  }

  verifyBearerToken(
    authHeader: string | undefined
  ): { user: SaasUser; session_id: string; client_type: 'web' | 'desktop'; panel_scope: 'user' | 'admin'; last_reauth_at: string | null } | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    return this.verifyRawToken(authHeader.slice(7));
  }

  revokeRawToken(rawToken: string | undefined): void {
    const clean = String(rawToken || '').trim();
    if (!clean) return;
    this.runStmt('UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ?', [
      new Date().toISOString(),
      hashToken(clean),
    ]);
    this.persistSqlJs();
  }

  revokeSession(authHeader: string | undefined): void {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return;
    this.revokeRawToken(authHeader.slice(7));
  }

  revokeAllUserSessions(userId: string, adminUserId?: string): number {
    const changed = this.runStmt(
      'UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL',
      [new Date().toISOString(), userId]
    );
    if (adminUserId) {
      this.insertAuditStmt(adminUserId, 'revoke_user_sessions', 'user', userId, { count: changed });
    }
    this.persistSqlJs();
    return changed;
  }

  verifyEmailToken(rawToken: string): boolean {
    const clean = rawToken.trim();
    if (!clean) return false;
    const row = this.queryOne('SELECT id FROM users WHERE verification_token_hash = ? LIMIT 1', [hashToken(clean)]);
    if (!row) return false;
    this.runStmt(
      "UPDATE users SET email_verified = 1, verification_token_hash = '', updated_at = ? WHERE id = ?",
      [new Date().toISOString(), String(row.id)]
    );
    this.persistSqlJs();
    return true;
  }

  requestPasswordReset(emailRaw: string): { reset_token: string | null } {
    const settings = this.getAllSettings();
    if (!settings.password_reset_enabled) {
      throw new Error('Password reset is disabled by the administrator.');
    }
    const email = sanitizeEmail(emailRaw);
    const row = this.queryOne('SELECT id FROM users WHERE email = ?', [email]);
    if (!row) {
      return { reset_token: null };
    }
    const raw = generateToken(20);
    const exp = new Date(Date.now() + 30 * 60_000).toISOString();
    this.runStmt(
      'UPDATE users SET reset_token_hash = ?, reset_expires_at = ?, updated_at = ? WHERE id = ?',
      [hashToken(raw), exp, new Date().toISOString(), String(row.id)]
    );
    this.persistSqlJs();
    return { reset_token: raw };
  }

  resetPasswordWithToken(rawToken: string, newPassword: string): void {
    const settings = this.getAllSettings();
    if (!settings.password_reset_enabled) {
      throw new Error('Password reset is disabled by the administrator.');
    }
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    const row = this.queryOne('SELECT id, role, reset_expires_at FROM users WHERE reset_token_hash = ? LIMIT 1', [
      hashToken(rawToken.trim()),
    ]);
    if (!row || !row.reset_expires_at || Date.now() > Date.parse(String(row.reset_expires_at))) {
      throw new Error('Password reset token is invalid or expired.');
    }
    if (String(row.role) === 'admin') {
      const pwCheck = isStrongAdminPassword(newPassword);
      if (!pwCheck.ok) throw new Error(pwCheck.error || 'Weak administrator password.');
    }
    const { hash, salt } = hashPassword(newPassword);
    const now = new Date().toISOString();
    this.runStmt(
      `UPDATE users
       SET password_hash = ?, password_salt = ?, reset_token_hash = '', reset_expires_at = NULL, failed_login_count = 0, locked_until = NULL, updated_at = ?
       WHERE id = ?`,
      [hash, salt, now, String(row.id)]
    );
    this.revokeAllUserSessions(String(row.id));
    this.persistSqlJs();
  }

  getUserById(userId: string): SaasUser | null {
    const row = this.queryOne('SELECT * FROM users WHERE id = ? LIMIT 1', [userId]);
    return row ? this.mapUserRow(row) : null;
  }

  listUsers(search = ''): (SaasUser & { active_plan_name: string; subscription_status: string; storage_bytes: number; projects_count: number })[] {
    const q = `%${search.trim().toLowerCase()}%`;
    const rows = search.trim()
      ? this.queryAll('SELECT * FROM users WHERE LOWER(email) LIKE ? OR LOWER(full_name) LIKE ? ORDER BY created_at DESC LIMIT 200', [q, q])
      : this.queryAll('SELECT * FROM users ORDER BY created_at DESC LIMIT 200');

    return rows.map((r) => {
      const u = this.mapUserRow(r);
      const sub = this.getUserActiveSubscription(u.id);
      const storage = this.getUserStorageBytes(u.id);
      const projectsCount = Number(this.queryOne('SELECT COUNT(*) AS c FROM projects WHERE user_id = ?', [u.id])?.c ?? 0);
      return {
        ...u,
        active_plan_name: sub?.plan_name ?? 'Free Local Core',
        subscription_status: sub?.status ?? 'active',
        storage_bytes: storage,
        projects_count: projectsCount,
      };
    });
  }

  updateUserAdmin(
    userId: string,
    patch: {
      role?: UserRole;
      status?: UserStatus;
      email_verified?: boolean;
      quota_overrides?: Record<string, unknown>;
    },
    adminUserId: string
  ): SaasUser {
    const existing = this.getUserById(userId);
    if (!existing) throw new Error('User not found.');
    const nextRole = patch.role === 'admin' || patch.role === 'user' ? patch.role : existing.role;
    const nextStatus = patch.status === 'suspended' || patch.status === 'active' ? patch.status : existing.status;
    const nextVerified = typeof patch.email_verified === 'boolean' ? patch.email_verified : existing.email_verified;
    const nextOverrides = patch.quota_overrides !== undefined ? patch.quota_overrides : existing.quota_overrides;

    if (existing.id === adminUserId && (nextRole !== 'admin' || nextStatus !== 'active')) {
      throw new Error('Cannot demote or suspend your own active administrator account.');
    }

    this.runStmt(
      'UPDATE users SET role = ?, status = ?, email_verified = ?, quota_overrides_json = ?, updated_at = ? WHERE id = ?',
      [nextRole, nextStatus, nextVerified ? 1 : 0, JSON.stringify(nextOverrides), new Date().toISOString(), userId]
    );
    if (nextStatus === 'suspended') {
      this.runStmt('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [
        new Date().toISOString(),
        userId,
      ]);
    }
    this.insertAuditStmt(adminUserId, 'update_user', 'user', userId, patch);
    this.persistSqlJs();
    return this.getUserById(userId)!;
  }

  softDeleteUser(userId: string, actorUserId: string, reason = 'Account deleted'): void {
    const existing = this.getUserById(userId);
    if (!existing) throw new Error('User not found.');
    if (existing.role === 'admin' && existing.id === actorUserId) {
      throw new Error('Cannot delete your own active administrator account.');
    }
    const now = new Date().toISOString();
    this.runStmt("UPDATE users SET status = 'suspended', deleted_at = ?, updated_at = ? WHERE id = ?", [now, now, userId]);
    this.runStmt('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [now, userId]);
    this.runStmt('UPDATE api_keys SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [now, userId]);
    this.insertAuditStmt(actorUserId, 'soft_delete_user', 'user', userId, { reason });
    this.persistSqlJs();
  }

  restoreSoftDeletedUser(userId: string, adminUserId: string): SaasUser {
    const existing = this.getUserById(userId);
    if (!existing) throw new Error('User not found.');
    const now = new Date().toISOString();
    this.runStmt("UPDATE users SET status = 'active', deleted_at = NULL, updated_at = ? WHERE id = ?", [now, userId]);
    this.insertAuditStmt(adminUserId, 'restore_user', 'user', userId, {});
    this.persistSqlJs();
    return this.getUserById(userId)!;
  }

  updateOwnAccountProfile(
    userId: string,
    patch: { full_name?: string; notification_prefs?: Record<string, boolean> }
  ): SaasUser {
    const existing = this.getUserById(userId);
    if (!existing) throw new Error('User not found.');
    const nextName = patch.full_name !== undefined ? patch.full_name.trim().slice(0, 120) : existing.full_name;
    if (nextName.length < 2) throw new Error('Full name must be at least 2 characters.');
    const nextPrefs = patch.notification_prefs !== undefined ? patch.notification_prefs : existing.notification_prefs || {};
    this.runStmt('UPDATE users SET full_name = ?, notification_prefs_json = ?, updated_at = ? WHERE id = ?', [
      nextName,
      JSON.stringify(nextPrefs),
      new Date().toISOString(),
      userId,
    ]);
    this.persistSqlJs();
    return this.getUserById(userId)!;
  }

  // --- Billing Durations & Dynamic Package / Feature / Pricing Builder ---

  listDurations(onlyActive = false): BillingDuration[] {
    const rows = onlyActive
      ? this.queryAll('SELECT * FROM billing_durations WHERE is_active = 1 ORDER BY sort_order ASC, months ASC')
      : this.queryAll('SELECT * FROM billing_durations ORDER BY sort_order ASC, months ASC');
    return rows.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      label: String(r.label),
      months: Number(r.months),
      sort_order: Number(r.sort_order),
      is_active: Boolean(r.is_active),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  upsertDuration(
    input: { id?: string; slug: string; label: string; months: number; sort_order?: number; is_active?: boolean },
    adminUserId?: string
  ): BillingDuration {
    const cleanSlug = input.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const cleanLabel = input.label.trim().slice(0, 80);
    const months = Math.floor(Number(input.months));
    if (!cleanSlug || !cleanLabel) throw new Error('Duration slug and label are required.');
    if (!Number.isInteger(months) || months < 0 || months > 240) {
      throw new Error('Duration months must be between 0 (Lifetime) and 240 (up to 20 years).');
    }

    const now = new Date().toISOString();
    const id = input.id?.trim() || makeId('dur');
    const existing = this.queryOne('SELECT id, created_at FROM billing_durations WHERE id = ? OR slug = ? LIMIT 1', [id, cleanSlug]);
    const targetId = existing ? String(existing.id) : id;
    const createdAt = existing ? String(existing.created_at) : now;

    this.runStmt(
      `INSERT OR REPLACE INTO billing_durations (id, slug, label, months, sort_order, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetId,
        cleanSlug,
        cleanLabel,
        months,
        Number.isFinite(Number(input.sort_order)) ? Number(input.sort_order) : months,
        input.is_active === false ? 0 : 1,
        createdAt,
        now,
      ]
    );
    if (adminUserId) {
      this.insertAuditStmt(adminUserId, 'upsert_duration', 'billing_duration', targetId, input);
    }
    this.persistSqlJs();
    return this.listDurations().find((d) => d.id === targetId)!;
  }

  deleteDuration(durationId: string, adminUserId?: string): void {
    const inUse = this.queryOne('SELECT id FROM subscriptions WHERE duration_id = ? LIMIT 1', [durationId]);
    if (inUse) {
      this.runStmt('UPDATE billing_durations SET is_active = 0, updated_at = ? WHERE id = ?', [
        new Date().toISOString(),
        durationId,
      ]);
    } else {
      this.runStmt('DELETE FROM billing_durations WHERE id = ?', [durationId]);
    }
    if (adminUserId) {
      this.insertAuditStmt(adminUserId, 'delete_or_deactivate_duration', 'billing_duration', durationId, {});
    }
    this.persistSqlJs();
  }

  listPlans(opts?: { includeInactive?: boolean; includeArchived?: boolean; couponCode?: string }): SubscriptionPlan[] {
    const clauses: string[] = [];
    if (!opts?.includeInactive) clauses.push('is_active = 1');
    if (!opts?.includeArchived) clauses.push('is_archived = 0');
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const planRows = this.queryAll(`SELECT * FROM plans ${where} ORDER BY sort_order ASC, created_at ASC`);
    const coupon = opts?.couponCode ? this.getCouponByCode(opts.couponCode) : null;

    return planRows.map((p) => this.hydratePlan(p, coupon));
  }

  getPlanById(planId: string): SubscriptionPlan | null {
    const row = this.queryOne('SELECT * FROM plans WHERE id = ? LIMIT 1', [planId]);
    return row ? this.hydratePlan(row, null) : null;
  }

  getPlanBySlug(slug: string): SubscriptionPlan | null {
    const row = this.queryOne('SELECT * FROM plans WHERE slug = ? LIMIT 1', [slug]);
    return row ? this.hydratePlan(row, null) : null;
  }

  private hydratePlan(row: Record<string, unknown>, coupon: CouponRecord | null): SubscriptionPlan {
    const planId = String(row.id);
    const planSlug = String(row.slug);
    const featRows = this.queryAll(
      'SELECT * FROM plan_features WHERE plan_id = ? ORDER BY sort_order ASC, feature_key ASC',
      [planId]
    );
    const features: PlanFeature[] = featRows.map((f) => ({
      id: String(f.id),
      plan_id: String(f.plan_id),
      feature_key: String(f.feature_key),
      feature_label: String(f.feature_label),
      category: String(f.category || 'General'),
      value_type: String(f.value_type) as FeatureValueType,
      value_text: String(f.value_text),
      unit: String(f.unit || ''),
      sort_order: Number(f.sort_order),
    }));

    const pricingRows = this.queryAll(
      `SELECT pr.*, d.slug AS duration_slug, d.label AS duration_label, d.months, d.is_active AS duration_active
       FROM plan_duration_pricing pr
       JOIN billing_durations d ON d.id = pr.duration_id
       WHERE pr.plan_id = ?
       ORDER BY d.sort_order ASC, d.months ASC`,
      [planId]
    );

    const pricing: PlanDurationPricing[] = pricingRows.map((pr) => {
      const months = Number(pr.months ?? 1);
      const base_price_cents = Number(pr.base_price_cents || 0);
      const discount_type = (String(pr.discount_type || 'none') as DiscountType);
      const discount_value = Number(pr.discount_value || 0);
      const promo_starts_at = pr.promo_starts_at ? String(pr.promo_starts_at) : null;
      const promo_ends_at = pr.promo_ends_at ? String(pr.promo_ends_at) : null;

      return {
        id: String(pr.id),
        plan_id: planId,
        duration_id: String(pr.duration_id),
        duration_slug: String(pr.duration_slug),
        duration_label: String(pr.duration_label),
        months,
        base_price_cents,
        discount_type,
        discount_value,
        promo_label: String(pr.promo_label || ''),
        promo_starts_at,
        promo_ends_at,
        requires_coupon: Boolean(pr.requires_coupon),
        is_available: Boolean(pr.is_available) && Boolean(pr.duration_active),
        computed: calculateSubscriptionPrice(
          { base_price_cents, discount_type, discount_value, promo_starts_at, promo_ends_at },
          months,
          coupon,
          planSlug
        ),
      };
    });

    let allowedPlatforms: string[] = ['*'];
    try {
      const parsed = JSON.parse(String(row.allowed_platforms_json || '["*"]'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        allowedPlatforms = parsed.map((x) => String(x).trim().toLowerCase()).filter(Boolean);
      }
    } catch {
      allowedPlatforms = ['*'];
    }

    return {
      id: planId,
      slug: planSlug,
      name: String(row.name),
      tagline: String(row.tagline || ''),
      description: String(row.description || ''),
      badge_label: String(row.badge_label || ''),
      is_recommended_default: Boolean(row.is_recommended_default),
      is_free: Boolean(row.is_free),
      purchase_kind: String(row.purchase_kind || 'subscription') === 'one_time' ? 'one_time' : 'subscription',
      allowed_platforms: allowedPlatforms.length > 0 ? allowedPlatforms : ['*'],
      download_access_enabled: row.download_access_enabled === undefined ? true : Boolean(row.download_access_enabled),
      max_release_version: String(row.max_release_version || ''),
      sort_order: Number(row.sort_order || 0),
      is_active: Boolean(row.is_active),
      is_archived: Boolean(row.is_archived),
      features,
      pricing,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  private normalizeAllowedPlatforms(raw: unknown, fallback?: string[]): string[] {
    if (Array.isArray(raw)) {
      const cleaned = raw.map((x) => String(x).trim().toLowerCase()).filter(Boolean);
      return cleaned.length > 0 ? cleaned : ['*'];
    }
    if (typeof raw === 'string' && raw.trim()) {
      const cleaned = raw
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      return cleaned.length > 0 ? cleaned : ['*'];
    }
    return fallback && fallback.length > 0 ? fallback : ['*'];
  }

  upsertPlan(
    input: {
      id?: string;
      slug: string;
      name: string;
      tagline?: string;
      description?: string;
      badge_label?: string;
      is_recommended_default?: boolean;
      is_free?: boolean;
      purchase_kind?: 'subscription' | 'one_time';
      allowed_platforms?: string[];
      download_access_enabled?: boolean;
      max_release_version?: string;
      sort_order?: number;
      is_active?: boolean;
      is_archived?: boolean;
    },
    adminUserId?: string
  ): SubscriptionPlan {
    const cleanSlug = input.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const cleanName = input.name.trim().slice(0, 100);
    if (!cleanSlug || !cleanName) throw new Error('Package slug and name are required.');

    const now = new Date().toISOString();
    const existing = input.id ? this.queryOne('SELECT * FROM plans WHERE id = ?', [input.id]) : null;
    const slugCollision = this.queryOne('SELECT id FROM plans WHERE slug = ?', [cleanSlug]);
    if (slugCollision && (!existing || String(slugCollision.id) !== String(existing.id))) {
      throw new Error(`Package slug "${cleanSlug}" is already in use.`);
    }

    const planId = existing ? String(existing.id) : makeId('plan');
    const createdAt = existing ? String(existing.created_at) : now;

    // Safe partial update: preserve existing DB values when optional fields are omitted
    const nextTagline = input.tagline !== undefined ? String(input.tagline).trim().slice(0, 200) : String(existing?.tagline ?? '');
    const nextDesc = input.description !== undefined ? String(input.description).trim().slice(0, 1000) : String(existing?.description ?? '');
    const nextBadge = input.badge_label !== undefined ? String(input.badge_label).trim().slice(0, 60) : String(existing?.badge_label ?? '');
    const nextRec = input.is_recommended_default !== undefined ? (input.is_recommended_default ? 1 : 0) : Number(existing?.is_recommended_default ?? 0);
    const nextFree = input.is_free !== undefined ? (input.is_free ? 1 : 0) : Number(existing?.is_free ?? 0);
    const nextKind =
      input.purchase_kind !== undefined
        ? input.purchase_kind === 'one_time'
          ? 'one_time'
          : 'subscription'
        : String(existing?.purchase_kind || 'subscription');
    let existingPlatforms: string[] = ['*'];
    try {
      const parsed = JSON.parse(String(existing?.allowed_platforms_json || '["*"]'));
      if (Array.isArray(parsed) && parsed.length > 0) existingPlatforms = parsed.map(String);
    } catch {
      existingPlatforms = ['*'];
    }
    const nextPlatforms = JSON.stringify(this.normalizeAllowedPlatforms(input.allowed_platforms, existingPlatforms));
    const nextDlEnabled =
      input.download_access_enabled !== undefined
        ? input.download_access_enabled
          ? 1
          : 0
        : existing?.download_access_enabled !== undefined
          ? Number(existing.download_access_enabled)
          : 1;
    const nextMaxVer =
      input.max_release_version !== undefined
        ? String(input.max_release_version).trim().slice(0, 40)
        : String(existing?.max_release_version ?? '');
    const nextSort = input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))
      ? Number(input.sort_order)
      : Number(existing?.sort_order ?? 10);
    const nextActive = input.is_active !== undefined ? (input.is_active ? 1 : 0) : (existing ? Number(existing.is_active) : 1);
    const nextArchived = input.is_archived !== undefined ? (input.is_archived ? 1 : 0) : Number(existing?.is_archived ?? 0);

    this.execRaw('BEGIN');
    try {
      this.runStmt(
        `INSERT OR REPLACE INTO plans (
          id, slug, name, tagline, description, badge_label, is_recommended_default,
          is_free, purchase_kind, allowed_platforms_json, download_access_enabled, max_release_version,
          sort_order, is_active, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          planId,
          cleanSlug,
          cleanName,
          nextTagline,
          nextDesc,
          nextBadge,
          nextRec,
          nextFree,
          nextKind,
          nextPlatforms,
          nextDlEnabled,
          nextMaxVer,
          nextSort,
          nextActive,
          nextArchived,
          createdAt,
          now,
        ]
      );

      if (!existing) {
        const durations = this.listDurations();
        for (const d of durations) {
          this.runStmt(
            `INSERT OR IGNORE INTO plan_duration_pricing (
              id, plan_id, duration_id, base_price_cents, discount_type, discount_value, promo_label, requires_coupon, is_available
            ) VALUES (?, ?, ?, 0, 'none', 0, '', 0, 1)`,
            [makeId('prc'), planId, d.id]
          );
        }
      }

      if (adminUserId) {
        this.insertAuditStmt(adminUserId, existing ? 'update_plan' : 'create_plan', 'plan', planId, input);
      }
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.getPlanById(planId)!;
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  /**
   * Transactional Full Package Editor save: updates metadata, ALL features/quotas,
   * and duration pricing rows atomically so nothing goes out of sync.
   */
  updateFullPackage(
    planId: string,
    payload: {
      slug?: string;
      name?: string;
      tagline?: string;
      description?: string;
      badge_label?: string;
      is_recommended_default?: boolean;
      is_free?: boolean;
      purchase_kind?: 'subscription' | 'one_time';
      allowed_platforms?: string[];
      download_access_enabled?: boolean;
      max_release_version?: string;
      sort_order?: number;
      is_active?: boolean;
      is_archived?: boolean;
      features?: {
        feature_key: string;
        feature_label: string;
        category?: string;
        value_type: FeatureValueType;
        value_text: string;
        unit?: string;
        sort_order?: number;
      }[];
      pricing?: {
        duration_id: string;
        base_price_cents: number;
        discount_type: DiscountType;
        discount_value: number;
        promo_label?: string;
        is_available?: boolean;
      }[];
      sync_existing_subscribers?: boolean;
    },
    adminUserId: string
  ): SubscriptionPlan {
    const existing = this.getPlanById(planId);
    if (!existing) throw new Error('Package not found.');

    const now = new Date().toISOString();
    this.execRaw('BEGIN');
    try {
      const cleanSlug = (payload.slug ?? existing.slug).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
      const cleanName = (payload.name ?? existing.name).trim().slice(0, 100);
      if (!cleanSlug || !cleanName) throw new Error('Package slug and name are required.');
      const collision = this.queryOne('SELECT id FROM plans WHERE slug = ? AND id != ?', [cleanSlug, planId]);
      if (collision) throw new Error(`Package slug "${cleanSlug}" is already in use.`);

      const nextKind =
        payload.purchase_kind !== undefined
          ? payload.purchase_kind === 'one_time'
            ? 'one_time'
            : 'subscription'
          : existing.purchase_kind;
      const nextPlatforms = JSON.stringify(this.normalizeAllowedPlatforms(payload.allowed_platforms, existing.allowed_platforms));
      const nextDlEnabled = (payload.download_access_enabled ?? existing.download_access_enabled) ? 1 : 0;
      const nextMaxVer = String(payload.max_release_version ?? existing.max_release_version).trim().slice(0, 40);

      this.runStmt(
        `UPDATE plans SET
          slug = ?, name = ?, tagline = ?, description = ?, badge_label = ?,
          is_recommended_default = ?, is_free = ?, purchase_kind = ?, allowed_platforms_json = ?,
          download_access_enabled = ?, max_release_version = ?, sort_order = ?, is_active = ?, is_archived = ?, updated_at = ?
         WHERE id = ?`,
        [
          cleanSlug,
          cleanName,
          String(payload.tagline ?? existing.tagline).trim().slice(0, 200),
          String(payload.description ?? existing.description).trim().slice(0, 1000),
          String(payload.badge_label ?? existing.badge_label).trim().slice(0, 60),
          (payload.is_recommended_default ?? existing.is_recommended_default) ? 1 : 0,
          (payload.is_free ?? existing.is_free) ? 1 : 0,
          nextKind,
          nextPlatforms,
          nextDlEnabled,
          nextMaxVer,
          Number.isFinite(Number(payload.sort_order ?? existing.sort_order)) ? Number(payload.sort_order ?? existing.sort_order) : existing.sort_order,
          (payload.is_active ?? existing.is_active) ? 1 : 0,
          (payload.is_archived ?? existing.is_archived) ? 1 : 0,
          now,
          planId,
        ]
      );

      const FEATURE_KEY_ALIASES: Record<string, string> = {
        max_zip_mb: 'max_zip_size_mb',
        max_file_kb: 'max_file_size_kb',
        website_scans_daily_limit: 'website_scans_daily',
        website_deep_scan_allowed: 'website_deep_scan',
        exports_allowed: 'exports_enabled',
      };

      if (Array.isArray(payload.features)) {
        for (const f of payload.features) {
          const rawKey = f.feature_key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
          if (!rawKey) continue;
          const cleanKey = FEATURE_KEY_ALIASES[rawKey] || rawKey;
          // Remove any shadow legacy alias keys so stale values can never override canonical keys
          for (const [aliasKey, targetKey] of Object.entries(FEATURE_KEY_ALIASES)) {
            if (targetKey === cleanKey && aliasKey !== cleanKey) {
              this.runStmt('DELETE FROM plan_features WHERE plan_id = ? AND feature_key = ?', [planId, aliasKey]);
            }
          }
          const featRow = this.queryOne('SELECT id FROM plan_features WHERE plan_id = ? AND feature_key = ?', [planId, cleanKey]);
          const fid = featRow ? String(featRow.id) : makeId('feat');
          this.runStmt(
            `INSERT OR REPLACE INTO plan_features (id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              fid,
              planId,
              cleanKey,
              (f.feature_label || cleanKey).trim().slice(0, 120),
              (f.category || 'Quotas').trim().slice(0, 60),
              f.value_type,
              String(f.value_text).trim().slice(0, 200),
              (f.unit || '').trim().slice(0, 40),
              Number.isFinite(Number(f.sort_order)) ? Number(f.sort_order) : 10,
            ]
          );
        }
      }

      if (Array.isArray(payload.pricing)) {
        for (const pr of payload.pricing) {
          const err = validatePricingRuleInput({
            base_price_cents: Math.round(Number(pr.base_price_cents)),
            discount_type: pr.discount_type,
            discount_value: Number(pr.discount_value),
          });
          if (err) throw new Error(err);
          const prRow = this.queryOne('SELECT id FROM plan_duration_pricing WHERE plan_id = ? AND duration_id = ?', [planId, pr.duration_id]);
          const pid = prRow ? String(prRow.id) : makeId('prc');
          this.runStmt(
            `INSERT OR REPLACE INTO plan_duration_pricing (
              id, plan_id, duration_id, base_price_cents, discount_type, discount_value,
              promo_label, promo_starts_at, promo_ends_at, requires_coupon, is_available
            ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, ?)`,
            [
              pid,
              planId,
              pr.duration_id,
              Math.round(Number(pr.base_price_cents)),
              pr.discount_type,
              Number(pr.discount_value),
              String(pr.promo_label || '').trim().slice(0, 60),
              pr.is_available === false ? 0 : 1,
            ]
          );
        }
      }

      // Sync snapshots on existing active subscriptions when admin checks the toggle OR policy is 'all_active'
      const policy = this.getAllSettings().package_change_policy;
      if (payload.sync_existing_subscribers || policy === 'all_active') {
        const updatedPlan = this.getPlanById(planId)!;
        const snapshotJson = JSON.stringify(this.buildPlanEntitlementSnapshot(updatedPlan));
        this.runStmt(
          "UPDATE subscriptions SET entitlements_snapshot_json = ?, updated_at = ? WHERE plan_id = ? AND status IN ('active', 'trial')",
          [snapshotJson, now, planId]
        );
      }

      this.insertAuditStmt(adminUserId, 'update_full_package', 'plan', planId, {
        name: cleanName,
        features_count: payload.features?.length ?? 0,
        pricing_count: payload.pricing?.length ?? 0,
        sync_existing_subscribers: Boolean(payload.sync_existing_subscribers),
      });
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.getPlanById(planId)!;
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  private buildPlanEntitlementSnapshot(plan: SubscriptionPlan): Record<string, string> {
    const snap: Record<string, string> = {};
    for (const f of plan.features) {
      snap[f.feature_key] = f.value_type === 'unlimited' ? 'unlimited' : f.value_text;
    }
    return snap;
  }

  duplicatePlan(planId: string, adminUserId?: string): SubscriptionPlan {
    const src = this.getPlanById(planId);
    if (!src) throw new Error('Source package not found.');
    const suffix = generateToken(2);
    const created = this.upsertPlan(
      {
        slug: `${src.slug}-copy-${suffix}`,
        name: `${src.name} (Copy)`,
        tagline: src.tagline,
        description: src.description,
        badge_label: src.badge_label,
        is_recommended_default: false,
        is_free: src.is_free,
        purchase_kind: src.purchase_kind,
        allowed_platforms: src.allowed_platforms,
        download_access_enabled: src.download_access_enabled,
        max_release_version: src.max_release_version,
        sort_order: src.sort_order + 1,
        is_active: false,
        is_archived: false,
      },
      adminUserId
    );

    for (const f of src.features) {
      this.upsertPlanFeature(created.id, f);
    }
    for (const pr of src.pricing) {
      this.upsertPlanDurationPricing(created.id, {
        duration_id: pr.duration_id,
        base_price_cents: pr.base_price_cents,
        discount_type: pr.discount_type,
        discount_value: pr.discount_value,
        promo_label: pr.promo_label,
        promo_starts_at: pr.promo_starts_at,
        promo_ends_at: pr.promo_ends_at,
        requires_coupon: pr.requires_coupon,
        is_available: pr.is_available,
      });
    }
    return this.getPlanById(created.id)!;
  }

  setPlanLifecycle(
    planId: string,
    action: 'activate' | 'deactivate' | 'archive' | 'unarchive' | 'delete',
    adminUserId?: string
  ): { deleted: boolean; plan?: SubscriptionPlan } {
    const plan = this.getPlanById(planId);
    if (!plan) throw new Error('Package not found.');
    const hasSubs = Boolean(this.queryOne('SELECT id FROM subscriptions WHERE plan_id = ? LIMIT 1', [planId]));

    if (action === 'delete') {
      if (hasSubs) {
        // Safely preserve historical subscriptions by archiving instead of destructive delete
        this.runStmt('UPDATE plans SET is_active = 0, is_archived = 1, updated_at = ? WHERE id = ?', [
          new Date().toISOString(),
          planId,
        ]);
        if (adminUserId) {
          this.insertAuditStmt(adminUserId, 'archive_plan_with_subscribers', 'plan', planId, {});
        }
        this.persistSqlJs();
        return { deleted: false, plan: this.getPlanById(planId)! };
      }
      this.runStmt('DELETE FROM plans WHERE id = ?', [planId]);
      if (adminUserId) this.insertAuditStmt(adminUserId, 'delete_plan', 'plan', planId, {});
      this.persistSqlJs();
      return { deleted: true };
    }

    const now = new Date().toISOString();
    if (action === 'activate') {
      this.runStmt('UPDATE plans SET is_active = 1, is_archived = 0, updated_at = ? WHERE id = ?', [now, planId]);
    } else if (action === 'deactivate') {
      this.runStmt('UPDATE plans SET is_active = 0, updated_at = ? WHERE id = ?', [now, planId]);
    } else if (action === 'archive') {
      this.runStmt('UPDATE plans SET is_active = 0, is_archived = 1, updated_at = ? WHERE id = ?', [now, planId]);
    } else if (action === 'unarchive') {
      this.runStmt('UPDATE plans SET is_archived = 0, updated_at = ? WHERE id = ?', [now, planId]);
    }
    if (adminUserId) this.insertAuditStmt(adminUserId, `plan_${action}`, 'plan', planId, {});
    this.persistSqlJs();
    return { deleted: false, plan: this.getPlanById(planId)! };
  }

  upsertPlanFeature(
    planId: string,
    input: {
      id?: string;
      feature_key: string;
      feature_label: string;
      category?: string;
      value_type: FeatureValueType;
      value_text: string;
      unit?: string;
      sort_order?: number;
    },
    adminUserId?: string
  ): PlanFeature {
    const FEATURE_KEY_ALIASES: Record<string, string> = {
      max_zip_mb: 'max_zip_size_mb',
      max_file_kb: 'max_file_size_kb',
      website_scans_daily_limit: 'website_scans_daily',
      website_deep_scan_allowed: 'website_deep_scan',
      exports_allowed: 'exports_enabled',
    };
    const rawKey = input.feature_key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const cleanKey = FEATURE_KEY_ALIASES[rawKey] || rawKey;
    if (!cleanKey || !input.feature_label.trim()) {
      throw new Error('Feature key and label are required.');
    }
    // Remove legacy shadow alias rows so stale limits cannot override canonical keys
    for (const [aliasKey, targetKey] of Object.entries(FEATURE_KEY_ALIASES)) {
      if (targetKey === cleanKey && aliasKey !== cleanKey) {
        this.runStmt('DELETE FROM plan_features WHERE plan_id = ? AND feature_key = ?', [planId, aliasKey]);
      }
    }
    const existing = this.queryOne('SELECT id FROM plan_features WHERE plan_id = ? AND feature_key = ?', [planId, cleanKey]);
    const id = existing ? String(existing.id) : input.id?.trim() || makeId('feat');
    const now = new Date().toISOString();

    this.runStmt(
      `INSERT OR REPLACE INTO plan_features (
        id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        planId,
        cleanKey,
        input.feature_label.trim().slice(0, 120),
        (input.category || 'General').trim().slice(0, 60),
        input.value_type,
        String(input.value_text).trim().slice(0, 200),
        (input.unit || '').trim().slice(0, 40),
        Number.isFinite(Number(input.sort_order)) ? Number(input.sort_order) : 10,
      ]
    );
    this.runStmt('UPDATE plans SET updated_at = ? WHERE id = ?', [now, planId]);
    if (this.getAllSettings().package_change_policy === 'all_active') {
      const updatedPlan = this.getPlanById(planId);
      if (updatedPlan) {
        const snapshotJson = JSON.stringify(this.buildPlanEntitlementSnapshot(updatedPlan));
        this.runStmt(
          "UPDATE subscriptions SET entitlements_snapshot_json = ?, updated_at = ? WHERE plan_id = ? AND status IN ('active', 'trial')",
          [snapshotJson, now, planId]
        );
      }
    }
    if (adminUserId) this.insertAuditStmt(adminUserId, 'upsert_plan_feature', 'plan', planId, { ...input, feature_key: cleanKey });
    this.persistSqlJs();
    return this.getPlanById(planId)!.features.find((f) => f.id === id)!;
  }

  deletePlanFeature(planId: string, featureKey: string, adminUserId?: string): void {
    this.runStmt('DELETE FROM plan_features WHERE plan_id = ? AND feature_key = ?', [planId, featureKey]);
    this.runStmt('UPDATE plans SET updated_at = ? WHERE id = ?', [new Date().toISOString(), planId]);
    if (adminUserId) this.insertAuditStmt(adminUserId, 'delete_plan_feature', 'plan', planId, { featureKey });
    this.persistSqlJs();
  }

  upsertPlanDurationPricing(
    planId: string,
    input: {
      duration_id: string;
      base_price_cents: number;
      discount_type: DiscountType;
      discount_value: number;
      promo_label?: string;
      promo_starts_at?: string | null;
      promo_ends_at?: string | null;
      requires_coupon?: boolean;
      is_available?: boolean;
    },
    adminUserId?: string
  ): PlanDurationPricing {
    const err = validatePricingRuleInput({
      base_price_cents: Math.round(Number(input.base_price_cents)),
      discount_type: input.discount_type,
      discount_value: Number(input.discount_value),
    });
    if (err) throw new Error(err);

    const existing = this.queryOne(
      'SELECT id FROM plan_duration_pricing WHERE plan_id = ? AND duration_id = ?',
      [planId, input.duration_id]
    );
    const id = existing ? String(existing.id) : makeId('prc');

    this.runStmt(
      `INSERT OR REPLACE INTO plan_duration_pricing (
        id, plan_id, duration_id, base_price_cents, discount_type, discount_value,
        promo_label, promo_starts_at, promo_ends_at, requires_coupon, is_available
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        planId,
        input.duration_id,
        Math.round(Number(input.base_price_cents)),
        input.discount_type,
        Number(input.discount_value),
        String(input.promo_label || '').trim().slice(0, 60),
        input.promo_starts_at || null,
        input.promo_ends_at || null,
        input.requires_coupon ? 1 : 0,
        input.is_available === false ? 0 : 1,
      ]
    );
    this.runStmt('UPDATE plans SET updated_at = ? WHERE id = ?', [new Date().toISOString(), planId]);
    if (adminUserId) this.insertAuditStmt(adminUserId, 'update_plan_pricing', 'plan', planId, input);
    this.persistSqlJs();
    return this.getPlanById(planId)!.pricing.find((p) => p.duration_id === input.duration_id)!;
  }

  // --- Coupons (Extended Rules + Redemptions) ---

  private mapCouponRow(r: Record<string, unknown>): CouponRecord {
    const parseArr = (v: unknown): string[] => {
      try {
        const p = JSON.parse(String(v || '[]'));
        return Array.isArray(p) ? p.map(String) : [];
      } catch {
        return [];
      }
    };
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name || ''),
      description: String(r.description || ''),
      discount_type: String(r.discount_type) === 'fixed' ? 'fixed' : 'percent',
      discount_value: Number(r.discount_value),
      currency: String(r.currency || 'USD'),
      max_redemptions: r.max_redemptions === null ? null : Number(r.max_redemptions),
      redemptions_count: Number(r.redemptions_count || 0),
      per_user_limit: r.per_user_limit === null || r.per_user_limit === undefined ? null : Number(r.per_user_limit),
      first_purchase_only: Boolean(r.first_purchase_only),
      min_plan_slug: r.min_plan_slug ? String(r.min_plan_slug) : null,
      applicable_plan_ids: parseArr(r.applicable_plan_ids_json),
      applicable_duration_ids: parseArr(r.applicable_duration_ids_json),
      min_purchase_cents: Number(r.min_purchase_cents || 0),
      max_discount_cents: r.max_discount_cents === null || r.max_discount_cents === undefined ? null : Number(r.max_discount_cents),
      starts_at: r.starts_at ? String(r.starts_at) : null,
      expires_at: r.expires_at ? String(r.expires_at) : null,
      is_active: Boolean(r.is_active),
      created_at: String(r.created_at),
    };
  }

  listCoupons(): CouponRecord[] {
    return this.queryAll('SELECT * FROM coupons ORDER BY created_at DESC').map((r) => this.mapCouponRow(r));
  }

  getCouponByCode(codeRaw: string): CouponRecord | null {
    const clean = codeRaw.trim().toUpperCase();
    if (!clean) return null;
    const r = this.queryOne('SELECT * FROM coupons WHERE UPPER(code) = ? LIMIT 1', [clean]);
    return r ? this.mapCouponRow(r) : null;
  }

  upsertCoupon(
    input: {
      id?: string;
      code: string;
      name?: string;
      description?: string;
      discount_type: 'percent' | 'fixed';
      discount_value: number;
      currency?: string;
      max_redemptions?: number | null;
      per_user_limit?: number | null;
      first_purchase_only?: boolean;
      min_plan_slug?: string | null;
      applicable_plan_ids?: string[];
      applicable_duration_ids?: string[];
      min_purchase_cents?: number;
      max_discount_cents?: number | null;
      starts_at?: string | null;
      expires_at?: string | null;
      is_active?: boolean;
    },
    adminUserId?: string
  ): CouponRecord {
    const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) throw new Error('Coupon code is required.');
    if (input.discount_value < 0) throw new Error('Coupon discount cannot be negative.');
    if (input.discount_type === 'percent' && input.discount_value > 100) {
      throw new Error('Coupon percentage cannot exceed 100%.');
    }

    const existing = this.queryOne('SELECT * FROM coupons WHERE UPPER(code) = ?', [code]);
    const id = existing ? String(existing.id) : input.id || makeId('cpn');
    const createdAt = existing ? String(existing.created_at) : new Date().toISOString();
    const used = existing ? Number(existing.redemptions_count || 0) : 0;

    this.runStmt(
      `INSERT OR REPLACE INTO coupons (
        id, code, name, description, discount_type, discount_value, currency, max_redemptions, redemptions_count,
        per_user_limit, first_purchase_only, min_plan_slug, applicable_plan_ids_json, applicable_duration_ids_json,
        min_purchase_cents, max_discount_cents, starts_at, expires_at, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        code,
        String(input.name ?? existing?.name ?? '').trim().slice(0, 120),
        String(input.description ?? existing?.description ?? '').trim().slice(0, 300),
        input.discount_type === 'fixed' ? 'fixed' : 'percent',
        Number(input.discount_value),
        String(input.currency ?? existing?.currency ?? 'USD').trim().toUpperCase().slice(0, 10),
        input.max_redemptions ?? null,
        used,
        input.per_user_limit ?? null,
        input.first_purchase_only ? 1 : 0,
        input.min_plan_slug || null,
        JSON.stringify(input.applicable_plan_ids ?? []),
        JSON.stringify(input.applicable_duration_ids ?? []),
        Math.max(0, Math.round(Number(input.min_purchase_cents ?? 0))),
        input.max_discount_cents ?? null,
        input.starts_at || null,
        input.expires_at || null,
        input.is_active === false ? 0 : 1,
        createdAt,
      ]
    );
    if (adminUserId) this.insertAuditStmt(adminUserId, 'upsert_coupon', 'coupon', id, input);
    this.persistSqlJs();
    return this.getCouponByCode(code)!;
  }

  deleteCoupon(couponId: string, adminUserId: string): boolean {
    const used = this.queryOne('SELECT id FROM coupon_redemptions WHERE coupon_id = ? LIMIT 1', [couponId]);
    if (used) {
      this.runStmt('UPDATE coupons SET is_active = 0 WHERE id = ?', [couponId]);
      this.insertAuditStmt(adminUserId, 'deactivate_coupon', 'coupon', couponId, {});
      this.persistSqlJs();
      return true;
    }
    const changes = this.runStmt('DELETE FROM coupons WHERE id = ?', [couponId]);
    if (changes > 0) {
      this.insertAuditStmt(adminUserId, 'delete_coupon', 'coupon', couponId, {});
      this.persistSqlJs();
    }
    return changes > 0;
  }

  // --- Subscriptions & Authoritative Entitlements ---

  private assignDefaultFreeSubscriptionInternal(userId: string, note: string): void {
    const freePlan = this.queryOne('SELECT id FROM plans WHERE is_free = 1 AND is_archived = 0 ORDER BY sort_order ASC LIMIT 1')
      ?? this.queryOne('SELECT id FROM plans ORDER BY sort_order ASC LIMIT 1');
    const dur = this.queryOne('SELECT id FROM billing_durations ORDER BY sort_order ASC, months ASC LIMIT 1');
    if (!freePlan || !dur) return;
    const now = new Date().toISOString();
    const subId = makeId('sub');
    this.runStmt(
      `INSERT INTO subscriptions (
        id, user_id, plan_id, duration_id, status, started_at, expires_at, auto_renew,
        cancel_at_period_end, price_paid_cents, currency, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'active', ?, NULL, 0, 0, 0, 'USD', ?, ?, ?)`,
      [subId, userId, String(freePlan.id), String(dur.id), now, note, now, now]
    );
    this.runStmt(
      `INSERT INTO subscription_history (id, subscription_id, user_id, action, previous_status, new_status, details_json, created_at)
       VALUES (?, ?, ?, 'assigned_default', NULL, 'active', ?, ?)`,
      [makeId('shist'), subId, userId, JSON.stringify({ note }), now]
    );
  }

  getUserActiveSubscription(userId: string): UserSubscriptionRecord | null {
    const rows = this.queryAll(
      `SELECT s.*, p.slug AS plan_slug, p.name AS plan_name, d.label AS duration_label, d.months
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       JOIN billing_durations d ON d.id = s.duration_id
       WHERE s.user_id = ?
       ORDER BY
         CASE s.status WHEN 'active' THEN 1 WHEN 'trial' THEN 2 WHEN 'past_due' THEN 3 WHEN 'pending' THEN 4 ELSE 5 END ASC,
         s.created_at DESC
       LIMIT 1`,
      [userId]
    );
    const r = rows[0];
    if (!r) return null;

    let status = String(r.status) as SubscriptionStatus;
    const expiresAt = r.expires_at ? String(r.expires_at) : null;
    if ((status === 'active' || status === 'trial') && expiresAt && Date.now() > Date.parse(expiresAt)) {
      status = 'expired';
      this.runStmt("UPDATE subscriptions SET status = 'expired', updated_at = ? WHERE id = ?", [
        new Date().toISOString(),
        String(r.id),
      ]);
      this.persistSqlJs();
    }

    return {
      id: String(r.id),
      user_id: String(r.user_id),
      plan_id: String(r.plan_id),
      plan_slug: String(r.plan_slug),
      plan_name: String(r.plan_name),
      duration_id: String(r.duration_id),
      duration_label: String(r.duration_label),
      months: Number(r.months ?? 1),
      status,
      started_at: String(r.started_at),
      expires_at: expiresAt,
      auto_renew: Boolean(r.auto_renew),
      cancel_at_period_end: Boolean(r.cancel_at_period_end),
      cancelled_at: r.cancelled_at ? String(r.cancelled_at) : null,
      price_paid_cents: Number(r.price_paid_cents || 0),
      currency: String(r.currency || 'USD'),
      notes: String(r.notes || ''),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }

  getUserEffectiveEntitlements(userId: string): EffectiveEntitlements {
    const user = this.getUserById(userId);
    if (!user) throw new Error('User not found.');
    const settings = this.getAllSettings();
    const sub = this.getUserActiveSubscription(userId);

    const isEntitledToSubPlan = Boolean(sub && (sub.status === 'active' || sub.status === 'trial'));
    let plan: SubscriptionPlan | null = isEntitledToSubPlan && sub ? this.getPlanById(sub.plan_id) : null;
    if (!plan) {
      plan =
        this.listPlans({ includeInactive: true, includeArchived: false }).find((p) => p.is_free) ??
        this.listPlans({ includeInactive: true, includeArchived: true })[0];
    }
    if (!plan) {
      throw new Error('No subscription plans exist in platform configuration.');
    }

    // Honor subscription entitlement snapshot when package_change_policy !== 'all_active'
    const policy = settings.package_change_policy || 'new_only';
    let snapshotMap: Record<string, string> = {};
    if (isEntitledToSubPlan && sub && policy !== 'all_active') {
      const snapRow = this.queryOne('SELECT entitlements_snapshot_json FROM subscriptions WHERE id = ? LIMIT 1', [sub.id]);
      try {
        const parsed = JSON.parse(String(snapRow?.entitlements_snapshot_json || '{}'));
        if (parsed && typeof parsed === 'object') snapshotMap = parsed as Record<string, string>;
      } catch {
        snapshotMap = {};
      }
    }

    const featMap = new Map<string, PlanFeature>(plan.features.map((f) => [f.feature_key, f]));
    const overrides = user.quota_overrides || {};

    const readNumOrUnlimited = (keys: string | string[], fallback: number, multiplier = 1): number => {
      const keyList = Array.isArray(keys) ? keys : [keys];
      for (const key of keyList) {
        if (overrides[key] !== undefined && overrides[key] !== null && overrides[key] !== '') {
          if (String(overrides[key]).toLowerCase() === 'unlimited' || Number(overrides[key]) === -1) return -1;
          const ov = Number(overrides[key]);
          if (Number.isFinite(ov) && ov >= 0) return Math.floor(ov * multiplier);
        }
      }
      if (policy !== 'all_active') {
        for (const key of keyList) {
          if (snapshotMap[key] !== undefined && snapshotMap[key] !== '') {
            const sv = String(snapshotMap[key]);
            if (sv.toLowerCase() === 'unlimited' || Number(sv) === -1) return -1;
            const sn = Number(sv);
            if (Number.isFinite(sn) && sn >= 0) return Math.floor(sn * multiplier);
          }
        }
      }
      for (const key of keyList) {
        const f = featMap.get(key);
        if (!f) continue;
        if (f.value_type === 'unlimited' || f.value_text.toLowerCase() === 'unlimited') return -1;
        const n = Number(f.value_text);
        return Number.isFinite(n) && n >= 0 ? Math.floor(n * multiplier) : fallback;
      }
      return fallback;
    };

    const readBool = (keys: string | string[], fallback: boolean): boolean => {
      const keyList = Array.isArray(keys) ? keys : [keys];
      for (const key of keyList) {
        if (typeof overrides[key] === 'boolean') return Boolean(overrides[key]);
      }
      if (policy !== 'all_active') {
        for (const key of keyList) {
          if (snapshotMap[key] !== undefined) {
            const sv = String(snapshotMap[key]).toLowerCase();
            return sv === 'true' || sv === '1' || sv === 'yes';
          }
        }
      }
      for (const key of keyList) {
        const f = featMap.get(key);
        if (!f) continue;
        return f.value_text.toLowerCase() === 'true' || f.value_text === '1' || f.value_text.toLowerCase() === 'yes';
      }
      return fallback;
    };

    const tierBucket = resolveTierBucket(plan);
    const registryNum = (key: string, multiplier = 1): number => {
      const def = ENTITLEMENT_DEFINITION_MAP.get(key);
      const raw = getDefaultEntitlementValue(key, tierBucket);
      const baseFallback = raw.toLowerCase() === 'unlimited' || raw === '-1' ? -1 : Math.floor((Number(raw) || 0) * multiplier);
      const keys = def?.aliases ? [key, ...def.aliases] : [key];
      return readNumOrUnlimited(keys, baseFallback, multiplier);
    };
    const registryBool = (key: string): boolean => {
      const def = ENTITLEMENT_DEFINITION_MAP.get(key);
      const raw = getDefaultEntitlementValue(key, tierBucket).toLowerCase();
      const baseFallback = raw === 'true' || raw === '1' || raw === 'yes';
      const keys = def?.aliases ? [key, ...def.aliases] : [key];
      return readBool(keys, baseFallback);
    };
    const registryText = (key: string): string => {
      const def = ENTITLEMENT_DEFINITION_MAP.get(key);
      const rawFallback = getDefaultEntitlementValue(key, tierBucket);
      const keys = def?.aliases ? [key, ...def.aliases] : [key];
      for (const k of keys) {
        if (typeof overrides[k] === 'string' && overrides[k] !== '') return String(overrides[k]);
      }
      if (policy !== 'all_active') {
        for (const k of keys) {
          if (snapshotMap[k] !== undefined && snapshotMap[k] !== '') return String(snapshotMap[k]);
        }
      }
      for (const k of keys) {
        const f = featMap.get(k);
        if (f && f.value_text !== undefined) return f.value_text;
      }
      return rawFallback;
    };

    const accountActive = user.status === 'active' && !user.deleted_at;
    const aiAllowedByPlan = accountActive && settings.ai_system_enabled && registryBool('ai_enabled');
    const aiMonthlyLimit = aiAllowedByPlan ? registryNum('ai_monthly_requests') : 0;

    const usage = this.getUserUsageMetrics(userId);
    const maxStorageBytes = registryNum('max_storage_mb', 1024 * 1024);
    const remainingStorageBytes = maxStorageBytes === -1 ? -1 : Math.max(0, maxStorageBytes - usage.storage_bytes_used);

    const allowedRaw = String(overrides.allowed_extensions ?? settings.default_allowed_extensions);
    const blockedRaw = String(overrides.blocked_extensions ?? settings.default_blocked_extensions);

    const websiteScansDailyLimit = registryNum('website_scans_daily');
    const websiteDeepScanAllowed = registryBool('website_deep_scan');
    const verifiedDomainsLimit = registryNum('verified_domains_limit');
    const parseList = (raw: string): string[] =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    const safeCount = (fn: () => number): number => {
      try { return fn(); } catch { return 0; }
    };

    return {
      user,
      plan,
      subscription: sub,
      account_active: accountActive,
      ai_allowed: aiAllowedByPlan && aiMonthlyLimit !== 0,
      ai_monthly_limit: aiMonthlyLimit,
      ai_used_month: usage.ai_requests_month,
      desktop_sync_allowed: accountActive && settings.desktop_auth_enabled && registryBool('desktop_sync'),
      exports_allowed: accountActive && registryBool('exports_enabled'),
      max_projects: registryNum('max_projects'),
      max_storage_bytes: maxStorageBytes,
      remaining_storage_bytes: remainingStorageBytes,
      storage_display_label: formatStorageBytes(maxStorageBytes),
      max_file_bytes: registryNum('max_file_size_kb', 1024),
      max_zip_bytes: registryNum('max_zip_size_mb', 1024 * 1024),
      max_files_per_project: registryNum('max_files_per_project'),
      daily_scans_limit: registryNum('daily_scans_limit'),
      monthly_scans_limit: registryNum('monthly_scans_limit'),
      daily_uploads_limit: registryNum('daily_uploads_limit'),
      website_scans_daily_limit: websiteScansDailyLimit,
      website_deep_scan_allowed: websiteDeepScanAllowed,
      verified_domains_limit: verifiedDomainsLimit,
      ai_monthly_tokens: registryNum('ai_monthly_tokens'),
      history_retention_days: registryNum('history_retention_days'),
      package_change_policy: policy,
      max_registered_websites: registryNum('max_registered_websites'),
      max_websites_scanned_daily: registryNum('max_url_analyses_daily'),
      max_websites_scanned_monthly: registryNum('max_url_analyses_monthly'),
      max_pages_per_audit: registryNum('max_pages_per_audit'),
      max_pages_per_month: registryNum('max_pages_per_month'),
      max_concurrent_crawl_jobs: registryNum('max_concurrent_crawl_jobs'),
      max_seo_audits_monthly: registryNum('max_seo_audits_monthly'),
      max_security_scans_monthly: registryNum('max_security_scans_monthly'),
      max_deep_audits_monthly: registryNum('max_deep_audits_monthly'),
      max_ai_visibility_tests_monthly: registryNum('max_ai_visibility_tests_monthly'),
      max_ai_visibility_queries_monthly: registryNum('max_ai_visibility_queries_monthly'),
      max_competitor_analyses_monthly: registryNum('max_competitor_analyses_monthly'),
      max_backlink_checks_monthly: registryNum('max_backlink_checks_monthly'),
      seo_enabled: registryBool('seo_enabled'),
      aeo_enabled: registryBool('aeo_enabled'),
      geo_enabled: registryBool('geo_enabled'),
      ai_visibility_enabled: registryBool('ai_visibility_enabled'),
      keyword_research_enabled: registryBool('keyword_research_enabled'),
      competitor_analysis_enabled: registryBool('competitor_analysis_enabled'),
      backlink_analysis_enabled: registryBool('backlink_analysis_enabled'),
      local_seo_enabled: registryBool('local_seo_enabled'),
      international_seo_enabled: registryBool('international_seo_enabled'),
      scheduled_monitoring_enabled: registryBool('scheduled_monitoring_enabled'),
      max_monitor_schedules: registryNum('max_monitor_schedules'),
      js_rendering_enabled: registryBool('js_rendering_enabled'),
      max_research_api_calls_monthly: registryNum('max_research_api_calls_monthly'),
      pdf_reports_enabled: registryBool('pdf_reports_enabled'),
      html_reports_enabled: registryBool('html_reports_enabled'),
      json_exports_enabled: registryBool('json_exports_enabled'),
      csv_exports_enabled: registryBool('csv_exports_enabled'),
      report_retention_days: registryNum('report_retention_days'),
      // New authoritative entitlements (zero silent tier overrides)
      max_active_website_projects: registryNum('max_active_website_projects'),
      max_unique_urls: registryNum('max_unique_urls'),
      max_url_analyses_daily: registryNum('max_url_analyses_daily'),
      max_url_analyses_monthly: registryNum('max_url_analyses_monthly'),
      max_pages_per_website: registryNum('max_pages_per_website'),
      max_website_monitoring_projects: registryNum('max_website_monitoring_projects'),
      max_php_projects: registryNum('max_php_projects'),
      max_source_code_projects: registryNum('max_source_code_projects'),
      max_projects_created_monthly: registryNum('max_projects_created_monthly'),
      max_files_per_scan: registryNum('max_files_per_scan'),
      max_extracted_zip_bytes: registryNum('max_extracted_zip_mb', 1024 * 1024),
      max_total_source_bytes: registryNum('max_total_source_mb', 1024 * 1024),
      max_directory_depth: registryNum('max_directory_depth'),
      max_archive_nesting_depth: registryNum('max_archive_nesting_depth'),
      max_compression_ratio: registryNum('max_compression_ratio'),
      max_concurrent_code_scans: registryNum('max_concurrent_code_scans'),
      max_scan_history_records: registryNum('max_scan_history_records'),
      max_seo_projects: registryNum('max_seo_projects'),
      max_seo_domains: registryNum('max_seo_domains'),
      max_active_seo_websites: registryNum('max_active_seo_websites'),
      max_seo_domains_analyzed_monthly: registryNum('max_seo_domains_analyzed_monthly'),
      max_seo_audits_daily: registryNum('max_seo_audits_daily'),
      max_crawl_depth: registryNum('max_crawl_depth'),
      max_tracked_keywords: registryNum('max_tracked_keywords'),
      max_keyword_research_requests_monthly: registryNum('max_keyword_research_requests_monthly'),
      max_competitor_websites: registryNum('max_competitor_websites'),
      max_monitor_frequency_min_minutes: Math.max(15, registryNum('max_monitor_frequency_min_minutes')),
      ai_daily_requests: registryNum('ai_daily_requests'),
      ai_code_analysis_requests: registryNum('ai_code_analysis_requests'),
      ai_code_explanation_requests: registryNum('ai_code_explanation_requests'),
      ai_debugging_requests: registryNum('ai_debugging_requests'),
      ai_optimization_requests: registryNum('ai_optimization_requests'),
      ai_security_analysis_requests: registryNum('ai_security_analysis_requests'),
      ai_seo_analysis_requests: registryNum('ai_seo_analysis_requests'),
      ai_allowed_providers: parseList(registryText('ai_allowed_providers')),
      ai_allowed_models: parseList(registryText('ai_allowed_models')),
      max_report_history: registryNum('max_report_history'),
      max_report_storage_bytes: registryNum('max_report_storage_mb', 1024 * 1024),
      max_report_generation_requests_monthly: registryNum('max_report_generation_requests_monthly'),
      code_analysis_enabled: registryBool('code_analysis_enabled'),
      php_analysis_enabled: registryBool('php_analysis_enabled'),
      supported_languages: registryText('supported_languages'),
      zip_scanning_enabled: registryBool('zip_scanning_enabled'),
      git_scanning_enabled: registryBool('git_scanning_enabled'),
      technical_seo_enabled: registryBool('technical_seo_enabled'),
      onpage_seo_enabled: registryBool('onpage_seo_enabled'),
      content_seo_enabled: registryBool('content_seo_enabled'),
      deep_scans_enabled: registryBool('deep_scans_enabled'),
      priority_processing_enabled: registryBool('priority_processing_enabled'),
      ads_enabled: !registryBool('hide_ads') && registryBool('ads_enabled'),
      download_access_allowed:
        accountActive &&
        settings.downloads_enabled &&
        user.download_access_override !== 'revoked' &&
        (user.download_access_override === 'granted' || plan.download_access_enabled !== false),
      download_access_override: user.download_access_override ?? 'default',
      allowed_platforms: plan.allowed_platforms,
      max_release_version: plan.max_release_version,
      server_max_upload_bytes: (() => {
        const rawMb = Number(process.env.AJK_SERVER_MAX_UPLOAD_MB || '');
        const mb = Number.isFinite(rawMb) && rawMb >= 10 && rawMb <= 4096 ? Math.floor(rawMb) : 512;
        return mb * 1024 * 1024;
      })(),
      allowed_extensions: allowedRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
      blocked_extensions: blockedRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
      usage: {
        ...usage,
        registered_websites_count: safeCount(() => this.seoIntel.countRegisteredWebsites(userId)),
        websites_scanned_today: safeCount(() => this.seoIntel.countDistinctScannedWebsites(userId, 'daily')),
        websites_scanned_month: safeCount(() => this.seoIntel.countDistinctScannedWebsites(userId, 'monthly')),
        pages_crawled_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'pages_crawled', 'monthly')),
        seo_audits_today: safeCount(() => this.seoIntel.getUsageCounter(userId, 'seo_audits', 'daily')),
        seo_audits_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'seo_audits', 'monthly')),
        security_scans_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'security_scans', 'monthly')),
        deep_audits_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'deep_audits', 'monthly')),
        ai_visibility_tests_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'ai_visibility_tests', 'monthly')),
        ai_visibility_queries_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'ai_visibility_queries', 'monthly')),
        competitor_analyses_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'competitor_analyses', 'monthly')),
        backlink_checks_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'backlink_checks', 'monthly')),
        active_monitor_schedules_count: safeCount(() => this.seoIntel.countActiveMonitorSchedules(userId)),
        research_api_calls_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'research_api_calls', 'monthly')),
      },
    };
  }

  adminAssignSubscription(
    input: {
      user_id: string;
      plan_id: string;
      duration_id: string;
      status: SubscriptionStatus;
      expires_at?: string | null;
      notes?: string;
    },
    adminUserId: string
  ): UserSubscriptionRecord {
    const plan = this.getPlanById(input.plan_id);
    const dur = this.listDurations().find((d) => d.id === input.duration_id);
    if (!plan || !dur) throw new Error('Invalid plan or billing duration.');
    const nowDate = new Date();
    const now = nowDate.toISOString();
    const computedExp =
      input.expires_at !== undefined
        ? input.expires_at
        : plan.is_free || plan.purchase_kind === 'one_time' || dur.months <= 0
          ? null
          : addDurationMonths(nowDate, dur.months).toISOString();

    this.execRaw('BEGIN');
    try {
      this.runStmt(
        "UPDATE subscriptions SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE user_id = ? AND status IN ('active', 'trial', 'past_due')",
        [now, now, input.user_id]
      );
      const subId = makeId('sub');
      const snapshotJson = JSON.stringify(this.buildPlanEntitlementSnapshot(plan));
      this.runStmt(
        `INSERT INTO subscriptions (
          id, user_id, plan_id, duration_id, status, started_at, expires_at,
          auto_renew, cancel_at_period_end, price_paid_cents, currency, notes, entitlements_snapshot_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'USD', ?, ?, ?, ?)`,
        [subId, input.user_id, plan.id, dur.id, input.status, now, computedExp, input.notes || 'Assigned by administrator', snapshotJson, now, now]
      );
      this.cms.notifyAdmins({
        category: 'subscription',
        severity: 'info',
        title: 'Subscription Assigned by Admin',
        message: `Assigned ${plan.name} (${dur.label}) to user ${input.user_id} (${input.status}).`,
        metadata: { user_id: input.user_id, plan_id: plan.id, status: input.status },
      });
      this.runStmt(
        `INSERT INTO subscription_history (id, subscription_id, user_id, action, previous_status, new_status, actor_user_id, details_json, created_at)
         VALUES (?, ?, ?, 'admin_assign', NULL, ?, ?, ?, ?)`,
        [makeId('shist'), subId, input.user_id, input.status, adminUserId, JSON.stringify({ plan: plan.slug, duration: dur.slug }), now]
      );
      this.createNotificationInternal(
        input.user_id,
        'Subscription Updated',
        `An administrator updated your plan to ${plan.name} (${dur.label}) — Status: ${input.status}.`,
        'billing'
      );
      this.insertAuditStmt(adminUserId, 'assign_subscription', 'user', input.user_id, input);
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.getUserActiveSubscription(input.user_id)!;
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  cancelUserSubscription(userId: string): UserSubscriptionRecord | null {
    const sub = this.getUserActiveSubscription(userId);
    if (!sub || sub.status !== 'active') throw new Error('No active paid subscription found to cancel.');
    const now = new Date().toISOString();
    this.runStmt(
      'UPDATE subscriptions SET cancel_at_period_end = 1, auto_renew = 0, cancelled_at = ?, updated_at = ? WHERE id = ?',
      [now, now, sub.id]
    );
    this.runStmt(
      `INSERT INTO subscription_history (id, subscription_id, user_id, action, previous_status, new_status, details_json, created_at)
       VALUES (?, ?, ?, 'cancel_at_period_end', ?, ?, '{}', ?)`,
      [makeId('shist'), sub.id, userId, sub.status, sub.status, now]
    );
    this.createNotificationInternal(
      userId,
      'Cancellation Scheduled',
      `Your ${sub.plan_name} subscription will remain active until period end (${sub.expires_at ? sub.expires_at.slice(0, 10) : 'current term'}) and will not auto-renew.`,
      'billing'
    );
    this.persistSqlJs();
    return this.getUserActiveSubscription(userId);
  }

  // --- Usage, Projects & Quota Tracking ---

  getUserStorageBytes(userId: string): number {
    const row = this.queryOne('SELECT COALESCE(SUM(total_bytes), 0) AS bytes FROM projects WHERE user_id = ?', [userId]);
    return Number(row?.bytes ?? 0);
  }

  getUserUsageMetrics(userId: string): EffectiveEntitlements['usage'] {
    const dayPrefix = new Date().toISOString().slice(0, 10);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const projectsCount = Number(this.queryOne('SELECT COUNT(*) AS c FROM projects WHERE user_id = ?', [userId])?.c ?? 0);
    const phpProjectsCount = Number(
      this.queryOne("SELECT COUNT(*) AS c FROM projects WHERE user_id = ? AND COALESCE(project_kind, 'php') = 'php'", [userId])?.c ?? 0
    );
    const sourceProjectsCount = Number(
      this.queryOne("SELECT COUNT(*) AS c FROM projects WHERE user_id = ? AND COALESCE(project_kind, 'php') != 'php'", [userId])?.c ?? 0
    );
    const projectsCreatedMonth = Number(
      this.queryOne('SELECT COUNT(*) AS c FROM projects WHERE user_id = ? AND created_at LIKE ?', [userId, `${monthPrefix}%`])?.c ?? 0
    );
    const storageBytes = this.getUserStorageBytes(userId);
    const scansToday = Number(
      this.queryOne(
        "SELECT COALESCE(SUM(quantity), 0) AS c FROM usage_events WHERE user_id = ? AND event_type = 'scan' AND created_at LIKE ?",
        [userId, `${dayPrefix}%`]
      )?.c ?? 0
    );
    const uploadsToday = Number(
      this.queryOne(
        "SELECT COALESCE(SUM(quantity), 0) AS c FROM usage_events WHERE user_id = ? AND event_type = 'upload' AND created_at LIKE ?",
        [userId, `${dayPrefix}%`]
      )?.c ?? 0
    );
    const scansMonth = Number(
      this.queryOne(
        "SELECT COALESCE(SUM(quantity), 0) AS c FROM usage_events WHERE user_id = ? AND event_type = 'scan' AND created_at LIKE ?",
        [userId, `${monthPrefix}%`]
      )?.c ?? 0
    );
    const aiRequestsToday = Number(
      this.queryOne(
        "SELECT COUNT(*) AS c FROM ai_usage_logs WHERE user_id = ? AND status = 'success' AND created_at LIKE ?",
        [userId, `${dayPrefix}%`]
      )?.c ?? 0
    );
    const aiRequestsMonth = Number(
      this.queryOne(
        "SELECT COUNT(*) AS c FROM ai_usage_logs WHERE user_id = ? AND status = 'success' AND created_at LIKE ?",
        [userId, `${monthPrefix}%`]
      )?.c ?? 0
    );
    const aiTokensMonth = Number(
      this.queryOne(
        "SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS t FROM ai_usage_logs WHERE user_id = ? AND status = 'success' AND created_at LIKE ?",
        [userId, `${monthPrefix}%`]
      )?.t ?? 0
    );
    const websiteScansToday = this.ext.countWebsiteScansToday(userId);
    const safeCount = (fn: () => number): number => {
      try { return fn(); } catch { return 0; }
    };
    return {
      projects_count: projectsCount,
      php_projects_count: phpProjectsCount,
      source_code_projects_count: sourceProjectsCount,
      projects_created_month: projectsCreatedMonth,
      storage_bytes_used: storageBytes,
      scans_today: scansToday,
      uploads_today: uploadsToday,
      scans_month: scansMonth,
      website_scans_today: websiteScansToday,
      ai_requests_today: aiRequestsToday,
      ai_requests_month: aiRequestsMonth,
      ai_tokens_month: aiTokensMonth,
      registered_websites_count: safeCount(() => this.seoIntel.countRegisteredWebsites(userId)),
      distinct_seo_domains_count: safeCount(() => Number(this.queryOne("SELECT COUNT(DISTINCT domain) AS c FROM managed_websites WHERE user_id = ? AND status = 'active'", [userId])?.c ?? 0)),
      websites_scanned_today: safeCount(() => this.seoIntel.countDistinctScannedWebsites(userId, 'daily')),
      websites_scanned_month: safeCount(() => this.seoIntel.countDistinctScannedWebsites(userId, 'monthly')),
      url_analyses_today: safeCount(() => this.seoIntel.getUsageCounter(userId, 'url_analyses', 'daily')),
      url_analyses_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'url_analyses', 'monthly')),
      unique_urls_submitted: safeCount(() => Number(this.queryOne('SELECT COUNT(DISTINCT target_url) AS c FROM website_crawl_jobs WHERE user_id = ?', [userId])?.c ?? 0)),
      pages_crawled_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'pages_crawled', 'monthly')),
      seo_audits_today: safeCount(() => this.seoIntel.getUsageCounter(userId, 'seo_audits', 'daily')),
      seo_audits_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'seo_audits', 'monthly')),
      security_scans_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'security_scans', 'monthly')),
      deep_audits_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'deep_audits', 'monthly')),
      ai_visibility_tests_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'ai_visibility_tests', 'monthly')),
      ai_visibility_queries_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'ai_visibility_queries', 'monthly')),
      tracked_keywords_count: safeCount(() => Number(this.queryOne('SELECT COUNT(*) AS c FROM website_keywords WHERE user_id = ?', [userId])?.c ?? 0)),
      keyword_research_requests_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'keyword_research', 'monthly')),
      competitor_analyses_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'competitor_analyses', 'monthly')),
      backlink_checks_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'backlink_checks', 'monthly')),
      active_monitor_schedules_count: safeCount(() => this.seoIntel.countActiveMonitorSchedules(userId)),
      monitored_websites_count: safeCount(() => Number(this.queryOne('SELECT COUNT(DISTINCT website_id) AS c FROM website_monitor_schedules WHERE user_id = ? AND enabled = 1', [userId])?.c ?? 0)),
      research_api_calls_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'research_api_calls', 'monthly')),
      stored_reports_count: safeCount(() => Number(this.queryOne('SELECT COUNT(*) AS c FROM website_reports WHERE user_id = ?', [userId])?.c ?? 0)),
      stored_reports_bytes: safeCount(() => Number(this.queryOne('SELECT COALESCE(SUM(LENGTH(content_text)), 0) AS b FROM website_reports WHERE user_id = ?', [userId])?.b ?? 0)),
      report_generations_month: safeCount(() => this.seoIntel.getUsageCounter(userId, 'report_generations', 'monthly')),
    };
  }

  getAiUsageCountByAction(userId: string, actionType: string, periodType: 'daily' | 'monthly' = 'monthly'): number {
    const prefix = periodType === 'daily' ? new Date().toISOString().slice(0, 10) : new Date().toISOString().slice(0, 7);
    const row = this.queryOne(
      "SELECT COUNT(*) AS c FROM ai_usage_logs WHERE user_id = ? AND action_type = ? AND status = 'success' AND created_at LIKE ?",
      [userId, actionType, `${prefix}%`]
    );
    return Number(row?.c ?? 0);
  }

  listEntitlementDefinitions(): Record<string, unknown>[] {
    return this.queryAll('SELECT * FROM entitlement_definitions ORDER BY sort_order ASC');
  }

  getCompetitorCountForWebsite(websiteId: string, userId: string): number {
    const row = this.queryOne(
      'SELECT COUNT(*) AS c FROM website_competitors WHERE website_id = ? AND user_id = ?',
      [websiteId, userId]
    );
    return Number(row?.c ?? 0);
  }

  getDistinctPagesAnalyzedForWebsite(websiteId: string, userId: string): number {
    const row = this.queryOne(
      `SELECT COUNT(DISTINCT p.url) AS c
       FROM website_crawl_pages p
       INNER JOIN website_crawl_jobs j ON j.id = p.job_id
       WHERE j.website_id = ? AND j.user_id = ?`,
      [websiteId, userId]
    );
    return Number(row?.c ?? 0);
  }

  getEntitlementRegistrySummary(): typeof ENTITLEMENT_DEFINITIONS {
    return ENTITLEMENT_DEFINITIONS;
  }

  recordProjectAndUsage(input: {
    user_id: string;
    project_name: string;
    source_type: 'folder' | 'zip' | 'files' | 'fixture' | 'git';
    project_kind?: 'php' | 'source';
    files: { relative_path: string; size: number; sha256: string }[];
    last_scan_id: string;
  }): { project_id: string } {
    const now = new Date().toISOString();
    const totalBytes = input.files.reduce((acc, f) => acc + f.size, 0);
    const projectId = makeId('prj');
    const inferredKind: 'php' | 'source' =
      input.project_kind ||
      (input.files.some((f) => /\.(php[0-9]?|phtml)$/i.test(f.relative_path)) ? 'php' : 'source');

    this.execRaw('BEGIN');
    try {
      this.runStmt(
        `INSERT INTO projects (id, user_id, name, source_type, project_kind, total_files, total_bytes, last_scan_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [projectId, input.user_id, input.project_name.slice(0, 120), input.source_type, inferredKind, input.files.length, totalBytes, input.last_scan_id, now, now]
      );
      for (const f of input.files.slice(0, 500)) {
        this.runStmt(
          `INSERT INTO uploaded_files (id, project_id, user_id, relative_path, size_bytes, sha256, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [makeId('fil'), projectId, input.user_id, f.relative_path.slice(0, 260), f.size, f.sha256, now]
        );
      }
      this.runStmt(
        `INSERT INTO usage_events (id, user_id, event_type, quantity, bytes_delta, metadata_json, created_at)
         VALUES (?, ?, 'upload', 1, ?, ?, ?)`,
        [makeId('use'), input.user_id, totalBytes, JSON.stringify({ project_id: projectId }), now]
      );
      this.runStmt(
        `INSERT INTO usage_events (id, user_id, event_type, quantity, bytes_delta, metadata_json, created_at)
         VALUES (?, ?, 'scan', 1, 0, ?, ?)`,
        [makeId('use'), input.user_id, JSON.stringify({ scan_id: input.last_scan_id }), now]
      );
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return { project_id: projectId };
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  listUserProjects(userId: string): Record<string, unknown>[] {
    return this.queryAll('SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [userId]);
  }

  deleteUserProject(userId: string, projectId: string): boolean {
    const changes = this.runStmt('DELETE FROM projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (changes > 0) this.persistSqlJs();
    return changes > 0;
  }

  createManualProject(
    userId: string,
    input: { name: string; source_type?: string; description?: string; website_url?: string }
  ): Record<string, unknown> {
    const name = String(input.name || '').trim().slice(0, 120);
    if (name.length < 2) {
      throw new Error('Project name must be at least 2 characters.');
    }
    const ent = this.getUserEffectiveEntitlements(userId);
    if (ent.max_projects !== -1 && ent.usage.projects_count >= ent.max_projects) {
      throw new Error(
        `Project limit reached (${ent.usage.projects_count}/${ent.max_projects}) on your ${ent.plan.name} plan. Archive/delete an old project or upgrade.`
      );
    }
    const rawUrl = String(input.website_url || '').trim();
    if (rawUrl && !/^https?:\/\/.+/i.test(rawUrl)) {
      throw new Error('Website URL must start with http:// or https://.');
    }
    const allowedTypes = new Set(['website', 'code', 'zip', 'files', 'git', 'mixed']);
    const sourceType = allowedTypes.has(String(input.source_type || '').toLowerCase())
      ? String(input.source_type).toLowerCase()
      : rawUrl
        ? 'website'
        : 'code';
    const description = String(input.description || '').trim().slice(0, 600);
    const id = makeId('prj');
    const now = new Date().toISOString();
    this.runStmt(
      `INSERT INTO projects (id, user_id, name, source_type, description, website_url, status, total_files, total_bytes, last_scan_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', 0, 0, NULL, ?, ?)`,
      [id, userId, name, sourceType, description, rawUrl.slice(0, 500), now, now]
    );
    this.persistSqlJs();
    const row = this.queryOne('SELECT * FROM projects WHERE id = ? AND user_id = ?', [id, userId]);
    if (!row) throw new Error('Failed to create project.');
    return row;
  }

  updateUserProject(
    userId: string,
    projectId: string,
    patch: { name?: string; source_type?: string; description?: string; website_url?: string; status?: 'active' | 'archived' }
  ): Record<string, unknown> | null {
    const existing = this.queryOne('SELECT * FROM projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!existing) return null;
    const name = patch.name !== undefined ? String(patch.name).trim().slice(0, 120) : String(existing.name || '');
    if (name.length < 2) {
      throw new Error('Project name must be at least 2 characters.');
    }
    const rawUrl =
      patch.website_url !== undefined ? String(patch.website_url).trim().slice(0, 500) : String(existing.website_url || '');
    if (rawUrl && !/^https?:\/\/.+/i.test(rawUrl)) {
      throw new Error('Website URL must start with http:// or https://.');
    }
    const allowedTypes = new Set(['website', 'code', 'zip', 'files', 'git', 'mixed']);
    const sourceType =
      patch.source_type !== undefined && allowedTypes.has(String(patch.source_type).toLowerCase())
        ? String(patch.source_type).toLowerCase()
        : String(existing.source_type || 'code');
    const description =
      patch.description !== undefined ? String(patch.description).trim().slice(0, 600) : String(existing.description || '');
    const status =
      patch.status === 'archived' || patch.status === 'active'
        ? patch.status
        : String(existing.status || 'active');
    const now = new Date().toISOString();
    this.runStmt(
      `UPDATE projects SET name = ?, source_type = ?, description = ?, website_url = ?, status = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [name, sourceType, description, rawUrl, status, now, projectId, userId]
    );
    this.persistSqlJs();
    return this.queryOne('SELECT * FROM projects WHERE id = ? AND user_id = ?', [projectId, userId]);
  }

  getUserUnifiedSummary(userId: string): {
    total_projects: number;
    registered_websites: number;
    websites_scanned: number;
    seo_audits_count: number;
    website_security_scans_count: number;
    ai_analysis_ops_count: number;
    seo_audits: Record<string, unknown>[];
    seo_reports: Record<string, unknown>[];
    crawl_jobs: Record<string, unknown>[];
    ai_visibility_tests: Record<string, unknown>[];
  } {
    const safeCount = (sql: string, params: unknown[]): number => {
      try {
        return Number(this.queryOne(sql, params)?.c ?? 0);
      } catch {
        return 0;
      }
    };
    const safeAll = (sql: string, params: unknown[]): Record<string, unknown>[] => {
      try {
        return this.queryAll(sql, params);
      } catch {
        return [];
      }
    };

    const totalProjects = safeCount('SELECT COUNT(*) AS c FROM projects WHERE user_id = ?', [userId]);
    const registeredWebsites = safeCount('SELECT COUNT(*) AS c FROM managed_websites WHERE user_id = ?', [userId]);
    const crawledSites = safeCount(
      "SELECT COUNT(DISTINCT website_id) AS c FROM website_crawl_jobs WHERE user_id = ? AND status IN ('completed', 'completed_with_warnings')",
      [userId]
    );
    const secSites = safeCount(
      "SELECT COUNT(DISTINCT hostname) AS c FROM website_scan_jobs WHERE user_id = ? AND status IN ('completed', 'completed_with_warnings')",
      [userId]
    );
    const websitesScanned = Math.max(crawledSites, secSites);
    const seoAuditsCount = safeCount('SELECT COUNT(*) AS c FROM website_audit_runs WHERE user_id = ?', [userId]);
    const websiteSecurityScansCount = safeCount(
      "SELECT COUNT(*) AS c FROM website_scan_jobs WHERE user_id = ? AND status IN ('completed', 'completed_with_warnings')",
      [userId]
    );
    const aiVisCount = safeCount('SELECT COUNT(*) AS c FROM website_ai_visibility_tests WHERE user_id = ?', [userId]);
    const aiUsageCount = safeCount('SELECT COUNT(*) AS c FROM ai_usage_logs WHERE user_id = ?', [userId]);

    const seoAudits = safeAll(
      `SELECT r.id, r.website_id, w.name AS website_name, w.domain, r.scan_mode, r.scores_json, r.summary_json, r.created_at
       FROM website_audit_runs r
       LEFT JOIN managed_websites w ON w.id = r.website_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC LIMIT 30`,
      [userId]
    );
    const seoReports = safeAll(
      `SELECT rep.id, rep.website_id, w.name AS website_name, w.domain, rep.run_id, rep.format, rep.title, rep.extension, rep.created_at
       FROM website_audit_reports rep
       LEFT JOIN managed_websites w ON w.id = rep.website_id
       WHERE rep.user_id = ?
       ORDER BY rep.created_at DESC LIMIT 50`,
      [userId]
    );
    const crawlJobs = safeAll(
      `SELECT j.id, j.website_id, w.name AS website_name, w.domain, j.scan_mode, j.target_url, j.status,
              j.pages_inspected, j.pages_blocked, j.pages_discovered, j.started_at, j.completed_at, j.created_at
       FROM website_crawl_jobs j
       LEFT JOIN managed_websites w ON w.id = j.website_id
       WHERE j.user_id = ?
       ORDER BY j.created_at DESC LIMIT 40`,
      [userId]
    );
    const aiVisibilityTests = safeAll(
      `SELECT t.id, t.website_id, w.name AS website_name, w.domain, t.queries_count, t.metrics_json, t.providers_used_json, t.created_at
       FROM website_ai_visibility_tests t
       LEFT JOIN managed_websites w ON w.id = t.website_id
       WHERE t.user_id = ?
       ORDER BY t.created_at DESC LIMIT 30`,
      [userId]
    );

    return {
      total_projects: totalProjects,
      registered_websites: registeredWebsites,
      websites_scanned: websitesScanned,
      seo_audits_count: seoAuditsCount,
      website_security_scans_count: websiteSecurityScansCount,
      ai_analysis_ops_count: aiVisCount + aiUsageCount,
      seo_audits: seoAudits,
      seo_reports: seoReports,
      crawl_jobs: crawlJobs,
      ai_visibility_tests: aiVisibilityTests,
    };
  }

  // --- Payments, Payment Method Builder, Invoices, Bank Transfers, Refunds ---

  private mapPaymentProviderRow(r: Record<string, unknown>): PaymentProviderRecord {
    const parseArr = (v: unknown, fallback: string[] = []): string[] => {
      try {
        const p = JSON.parse(String(v || '[]'));
        return Array.isArray(p) ? p.map(String) : fallback;
      } catch {
        return fallback;
      }
    };
    let reqFields: { key: string; label: string; required?: boolean; placeholder?: string }[] = [];
    try {
      const p = JSON.parse(String(r.required_fields_json || '[]'));
      if (Array.isArray(p)) reqFields = p;
    } catch {
      reqFields = [];
    }
    const pType = String(r.provider_type || 'manual_bank');
    const normalizedType =
      pType === 'webhook' || pType === 'binance_pay' || pType === 'custom_manual' || pType === 'gateway'
        ? pType
        : 'manual_bank';
    return {
      id: String(r.id),
      provider_key: String(r.provider_key),
      display_name: String(r.display_name),
      provider_type: normalizedType,
      is_enabled: Boolean(r.is_enabled),
      instructions_text: String(r.instructions_text || ''),
      config_json: String(r.config_json || '{}'),
      countries: parseArr(r.countries_json, []),
      currencies: parseArr(r.currencies_json, ['USD']),
      min_amount_cents: Number(r.min_amount_cents || 0),
      max_amount_cents: Number(r.max_amount_cents || 0),
      fee_type: String(r.fee_type) === 'percent' ? 'percent' : String(r.fee_type) === 'fixed' ? 'fixed' : 'none',
      fee_value: Number(r.fee_value || 0),
      logo_data_url: String(r.logo_data_url || ''),
      icon_data_url: String(r.icon_data_url || ''),
      checkout_description: String(r.checkout_description || ''),
      required_fields: reqFields,
      display_order: Number(r.display_order ?? 10),
      updated_at: String(r.updated_at),
    };
  }

  listPaymentProviders(): PaymentProviderRecord[] {
    return this.queryAll('SELECT * FROM payment_providers ORDER BY display_order ASC, id ASC').map((r) =>
      this.mapPaymentProviderRow(r)
    );
  }

  upsertPaymentProvider(
    input: {
      id?: string;
      provider_key: string;
      display_name: string;
      provider_type: 'webhook' | 'manual_bank' | 'binance_pay' | 'custom_manual' | 'gateway';
      is_enabled: boolean;
      instructions_text: string;
      config_json?: string;
      countries?: string[];
      currencies?: string[];
      min_amount_cents?: number;
      max_amount_cents?: number;
      fee_type?: 'none' | 'percent' | 'fixed';
      fee_value?: number;
      logo_data_url?: string;
      icon_data_url?: string;
      checkout_description?: string;
      required_fields?: { key: string; label: string; required?: boolean; placeholder?: string }[];
      display_order?: number;
    },
    adminUserId: string
  ): PaymentProviderRecord {
    const key = input.provider_key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    if (!key || !input.display_name.trim()) throw new Error('Payment method ID and display name are required.');
    const existing = this.queryOne('SELECT * FROM payment_providers WHERE provider_key = ? OR id = ? LIMIT 1', [
      key,
      input.id || '',
    ]);
    const id = existing ? String(existing.id) : makeId('prov');
    const now = new Date().toISOString();

    this.runStmt(
      `INSERT OR REPLACE INTO payment_providers (
        id, provider_key, display_name, provider_type, is_enabled, instructions_text, config_json,
        countries_json, currencies_json, min_amount_cents, max_amount_cents, fee_type, fee_value,
        logo_data_url, icon_data_url, checkout_description, required_fields_json, display_order,
        encrypted_secrets_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        key,
        input.display_name.trim().slice(0, 120),
        input.provider_type,
        input.is_enabled ? 1 : 0,
        input.instructions_text.trim().slice(0, 2000),
        input.config_json ?? (existing ? String(existing.config_json || '{}') : '{}'),
        JSON.stringify(input.countries ?? (existing ? JSON.parse(String(existing.countries_json || '[]')) : [])),
        JSON.stringify(input.currencies ?? (existing ? JSON.parse(String(existing.currencies_json || '["USD"]')) : ['USD'])),
        Math.max(0, Math.round(Number(input.min_amount_cents ?? existing?.min_amount_cents ?? 0))),
        Math.max(0, Math.round(Number(input.max_amount_cents ?? existing?.max_amount_cents ?? 0))),
        input.fee_type ?? (existing ? String(existing.fee_type || 'none') : 'none'),
        Number(input.fee_value ?? existing?.fee_value ?? 0),
        input.logo_data_url !== undefined ? input.logo_data_url : String(existing?.logo_data_url || ''),
        input.icon_data_url !== undefined ? input.icon_data_url : String(existing?.icon_data_url || ''),
        input.checkout_description !== undefined
          ? String(input.checkout_description).slice(0, 300)
          : String(existing?.checkout_description || ''),
        JSON.stringify(input.required_fields ?? (existing ? JSON.parse(String(existing.required_fields_json || '[]')) : [])),
        Number(input.display_order ?? existing?.display_order ?? 10),
        existing ? String(existing.encrypted_secrets_json || '') : '',
        now,
      ]
    );
    this.insertAuditStmt(adminUserId, 'upsert_payment_provider', 'payment_provider', key, {
      display_name: input.display_name,
      provider_type: input.provider_type,
      is_enabled: input.is_enabled,
    });
    this.persistSqlJs();
    return this.listPaymentProviders().find((p) => p.provider_key === key)!;
  }

  deletePaymentProvider(providerIdOrKey: string, adminUserId: string): boolean {
    if (['manual_bank', 'binance_pay'].includes(providerIdOrKey)) {
      this.runStmt('UPDATE payment_providers SET is_enabled = 0, updated_at = ? WHERE provider_key = ?', [
        new Date().toISOString(),
        providerIdOrKey,
      ]);
      this.insertAuditStmt(adminUserId, 'disable_payment_provider', 'payment_provider', providerIdOrKey, {});
      this.persistSqlJs();
      return true;
    }
    const changes = this.runStmt('DELETE FROM payment_providers WHERE id = ? OR provider_key = ?', [
      providerIdOrKey,
      providerIdOrKey,
    ]);
    if (changes > 0) {
      this.insertAuditStmt(adminUserId, 'delete_payment_provider', 'payment_provider', providerIdOrKey, {});
      this.persistSqlJs();
    }
    return changes > 0;
  }

  createCheckoutOrder(input: {
    user_id: string;
    plan_id: string;
    duration_id: string;
    provider_key: string;
    coupon_code?: string;
    bank_reference?: string;
    payer_note?: string;
    custom_fields?: Record<string, string>;
  }): {
    payment: Record<string, unknown>;
    invoice: Record<string, unknown>;
    activated_immediately: boolean;
    pricing: ReturnType<typeof calculateSubscriptionPrice>;
  } {
    const settings = this.getAllSettings();
    if (!settings.subscriptions_enabled) {
      throw new Error('Subscriptions are currently disabled by the administrator.');
    }
    const plan = this.getPlanById(input.plan_id);
    if (!plan || !plan.is_active || plan.is_archived) {
      throw new Error('Selected package is unavailable.');
    }
    const priceRow = plan.pricing.find((p) => p.duration_id === input.duration_id);
    if (!priceRow || !priceRow.is_available) {
      throw new Error('Selected billing duration is not available for this package.');
    }

    const coupon = input.coupon_code ? this.getCouponByCode(input.coupon_code) : null;
    if (input.coupon_code && !coupon) {
      throw new Error('Coupon code not found.');
    }
    if (priceRow.requires_coupon && !coupon) {
      throw new Error('A valid promo coupon is required for this pricing tier.');
    }

    let couponRule: CouponRuleInput | null = null;
    if (coupon) {
      const userRedemptions = this.ext.getUserCouponRedemptionCount(coupon.id, input.user_id);
      const hasPriorPurchase = this.ext.hasUserPriorPaidPurchase(input.user_id);
      couponRule = {
        ...coupon,
        user_redemptions_count: userRedemptions,
        user_has_prior_purchase: hasPriorPurchase,
      };
      const preCheckBase = Math.max(0, priceRow.base_price_cents);
      const elig = validateCouponEligibility(couponRule, {
        subtotalCents: preCheckBase,
        planId: plan.id,
        planSlug: plan.slug,
        durationId: priceRow.duration_id,
      });
      if (!elig.eligible) {
        throw new Error(elig.reason || 'Coupon is not eligible for this order.');
      }
    }

    const selectedMonths = priceRow.months ?? 1;
    const isLifetimeOrOneTime = plan.is_free || plan.purchase_kind === 'one_time' || selectedMonths <= 0;

    const breakdown = calculateSubscriptionPrice(
      {
        base_price_cents: priceRow.base_price_cents,
        discount_type: priceRow.discount_type,
        discount_value: priceRow.discount_value,
        promo_starts_at: priceRow.promo_starts_at,
        promo_ends_at: priceRow.promo_ends_at,
      },
      selectedMonths,
      couponRule,
      plan.slug,
      Date.now(),
      { planId: plan.id, durationId: priceRow.duration_id }
    );

    const provider = this.listPaymentProviders().find((p) => p.provider_key === input.provider_key);
    const isZeroCost = breakdown.final_price_cents === 0;
    let feeCents = 0;

    if (!isZeroCost) {
      if (!settings.payments_enabled) {
        throw new Error('Paid checkout is currently disabled by the administrator.');
      }
      if (!provider || !provider.is_enabled) {
        throw new Error('Selected payment provider is disabled or unavailable.');
      }
      if (provider.min_amount_cents > 0 && breakdown.final_price_cents < provider.min_amount_cents) {
        throw new Error(
          `Minimum order amount for ${provider.display_name} is $${(provider.min_amount_cents / 100).toFixed(2)}.`
        );
      }
      if (provider.max_amount_cents > 0 && breakdown.final_price_cents > provider.max_amount_cents) {
        throw new Error(
          `Maximum order amount for ${provider.display_name} is $${(provider.max_amount_cents / 100).toFixed(2)}.`
        );
      }
      if (provider.provider_type === 'manual_bank' && !input.bank_reference?.trim()) {
        throw new Error('Bank transfer reference number is required for manual bank payment.');
      }
      for (const f of provider.required_fields || []) {
        if (f.required && !String(input.custom_fields?.[f.key] || input.bank_reference || '').trim()) {
          throw new Error(`${f.label} is required for ${provider.display_name}.`);
        }
      }
      feeCents = computeTransactionFeeCents(breakdown.final_price_cents, provider.fee_type, provider.fee_value);
    }

    const netCents = Math.max(0, breakdown.final_price_cents - feeCents);
    const nowDate = new Date();
    const now = nowDate.toISOString();
    const paymentId = makeId('pay');
    const invoiceId = makeId('inv');
    const invoiceNum = `INV-${now.slice(0, 10).replace(/-/g, '')}-${paymentId.slice(-5).toUpperCase()}`;

    this.execRaw('BEGIN');
    try {
      let subId: string | null = null;
      if (isZeroCost) {
        subId = makeId('sub');
        this.runStmt(
          "UPDATE subscriptions SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE user_id = ? AND status IN ('active', 'trial')",
          [now, now, input.user_id]
        );
        const exp = isLifetimeOrOneTime ? null : addDurationMonths(nowDate, selectedMonths).toISOString();
        const snapshotJson = JSON.stringify(this.buildPlanEntitlementSnapshot(plan));
        this.runStmt(
          `INSERT INTO subscriptions (
            id, user_id, plan_id, duration_id, status, started_at, expires_at,
            auto_renew, cancel_at_period_end, price_paid_cents, currency, notes, entitlements_snapshot_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'active', ?, ?, 0, 0, 0, ?, 'Zero-cost checkout', ?, ?, ?)`,
          [subId, input.user_id, plan.id, priceRow.duration_id, now, exp, settings.billing_currency, snapshotJson, now, now]
        );
      } else {
        subId = makeId('sub');
        this.runStmt(
          `INSERT INTO subscriptions (
            id, user_id, plan_id, duration_id, status, started_at, expires_at,
            auto_renew, cancel_at_period_end, price_paid_cents, currency, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'pending', ?, NULL, ?, 0, ?, ?, 'Awaiting server-verified payment confirmation', ?, ?)`,
          [
            subId,
            input.user_id,
            plan.id,
            priceRow.duration_id,
            now,
            isLifetimeOrOneTime ? 0 : 1,
            breakdown.final_price_cents,
            settings.billing_currency,
            now,
            now,
          ]
        );
      }

      this.runStmt(
        `INSERT INTO payments (
          id, user_id, subscription_id, plan_id, duration_id, provider_key, coupon_code,
          base_amount_cents, discount_amount_cents, final_amount_cents, fee_cents, net_amount_cents,
          currency, status, bank_reference, payer_note, custom_fields_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          paymentId,
          input.user_id,
          subId,
          plan.id,
          priceRow.duration_id,
          isZeroCost ? 'free_or_coupon' : input.provider_key,
          coupon ? coupon.code : null,
          breakdown.base_price_cents,
          breakdown.total_discount_cents,
          breakdown.final_price_cents,
          feeCents,
          netCents,
          settings.billing_currency,
          isZeroCost ? 'succeeded' : 'pending',
          (input.bank_reference || '').trim().slice(0, 120),
          (input.payer_note || '').trim().slice(0, 300),
          JSON.stringify(input.custom_fields ?? {}),
          now,
        ]
      );

      this.runStmt(
        `INSERT INTO invoices (
          id, invoice_number, user_id, payment_id, subscription_id, plan_name, duration_label,
          subtotal_cents, discount_cents, total_cents, currency, status, issued_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          invoiceNum,
          input.user_id,
          paymentId,
          subId,
          plan.name,
          priceRow.duration_label || 'Term',
          breakdown.base_price_cents,
          breakdown.total_discount_cents,
          breakdown.final_price_cents,
          settings.billing_currency,
          isZeroCost ? 'paid' : 'issued',
          now,
        ]
      );

      if (coupon && isZeroCost) {
        this.runStmt('UPDATE coupons SET redemptions_count = redemptions_count + 1 WHERE id = ?', [coupon.id]);
        this.ext.recordCouponRedemption({
          coupon_id: coupon.id,
          coupon_code: coupon.code,
          user_id: input.user_id,
          payment_id: paymentId,
          plan_id: plan.id,
          duration_id: priceRow.duration_id,
          discount_cents: breakdown.coupon_discount_cents,
          order_total_cents: breakdown.final_price_cents,
        });
      }

      this.createNotificationInternal(
        input.user_id,
        isZeroCost ? 'Plan Activated' : 'Order Pending Verification',
        isZeroCost
          ? `${plan.name} (${priceRow.duration_label}) is now active.`
          : `Order ${invoiceNum} submitted for ${plan.name}. It will activate once payment is verified by the server/administrator.`,
        'billing'
      );

      this.execRaw('COMMIT');
      this.persistSqlJs();
      return {
        payment: this.queryOne('SELECT * FROM payments WHERE id = ?', [paymentId])!,
        invoice: this.queryOne('SELECT * FROM invoices WHERE id = ?', [invoiceId])!,
        activated_immediately: isZeroCost,
        pricing: breakdown,
      };
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  attachBinanceOrderMeta(
    paymentId: string,
    meta: { merchant_trade_no: string; prepay_id: string; checkout_url: string; qr_content: string }
  ): void {
    this.runStmt(
      'UPDATE payments SET merchant_trade_no = ?, binance_prepay_id = ?, checkout_url = ?, qr_content = ?, external_ref = ? WHERE id = ?',
      [meta.merchant_trade_no, meta.prepay_id, meta.checkout_url, meta.qr_content, meta.prepay_id, paymentId]
    );
    this.persistSqlJs();
  }

  getPaymentByIdOrTradeNo(idOrTradeNo: string): Record<string, unknown> | null {
    return this.queryOne('SELECT * FROM payments WHERE id = ? OR merchant_trade_no = ? OR external_ref = ? LIMIT 1', [
      idOrTradeNo,
      idOrTradeNo,
      idOrTradeNo,
    ]);
  }

  confirmPaymentAndActivate(paymentId: string, actorId: string, externalRef = ''): Record<string, unknown> {
    const pay = this.queryOne('SELECT * FROM payments WHERE id = ?', [paymentId]);
    if (!pay) throw new Error('Payment order not found.');
    if (String(pay.status) === 'succeeded') {
      return pay;
    }
    if (String(pay.status) !== 'pending') {
      throw new Error(`Payment order is ${String(pay.status)} and cannot be confirmed.`);
    }

    const plan = this.getPlanById(String(pay.plan_id));
    const dur = this.listDurations().find((d) => d.id === String(pay.duration_id));
    if (!plan || !dur) throw new Error('Referenced plan or duration missing.');

    const nowDate = new Date();
    const now = nowDate.toISOString();
    const exp =
      plan.is_free || plan.purchase_kind === 'one_time' || dur.months <= 0
        ? null
        : addDurationMonths(nowDate, dur.months).toISOString();

    this.execRaw('BEGIN');
    try {
      this.runStmt(
        "UPDATE payments SET status = 'succeeded', external_ref = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
        [externalRef || String(pay.external_ref || ''), actorId, now, paymentId]
      );
      this.runStmt("UPDATE invoices SET status = 'paid' WHERE payment_id = ?", [paymentId]);
      this.runStmt(
        "UPDATE subscriptions SET status = 'cancelled', updated_at = ? WHERE user_id = ? AND status IN ('active', 'trial') AND id != ?",
        [now, String(pay.user_id), String(pay.subscription_id || '')]
      );
      if (pay.subscription_id) {
        const snapshotJson = JSON.stringify(this.buildPlanEntitlementSnapshot(plan));
        this.runStmt(
          "UPDATE subscriptions SET status = 'active', started_at = ?, expires_at = ?, notes = ?, entitlements_snapshot_json = ?, updated_at = ? WHERE id = ?",
          [now, exp, `Confirmed via ${actorId}`, snapshotJson, now, String(pay.subscription_id)]
        );
      }
      if (pay.coupon_code) {
        const coupon = this.getCouponByCode(String(pay.coupon_code));
        if (coupon) {
          this.runStmt('UPDATE coupons SET redemptions_count = redemptions_count + 1 WHERE id = ?', [coupon.id]);
          this.ext.recordCouponRedemption({
            coupon_id: coupon.id,
            coupon_code: coupon.code,
            user_id: String(pay.user_id),
            payment_id: paymentId,
            plan_id: String(pay.plan_id),
            duration_id: String(pay.duration_id),
            discount_cents: Number(pay.discount_amount_cents || 0),
            order_total_cents: Number(pay.final_amount_cents || 0),
          });
        }
      }
      const updatedPay = this.queryOne('SELECT * FROM payments WHERE id = ?', [paymentId])!;
      this.ext.onPaymentSucceededForAffiliate(updatedPay);
      this.createNotificationInternal(
        String(pay.user_id),
        'Payment Approved & Subscription Active',
        `Your ${plan.name} (${dur.label}) subscription is now active.`,
        'billing'
      );
      this.cms.notifyAdmins({
        event_key: `payment_confirmed_${paymentId}`,
        category: 'payment',
        severity: 'success',
        title: 'Payment Confirmed & Subscription Activated',
        message: `${plan.name} (${dur.label}) confirmed for payment ${paymentId.slice(0, 12)}.`,
        metadata: { payment_id: paymentId, amount_cents: Number(pay.final_amount_cents || 0) },
      });
      this.insertAuditStmt(actorId, 'confirm_payment', 'payment', paymentId, { externalRef });
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.queryOne('SELECT * FROM payments WHERE id = ?', [paymentId])!;
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  rejectOrRefundPayment(
    paymentId: string,
    mode: 'reject' | 'refund',
    reason: string,
    adminUserId: string
  ): Record<string, unknown> {
    const pay = this.queryOne('SELECT * FROM payments WHERE id = ?', [paymentId]);
    if (!pay) throw new Error('Payment not found.');
    const now = new Date().toISOString();

    this.execRaw('BEGIN');
    try {
      if (mode === 'reject') {
        if (String(pay.status) !== 'pending') throw new Error('Only pending orders can be rejected.');
        this.runStmt("UPDATE payments SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ?", [
          adminUserId,
          now,
          paymentId,
        ]);
        if (pay.subscription_id) {
          this.runStmt("UPDATE subscriptions SET status = 'cancelled', notes = ?, updated_at = ? WHERE id = ?", [
            reason,
            now,
            String(pay.subscription_id),
          ]);
        }
        this.runStmt("UPDATE invoices SET status = 'void' WHERE payment_id = ?", [paymentId]);
      } else {
        if (String(pay.status) !== 'succeeded') throw new Error('Only succeeded payments can be refunded.');
        this.runStmt("UPDATE payments SET status = 'refunded', refunded_cents = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?", [
          Number(pay.final_amount_cents),
          adminUserId,
          now,
          paymentId,
        ]);
        this.runStmt("UPDATE invoices SET status = 'refunded' WHERE payment_id = ?", [paymentId]);
        if (pay.subscription_id) {
          this.runStmt("UPDATE subscriptions SET status = 'refunded', notes = ?, updated_at = ? WHERE id = ?", [
            reason,
            now,
            String(pay.subscription_id),
          ]);
        }
        this.runStmt(
          'INSERT INTO refunds (id, payment_id, user_id, amount_cents, reason, processed_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [makeId('ref'), paymentId, String(pay.user_id), Number(pay.final_amount_cents), reason, adminUserId, now]
        );
        this.ext.onPaymentRefundedForAffiliate(paymentId, reason);
      }
      this.insertAuditStmt(adminUserId, `payment_${mode}`, 'payment', paymentId, { reason });
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.queryOne('SELECT * FROM payments WHERE id = ?', [paymentId])!;
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  listPayments(userId?: string): Record<string, unknown>[] {
    if (userId) {
      return this.queryAll(
        `SELECT py.*, p.name AS plan_name, d.label AS duration_label, u.email AS user_email
         FROM payments py
         JOIN plans p ON p.id = py.plan_id
         JOIN billing_durations d ON d.id = py.duration_id
         JOIN users u ON u.id = py.user_id
         WHERE py.user_id = ? ORDER BY py.created_at DESC LIMIT 100`,
        [userId]
      );
    }
    return this.queryAll(
      `SELECT py.*, p.name AS plan_name, d.label AS duration_label, u.email AS user_email
       FROM payments py
       JOIN plans p ON p.id = py.plan_id
       JOIN billing_durations d ON d.id = py.duration_id
       JOIN users u ON u.id = py.user_id
       ORDER BY py.created_at DESC LIMIT 200`
    );
  }

  listUserInvoices(userId: string): Record<string, unknown>[] {
    return this.queryAll('SELECT * FROM invoices WHERE user_id = ? ORDER BY issued_at DESC LIMIT 100', [userId]);
  }

  // --- Software Releases & Verified Download Center ---

  private mapReleaseRow(r: Record<string, unknown>): SoftwareReleaseRecord {
    const setupStorage = String(r.setup_storage_name || '');
    const portableStorage = String(r.portable_storage_name || '');
    const setupPath = setupStorage ? path.join(this.releasesDir, path.basename(setupStorage)) : '';
    const portablePath = portableStorage ? path.join(this.releasesDir, path.basename(portableStorage)) : '';

    let rawArtifacts: Record<string, { slot?: string; file_name?: string; storage_name?: string; sha256?: string; size_bytes?: number; uploaded_at?: string; enabled?: boolean }> = {};
    try {
      rawArtifacts = JSON.parse(String(r.artifacts_json || '{}'));
    } catch {
      rawArtifacts = {};
    }
    const artifacts: NonNullable<SoftwareReleaseRecord['artifacts']> = {};
    for (const [k, v] of Object.entries(rawArtifacts)) {
      if (!v) continue;
      const p = v.storage_name ? path.join(this.releasesDir, path.basename(v.storage_name)) : '';
      const existsOnDisk = Boolean(p && fs.existsSync(p) && fs.statSync(p).size > 0);
      const enabled = v.enabled !== false;
      artifacts[k] = {
        slot: String(v.slot || k),
        file_name: String(v.file_name || ''),
        sha256: String(v.sha256 || ''),
        size_bytes: Number(v.size_bytes || (existsOnDisk ? fs.statSync(p).size : 0)),
        enabled,
        available: Boolean(enabled && existsOnDisk),
        uploaded_at: String(v.uploaded_at || r.updated_at || r.created_at),
      };
    }

    return {
      id: String(r.id),
      version: String(r.version),
      title: String(r.title),
      notes: String(r.notes || ''),
      channel: (String(r.channel) as 'stable' | 'beta' | 'preview') || 'stable',
      architecture: String(r.architecture || 'x64'),
      min_os: String(r.min_os || 'Windows 10 / 11, Linux x64, macOS 12+'),
      os_platform: String(r.os_platform || 'cross-platform'),
      setup_file_name: String(r.setup_file_name || ''),
      setup_sha256: String(r.setup_sha256 || ''),
      setup_size_bytes: Number(r.setup_size_bytes || 0),
      setup_available: Boolean(setupPath && fs.existsSync(setupPath) && fs.statSync(setupPath).size > 0),
      portable_file_name: String(r.portable_file_name || ''),
      portable_sha256: String(r.portable_sha256 || ''),
      portable_size_bytes: Number(r.portable_size_bytes || 0),
      portable_available: Boolean(portablePath && fs.existsSync(portablePath) && fs.statSync(portablePath).size > 0),
      artifacts,
      access_level: (String(r.access_level) as 'public' | 'login' | 'subscription') || 'public',
      min_plan_slug: r.min_plan_slug ? String(r.min_plan_slug) : null,
      is_latest: Boolean(r.is_latest),
      published: Boolean(r.published),
      archived: Boolean(r.archived),
      release_date: String(r.updated_at || r.created_at),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }

  listReleases(includeUnpublished = false): SoftwareReleaseRecord[] {
    const rows = includeUnpublished
      ? this.queryAll('SELECT * FROM software_releases ORDER BY created_at DESC')
      : this.queryAll('SELECT * FROM software_releases WHERE published = 1 AND archived = 0 ORDER BY is_latest DESC, created_at DESC');
    return rows.map((r) => this.mapReleaseRow(r));
  }

  getLatestPublishedRelease(): SoftwareReleaseRecord | null {
    const rows = this.queryAll(
      'SELECT * FROM software_releases WHERE published = 1 AND archived = 0 ORDER BY is_latest DESC, created_at DESC LIMIT 1'
    );
    return rows[0] ? this.mapReleaseRow(rows[0]) : null;
  }

  getReleaseArtifactPath(releaseId: string, artifactType: 'setup' | 'portable'): {
    release: SoftwareReleaseRecord;
    filePath: string;
    fileName: string;
    sha256: string;
    sizeBytes: number;
  } | null {
    const r = this.queryOne('SELECT * FROM software_releases WHERE id = ? LIMIT 1', [releaseId]);
    if (!r) return null;
    const rel = this.mapReleaseRow(r);
    const storageName = artifactType === 'setup' ? String(r.setup_storage_name || '') : String(r.portable_storage_name || '');
    const fileName = artifactType === 'setup' ? rel.setup_file_name : rel.portable_file_name;
    const sha256 = artifactType === 'setup' ? rel.setup_sha256 : rel.portable_sha256;
    if (!storageName || !fileName) return null;
    const full = path.join(this.releasesDir, path.basename(storageName));
    if (!fs.existsSync(full)) return null;
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size <= 0) return null;
    return { release: rel, filePath: full, fileName, sha256, sizeBytes: stat.size };
  }

  upsertRelease(
    input: {
      id?: string;
      version: string;
      title: string;
      notes?: string;
      channel?: 'stable' | 'beta' | 'preview';
      architecture?: string;
      min_os?: string;
      os_platform?: string;
      access_level?: 'public' | 'login' | 'subscription';
      min_plan_slug?: string | null;
      is_latest?: boolean;
      published?: boolean;
      archived?: boolean;
    },
    adminUserId?: string
  ): SoftwareReleaseRecord {
    const cleanVer = String(input.version || '').trim().slice(0, 40);
    const cleanTitle = String(input.title || '').trim().slice(0, 120);
    if (!cleanVer || !cleanTitle) throw new Error('Release version and title are required.');
    const now = new Date().toISOString();
    const existing = input.id ? this.queryOne('SELECT * FROM software_releases WHERE id = ?', [input.id]) : null;
    const id = existing ? String(existing.id) : makeId('rel');

    this.execRaw('BEGIN');
    try {
      if (input.is_latest) {
        this.runStmt('UPDATE software_releases SET is_latest = 0');
      }
      if (existing) {
        this.runStmt(
          `UPDATE software_releases SET
            version = ?, title = ?, notes = ?, channel = ?, architecture = ?, min_os = ?, os_platform = ?,
            access_level = ?, min_plan_slug = ?, is_latest = ?, published = ?, archived = ?, updated_at = ?
           WHERE id = ?`,
          [
            cleanVer,
            cleanTitle,
            String(input.notes ?? existing.notes ?? ''),
            input.channel || String(existing.channel || 'stable'),
            input.architecture || String(existing.architecture || 'x64'),
            input.min_os || String(existing.min_os || 'Windows 10 / 11 (x64)'),
            input.os_platform || String(existing.os_platform || 'cross-platform'),
            input.access_level || String(existing.access_level || 'public'),
            input.min_plan_slug !== undefined ? input.min_plan_slug : existing.min_plan_slug ? String(existing.min_plan_slug) : null,
            typeof input.is_latest === 'boolean' ? (input.is_latest ? 1 : 0) : Number(existing.is_latest || 0),
            typeof input.published === 'boolean' ? (input.published ? 1 : 0) : Number(existing.published || 0),
            typeof input.archived === 'boolean' ? (input.archived ? 1 : 0) : Number(existing.archived || 0),
            now,
            id,
          ]
        );
      } else {
        this.runStmt(
          `INSERT INTO software_releases (
            id, version, title, notes, channel, architecture, min_os, os_platform, artifacts_json,
            setup_file_name, setup_storage_name, setup_sha256, setup_size_bytes,
            portable_file_name, portable_storage_name, portable_sha256, portable_size_bytes,
            access_level, min_plan_slug, is_latest, published, archived, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '{}', '', '', '', 0, '', '', '', 0, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            cleanVer,
            cleanTitle,
            String(input.notes ?? ''),
            input.channel || 'stable',
            input.architecture || 'x64',
            input.min_os || 'Windows 10 / 11, Linux x64, macOS 12+',
            input.os_platform || 'cross-platform',
            input.access_level || 'public',
            input.min_plan_slug ?? null,
            input.is_latest ? 1 : 0,
            typeof input.published === 'boolean' ? (input.published ? 1 : 0) : 0,
            typeof input.archived === 'boolean' ? (input.archived ? 1 : 0) : 0,
            now,
            now,
          ]
        );
      }
      if (adminUserId) this.insertAuditStmt(adminUserId, 'upsert_release', 'software_release', id, input);
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.mapReleaseRow(this.queryOne('SELECT * FROM software_releases WHERE id = ?', [id])!);
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  deleteRelease(releaseId: string, adminUserId?: string): boolean {
    const existing = this.queryOne('SELECT id, version, title FROM software_releases WHERE id = ?', [releaseId]);
    if (!existing) return false;
    this.runStmt('DELETE FROM software_releases WHERE id = ?', [releaseId]);
    if (adminUserId) {
      this.insertAuditStmt(adminUserId, 'delete_release', 'software_release', releaseId, {
        version: existing.version,
        title: existing.title,
      });
    }
    this.persistSqlJs();
    return true;
  }

  attachReleaseArtifact(
    releaseId: string,
    artifactType: 'setup' | 'portable',
    fileName: string,
    storageName: string,
    sha256: string,
    sizeBytes: number,
    adminUserId?: string
  ): SoftwareReleaseRecord {
    const existing = this.queryOne('SELECT id FROM software_releases WHERE id = ?', [releaseId]);
    if (!existing) throw new Error('Release record not found.');
    const safeFileName = path.basename(fileName).replace(/[^\w\s.\-()]/g, '_');
    const now = new Date().toISOString();
    if (artifactType === 'setup') {
      this.runStmt(
        'UPDATE software_releases SET setup_file_name = ?, setup_storage_name = ?, setup_sha256 = ?, setup_size_bytes = ?, updated_at = ? WHERE id = ?',
        [safeFileName, path.basename(storageName), sha256, sizeBytes, now, releaseId]
      );
    } else {
      this.runStmt(
        'UPDATE software_releases SET portable_file_name = ?, portable_storage_name = ?, portable_sha256 = ?, portable_size_bytes = ?, updated_at = ? WHERE id = ?',
        [safeFileName, path.basename(storageName), sha256, sizeBytes, now, releaseId]
      );
    }
    if (adminUserId) {
      this.insertAuditStmt(adminUserId, 'upload_release_artifact', 'software_release', releaseId, {
        artifactType,
        safeFileName,
        sha256,
        sizeBytes,
      });
    }
    this.persistSqlJs();
    return this.mapReleaseRow(this.queryOne('SELECT * FROM software_releases WHERE id = ?', [releaseId])!);
  }

  logDownload(
    releaseId: string,
    artifactType: string,
    userId: string | null,
    ip: string,
    clientType: string,
    opts?: { osPlatform?: string; status?: 'success' | 'failed'; errorMessage?: string }
  ): void {
    this.runStmt(
      `INSERT INTO software_download_logs (
        id, release_id, artifact_type, user_id, ip_address, client_type, os_platform, status, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('dl'),
        releaseId,
        artifactType.slice(0, 40),
        userId,
        ip.slice(0, 80),
        clientType.slice(0, 30),
        (opts?.osPlatform || 'windows').slice(0, 30),
        opts?.status || 'success',
        (opts?.errorMessage || '').slice(0, 300),
        new Date().toISOString(),
      ]
    );
    this.persistSqlJs();
  }

  listDownloadLogs(): Record<string, unknown>[] {
    return this.queryAll('SELECT * FROM software_download_logs ORDER BY created_at DESC LIMIT 100');
  }

  private compareSemver(a: string, b: string): number {
    const clean = (s: string) =>
      String(s || '0')
        .replace(/^v/i, '')
        .split('-')[0]
        .split('.')
        .map((n) => Number.parseInt(n, 10) || 0);
    const pa = clean(a);
    const pb = clean(b);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const da = pa[i] ?? 0;
      const db = pb[i] ?? 0;
      if (da !== db) return da > db ? 1 : -1;
    }
    return 0;
  }

  setUserDownloadAccessOverride(
    userId: string,
    override: 'default' | 'granted' | 'revoked',
    adminUserId: string
  ): SaasUser {
    const existing = this.getUserById(userId);
    if (!existing) throw new Error('User not found.');
    const nextOverrides: Record<string, unknown> = { ...(existing.quota_overrides || {}) };
    if (override === 'default') {
      delete nextOverrides.download_access_override;
    } else {
      nextOverrides.download_access_override = override;
    }
    this.runStmt('UPDATE users SET quota_overrides_json = ?, updated_at = ? WHERE id = ?', [
      JSON.stringify(nextOverrides),
      new Date().toISOString(),
      userId,
    ]);
    this.insertAuditStmt(adminUserId, 'set_user_download_access', 'user', userId, { download_access_override: override });
    this.persistSqlJs();
    return this.getUserById(userId)!;
  }

  evaluateReleaseDownloadAccess(
    release: SoftwareReleaseRecord,
    slot: string,
    userId?: string | null
  ): { allowed: boolean; statusCode: number; error?: string } {
    const settings = this.getAllSettings();
    if (!settings.downloads_enabled) {
      return { allowed: false, statusCode: 403, error: 'Software downloads are disabled by the administrator.' };
    }

    const user = userId ? this.getUserById(userId) : null;
    if (user) {
      if (user.status !== 'active' || user.deleted_at) {
        return { allowed: false, statusCode: 403, error: 'Account is suspended or inactive.' };
      }
      if (user.download_access_override === 'revoked') {
        return { allowed: false, statusCode: 403, error: 'Download access has been revoked for this account by an administrator.' };
      }
    }

    if (release.access_level === 'login' && !user) {
      return { allowed: false, statusCode: 401, error: 'Sign in required to download this software release.' };
    }

    if (release.access_level === 'subscription') {
      if (!user) {
        return { allowed: false, statusCode: 401, error: 'Sign in and active package purchase required for this download.' };
      }
      if (user.download_access_override === 'granted') {
        return { allowed: true, statusCode: 200 };
      }
      const ent = this.getUserEffectiveEntitlements(user.id);
      if (!ent.subscription || !['active', 'trial'].includes(ent.subscription.status) || ent.plan.is_free) {
        return { allowed: false, statusCode: 403, error: 'An active paid package or subscription is required to download this release.' };
      }
      if (ent.plan.download_access_enabled === false) {
        return { allowed: false, statusCode: 403, error: `Your "${ent.plan.name}" package does not include binary downloads.` };
      }
      const platforms = ent.plan.allowed_platforms || ['*'];
      const slotPlatform = getPlatformForSlot(slot);
      if (platforms.length > 0 && !platforms.includes('*') && !platforms.includes(slotPlatform)) {
        return {
          allowed: false,
          statusCode: 403,
          error: `Your "${ent.plan.name}" package does not include ${slotPlatform} downloads.`,
        };
      }
      if (ent.plan.max_release_version && this.compareSemver(release.version, ent.plan.max_release_version) > 0) {
        return {
          allowed: false,
          statusCode: 403,
          error: `Your "${ent.plan.name}" package permits releases up to v${ent.plan.max_release_version}.`,
        };
      }
      if (release.min_plan_slug && ent.plan.slug !== release.min_plan_slug) {
        const reqPlan = this.getPlanBySlug(release.min_plan_slug);
        if (reqPlan && ent.plan.sort_order < reqPlan.sort_order) {
          return {
            allowed: false,
            statusCode: 403,
            error: `Minimum package "${reqPlan.name}" is required for this release.`,
          };
        }
      }
    }

    return { allowed: true, statusCode: 200 };
  }

  getUserDownloadsSummary(userId: string): Record<string, unknown> {
    const settings = this.getAllSettings();
    const ent = this.getUserEffectiveEntitlements(userId);
    const sub = ent.subscription;
    const latestPay = sub
      ? this.queryOne(
          'SELECT status FROM payments WHERE subscription_id = ? ORDER BY created_at DESC LIMIT 1',
          [sub.id]
        )
      : null;
    const paymentVerified = Boolean(
      ent.plan.is_free ||
        (sub && ['active', 'trial'].includes(sub.status) && (!latestPay || String(latestPay.status) === 'succeeded'))
    );

    const publishedReleases = this.listReleases(false);
    const releases = publishedReleases.map((rel) => {
      const slots = RELEASE_SLOT_SPECS.map((spec) => {
        const art = rel.artifacts?.[spec.slot];
        let available = Boolean(art?.available);
        let fileName = art?.file_name || '';
        let sha256 = art?.sha256 || '';
        let sizeBytes = art?.size_bytes || 0;

        if (!available && spec.slot === 'windows_setup' && rel.setup_available) {
          available = true;
          fileName = rel.setup_file_name;
          sha256 = rel.setup_sha256;
          sizeBytes = rel.setup_size_bytes;
        } else if (!available && spec.slot === 'windows_portable' && rel.portable_available) {
          available = true;
          fileName = rel.portable_file_name;
          sha256 = rel.portable_sha256;
          sizeBytes = rel.portable_size_bytes;
        }

        const evalRes = this.evaluateReleaseDownloadAccess(rel, spec.slot, userId);
        return {
          slot: spec.slot,
          label: spec.label,
          category: spec.category,
          os: spec.os,
          arch: spec.arch,
          format: spec.format,
          file_name: fileName,
          sha256,
          size_bytes: sizeBytes,
          available,
          allowed: available && evalRes.allowed,
          reason: !available ? 'Build not yet published for this platform' : evalRes.error,
          download_url: `/api/v1/releases/${encodeURIComponent(rel.id)}/download-os/${encodeURIComponent(spec.slot)}`,
        };
      });

      return {
        id: rel.id,
        version: rel.version,
        title: rel.title,
        channel: rel.channel,
        access_level: rel.access_level,
        min_plan_slug: rel.min_plan_slug,
        is_latest: rel.is_latest,
        release_date: rel.release_date || rel.updated_at,
        slots,
      };
    });

    return {
      downloads_enabled: settings.downloads_enabled,
      account_active: ent.account_active,
      download_access_override: ent.download_access_override,
      subscription_status: sub?.status || 'none',
      payment_verified: paymentVerified,
      plan: {
        id: ent.plan.id,
        slug: ent.plan.slug,
        name: ent.plan.name,
        is_free: ent.plan.is_free,
        purchase_kind: ent.plan.purchase_kind,
        download_access_enabled: ent.plan.download_access_enabled,
        allowed_platforms: ent.plan.allowed_platforms,
        max_release_version: ent.plan.max_release_version,
      },
      expires_at: sub?.expires_at ?? null,
      releases,
    };
  }

  // --- Modular AI Provider Configuration & Encrypted Secret Storage ---

  private normalizeAiApiFormat(raw: unknown): AiApiFormat {
    const val = String(raw || 'openai_compatible');
    if (val === 'gemini_rest' || val === 'anthropic_messages' || val === 'cohere_v2') return val;
    return 'openai_compatible';
  }

  private mapAiProviderPublic(r: Record<string, unknown>): AiProviderPublicView {
    const enc = String(r.encrypted_api_key || '');
    const dec = decryptSecret(enc, this.storageDir);
    const healthRaw = String(r.health_status || 'disabled');
    const health = (['unknown', 'connected', 'error', 'disabled'].includes(healthRaw)
      ? healthRaw
      : 'unknown') as AiProviderPublicView['health_status'];
    return {
      id: String(r.id),
      provider_key: String(r.provider_key),
      display_name: String(r.display_name),
      api_format: this.normalizeAiApiFormat(r.api_format),
      base_url: String(r.base_url),
      api_key_configured: Boolean(dec),
      api_key_masked: dec ? maskSecret(dec) : '',
      org_id: String(r.org_id || ''),
      api_version: String(r.api_version || ''),
      temperature: Number.isFinite(Number(r.temperature)) ? Number(r.temperature) : 0.2,
      default_model: String(r.default_model),
      fallback_model: String(r.fallback_model || ''),
      timeout_ms: Number(r.timeout_ms || 25000),
      max_input_tokens: Number(r.max_input_tokens || 4000),
      max_output_tokens: Number(r.max_output_tokens || 1200),
      daily_budget_requests: Number(r.daily_budget_requests || 500),
      monthly_budget_requests: Number(r.monthly_budget_requests || 10000),
      priority: Number(r.priority ?? 50),
      allow_local_endpoint: Boolean(r.allow_local_endpoint),
      is_enabled: Boolean(r.is_enabled),
      is_primary: Boolean(r.is_primary),
      is_archived: Boolean(r.is_archived),
      health_status: Boolean(r.is_enabled) ? health : 'disabled',
      last_test_status: String(r.last_test_status || ''),
      last_test_http_status: r.last_test_http_status === null || r.last_test_http_status === undefined ? null : Number(r.last_test_http_status),
      last_test_latency_ms: r.last_test_latency_ms === null || r.last_test_latency_ms === undefined ? null : Number(r.last_test_latency_ms),
      last_test_at: r.last_test_at ? String(r.last_test_at) : null,
      last_error_message: String(r.last_error_message || ''),
      updated_at: String(r.updated_at),
    };
  }

  listAiProvidersAdmin(includeArchived = true): AiProviderPublicView[] {
    const where = includeArchived ? '' : 'WHERE is_archived = 0';
    return this.queryAll(`SELECT * FROM ai_providers ${where} ORDER BY is_primary DESC, priority ASC, id ASC`).map((r) =>
      this.mapAiProviderPublic(r)
    );
  }

  upsertAiProvider(
    input: {
      id?: string;
      provider_key: string;
      display_name: string;
      api_format: AiApiFormat;
      base_url: string;
      api_key?: string;
      clear_api_key?: boolean;
      org_id?: string;
      api_version?: string;
      temperature?: number;
      default_model: string;
      fallback_model?: string;
      timeout_ms?: number;
      max_input_tokens?: number;
      max_output_tokens?: number;
      daily_budget_requests?: number;
      monthly_budget_requests?: number;
      priority?: number;
      allow_local_endpoint?: boolean;
      is_enabled?: boolean;
      is_primary?: boolean;
      is_archived?: boolean;
    },
    adminUserId: string
  ): AiProviderPublicView {
    const key = input.provider_key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    if (!key || !input.display_name.trim() || !input.base_url.trim() || !input.default_model.trim()) {
      throw new Error('Provider key, display name, base URL, and default model are required.');
    }
    const existing = this.queryOne('SELECT * FROM ai_providers WHERE provider_key = ? OR id = ? LIMIT 1', [
      key,
      input.id || '',
    ]);
    const id = existing ? String(existing.id) : makeId('aip');
    let nextEncryptedKey = existing ? String(existing.encrypted_api_key || '') : '';
    if (input.clear_api_key) {
      nextEncryptedKey = '';
    } else if (typeof input.api_key === 'string' && input.api_key.trim()) {
      nextEncryptedKey = encryptSecret(input.api_key.trim(), this.storageDir);
    }

    const nextEnabled = input.is_enabled === undefined ? Boolean(existing?.is_enabled) : Boolean(input.is_enabled);
    const nextPrimary = input.is_primary === undefined ? Boolean(existing?.is_primary) : Boolean(input.is_primary);
    const nextArchived = input.is_archived === undefined ? Boolean(existing?.is_archived) : Boolean(input.is_archived);
    const nextHealth = !nextEnabled ? 'disabled' : existing ? String(existing.health_status || 'unknown') : 'unknown';

    const now = new Date().toISOString();
    this.execRaw('BEGIN');
    try {
      if (nextPrimary) {
        this.runStmt('UPDATE ai_providers SET is_primary = 0');
      }
      this.runStmt(
        `INSERT OR REPLACE INTO ai_providers (
          id, provider_key, display_name, api_format, base_url, encrypted_api_key,
          default_model, fallback_model, timeout_ms, max_input_tokens, max_output_tokens,
          daily_budget_requests, monthly_budget_requests, allow_local_endpoint, is_enabled, is_primary,
          org_id, api_version, temperature, extra_params_json, priority, is_archived,
          health_status, last_test_status, last_test_http_status, last_test_latency_ms, last_test_at, last_error_message, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          key,
          input.display_name.trim(),
          this.normalizeAiApiFormat(input.api_format),
          input.base_url.trim(),
          nextEncryptedKey,
          input.default_model.trim(),
          String(input.fallback_model ?? existing?.fallback_model ?? '').trim(),
          Math.max(2000, Math.min(60000, Number(input.timeout_ms ?? existing?.timeout_ms ?? 25000))),
          Math.max(250, Math.min(200000, Number(input.max_input_tokens ?? existing?.max_input_tokens ?? 4000))),
          Math.max(100, Math.min(32000, Number(input.max_output_tokens ?? existing?.max_output_tokens ?? 1200))),
          Math.max(1, Number(input.daily_budget_requests ?? existing?.daily_budget_requests ?? 500)),
          Math.max(1, Number(input.monthly_budget_requests ?? existing?.monthly_budget_requests ?? 10000)),
          (input.allow_local_endpoint ?? Boolean(existing?.allow_local_endpoint)) ? 1 : 0,
          nextEnabled ? 1 : 0,
          nextPrimary ? 1 : 0,
          String(input.org_id ?? existing?.org_id ?? '').trim(),
          String(input.api_version ?? existing?.api_version ?? '').trim(),
          Math.max(0, Math.min(2, Number(input.temperature ?? existing?.temperature ?? 0.2))),
          String(existing?.extra_params_json ?? '{}'),
          Number(input.priority ?? existing?.priority ?? 50),
          nextArchived ? 1 : 0,
          nextHealth,
          String(existing?.last_test_status ?? ''),
          existing?.last_test_http_status ?? null,
          existing?.last_test_latency_ms ?? null,
          existing?.last_test_at ?? null,
          String(existing?.last_error_message ?? ''),
          now,
        ]
      );
      this.insertAuditStmt(adminUserId, 'upsert_ai_provider', 'ai_provider', id, {
        provider_key: key,
        api_format: this.normalizeAiApiFormat(input.api_format),
        is_enabled: nextEnabled,
        is_primary: nextPrimary,
        default_model: input.default_model,
      });
      this.execRaw('COMMIT');
      this.persistSqlJs();
      return this.listAiProvidersAdmin(true).find((p) => p.id === id)!;
    } catch (err) {
      this.execRaw('ROLLBACK');
      throw err;
    }
  }

  recordAiProviderTestResult(
    id: string,
    result: { ok: boolean; http_status: number | null; latency_ms: number; error_message?: string }
  ): void {
    const existing = this.queryOne('SELECT id FROM ai_providers WHERE id = ? LIMIT 1', [id]);
    if (!existing) return;
    const now = new Date().toISOString();
    this.runStmt(
      `UPDATE ai_providers
       SET health_status = ?, last_test_status = ?, last_test_http_status = ?, last_test_latency_ms = ?, last_test_at = ?, last_error_message = ?, updated_at = ?
       WHERE id = ?`,
      [
        result.ok ? 'connected' : 'error',
        result.ok ? 'connected' : 'error',
        result.http_status,
        result.latency_ms,
        now,
        (result.error_message || '').slice(0, 300),
        now,
        id,
      ]
    );
    this.persistSqlJs();
  }

  deleteOrArchiveAiProvider(id: string, adminUserId: string): { deleted: boolean; archived: boolean } {
    const hasLogs = Boolean(this.queryOne('SELECT id FROM ai_usage_logs WHERE provider_id = ? LIMIT 1', [id]));
    if (hasLogs) {
      this.runStmt(
        "UPDATE ai_providers SET is_enabled = 0, is_primary = 0, is_archived = 1, health_status = 'disabled', updated_at = ? WHERE id = ?",
        [new Date().toISOString(), id]
      );
      this.insertAuditStmt(adminUserId, 'archive_ai_provider', 'ai_provider', id, {});
      this.persistSqlJs();
      return { deleted: false, archived: true };
    }
    const changes = this.runStmt('DELETE FROM ai_providers WHERE id = ?', [id]);
    if (changes > 0) {
      this.insertAuditStmt(adminUserId, 'delete_ai_provider', 'ai_provider', id, {});
      this.persistSqlJs();
    }
    return { deleted: changes > 0, archived: false };
  }

  getAiProviderByIdServerOnly(idOrKey: string): {
    id: string;
    provider_key: string;
    display_name: string;
    api_format: AiApiFormat;
    base_url: string;
    api_key: string;
    org_id: string;
    api_version: string;
    temperature: number;
    default_model: string;
    fallback_model: string;
    timeout_ms: number;
    max_input_tokens: number;
    max_output_tokens: number;
    daily_budget_requests: number;
    monthly_budget_requests: number;
    allow_local_endpoint: boolean;
    is_enabled: boolean;
  } | null {
    const row = this.queryOne('SELECT * FROM ai_providers WHERE id = ? OR provider_key = ? LIMIT 1', [idOrKey, idOrKey]);
    if (!row) return null;
    const dec = decryptSecret(String(row.encrypted_api_key || ''), this.storageDir);
    return {
      id: String(row.id),
      provider_key: String(row.provider_key),
      display_name: String(row.display_name),
      api_format: this.normalizeAiApiFormat(row.api_format),
      base_url: String(row.base_url),
      api_key: dec,
      org_id: String(row.org_id || ''),
      api_version: String(row.api_version || ''),
      temperature: Number.isFinite(Number(row.temperature)) ? Number(row.temperature) : 0.2,
      default_model: String(row.default_model),
      fallback_model: String(row.fallback_model || ''),
      timeout_ms: Number(row.timeout_ms || 25000),
      max_input_tokens: Number(row.max_input_tokens || 4000),
      max_output_tokens: Number(row.max_output_tokens || 1200),
      daily_budget_requests: Number(row.daily_budget_requests || 500),
      monthly_budget_requests: Number(row.monthly_budget_requests || 10000),
      allow_local_endpoint: Boolean(row.allow_local_endpoint),
      is_enabled: Boolean(row.is_enabled),
    };
  }

  getActiveAiProviderServerOnly(providerKey?: string): {
    id: string;
    provider_key: string;
    display_name: string;
    api_format: AiApiFormat;
    base_url: string;
    api_key: string;
    org_id: string;
    api_version: string;
    temperature: number;
    default_model: string;
    fallback_model: string;
    timeout_ms: number;
    max_input_tokens: number;
    max_output_tokens: number;
    daily_budget_requests: number;
    monthly_budget_requests: number;
    allow_local_endpoint: boolean;
  } | null {
    const rows = providerKey
      ? this.queryAll('SELECT * FROM ai_providers WHERE provider_key = ? AND is_enabled = 1 AND is_archived = 0 LIMIT 1', [providerKey])
      : this.queryAll('SELECT * FROM ai_providers WHERE is_enabled = 1 AND is_archived = 0 ORDER BY is_primary DESC, priority ASC');
    let row: Record<string, unknown> | null = null;
    let dec = '';
    for (const candidate of rows) {
      const candidateKey = decryptSecret(String(candidate.encrypted_api_key || ''), this.storageDir);
      if (candidateKey || Boolean(candidate.allow_local_endpoint)) {
        row = candidate;
        dec = candidateKey;
        break;
      }
    }
    if (!row) return null;
    return {
      id: String(row.id),
      provider_key: String(row.provider_key),
      display_name: String(row.display_name),
      api_format: this.normalizeAiApiFormat(row.api_format),
      base_url: String(row.base_url),
      api_key: dec,
      org_id: String(row.org_id || ''),
      api_version: String(row.api_version || ''),
      temperature: Number.isFinite(Number(row.temperature)) ? Number(row.temperature) : 0.2,
      default_model: String(row.default_model),
      fallback_model: String(row.fallback_model || ''),
      timeout_ms: Number(row.timeout_ms || 25000),
      max_input_tokens: Number(row.max_input_tokens || 4000),
      max_output_tokens: Number(row.max_output_tokens || 1200),
      daily_budget_requests: Number(row.daily_budget_requests || 500),
      monthly_budget_requests: Number(row.monthly_budget_requests || 10000),
      allow_local_endpoint: Boolean(row.allow_local_endpoint),
    };
  }

  getGlobalAiBudgetCounts(): { daily: number; monthly: number } {
    const dayPrefix = new Date().toISOString().slice(0, 10);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const daily = Number(
      this.queryOne("SELECT COUNT(*) AS c FROM ai_usage_logs WHERE status = 'success' AND created_at LIKE ?", [
        `${dayPrefix}%`,
      ])?.c ?? 0
    );
    const monthly = Number(
      this.queryOne("SELECT COUNT(*) AS c FROM ai_usage_logs WHERE status = 'success' AND created_at LIKE ?", [
        `${monthPrefix}%`,
      ])?.c ?? 0
    );
    return { daily, monthly };
  }

  logAiUsage(entry: {
    user_id: string;
    provider_id: string;
    model: string;
    action_type: string;
    status: 'success' | 'error' | 'denied';
    prompt_tokens?: number;
    completion_tokens?: number;
    latency_ms?: number;
    error_message?: string;
  }): void {
    this.runStmt(
      `INSERT INTO ai_usage_logs (
        id, user_id, provider_id, model, action_type, status, prompt_tokens, completion_tokens, latency_ms, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('ailog'),
        entry.user_id,
        entry.provider_id,
        entry.model,
        entry.action_type,
        entry.status,
        entry.prompt_tokens ?? 0,
        entry.completion_tokens ?? 0,
        entry.latency_ms ?? 0,
        (entry.error_message || '').slice(0, 300),
        new Date().toISOString(),
      ]
    );
    this.persistSqlJs();
  }

  listAiUsageLogs(limit = 100): Record<string, unknown>[] {
    return this.queryAll(
      `SELECT l.*, u.email AS user_email FROM ai_usage_logs l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.created_at DESC LIMIT ?`,
      [limit]
    );
  }

  // --- Notifications, Contact Inquiries, Audit Logs & Admin Overview ---

  private createNotificationInternal(userId: string, title: string, message: string, category: string): void {
    this.runStmt(
      'INSERT INTO user_notifications (id, user_id, title, message, category, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
      [makeId('notif'), userId, title, message, category, new Date().toISOString()]
    );
  }

  listNotifications(userId: string): Record<string, unknown>[] {
    return this.queryAll('SELECT * FROM user_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [userId]);
  }

  markNotificationRead(userId: string, notificationId: string): void {
    this.runStmt('UPDATE user_notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [notificationId, userId]);
    this.persistSqlJs();
  }

  markAllNotificationsRead(userId: string): void {
    this.runStmt('UPDATE user_notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [userId]);
    this.persistSqlJs();
  }

  createContactInquiry(email: string, subject: string, message: string): void {
    const cleanEmail = sanitizeEmail(email);
    const cleanSubject = subject.trim().slice(0, 140);
    const id = makeId('inq');
    this.runStmt('INSERT INTO contact_inquiries (id, email, subject, message, created_at) VALUES (?, ?, ?, ?, ?)', [
      id,
      cleanEmail,
      cleanSubject,
      message.trim().slice(0, 2000),
      new Date().toISOString(),
    ]);
    this.cms.notifyAdmins({
      event_key: `contact_${id}`,
      category: 'contact',
      severity: 'info',
      title: `New Contact Inquiry: ${cleanSubject}`,
      message: `From ${cleanEmail}`,
      metadata: { inquiry_id: id },
    });
    this.persistSqlJs();
  }

  private insertAuditStmt(
    adminUserId: string,
    action: string,
    targetType: string,
    targetId: string,
    details: unknown
  ): void {
    this.runStmt(
      `INSERT INTO admin_audit_logs (id, admin_user_id, action, target_type, target_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [makeId('aud'), adminUserId, action, targetType, targetId, JSON.stringify(details ?? {}), new Date().toISOString()]
    );
  }

  recordAdminAudit(adminUserId: string, action: string, targetType: string, targetId: string, details?: unknown): void {
    this.insertAuditStmt(adminUserId, action, targetType, targetId, details ?? {});
    this.persistSqlJs();
  }

  listAdminAuditLogs(limit = 100): Record<string, unknown>[] {
    return this.queryAll(
      `SELECT a.*, u.email AS admin_email FROM admin_audit_logs a LEFT JOIN users u ON u.id = a.admin_user_id ORDER BY a.created_at DESC LIMIT ?`,
      [limit]
    );
  }

  getAdminOverviewMetrics(): Record<string, unknown> {
    const totalUsers = Number(this.queryOne('SELECT COUNT(*) AS c FROM users WHERE deleted_at IS NULL')?.c ?? 0);
    const activeSubs = Number(this.queryOne("SELECT COUNT(*) AS c FROM subscriptions WHERE status IN ('active', 'trial')")?.c ?? 0);
    const paidSubs = Number(
      this.queryOne(
        "SELECT COUNT(*) AS c FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.status IN ('active', 'trial') AND p.is_free = 0"
      )?.c ?? 0
    );
    const pendingPayments = Number(this.queryOne("SELECT COUNT(*) AS c FROM payments WHERE status = 'pending'")?.c ?? 0);
    const totalRevenueCents = Number(
      this.queryOne("SELECT COALESCE(SUM(final_amount_cents), 0) AS s FROM payments WHERE status = 'succeeded'")?.s ?? 0
    );
    const totalProjects = Number(this.queryOne('SELECT COUNT(*) AS c FROM projects')?.c ?? 0);
    const totalStorageBytes = Number(this.queryOne('SELECT COALESCE(SUM(total_bytes), 0) AS s FROM projects')?.s ?? 0);
    const totalScansRecorded = Number(
      this.queryOne("SELECT COALESCE(SUM(quantity), 0) AS c FROM usage_events WHERE event_type = 'scan'")?.c ?? 0
    );
    const totalWebsiteScans = Number(this.queryOne('SELECT COUNT(*) AS c FROM website_scan_jobs')?.c ?? 0);
    const totalAiCalls = Number(this.queryOne("SELECT COUNT(*) AS c FROM ai_usage_logs WHERE status = 'success'")?.c ?? 0);
    const totalDownloads = Number(this.queryOne("SELECT COUNT(*) AS c FROM software_download_logs WHERE status = 'success'")?.c ?? 0);
    const activePlans = Number(this.queryOne('SELECT COUNT(*) AS c FROM plans WHERE is_active = 1 AND is_archived = 0')?.c ?? 0);
    const publishedReleases = Number(
      this.queryOne('SELECT COUNT(*) AS c FROM software_releases WHERE published = 1 AND archived = 0')?.c ?? 0
    );
    const activeAffiliates = Number(this.queryOne("SELECT COUNT(*) AS c FROM affiliates WHERE status = 'approved'")?.c ?? 0);
    const pendingPayouts = Number(this.queryOne("SELECT COUNT(*) AS c FROM affiliate_payouts WHERE status = 'requested'")?.c ?? 0);

    return {
      total_users: totalUsers,
      active_subscriptions: activeSubs,
      paid_subscriptions: paidSubs,
      pending_payments: pendingPayments,
      verified_revenue_cents: totalRevenueCents,
      total_projects: totalProjects,
      total_storage_bytes: totalStorageBytes,
      total_scans_recorded: totalScansRecorded,
      total_website_scans: totalWebsiteScans,
      total_ai_calls: totalAiCalls,
      total_downloads: totalDownloads,
      active_plans: activePlans,
      published_releases: publishedReleases,
      active_affiliates: activeAffiliates,
      pending_payouts: pendingPayouts,
    };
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
