/**
 * AJK CodeDoctor AI — SaaS Platform Schema Migrations & Extended Domain Store
 * Covers Accounting & Expenses, Affiliate System, Website Security Scanner Jobs & Domains,
 * Centralized Branding, Website Content Sliders/Banners, Email/SMTP, API Keys,
 * Binance Pay Config/Webhooks, and Security Events.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  BRANDING_SLOTS,
  getFallbackSlotAsset,
  getSlotMetadata,
  validateBrandImageDataUrl,
  type BrandingPublicBundle,
  type BrandingSlotInfo,
  type BrandingSlotKey,
} from './brandingService.ts';
import { decryptSecret, encryptSecret, generateToken, hashToken, maskSecret } from './cryptoUtils.ts';
import { getPlatformForSlot } from '../../shared/releaseSlots.ts';

export interface DbAdapter {
  storageDir: string;
  releasesDir: string;
  execRaw(sql: string): void;
  queryAll(sql: string, params?: unknown[]): Record<string, unknown>[];
  queryOne(sql: string, params?: unknown[]): Record<string, unknown> | null;
  runStmt(sql: string, params?: unknown[]): number;
  persistSqlJs(): void;
  insertAuditStmt(adminUserId: string, action: string, targetType: string, targetId: string, details: unknown): void;
  createNotificationInternal(userId: string, title: string, message: string, category: string): void;
}

function makeId(prefix: string): string {
  return `${prefix}_${generateToken(8)}`;
}

export const EXTENDED_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id TEXT PRIMARY KEY,
    coupon_id TEXT NOT NULL,
    coupon_code TEXT NOT NULL,
    user_id TEXT NOT NULL,
    payment_id TEXT,
    plan_id TEXT,
    duration_id TEXT,
    discount_cents INTEGER NOT NULL DEFAULT 0,
    order_total_cents INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_cpn_redemptions_user ON coupon_redemptions(coupon_id, user_id);

  CREATE TABLE IF NOT EXISTS affiliates (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    referral_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    commission_type TEXT NOT NULL DEFAULT 'percent',
    first_commission_rate REAL NOT NULL DEFAULT 20,
    renewal_commission_rate REAL NOT NULL DEFAULT 10,
    payout_method TEXT NOT NULL DEFAULT 'bank_transfer',
    payout_details_json TEXT NOT NULL DEFAULT '{}',
    notes TEXT NOT NULL DEFAULT '',
    approved_by TEXT,
    approved_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_affiliates_code ON affiliates(referral_code);

  CREATE TABLE IF NOT EXISTS affiliate_clicks (
    id TEXT PRIMARY KEY,
    affiliate_id TEXT NOT NULL,
    referral_code TEXT NOT NULL,
    ip_hash TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    landing_path TEXT NOT NULL DEFAULT '/',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_aff_clicks_aff ON affiliate_clicks(affiliate_id, created_at);

  CREATE TABLE IF NOT EXISTS affiliate_referrals (
    id TEXT PRIMARY KEY,
    affiliate_id TEXT NOT NULL,
    referred_user_id TEXT NOT NULL UNIQUE,
    referral_code TEXT NOT NULL,
    fraud_flag INTEGER NOT NULL DEFAULT 0,
    fraud_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (affiliate_id) REFERENCES affiliates(id) ON DELETE CASCADE,
    FOREIGN KEY (referred_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS affiliate_commissions (
    id TEXT PRIMARY KEY,
    affiliate_id TEXT NOT NULL,
    referral_id TEXT,
    referred_user_id TEXT NOT NULL,
    payment_id TEXT NOT NULL UNIQUE,
    subscription_id TEXT,
    commission_kind TEXT NOT NULL DEFAULT 'first_purchase',
    order_amount_cents INTEGER NOT NULL,
    commission_rate REAL NOT NULL,
    commission_amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'pending',
    payout_id TEXT,
    hold_until TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (affiliate_id) REFERENCES affiliates(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_aff_comm_aff ON affiliate_commissions(affiliate_id, status);

  CREATE TABLE IF NOT EXISTS affiliate_payouts (
    id TEXT PRIMARY KEY,
    affiliate_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    payout_method TEXT NOT NULL,
    payout_details_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'requested',
    transaction_reference TEXT NOT NULL DEFAULT '',
    admin_notes TEXT NOT NULL DEFAULT '',
    reviewed_by TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (affiliate_id) REFERENCES affiliates(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS affiliate_settings (
    id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1,
    auto_approve_affiliates INTEGER NOT NULL DEFAULT 0,
    commission_type TEXT NOT NULL DEFAULT 'percent',
    default_first_rate REAL NOT NULL DEFAULT 20,
    default_renewal_rate REAL NOT NULL DEFAULT 10,
    recurring_enabled INTEGER NOT NULL DEFAULT 1,
    min_payout_cents INTEGER NOT NULL DEFAULT 2500,
    hold_days INTEGER NOT NULL DEFAULT 14,
    cookie_days INTEGER NOT NULL DEFAULT 30,
    allow_self_referral INTEGER NOT NULL DEFAULT 0,
    per_plan_rates_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Infrastructure',
    amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    incurred_at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_webhooks (
    id TEXT PRIMARY KEY,
    provider_key TEXT NOT NULL,
    event_id TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    payment_id TEXT,
    merchant_trade_no TEXT,
    signature_valid INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL DEFAULT '{}',
    processed_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS website_domains (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    domain TEXT NOT NULL,
    verification_method TEXT NOT NULL DEFAULT 'dns_txt',
    verification_token TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unverified',
    verified_at TEXT,
    last_checked_at TEXT,
    last_error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, domain),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS website_scan_jobs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    target_url TEXT NOT NULL,
    hostname TEXT NOT NULL,
    scan_mode TEXT NOT NULL DEFAULT 'passive',
    domain_verified INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    progress_pct INTEGER NOT NULL DEFAULT 0,
    current_stage TEXT NOT NULL DEFAULT 'Queued',
    risk_score INTEGER NOT NULL DEFAULT 0,
    findings_count INTEGER NOT NULL DEFAULT 0,
    critical_count INTEGER NOT NULL DEFAULT 0,
    high_count INTEGER NOT NULL DEFAULT 0,
    medium_count INTEGER NOT NULL DEFAULT 0,
    low_count INTEGER NOT NULL DEFAULT 0,
    result_json TEXT NOT NULL DEFAULT '{}',
    error_message TEXT NOT NULL DEFAULT '',
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_web_scans_user ON website_scan_jobs(user_id, created_at);

  CREATE TABLE IF NOT EXISTS scanner_settings (
    id TEXT PRIMARY KEY,
    website_scanner_enabled INTEGER NOT NULL DEFAULT 1,
    passive_mode_allowed INTEGER NOT NULL DEFAULT 1,
    require_verification_for_deep INTEGER NOT NULL DEFAULT 1,
    max_crawl_pages INTEGER NOT NULL DEFAULT 10,
    request_timeout_ms INTEGER NOT NULL DEFAULT 8000,
    max_response_bytes INTEGER NOT NULL DEFAULT 2097152,
    user_agent TEXT NOT NULL DEFAULT 'AJK-CodeDoctor-SecurityScanner/1.0',
    allow_exposed_path_probe INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS branding_settings (
    slot_key TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    data_url TEXT NOT NULL,
    updated_by TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS branding_meta (
    id TEXT PRIMARY KEY,
    brand_name TEXT NOT NULL DEFAULT 'AJK CodeDoctor AI',
    tagline TEXT NOT NULL DEFAULT 'Code & Website Security Platform',
    footer_copyright TEXT NOT NULL DEFAULT '© 2026 AJK CodeDoctor AI. All Rights Reserved.',
    primary_accent_hex TEXT NOT NULL DEFAULT '#2563EB',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS website_content (
    id TEXT PRIMARY KEY,
    content_type TEXT NOT NULL DEFAULT 'slider',
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    cta_label TEXT NOT NULL DEFAULT '',
    cta_url TEXT NOT NULL DEFAULT '',
    image_data_url TEXT NOT NULL DEFAULT '',
    placement TEXT NOT NULL DEFAULT 'home_hero',
    sort_order INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    starts_at TEXT,
    ends_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS email_settings (
    id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 0,
    smtp_host TEXT NOT NULL DEFAULT '',
    smtp_port INTEGER NOT NULL DEFAULT 587,
    smtp_secure INTEGER NOT NULL DEFAULT 0,
    smtp_user TEXT NOT NULL DEFAULT '',
    encrypted_smtp_pass TEXT NOT NULL DEFAULT '',
    from_name TEXT NOT NULL DEFAULT 'AJK CodeDoctor AI',
    from_email TEXT NOT NULL DEFAULT 'noreply@ajkcodedoctor.example',
    reply_to TEXT NOT NULL DEFAULT '',
    templates_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS email_logs (
    id TEXT PRIMARY KEY,
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL,
    template_key TEXT NOT NULL DEFAULT 'custom',
    status TEXT NOT NULL,
    error_message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    key_prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    scopes_json TEXT NOT NULL DEFAULT '["scan","history"]',
    last_used_at TEXT,
    expires_at TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS security_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'INFO',
    user_id TEXT,
    ip_address TEXT NOT NULL DEFAULT '',
    target TEXT NOT NULL DEFAULT '',
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sec_events_date ON security_events(created_at);
`;

export function ensureAdditiveMigrations(db: DbAdapter): void {
  const existingCols = (table: string): Set<string> => {
    const rows = db.queryAll(`PRAGMA table_info(${table})`);
    return new Set(rows.map((r) => String(r.name)));
  };

  const addColIfMissing = (table: string, col: string, definition: string) => {
    const cols = existingCols(table);
    if (!cols.has(col)) {
      db.execRaw(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition}`);
    }
  };

  // Users
  addColIfMissing('users', 'deleted_at', 'TEXT');
  addColIfMissing('users', 'notification_prefs_json', "TEXT NOT NULL DEFAULT '{}'");
  addColIfMissing('users', 'referred_by_affiliate_id', 'TEXT');
  addColIfMissing('users', 'referral_code_used', 'TEXT');
  addColIfMissing('users', 'phone', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('users', 'company', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('users', 'admin_mfa_enabled', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('users', 'admin_mfa_secret_enc', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('users', 'last_login_ip', "TEXT NOT NULL DEFAULT ''");

  // Strict panel session separation & reauthentication tracking
  addColIfMissing('user_sessions', 'panel_scope', "TEXT NOT NULL DEFAULT 'user'");
  addColIfMissing('user_sessions', 'last_reauth_at', 'TEXT');

  // Make admin_audit_logs append-only (tamper-resistant)
  db.execRaw(`
    CREATE TRIGGER IF NOT EXISTS prevent_admin_audit_update
    BEFORE UPDATE ON admin_audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be modified.');
    END;
    CREATE TRIGGER IF NOT EXISTS prevent_admin_audit_delete
    BEFORE DELETE ON admin_audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be deleted.');
    END;
  `);

  // Projects (first-class project metadata, optional linked website URL, archive status)
  addColIfMissing('projects', 'description', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('projects', 'website_url', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('projects', 'status', "TEXT NOT NULL DEFAULT 'active'");

  // Coupons
  addColIfMissing('coupons', 'name', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('coupons', 'description', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('coupons', 'currency', "TEXT NOT NULL DEFAULT 'USD'");
  addColIfMissing('coupons', 'starts_at', 'TEXT');
  addColIfMissing('coupons', 'per_user_limit', 'INTEGER');
  addColIfMissing('coupons', 'first_purchase_only', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('coupons', 'applicable_plan_ids_json', "TEXT NOT NULL DEFAULT '[]'");
  addColIfMissing('coupons', 'applicable_duration_ids_json', "TEXT NOT NULL DEFAULT '[]'");
  addColIfMissing('coupons', 'min_purchase_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('coupons', 'max_discount_cents', 'INTEGER');

  // Payment Providers (Method Builder + Secrets)
  addColIfMissing('payment_providers', 'countries_json', "TEXT NOT NULL DEFAULT '[]'");
  addColIfMissing('payment_providers', 'currencies_json', 'TEXT NOT NULL DEFAULT \'["USD"]\'');
  addColIfMissing('payment_providers', 'min_amount_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('payment_providers', 'max_amount_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('payment_providers', 'fee_type', "TEXT NOT NULL DEFAULT 'none'");
  addColIfMissing('payment_providers', 'fee_value', 'REAL NOT NULL DEFAULT 0');
  addColIfMissing('payment_providers', 'logo_data_url', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('payment_providers', 'icon_data_url', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('payment_providers', 'checkout_description', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('payment_providers', 'required_fields_json', "TEXT NOT NULL DEFAULT '[]'");
  addColIfMissing('payment_providers', 'display_order', 'INTEGER NOT NULL DEFAULT 10');
  addColIfMissing('payment_providers', 'encrypted_secrets_json', "TEXT NOT NULL DEFAULT ''");

  // Payments
  addColIfMissing('payments', 'fee_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('payments', 'net_amount_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('payments', 'custom_fields_json', "TEXT NOT NULL DEFAULT '{}'");
  addColIfMissing('payments', 'checkout_url', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('payments', 'qr_content', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('payments', 'binance_prepay_id', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('payments', 'merchant_trade_no', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('payments', 'refunded_cents', 'INTEGER NOT NULL DEFAULT 0');

  // Software releases & logs
  addColIfMissing('software_releases', 'os_platform', "TEXT NOT NULL DEFAULT 'windows'");
  addColIfMissing('software_releases', 'artifacts_json', "TEXT NOT NULL DEFAULT '{}'");
  addColIfMissing('software_download_logs', 'os_platform', "TEXT NOT NULL DEFAULT 'windows'");
  addColIfMissing('software_download_logs', 'status', "TEXT NOT NULL DEFAULT 'success'");
  addColIfMissing('software_download_logs', 'error_message', "TEXT NOT NULL DEFAULT ''");

  // Package purchase type & download access entitlements
  addColIfMissing('plans', 'purchase_kind', "TEXT NOT NULL DEFAULT 'subscription'");
  addColIfMissing('plans', 'allowed_platforms_json', 'TEXT NOT NULL DEFAULT \'["*"]\'');
  addColIfMissing('plans', 'download_access_enabled', 'INTEGER NOT NULL DEFAULT 1');
  addColIfMissing('plans', 'max_release_version', "TEXT NOT NULL DEFAULT ''");

  // Run extended schema
  db.execRaw(EXTENDED_SCHEMA_SQL);

  // Additive columns for affiliate withdrawal limits, fees & idempotency
  addColIfMissing('affiliate_settings', 'max_payout_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('affiliate_settings', 'withdrawal_fee_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('affiliate_payouts', 'fee_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('affiliate_payouts', 'net_amount_cents', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('affiliate_payouts', 'idempotency_key', "TEXT NOT NULL DEFAULT ''");

  // Seed singleton defaults safely
  const now = new Date().toISOString();
  db.runStmt(
    `INSERT OR IGNORE INTO affiliate_settings (
      id, enabled, auto_approve_affiliates, commission_type, default_first_rate, default_renewal_rate,
      recurring_enabled, min_payout_cents, hold_days, cookie_days, allow_self_referral, per_plan_rates_json, updated_at
    ) VALUES ('default', 1, 0, 'percent', 20, 10, 1, 2500, 14, 30, 0, '{}', ?)`,
    [now]
  );

  db.runStmt(
    `INSERT OR IGNORE INTO scanner_settings (
      id, website_scanner_enabled, passive_mode_allowed, require_verification_for_deep,
      max_crawl_pages, request_timeout_ms, max_response_bytes, user_agent, allow_exposed_path_probe, updated_at
    ) VALUES ('default', 1, 1, 1, 10, 8000, 2097152, 'AJK-CodeDoctor-SecurityScanner/1.0', 1, ?)`,
    [now]
  );

  db.runStmt(
    `INSERT OR IGNORE INTO branding_meta (
      id, brand_name, tagline, footer_copyright, primary_accent_hex, updated_at
    ) VALUES ('default', 'AJK CodeDoctor AI', 'Code & Website Security Platform', '© 2026 AJK CodeDoctor AI. All Rights Reserved.', '#2563EB', ?)`,
    [now]
  );

  db.runStmt(
    `INSERT OR IGNORE INTO email_settings (
      id, enabled, smtp_host, smtp_port, smtp_secure, smtp_user, encrypted_smtp_pass,
      from_name, from_email, reply_to, templates_json, updated_at
    ) VALUES ('default', 0, '', 587, 0, '', '', 'AJK CodeDoctor AI', 'noreply@ajkcodedoctor.example', '', '{}', ?)`,
    [now]
  );

  // Seed Binance Pay Merchant provider (disabled until merchant configures keys)
  const hasBinance = db.queryOne("SELECT id FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
  if (!hasBinance) {
    db.runStmt(
      `INSERT INTO payment_providers (
        id, provider_key, display_name, provider_type, is_enabled, instructions_text,
        config_json, countries_json, currencies_json, min_amount_cents, max_amount_cents,
        fee_type, fee_value, checkout_description, required_fields_json, display_order, updated_at
      ) VALUES (?, 'binance_pay', 'Binance Pay (Official Crypto Checkout)', 'binance_pay', 0, ?, ?, '[]', '["USD","USDT","USDC","BNB","BTC","ETH"]', 100, 5000000, 'none', 0, ?, '[]', 2, ?)`,
      [
        'prov_binance_pay',
        'Pay securely via Binance Pay QR or Binance App checkout. Subscription activates automatically after signed Binance Pay webhook or server order reconciliation.',
        JSON.stringify({ environment: 'production', api_base_url: 'https://bpay.binanceapi.com', default_pay_currency: 'USDT', sandbox_mode: false }),
        'Instant crypto settlement via Binance Pay Merchant API v3.',
        now,
      ]
    );
  }

  // Seed default Website Content slider / announcement items if empty
  const hasContent = db.queryOne('SELECT id FROM website_content LIMIT 1');
  if (!hasContent) {
    db.runStmt(
      `INSERT INTO website_content (id, content_type, title, subtitle, cta_label, cta_url, placement, sort_order, is_active, created_at, updated_at)
       VALUES (?, 'slider', ?, ?, 'Start Security Scan', '/register', 'home_hero', 1, 1, ?, ?)`,
      [
        'wcnt_hero_1',
        'Deterministic Source Code & Website Security Auditing',
        'Inspect PHP, Laravel, Python, JS/TS, HTML/CSS codebases alongside authorized TLS, header, cookie, and exposure scans.',
        now,
        now,
      ]
    );
    db.runStmt(
      `INSERT INTO website_content (id, content_type, title, subtitle, cta_label, cta_url, placement, sort_order, is_active, created_at, updated_at)
       VALUES (?, 'announcement', ?, ?, 'Explore Plans', '/pricing', 'top_banner', 2, 1, ?, ?)`,
      [
        'wcnt_ann_1',
        'Multi-OS Desktop Software & Affiliate Partner Program Ready',
        'Windows, Linux, and macOS build configurations plus Binance Pay and automated affiliate commission tracking.',
        now,
        now,
      ]
    );
  }
}

export class PlatformExtensions {
  private readonly db: DbAdapter;

  constructor(db: DbAdapter) {
    this.db = db;
  }

  // =========================================================================
  // 1. Expenses, Accounting & Financial Reporting
  // =========================================================================

  listExpenses(): Record<string, unknown>[] {
    return this.db.queryAll('SELECT * FROM expenses ORDER BY incurred_at DESC, created_at DESC LIMIT 300');
  }

  upsertExpense(
    input: { id?: string; title: string; category?: string; amount_cents: number; currency?: string; incurred_at?: string; notes?: string },
    adminUserId: string
  ): Record<string, unknown> {
    const title = String(input.title || '').trim().slice(0, 140);
    const amountCents = Math.round(Number(input.amount_cents));
    if (!title) throw new Error('Expense title is required.');
    if (!Number.isFinite(amountCents) || amountCents < 0) throw new Error('Expense amount must be a non-negative integer in cents.');

    const now = new Date().toISOString();
    const existing = input.id ? this.db.queryOne('SELECT * FROM expenses WHERE id = ?', [input.id]) : null;
    const id = existing ? String(existing.id) : makeId('exp');

    this.db.runStmt(
      `INSERT OR REPLACE INTO expenses (id, title, category, amount_cents, currency, incurred_at, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        title,
        String(input.category || 'Infrastructure').trim().slice(0, 60),
        amountCents,
        String(input.currency || 'USD').trim().toUpperCase().slice(0, 10),
        input.incurred_at ? String(input.incurred_at).slice(0, 30) : now.slice(0, 10),
        String(input.notes || '').trim().slice(0, 500),
        existing ? String(existing.created_by || adminUserId) : adminUserId,
        existing ? String(existing.created_at) : now,
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'upsert_expense', 'expense', id, { title, amount_cents: amountCents });
    this.db.persistSqlJs();
    return this.db.queryOne('SELECT * FROM expenses WHERE id = ?', [id])!;
  }

  deleteExpense(expenseId: string, adminUserId: string): boolean {
    const changes = this.db.runStmt('DELETE FROM expenses WHERE id = ?', [expenseId]);
    if (changes > 0) {
      this.db.insertAuditStmt(adminUserId, 'delete_expense', 'expense', expenseId, {});
      this.db.persistSqlJs();
    }
    return changes > 0;
  }

  getAccountingOverview(): Record<string, unknown> {
    const grossRevenueCents = Number(
      this.db.queryOne("SELECT COALESCE(SUM(final_amount_cents), 0) AS s FROM payments WHERE status IN ('succeeded', 'refunded')")?.s ?? 0
    );
    const completedRevenueCents = Number(
      this.db.queryOne("SELECT COALESCE(SUM(final_amount_cents), 0) AS s FROM payments WHERE status = 'succeeded'")?.s ?? 0
    );
    const pendingPaymentsCents = Number(
      this.db.queryOne("SELECT COALESCE(SUM(final_amount_cents), 0) AS s FROM payments WHERE status = 'pending'")?.s ?? 0
    );
    const refundsTotalCents = Number(
      this.db.queryOne('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM refunds')?.s ?? 0
    );
    const processingFeesCents = Number(
      this.db.queryOne("SELECT COALESCE(SUM(fee_cents), 0) AS s FROM payments WHERE status = 'succeeded'")?.s ?? 0
    );
    const affiliateCommissionsCents = Number(
      this.db.queryOne(
        "SELECT COALESCE(SUM(commission_amount_cents), 0) AS s FROM affiliate_commissions WHERE status IN ('pending', 'approved', 'payable', 'paid')"
      )?.s ?? 0
    );
    const affiliatePaidCents = Number(
      this.db.queryOne("SELECT COALESCE(SUM(commission_amount_cents), 0) AS s FROM affiliate_commissions WHERE status = 'paid'")?.s ?? 0
    );
    const expensesTotalCents = Number(
      this.db.queryOne('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM expenses')?.s ?? 0
    );
    // Estimate AI cost only from real recorded tokens if logged, or 0 when unconfigured (never fabricated)
    const aiTokenRow = this.db.queryOne(
      "SELECT COALESCE(SUM(prompt_tokens), 0) AS pt, COALESCE(SUM(completion_tokens), 0) AS ct, COUNT(*) AS calls FROM ai_usage_logs WHERE status = 'success'"
    );
    const aiPromptTokens = Number(aiTokenRow?.pt ?? 0);
    const aiCompletionTokens = Number(aiTokenRow?.ct ?? 0);
    const aiCostCents = Number(
      this.db.queryOne("SELECT COALESCE(SUM(amount_cents), 0) AS s FROM expenses WHERE LOWER(category) = 'ai provider'")?.s ?? 0
    );
    const nonAiExpensesCents = expensesTotalCents - aiCostCents;
    const netProfitCents = grossRevenueCents - refundsTotalCents - processingFeesCents - affiliateCommissionsCents - expensesTotalCents;

    const byProvider = this.db.queryAll(
      `SELECT provider_key, COUNT(*) AS order_count,
              COALESCE(SUM(CASE WHEN status = 'succeeded' THEN final_amount_cents ELSE 0 END), 0) AS revenue_cents,
              COALESCE(SUM(CASE WHEN status = 'succeeded' THEN fee_cents ELSE 0 END), 0) AS fees_cents
       FROM payments GROUP BY provider_key ORDER BY revenue_cents DESC`
    );

    const byPlan = this.db.queryAll(
      `SELECT p.name AS plan_name, p.slug AS plan_slug, COUNT(*) AS order_count,
              COALESCE(SUM(CASE WHEN py.status = 'succeeded' THEN py.final_amount_cents ELSE 0 END), 0) AS revenue_cents
       FROM payments py JOIN plans p ON p.id = py.plan_id
       GROUP BY p.id ORDER BY revenue_cents DESC`
    );

    const monthlyBreakdown = this.db.queryAll(
      `SELECT SUBSTR(created_at, 1, 7) AS month,
              COALESCE(SUM(CASE WHEN status = 'succeeded' THEN final_amount_cents ELSE 0 END), 0) AS revenue_cents,
              COALESCE(SUM(CASE WHEN status = 'refunded' THEN final_amount_cents ELSE 0 END), 0) AS refunded_cents,
              COALESCE(SUM(CASE WHEN status = 'succeeded' THEN fee_cents ELSE 0 END), 0) AS fees_cents,
              COUNT(*) AS total_orders
       FROM payments
       GROUP BY SUBSTR(created_at, 1, 7)
       ORDER BY month DESC LIMIT 12`
    );

    return {
      gross_revenue_cents: grossRevenueCents,
      completed_revenue_cents: completedRevenueCents,
      pending_payments_cents: pendingPaymentsCents,
      refunds_total_cents: refundsTotalCents,
      processing_fees_cents: processingFeesCents,
      affiliate_commissions_cents: affiliateCommissionsCents,
      affiliate_paid_cents: affiliatePaidCents,
      ai_provider_cost_cents: aiCostCents,
      other_expenses_cents: nonAiExpensesCents,
      expenses_total_cents: expensesTotalCents,
      net_profit_cents: netProfitCents,
      ai_prompt_tokens: aiPromptTokens,
      ai_completion_tokens: aiCompletionTokens,
      ai_calls_success: Number(aiTokenRow?.calls ?? 0),
      by_provider: byProvider,
      by_plan: byPlan,
      monthly_breakdown: monthlyBreakdown,
    };
  }

  listInvoicesAdmin(): Record<string, unknown>[] {
    return this.db.queryAll(
      `SELECT i.*, u.email AS user_email, u.full_name AS user_name
       FROM invoices i LEFT JOIN users u ON u.id = i.user_id
       ORDER BY i.issued_at DESC LIMIT 300`
    );
  }

  listRefundsAdmin(): Record<string, unknown>[] {
    return this.db.queryAll(
      `SELECT r.*, u.email AS user_email
       FROM refunds r LEFT JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC LIMIT 200`
    );
  }

  listSubscriptionsAdmin(): Record<string, unknown>[] {
    return this.db.queryAll(
      `SELECT s.*, p.slug AS plan_slug, p.name AS plan_name, d.label AS duration_label, d.months,
              u.email AS user_email, u.full_name AS user_name
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       JOIN billing_durations d ON d.id = s.duration_id
       JOIN users u ON u.id = s.user_id
       ORDER BY s.created_at DESC LIMIT 300`
    );
  }

  // =========================================================================
  // 2. Coupons Redemptions & Analytics
  // =========================================================================

  getUserCouponRedemptionCount(couponId: string, userId: string): number {
    return Number(
      this.db.queryOne('SELECT COUNT(*) AS c FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?', [
        couponId,
        userId,
      ])?.c ?? 0
    );
  }

  hasUserPriorPaidPurchase(userId: string): boolean {
    const row = this.db.queryOne(
      "SELECT id FROM payments WHERE user_id = ? AND status = 'succeeded' AND final_amount_cents > 0 LIMIT 1",
      [userId]
    );
    return Boolean(row);
  }

  recordCouponRedemption(input: {
    coupon_id: string;
    coupon_code: string;
    user_id: string;
    payment_id: string;
    plan_id: string;
    duration_id: string;
    discount_cents: number;
    order_total_cents: number;
  }): void {
    const existing = this.db.queryOne('SELECT id FROM coupon_redemptions WHERE payment_id = ?', [input.payment_id]);
    if (existing) return;
    this.db.runStmt(
      `INSERT INTO coupon_redemptions (
        id, coupon_id, coupon_code, user_id, payment_id, plan_id, duration_id, discount_cents, order_total_cents, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('cpnr'),
        input.coupon_id,
        input.coupon_code.toUpperCase(),
        input.user_id,
        input.payment_id,
        input.plan_id,
        input.duration_id,
        input.discount_cents,
        input.order_total_cents,
        new Date().toISOString(),
      ]
    );
  }

  getCouponAnalytics(): Record<string, unknown>[] {
    return this.db.queryAll(
      `SELECT c.*,
              COUNT(r.id) AS verified_redemptions,
              COALESCE(SUM(r.discount_cents), 0) AS total_discount_given_cents,
              COALESCE(SUM(r.order_total_cents), 0) AS revenue_generated_cents
       FROM coupons c
       LEFT JOIN coupon_redemptions r ON r.coupon_id = c.id
       GROUP BY c.id
       ORDER BY c.created_at DESC`
    );
  }

  // =========================================================================
  // 3. Affiliate Marketing System (Integrated with users, payments, refunds)
  // =========================================================================

  getAffiliateSettings(): Record<string, unknown> {
    const row = this.db.queryOne("SELECT * FROM affiliate_settings WHERE id = 'default' LIMIT 1");
    if (!row) {
      return {
        enabled: true,
        auto_approve_affiliates: false,
        commission_type: 'percent',
        default_first_rate: 20,
        default_renewal_rate: 10,
        recurring_enabled: true,
        min_payout_cents: 2500,
        max_payout_cents: 0,
        withdrawal_fee_cents: 0,
        hold_days: 14,
        cookie_days: 30,
        allow_self_referral: false,
        per_plan_rates: {},
      };
    }
    let perPlan: Record<string, number> = {};
    try {
      perPlan = JSON.parse(String(row.per_plan_rates_json || '{}'));
    } catch {
      perPlan = {};
    }
    return {
      enabled: Boolean(row.enabled),
      auto_approve_affiliates: Boolean(row.auto_approve_affiliates),
      commission_type: String(row.commission_type) === 'fixed' ? 'fixed' : 'percent',
      default_first_rate: Number(row.default_first_rate ?? 20),
      default_renewal_rate: Number(row.default_renewal_rate ?? 10),
      recurring_enabled: Boolean(row.recurring_enabled),
      min_payout_cents: Number(row.min_payout_cents ?? 2500),
      max_payout_cents: Number(row.max_payout_cents ?? 0),
      withdrawal_fee_cents: Number(row.withdrawal_fee_cents ?? 0),
      hold_days: Number(row.hold_days ?? 14),
      cookie_days: Number(row.cookie_days ?? 30),
      allow_self_referral: Boolean(row.allow_self_referral),
      per_plan_rates: perPlan,
      updated_at: String(row.updated_at),
    };
  }

  updateAffiliateSettings(patch: Record<string, unknown>, adminUserId: string): Record<string, unknown> {
    const cur = this.getAffiliateSettings();
    const now = new Date().toISOString();
    const nextCommissionType =
      patch.commission_type === 'fixed'
        ? 'fixed'
        : patch.commission_type === 'percent'
          ? 'percent'
          : String(cur.commission_type) === 'fixed'
            ? 'fixed'
            : 'percent';
    const maxRateCap = nextCommissionType === 'fixed' ? 10000 : 100;
    const nextFirst =
      patch.default_first_rate !== undefined
        ? Math.max(0, Math.min(maxRateCap, Number(patch.default_first_rate)))
        : Number(cur.default_first_rate);
    const nextRenewal =
      patch.default_renewal_rate !== undefined
        ? Math.max(0, Math.min(maxRateCap, Number(patch.default_renewal_rate)))
        : Number(cur.default_renewal_rate);
    const minPayout = patch.min_payout_cents !== undefined ? Math.max(0, Math.round(Number(patch.min_payout_cents))) : Number(cur.min_payout_cents);
    const maxPayout = patch.max_payout_cents !== undefined ? Math.max(0, Math.round(Number(patch.max_payout_cents))) : Number(cur.max_payout_cents ?? 0);
    const withdrawalFee = patch.withdrawal_fee_cents !== undefined ? Math.max(0, Math.round(Number(patch.withdrawal_fee_cents))) : Number(cur.withdrawal_fee_cents ?? 0);
    const holdDays = patch.hold_days !== undefined ? Math.max(0, Math.min(90, Math.round(Number(patch.hold_days)))) : Number(cur.hold_days);
    const cookieDays = patch.cookie_days !== undefined ? Math.max(1, Math.min(365, Math.round(Number(patch.cookie_days)))) : Number(cur.cookie_days);

    const sanitizedPerPlan: Record<string, number> = {};
    const rawPerPlan =
      patch.per_plan_rates !== undefined && patch.per_plan_rates && typeof patch.per_plan_rates === 'object'
        ? (patch.per_plan_rates as Record<string, unknown>)
        : ((cur.per_plan_rates || {}) as Record<string, unknown>);
    for (const [rawSlug, rawVal] of Object.entries(rawPerPlan)) {
      const slug = String(rawSlug || '').trim().toLowerCase();
      if (!/^[a-z0-9_-]{1,60}$/.test(slug)) continue;
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
      const num = Number(rawVal);
      if (Number.isFinite(num) && num >= 0) {
        sanitizedPerPlan[slug] = Math.min(maxRateCap, Number(num.toFixed(2)));
      }
    }
    const perPlanJson = JSON.stringify(sanitizedPerPlan);

    this.db.runStmt(
      `INSERT OR REPLACE INTO affiliate_settings (
        id, enabled, auto_approve_affiliates, commission_type, default_first_rate, default_renewal_rate,
        recurring_enabled, min_payout_cents, max_payout_cents, withdrawal_fee_cents, hold_days, cookie_days, allow_self_referral, per_plan_rates_json, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        (patch.enabled !== undefined ? Boolean(patch.enabled) : Boolean(cur.enabled)) ? 1 : 0,
        (patch.auto_approve_affiliates !== undefined ? Boolean(patch.auto_approve_affiliates) : Boolean(cur.auto_approve_affiliates)) ? 1 : 0,
        nextCommissionType,
        nextFirst,
        nextRenewal,
        (patch.recurring_enabled !== undefined ? Boolean(patch.recurring_enabled) : Boolean(cur.recurring_enabled)) ? 1 : 0,
        minPayout,
        maxPayout,
        withdrawalFee,
        holdDays,
        cookieDays,
        (patch.allow_self_referral !== undefined ? Boolean(patch.allow_self_referral) : Boolean(cur.allow_self_referral)) ? 1 : 0,
        perPlanJson,
        now,
      ]
    );

    // Sync existing affiliates using default rates unless overridden individually
    if (patch.sync_all_affiliates === true) {
      this.db.runStmt(
        'UPDATE affiliates SET commission_type = ?, first_commission_rate = ?, renewal_commission_rate = ?, updated_at = ?',
        [nextCommissionType, nextFirst, nextRenewal, now]
      );
    } else {
      if (nextFirst !== Number(cur.default_first_rate)) {
        this.db.runStmt(
          'UPDATE affiliates SET first_commission_rate = ?, updated_at = ? WHERE first_commission_rate = ?',
          [nextFirst, now, Number(cur.default_first_rate)]
        );
      }
      if (nextRenewal !== Number(cur.default_renewal_rate)) {
        this.db.runStmt(
          'UPDATE affiliates SET renewal_commission_rate = ?, updated_at = ? WHERE renewal_commission_rate = ?',
          [nextRenewal, now, Number(cur.default_renewal_rate)]
        );
      }
      if (nextCommissionType !== String(cur.commission_type)) {
        this.db.runStmt(
          'UPDATE affiliates SET commission_type = ?, updated_at = ? WHERE commission_type = ?',
          [nextCommissionType, now, String(cur.commission_type)]
        );
      }
    }

    this.db.insertAuditStmt(adminUserId, 'update_affiliate_settings', 'affiliate_settings', 'default', patch);
    this.db.persistSqlJs();
    return this.getAffiliateSettings();
  }

  private listPackageCommissionRates(settings: Record<string, unknown>, partnerAffiliate?: Record<string, unknown> | null): Record<string, unknown>[] {
    const perPlanRates = (settings.per_plan_rates || {}) as Record<string, number>;
    const commType = String(partnerAffiliate?.commission_type || settings.commission_type || 'percent') === 'fixed' ? 'fixed' : 'percent';
    const defaultFirst = Number(partnerAffiliate?.first_commission_rate ?? settings.default_first_rate ?? 20);
    const defaultRenewal = Number(partnerAffiliate?.renewal_commission_rate ?? settings.default_renewal_rate ?? 10);
    const recurringEnabled = Boolean(settings.recurring_enabled);

    const plans = this.db.queryAll(
      'SELECT id, slug, name, is_free FROM plans WHERE is_active = 1 AND is_archived = 0 ORDER BY sort_order ASC, created_at ASC'
    );
    return plans
      .filter((p) => !Boolean(p.is_free))
      .map((p) => {
        const slug = String(p.slug || '');
        const hasOverride = typeof perPlanRates[slug] === 'number' && Number.isFinite(perPlanRates[slug]);
        return {
          plan_id: String(p.id),
          plan_slug: slug,
          plan_name: String(p.name || slug),
          commission_type: commType,
          first_rate: hasOverride ? Number(perPlanRates[slug]) : defaultFirst,
          renewal_rate: recurringEnabled ? defaultRenewal : 0,
          has_override: hasOverride,
        };
      });
  }

  private listEnabledWithdrawalGateways(): Record<string, unknown>[] {
    try {
      const gwRows = this.db.queryAll(
        "SELECT * FROM finance_gateways WHERE kind = 'withdrawal' AND is_enabled = 1 ORDER BY display_order ASC, name ASC"
      );
      return gwRows.map((row) => {
        const id = String(row.id);
        const fieldRows = this.db.queryAll(
          'SELECT * FROM finance_gateway_fields WHERE gateway_id = ? AND is_enabled = 1 ORDER BY display_order ASC, field_key ASC',
          [id]
        );
        const fields = fieldRows.map((f) => {
          let options: string[] = [];
          try {
            const p = JSON.parse(String(f.options_json || '[]'));
            if (Array.isArray(p)) options = p.map(String);
          } catch {
            options = [];
          }
          return {
            id: String(f.id),
            gateway_id: String(f.gateway_id),
            field_key: String(f.field_key),
            field_label: String(f.field_label),
            field_type: String(f.field_type || 'text'),
            placeholder: String(f.placeholder || ''),
            help_text: String(f.help_text || ''),
            default_value: String(f.default_value || ''),
            options,
            is_required: Boolean(f.is_required),
            min_length: f.min_length === null || f.min_length === undefined ? null : Number(f.min_length),
            max_length: f.max_length === null || f.max_length === undefined ? null : Number(f.max_length),
            min_value: f.min_value === null || f.min_value === undefined ? null : Number(f.min_value),
            max_value: f.max_value === null || f.max_value === undefined ? null : Number(f.max_value),
            accepted_formats: String(f.accepted_formats || ''),
            max_file_bytes: Number(f.max_file_bytes || 5 * 1024 * 1024),
            display_order: Number(f.display_order || 0),
            is_enabled: Boolean(f.is_enabled),
          };
        });
        return {
          id,
          kind: 'withdrawal',
          slug: String(row.slug || id),
          name: String(row.name),
          logo_data_url: String(row.logo_data_url || ''),
          country: String(row.country || 'Global'),
          currency_name: String(row.currency_name || 'US Dollar'),
          currency_code: String(row.currency_code || 'USD'),
          base_currency: String(row.base_currency || 'USD'),
          exchange_rate: Number(row.exchange_rate || 1),
          rate_direction: String(row.rate_direction || 'base_to_gateway') === 'gateway_to_base' ? 'gateway_to_base' : 'base_to_gateway',
          decimal_precision: Number(row.decimal_precision ?? 2),
          rate_source: row.rate_source === 'api' ? 'api' : 'manual',
          rate_updated_at: String(row.rate_updated_at || row.updated_at || ''),
          is_default_currency: Boolean(row.is_default_currency),
          min_amount: Number(row.min_amount ?? 0),
          max_amount: Number(row.max_amount ?? 10000),
          fee_fixed_enabled: Boolean(row.fee_fixed_enabled),
          fee_fixed_amount: Number(row.fee_fixed_amount ?? 0),
          fee_percent_enabled: Boolean(row.fee_percent_enabled),
          fee_percent_rate: Number(row.fee_percent_rate ?? 0),
          fee_direction: row.fee_direction === 'deduct' ? 'deduct' : 'add',
          instructions_html_safe: String(row.instructions_html_safe || ''),
          display_order: Number(row.display_order ?? 0),
          is_enabled: true,
          fields,
        };
      });
    } catch {
      return [];
    }
  }

  getAffiliateByUserId(userId: string): Record<string, unknown> | null {
    return this.db.queryOne(
      `SELECT a.*, u.email, u.full_name
       FROM affiliates a JOIN users u ON u.id = a.user_id
       WHERE a.user_id = ? LIMIT 1`,
      [userId]
    );
  }

  getAffiliateByCode(codeRaw: string): Record<string, unknown> | null {
    const clean = codeRaw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean) return null;
    return this.db.queryOne(
      `SELECT a.*, u.email, u.full_name, u.status AS user_status
       FROM affiliates a JOIN users u ON u.id = a.user_id
       WHERE UPPER(a.referral_code) = ? LIMIT 1`,
      [clean]
    );
  }

  applyForAffiliate(
    userId: string,
    input: { preferred_code?: string; payout_method?: string; payout_details?: Record<string, unknown>; notes?: string }
  ): Record<string, unknown> {
    const settings = this.getAffiliateSettings();
    if (!settings.enabled) throw new Error('Affiliate program is currently disabled by the administrator.');
    const user = this.db.queryOne('SELECT id, email, full_name, status, deleted_at FROM users WHERE id = ?', [userId]);
    if (!user || user.deleted_at || String(user.status) !== 'active') {
      throw new Error('Only active accounts can join the affiliate program.');
    }
    const existing = this.getAffiliateByUserId(userId);
    const now = new Date().toISOString();
    if (existing) {
      let updatedCode = String(existing.referral_code);
      if (input.preferred_code && input.preferred_code.trim()) {
        const cleanPref = input.preferred_code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
        if (cleanPref.length >= 3 && cleanPref !== updatedCode) {
          const taken = this.getAffiliateByCode(cleanPref);
          if (taken && String(taken.id) !== String(existing.id)) {
            throw new Error(`Referral code "${cleanPref}" is already in use by another affiliate.`);
          }
          this.db.runStmt(
            'UPDATE affiliates SET referral_code = ?, updated_at = ? WHERE id = ?',
            [cleanPref, now, String(existing.id)]
          );
          updatedCode = cleanPref;
        }
      }
      if (input.payout_method || input.payout_details) {
        this.db.runStmt(
          'UPDATE affiliates SET payout_method = ?, payout_details_json = ?, updated_at = ? WHERE id = ?',
          [
            String(input.payout_method || existing.payout_method || 'bank_transfer').slice(0, 60),
            JSON.stringify(input.payout_details ?? JSON.parse(String(existing.payout_details_json || '{}'))),
            now,
            String(existing.id),
          ]
        );
      }
      this.db.persistSqlJs();
      return this.getAffiliateByUserId(userId)!;
    }

    let desired = '';
    if (input.preferred_code && input.preferred_code.trim()) {
      desired = input.preferred_code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    }
    if (!desired || desired.length < 3) {
      const nameClean = String(user.full_name || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
      const emailPrefix = String(user.email || '').split('@')[0].trim().replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
      desired = (nameClean.length >= 3 ? nameClean : emailPrefix || 'PARTNER').slice(0, 24);
      if (desired.length < 3) desired = `USER_${desired || 'PARTNER'}`;
    }

    let code = desired;
    let counter = 1;
    while (this.getAffiliateByCode(code)) {
      counter++;
      code = `${desired.slice(0, 26)}_${counter}`;
    }

    const autoApprove = Boolean(settings.auto_approve_affiliates);
    const affId = makeId('aff');
    this.db.runStmt(
      `INSERT INTO affiliates (
        id, user_id, referral_code, status, commission_type, first_commission_rate, renewal_commission_rate,
        payout_method, payout_details_json, notes, approved_by, approved_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        affId,
        userId,
        code,
        autoApprove ? 'approved' : 'pending',
        String(settings.commission_type || 'percent'),
        Number(settings.default_first_rate ?? 20),
        Number(settings.default_renewal_rate ?? 10),
        String(input.payout_method || 'bank_transfer').slice(0, 60),
        JSON.stringify(input.payout_details ?? {}),
        String(input.notes || '').slice(0, 400),
        autoApprove ? 'auto' : null,
        autoApprove ? now : null,
        now,
        now,
      ]
    );
    this.db.createNotificationInternal(
      userId,
      autoApprove ? 'Affiliate Account Approved' : 'Affiliate Application Submitted',
      autoApprove
        ? `Your affiliate referral code ${code} is active.`
        : `Your affiliate application (${code}) is pending administrator review.`,
      'affiliate'
    );
    this.db.persistSqlJs();
    return this.getAffiliateByUserId(userId)!;
  }

  updateAffiliateReferralCode(userId: string, newCodeRaw: string): Record<string, unknown> {
    const aff = this.getAffiliateByUserId(userId);
    if (!aff) throw new Error('Affiliate profile not found.');

    const clean = String(newCodeRaw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    if (clean.length < 3) {
      throw new Error('Referral code must be at least 3 characters (letters, numbers, hyphens, or underscores).');
    }

    const existing = this.getAffiliateByCode(clean);
    if (existing && String(existing.id) !== String(aff.id)) {
      throw new Error(`Referral code "${clean}" is already in use by another affiliate.`);
    }

    const oldCode = String(aff.referral_code);
    if (oldCode === clean) {
      return aff;
    }

    const now = new Date().toISOString();
    this.db.runStmt(
      'UPDATE affiliates SET referral_code = ?, updated_at = ? WHERE id = ?',
      [clean, now, String(aff.id)]
    );
    this.db.runStmt(
      'UPDATE affiliate_clicks SET referral_code = ? WHERE affiliate_id = ? AND referral_code = ?',
      [clean, String(aff.id), oldCode]
    );
    this.db.runStmt(
      'UPDATE affiliate_referrals SET referral_code = ? WHERE affiliate_id = ? AND referral_code = ?',
      [clean, String(aff.id), oldCode]
    );
    this.db.persistSqlJs();
    return this.getAffiliateByUserId(userId)!;
  }

  recordAffiliateClick(referralCode: string, ipAddress: string, userAgent: string, landingPath = '/'): { recorded: boolean } {
    const settings = this.getAffiliateSettings();
    if (!settings.enabled) return { recorded: false };
    const aff = this.getAffiliateByCode(referralCode);
    if (!aff || String(aff.status) !== 'approved') return { recorded: false };
    this.db.runStmt(
      `INSERT INTO affiliate_clicks (id, affiliate_id, referral_code, ip_hash, user_agent, landing_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('aclk'),
        String(aff.id),
        String(aff.referral_code),
        hashToken(ipAddress || 'unknown').slice(0, 24),
        userAgent.slice(0, 180),
        landingPath.slice(0, 180),
        new Date().toISOString(),
      ]
    );
    this.db.persistSqlJs();
    return { recorded: true };
  }

  applyReferralAttribution(referredUserId: string, referralCodeRaw: string): { linked: boolean; reason?: string } {
    const settings = this.getAffiliateSettings();
    if (!settings.enabled) return { linked: false, reason: 'Affiliate program disabled' };
    const aff = this.getAffiliateByCode(referralCodeRaw);
    if (!aff || String(aff.status) !== 'approved' || String(aff.user_status) !== 'active') {
      return { linked: false, reason: 'Referral code invalid or affiliate inactive' };
    }
    const existing = this.db.queryOne('SELECT id FROM affiliate_referrals WHERE referred_user_id = ?', [referredUserId]);
    if (existing) return { linked: false, reason: 'User already attributed' };

    const isSelf = String(aff.user_id) === referredUserId;
    if (isSelf && !settings.allow_self_referral) {
      return { linked: false, reason: 'Self-referral is prohibited' };
    }

    const now = new Date().toISOString();
    const refId = makeId('aref');
    this.db.runStmt(
      `INSERT INTO affiliate_referrals (id, affiliate_id, referred_user_id, referral_code, fraud_flag, fraud_reason, created_at)
       VALUES (?, ?, ?, ?, 0, '', ?)`,
      [refId, String(aff.id), referredUserId, String(aff.referral_code), now]
    );
    this.db.runStmt('UPDATE users SET referred_by_affiliate_id = ?, referral_code_used = ? WHERE id = ?', [
      String(aff.id),
      String(aff.referral_code),
      referredUserId,
    ]);
    this.db.persistSqlJs();
    return { linked: true };
  }

  onPaymentSucceededForAffiliate(payment: Record<string, unknown>): void {
    const settings = this.getAffiliateSettings();
    if (!settings.enabled) return;
    const userId = String(payment.user_id || '');
    const paymentId = String(payment.id || '');
    const orderAmountCents = Number(payment.final_amount_cents || 0);
    if (!userId || !paymentId || orderAmountCents <= 0) return;

    const existingComm = this.db.queryOne('SELECT id FROM affiliate_commissions WHERE payment_id = ?', [paymentId]);
    if (existingComm) return;

    const referral = this.db.queryOne('SELECT * FROM affiliate_referrals WHERE referred_user_id = ? LIMIT 1', [userId]);
    if (!referral || Boolean(referral.fraud_flag)) return;

    const aff = this.db.queryOne('SELECT * FROM affiliates WHERE id = ? LIMIT 1', [String(referral.affiliate_id)]);
    if (!aff || String(aff.status) !== 'approved') return;
    if (String(aff.user_id) === userId && !settings.allow_self_referral) return;

    const priorCommCount = Number(
      this.db.queryOne(
        "SELECT COUNT(*) AS c FROM affiliate_commissions WHERE referred_user_id = ? AND status != 'reversed' AND status != 'rejected'",
        [userId]
      )?.c ?? 0
    );
    const isRenewal = priorCommCount > 0;
    if (isRenewal && !settings.recurring_enabled) return;

    // Check per-plan override first if set
    const plan = this.db.queryOne('SELECT slug FROM plans WHERE id = ?', [String(payment.plan_id || '')]);
    const perPlanRates = (settings.per_plan_rates || {}) as Record<string, number>;
    const rate =
      !isRenewal && plan && typeof perPlanRates[String(plan.slug)] === 'number'
        ? Number(perPlanRates[String(plan.slug)])
        : isRenewal
          ? Number(aff.renewal_commission_rate ?? settings.default_renewal_rate ?? 10)
          : Number(aff.first_commission_rate ?? settings.default_first_rate ?? 20);

    const commCents =
      String(aff.commission_type) === 'fixed'
        ? Math.min(orderAmountCents, Math.round(rate * 100))
        : Math.round((orderAmountCents * rate) / 100);
    if (commCents <= 0) return;

    const holdDays = Number(settings.hold_days ?? 14);
    const nowDate = new Date();
    const now = nowDate.toISOString();
    const holdUntil = holdDays > 0 ? new Date(nowDate.getTime() + holdDays * 86400_000).toISOString() : now;
    const status = holdDays > 0 ? 'pending' : 'payable';

    this.db.runStmt(
      `INSERT INTO affiliate_commissions (
        id, affiliate_id, referral_id, referred_user_id, payment_id, subscription_id, commission_kind,
        order_amount_cents, commission_rate, commission_amount_cents, currency, status, hold_until, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('acmm'),
        String(aff.id),
        String(referral.id),
        userId,
        paymentId,
        payment.subscription_id ? String(payment.subscription_id) : null,
        isRenewal ? 'renewal' : 'first_purchase',
        orderAmountCents,
        rate,
        commCents,
        String(payment.currency || 'USD'),
        status,
        holdUntil,
        isRenewal ? 'Recurring subscription renewal commission' : 'First qualified subscription commission',
        now,
        now,
      ]
    );
    this.db.createNotificationInternal(
      String(aff.user_id),
      'New Affiliate Commission Earned',
      `Commission of $${(commCents / 100).toFixed(2)} recorded (${status}).`,
      'affiliate'
    );
  }

  onPaymentRefundedForAffiliate(paymentId: string, reason: string): void {
    const comm = this.db.queryOne('SELECT * FROM affiliate_commissions WHERE payment_id = ?', [paymentId]);
    if (!comm) return;
    if (String(comm.status) === 'reversed') return;
    const now = new Date().toISOString();
    this.db.runStmt(
      "UPDATE affiliate_commissions SET status = 'reversed', notes = ?, updated_at = ? WHERE id = ?",
      [`Reversed due to payment refund: ${reason}`.slice(0, 300), now, String(comm.id)]
    );
    const aff = this.db.queryOne('SELECT user_id FROM affiliates WHERE id = ?', [String(comm.affiliate_id)]);
    if (aff) {
      this.db.createNotificationInternal(
        String(aff.user_id),
        'Affiliate Commission Reversed',
        `Commission $${(Number(comm.commission_amount_cents) / 100).toFixed(2)} was reversed because the underlying payment was refunded.`,
        'affiliate'
      );
    }
  }

  getAffiliateDashboard(userId: string, detectedOrigin?: string): Record<string, unknown> {
    const settings = this.getAffiliateSettings();
    const withdrawalGateways = this.listEnabledWithdrawalGateways();
    const aff = this.getAffiliateByUserId(userId);
    const packageRates = this.listPackageCommissionRates(settings, aff);
    if (!aff) {
      return {
        enrolled: false,
        settings,
        detected_base_url: detectedOrigin || '',
        referral_base_url: detectedOrigin ? `${detectedOrigin}/?ref=` : '',
        package_rates: packageRates,
        withdrawal_gateways: withdrawalGateways,
        affiliate: null,
        stats: null,
        referrals: [],
        package_earnings: [],
        commissions: [],
        payouts: [],
      };
    }

    const affId = String(aff.id);
    // Auto-mature held commissions whose hold_until has passed
    const now = new Date().toISOString();
    this.db.runStmt(
      "UPDATE affiliate_commissions SET status = 'payable', updated_at = ? WHERE affiliate_id = ? AND status = 'pending' AND hold_until IS NOT NULL AND hold_until <= ?",
      [now, affId, now]
    );

    const clicks = Number(this.db.queryOne('SELECT COUNT(*) AS c FROM affiliate_clicks WHERE affiliate_id = ?', [affId])?.c ?? 0);
    const referralsCount = Number(
      this.db.queryOne('SELECT COUNT(*) AS c FROM affiliate_referrals WHERE affiliate_id = ? AND fraud_flag = 0', [affId])?.c ?? 0
    );
    const convertedCount = Number(
      this.db.queryOne(
        "SELECT COUNT(DISTINCT referred_user_id) AS c FROM affiliate_commissions WHERE affiliate_id = ? AND status NOT IN ('reversed', 'rejected')",
        [affId]
      )?.c ?? 0
    );
    const accountOnlyCount = Math.max(0, referralsCount - convertedCount);

    const sums = this.db.queryOne(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'pending' THEN commission_amount_cents ELSE 0 END), 0) AS pending_cents,
         COALESCE(SUM(CASE WHEN status IN ('approved', 'payable') THEN commission_amount_cents ELSE 0 END), 0) AS payable_cents,
         COALESCE(SUM(CASE WHEN status = 'paid' THEN commission_amount_cents ELSE 0 END), 0) AS paid_cents,
         COALESCE(SUM(CASE WHEN status = 'reversed' THEN commission_amount_cents ELSE 0 END), 0) AS reversed_cents
       FROM affiliate_commissions WHERE affiliate_id = ?`,
      [affId]
    );

    const pendingPayoutReqCents = Number(
      this.db.queryOne(
        "SELECT COALESCE(SUM(amount_cents), 0) AS s FROM affiliate_payouts WHERE affiliate_id = ? AND status IN ('requested', 'approved')",
        [affId]
      )?.s ?? 0
    );

    const pendingCents = Number(sums?.pending_cents ?? 0);
    const payableCents = Number(sums?.payable_cents ?? 0);
    const paidCents = Number(sums?.paid_cents ?? 0);
    const reversedCents = Number(sums?.reversed_cents ?? 0);
    const availableForPayoutCents = Math.max(0, payableCents - pendingPayoutReqCents);

    const commissions = this.db.queryAll(
      `SELECT c.*, u.email AS referred_user_email, u.full_name AS referred_user_name,
              pl.name AS plan_name, pl.slug AS plan_slug
       FROM affiliate_commissions c
       LEFT JOIN users u ON u.id = c.referred_user_id
       LEFT JOIN payments p ON p.id = c.payment_id
       LEFT JOIN plans pl ON pl.id = p.plan_id
       WHERE c.affiliate_id = ? ORDER BY c.created_at DESC LIMIT 100`,
      [affId]
    );

    const payouts = this.db
      .queryAll('SELECT * FROM affiliate_payouts WHERE affiliate_id = ? ORDER BY created_at DESC LIMIT 50', [affId])
      .map((row) => {
        let parsedDetails: Record<string, unknown> = {};
        try {
          const p = JSON.parse(String(row.payout_details_json || '{}'));
          if (p && typeof p === 'object') parsedDetails = p as Record<string, unknown>;
        } catch {
          parsedDetails = {};
        }
        return {
          ...row,
          fee_cents: Number(row.fee_cents ?? 0),
          net_amount_cents: Number(row.net_amount_cents ?? row.amount_cents ?? 0),
          payout_details: parsedDetails,
        };
      });

    const referrals = this.db
      .queryAll(
        `SELECT r.id, r.referred_user_id, r.referral_code, r.fraud_flag, r.created_at,
                u.email AS referred_email, u.full_name AS referred_name,
                COALESCE(agg.orders_count, 0) AS orders_count,
                COALESCE(agg.total_order_cents, 0) AS total_order_cents,
                COALESCE(agg.total_earned_cents, 0) AS total_earned_cents,
                COALESCE(agg.purchased_packages, '') AS purchased_packages
         FROM affiliate_referrals r
         JOIN users u ON u.id = r.referred_user_id
         LEFT JOIN (
           SELECT c.referred_user_id AS uid,
                  COUNT(*) AS orders_count,
                  COALESCE(SUM(c.order_amount_cents), 0) AS total_order_cents,
                  COALESCE(SUM(c.commission_amount_cents), 0) AS total_earned_cents,
                  GROUP_CONCAT(DISTINCT COALESCE(pl.name, 'Package')) AS purchased_packages
           FROM affiliate_commissions c
           LEFT JOIN payments p ON p.id = c.payment_id
           LEFT JOIN plans pl ON pl.id = p.plan_id
           WHERE c.affiliate_id = ? AND c.status NOT IN ('reversed', 'rejected')
           GROUP BY c.referred_user_id
         ) agg ON agg.uid = r.referred_user_id
         WHERE r.affiliate_id = ?
         ORDER BY r.created_at DESC LIMIT 100`,
        [affId, affId]
      )
      .map((row) => {
        const ordersCount = Number(row.orders_count || 0);
        return {
          id: String(row.id),
          referred_user_id: String(row.referred_user_id),
          referral_code: String(row.referral_code),
          fraud_flag: Number(row.fraud_flag || 0),
          created_at: String(row.created_at),
          referred_email: String(row.referred_email || ''),
          referred_name: String(row.referred_name || ''),
          stage: ordersCount > 0 ? 'purchased' : 'account_created',
          orders_count: ordersCount,
          purchased_packages: String(row.purchased_packages || ''),
          total_order_cents: Number(row.total_order_cents || 0),
          total_earned_cents: Number(row.total_earned_cents || 0),
        };
      });

    const packageEarnings = this.db
      .queryAll(
        `SELECT COALESCE(pl.id, 'unknown') AS plan_id,
                COALESCE(pl.slug, 'unknown') AS plan_slug,
                COALESCE(pl.name, 'Subscription Package') AS plan_name,
                COUNT(*) AS sales_count,
                COUNT(DISTINCT c.referred_user_id) AS buyers_count,
                COALESCE(SUM(c.order_amount_cents), 0) AS gross_sales_cents,
                COALESCE(SUM(c.commission_amount_cents), 0) AS earned_cents
         FROM affiliate_commissions c
         LEFT JOIN payments p ON p.id = c.payment_id
         LEFT JOIN plans pl ON pl.id = p.plan_id
         WHERE c.affiliate_id = ? AND c.status NOT IN ('reversed', 'rejected')
         GROUP BY COALESCE(pl.id, 'unknown'), COALESCE(pl.slug, 'unknown'), COALESCE(pl.name, 'Subscription Package')
         ORDER BY earned_cents DESC, sales_count DESC`,
        [affId]
      )
      .map((row) => ({
        plan_id: String(row.plan_id),
        plan_slug: String(row.plan_slug),
        plan_name: String(row.plan_name),
        sales_count: Number(row.sales_count || 0),
        buyers_count: Number(row.buyers_count || 0),
        gross_sales_cents: Number(row.gross_sales_cents || 0),
        earned_cents: Number(row.earned_cents || 0),
      }));

    return {
      enrolled: true,
      settings,
      detected_base_url: detectedOrigin || '',
      referral_base_url: detectedOrigin ? `${detectedOrigin}/?ref=` : '',
      package_rates: packageRates,
      withdrawal_gateways: withdrawalGateways,
      affiliate: {
        ...aff,
        payout_details: JSON.parse(String(aff.payout_details_json || '{}')),
      },
      stats: {
        clicks,
        signups: referralsCount,
        account_only_count: accountOnlyCount,
        conversions: convertedCount,
        paid_conversions_count: convertedCount,
        conversion_rate_pct: clicks > 0 ? Number(((convertedCount / clicks) * 100).toFixed(1)) : 0,
        pending_cents: pendingCents,
        payable_cents: payableCents,
        available_for_payout_cents: availableForPayoutCents,
        paid_cents: paidCents,
        reversed_cents: reversedCents,
        total_earned_cents: pendingCents + payableCents + paidCents,
      },
      referrals,
      package_earnings: packageEarnings,
      commissions,
      payouts,
    };
  }

  requestAffiliatePayout(
    userId: string,
    input: {
      gateway_id?: string;
      payout_method?: string;
      payout_details?: Record<string, unknown>;
      amount_cents?: number;
      idempotency_key?: string;
    }
  ): Record<string, unknown> {
    const dash = this.getAffiliateDashboard(userId);
    if (!dash.enrolled || !dash.affiliate) throw new Error('Affiliate profile not found.');
    const aff = dash.affiliate as Record<string, unknown>;
    if (String(aff.status) !== 'approved') throw new Error('Affiliate account must be approved to request payouts.');

    const idemKey = typeof input.idempotency_key === 'string' ? input.idempotency_key.trim().slice(0, 120) : '';
    if (idemKey) {
      const existingByIdem = this.db.queryOne(
        'SELECT * FROM affiliate_payouts WHERE idempotency_key = ? LIMIT 1',
        [idemKey]
      );
      if (existingByIdem) {
        if (String(existingByIdem.affiliate_id) !== String(aff.id)) {
          throw new Error('Idempotency key belongs to a different account.');
        }
        return existingByIdem;
      }
    }

    const stats = dash.stats as Record<string, number>;
    const settings = dash.settings as Record<string, number>;
    const availableCents = Number(stats.available_for_payout_cents || 0);
    const minPayoutCents = Number(settings.min_payout_cents || 2500);
    const maxPayoutCents = Number(settings.max_payout_cents || 0);
    let feeCents = Math.max(0, Number(settings.withdrawal_fee_cents || 0));

    if (availableCents <= 0) throw new Error('No payable commission balance available for payout.');

    const requestedCents =
      input.amount_cents !== undefined && Number.isFinite(Number(input.amount_cents))
        ? Math.round(Number(input.amount_cents))
        : availableCents;

    if (requestedCents <= 0) throw new Error('Withdrawal amount must be greater than zero.');
    if (requestedCents > availableCents) {
      throw new Error(`Requested amount ($${(requestedCents / 100).toFixed(2)}) exceeds available affiliate balance ($${(availableCents / 100).toFixed(2)}).`);
    }
    if (requestedCents < minPayoutCents) {
      throw new Error(`Minimum payout threshold is $${(minPayoutCents / 100).toFixed(2)}. Requested: $${(requestedCents / 100).toFixed(2)}.`);
    }
    if (maxPayoutCents > 0 && requestedCents > maxPayoutCents) {
      throw new Error(`Maximum single payout limit is $${(maxPayoutCents / 100).toFixed(2)}.`);
    }

    let resolvedMethod = String(input.payout_method || aff.payout_method || 'bank_transfer').slice(0, 60);
    let resolvedDetails: Record<string, unknown> = {
      ...((aff.payout_details as Record<string, unknown>) || {}),
      ...(input.payout_details || {}),
    };

    if (input.gateway_id && input.gateway_id.trim()) {
      const gateways = (dash.withdrawal_gateways || []) as {
        id: string;
        name: string;
        currency_code: string;
        base_currency: string;
        exchange_rate: number;
        rate_direction: 'base_to_gateway' | 'gateway_to_base';
        min_amount: number;
        max_amount: number;
        fee_fixed_enabled: boolean;
        fee_fixed_amount: number;
        fee_percent_enabled: boolean;
        fee_percent_rate: number;
        fields: {
          field_key: string;
          field_label: string;
          field_type: string;
          options: string[];
          is_required: boolean;
          min_length: number | null;
          max_length: number | null;
          min_value: number | null;
          max_value: number | null;
          is_enabled: boolean;
        }[];
      }[];
      const gw = gateways.find((g) => g.id === input.gateway_id!.trim());
      if (!gw) {
        throw new Error('Selected withdrawal method is not enabled or unavailable.');
      }

      const requestedBase = requestedCents / 100;
      if (gw.min_amount > 0 && requestedBase < gw.min_amount) {
        throw new Error(`Minimum withdrawal for ${gw.name} is $${gw.min_amount.toFixed(2)} ${gw.base_currency}.`);
      }
      if (gw.max_amount > 0 && requestedBase > gw.max_amount) {
        throw new Error(`Maximum withdrawal for ${gw.name} is $${gw.max_amount.toFixed(2)} ${gw.base_currency}.`);
      }

      const rawDetails = (input.payout_details || {}) as Record<string, unknown>;
      const cleanFields: Record<string, string> = {};
      for (const f of gw.fields) {
        if (!f.is_enabled || f.field_type === 'hidden') continue;
        const val = rawDetails[f.field_key] === undefined || rawDetails[f.field_key] === null ? '' : String(rawDetails[f.field_key]).trim();
        if (!val) {
          if (f.is_required) {
            throw new Error(`Required withdrawal detail missing: "${f.field_label}".`);
          }
          continue;
        }
        if (f.min_length !== null && val.length < f.min_length) {
          throw new Error(`"${f.field_label}" must be at least ${f.min_length} characters.`);
        }
        if (f.max_length !== null && val.length > f.max_length) {
          throw new Error(`"${f.field_label}" must be at most ${f.max_length} characters.`);
        }
        if (f.field_type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
          throw new Error(`"${f.field_label}" must be a valid email address.`);
        }
        if (f.field_type === 'url' && !/^https?:\/\//i.test(val)) {
          throw new Error(`"${f.field_label}" must be a valid http(s) URL.`);
        }
        if (f.field_type === 'number') {
          const n = Number(val);
          if (!Number.isFinite(n)) throw new Error(`"${f.field_label}" must be a valid number.`);
          if (f.min_value !== null && n < f.min_value) throw new Error(`"${f.field_label}" must be at least ${f.min_value}.`);
          if (f.max_value !== null && n > f.max_value) throw new Error(`"${f.field_label}" must be at most ${f.max_value}.`);
        }
        if ((f.field_type === 'select' || f.field_type === 'radio') && f.options.length > 0 && !f.options.includes(val)) {
          throw new Error(`Invalid option selected for "${f.field_label}".`);
        }
        cleanFields[f.field_key] = val.slice(0, 2000);
      }

      // Compute gateway fee converted back to USD cents + global affiliate fee
      const rate = gw.exchange_rate > 0 ? gw.exchange_rate : 1;
      const convertedGw = gw.rate_direction === 'gateway_to_base' ? requestedBase / rate : requestedBase * rate;
      const gwFixed = gw.fee_fixed_enabled ? Math.max(0, Number(gw.fee_fixed_amount || 0)) : 0;
      const gwPct = gw.fee_percent_enabled ? Math.max(0, (convertedGw * Number(gw.fee_percent_rate || 0)) / 100) : 0;
      const totalGwFee = gwFixed + gwPct;
      const gwFeeBaseCents = Math.round((gw.rate_direction === 'gateway_to_base' ? totalGwFee * rate : totalGwFee / rate) * 100);
      feeCents += Math.max(0, gwFeeBaseCents);

      resolvedMethod = gw.name.slice(0, 60);
      resolvedDetails = {
        _gateway_id: gw.id,
        _gateway_name: gw.name,
        _currency_code: gw.currency_code,
        ...cleanFields,
      };
    }

    if (feeCents >= requestedCents) {
      throw new Error(`Withdrawal amount must exceed the configured payout fee ($${(feeCents / 100).toFixed(2)}).`);
    }
    const netAmountCents = requestedCents - feeCents;

    const existingOpen = this.db.queryOne(
      "SELECT id FROM affiliate_payouts WHERE affiliate_id = ? AND status IN ('requested', 'approved') LIMIT 1",
      [String(aff.id)]
    );
    if (existingOpen) {
      throw new Error('You already have a pending affiliate payout request awaiting review.');
    }

    const now = new Date().toISOString();
    const id = makeId('apay');
    this.db.execRaw('BEGIN');
    try {
      this.db.runStmt(
        `INSERT INTO affiliate_payouts (
          id, affiliate_id, amount_cents, fee_cents, net_amount_cents, currency,
          payout_method, payout_details_json, status, idempotency_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, 'requested', ?, ?, ?)`,
        [
          id,
          String(aff.id),
          requestedCents,
          feeCents,
          netAmountCents,
          resolvedMethod,
          JSON.stringify(resolvedDetails),
          idemKey,
          now,
          now,
        ]
      );
      this.db.createNotificationInternal(
        userId,
        'Payout Request Submitted',
        `Your payout request for $${(requestedCents / 100).toFixed(2)} via ${resolvedMethod}${feeCents > 0 ? ` (fee $${(feeCents / 100).toFixed(2)}, net $${(netAmountCents / 100).toFixed(2)})` : ''} is awaiting administrator review.`,
        'affiliate'
      );
      this.db.execRaw('COMMIT');
      this.db.persistSqlJs();
      return this.db.queryOne('SELECT * FROM affiliate_payouts WHERE id = ?', [id])!;
    } catch (err) {
      this.db.execRaw('ROLLBACK');
      throw err;
    }
  }

  listAffiliatesAdmin(): Record<string, unknown>[] {
    return this.db.queryAll(
      `SELECT a.*, u.email, u.full_name, u.status AS user_status,
              (SELECT COUNT(*) FROM affiliate_clicks c WHERE c.affiliate_id = a.id) AS clicks_count,
              (SELECT COUNT(*) FROM affiliate_referrals r WHERE r.affiliate_id = a.id) AS referrals_count,
              (SELECT COALESCE(SUM(commission_amount_cents), 0) FROM affiliate_commissions cm WHERE cm.affiliate_id = a.id AND cm.status IN ('pending','approved','payable','paid')) AS total_earned_cents
       FROM affiliates a JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT 200`
    );
  }

  updateAffiliateAdmin(
    affiliateId: string,
    patch: {
      status?: 'pending' | 'approved' | 'suspended' | 'rejected';
      commission_type?: 'percent' | 'fixed';
      first_commission_rate?: number;
      renewal_commission_rate?: number;
      notes?: string;
    },
    adminUserId: string
  ): Record<string, unknown> {
    const existing = this.db.queryOne('SELECT * FROM affiliates WHERE id = ?', [affiliateId]);
    if (!existing) throw new Error('Affiliate partner not found.');
    const now = new Date().toISOString();
    const nextStatus = patch.status || (String(existing.status) as 'pending' | 'approved' | 'suspended' | 'rejected');

    this.db.runStmt(
      `UPDATE affiliates
       SET status = ?, commission_type = ?, first_commission_rate = ?, renewal_commission_rate = ?,
           notes = ?, approved_by = ?, approved_at = ?, updated_at = ?
       WHERE id = ?`,
      [
        nextStatus,
        patch.commission_type || String(existing.commission_type),
        patch.first_commission_rate !== undefined ? Number(patch.first_commission_rate) : Number(existing.first_commission_rate),
        patch.renewal_commission_rate !== undefined ? Number(patch.renewal_commission_rate) : Number(existing.renewal_commission_rate),
        patch.notes !== undefined ? String(patch.notes).slice(0, 400) : String(existing.notes || ''),
        nextStatus === 'approved' ? adminUserId : existing.approved_by,
        nextStatus === 'approved' ? existing.approved_at || now : existing.approved_at,
        now,
        affiliateId,
      ]
    );
    this.db.createNotificationInternal(
      String(existing.user_id),
      'Affiliate Account Status Updated',
      `Your affiliate partner status is now: ${nextStatus}.`,
      'affiliate'
    );
    this.db.insertAuditStmt(adminUserId, 'update_affiliate', 'affiliate', affiliateId, patch);
    this.db.persistSqlJs();
    return this.db.queryOne('SELECT * FROM affiliates WHERE id = ?', [affiliateId])!;
  }

  listCommissionsAndPayoutsAdmin(): { commissions: Record<string, unknown>[]; payouts: Record<string, unknown>[] } {
    const commissions = this.db.queryAll(
      `SELECT cm.*, a.referral_code, u.email AS affiliate_email, ru.email AS referred_user_email
       FROM affiliate_commissions cm
       JOIN affiliates a ON a.id = cm.affiliate_id
       JOIN users u ON u.id = a.user_id
       LEFT JOIN users ru ON ru.id = cm.referred_user_id
       ORDER BY cm.created_at DESC LIMIT 250`
    );
    const payouts = this.db.queryAll(
      `SELECT p.*, a.referral_code, u.email AS affiliate_email, u.full_name AS affiliate_name
       FROM affiliate_payouts p
       JOIN affiliates a ON a.id = p.affiliate_id
       JOIN users u ON u.id = a.user_id
       ORDER BY p.created_at DESC LIMIT 200`
    );
    return { commissions, payouts };
  }

  updateCommissionStatusAdmin(
    commissionId: string,
    status: 'approved' | 'payable' | 'paid' | 'reversed' | 'rejected',
    adminUserId: string,
    notes = ''
  ): Record<string, unknown> {
    const existing = this.db.queryOne('SELECT * FROM affiliate_commissions WHERE id = ?', [commissionId]);
    if (!existing) throw new Error('Commission record not found.');
    this.db.runStmt('UPDATE affiliate_commissions SET status = ?, notes = ?, updated_at = ? WHERE id = ?', [
      status,
      notes || String(existing.notes || ''),
      new Date().toISOString(),
      commissionId,
    ]);
    this.db.insertAuditStmt(adminUserId, 'update_commission_status', 'affiliate_commission', commissionId, { status, notes });
    this.db.persistSqlJs();
    return this.db.queryOne('SELECT * FROM affiliate_commissions WHERE id = ?', [commissionId])!;
  }

  processPayoutAdmin(
    payoutId: string,
    action: 'approve' | 'mark_paid' | 'reject',
    input: { transaction_reference?: string; admin_notes?: string },
    adminUserId: string
  ): Record<string, unknown> {
    const payout = this.db.queryOne('SELECT * FROM affiliate_payouts WHERE id = ?', [payoutId]);
    if (!payout) throw new Error('Payout request not found.');
    const currStatus = String(payout.status || '');
    if (currStatus === 'paid' || currStatus === 'rejected') {
      throw new Error(`Payout request is already finalized (${currStatus}) and cannot be processed again.`);
    }
    if (action === 'approve' && currStatus === 'approved') {
      throw new Error('Payout request is already approved.');
    }
    const aff = this.db.queryOne('SELECT user_id FROM affiliates WHERE id = ?', [String(payout.affiliate_id)]);
    const now = new Date().toISOString();
    const nextStatus = action === 'approve' ? 'approved' : action === 'mark_paid' ? 'paid' : 'rejected';

    this.db.execRaw('BEGIN');
    try {
      this.db.runStmt(
        `UPDATE affiliate_payouts
         SET status = ?, transaction_reference = ?, admin_notes = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
         WHERE id = ?`,
        [
          nextStatus,
          String(input.transaction_reference || payout.transaction_reference || '').slice(0, 140),
          String(input.admin_notes || payout.admin_notes || '').slice(0, 400),
          adminUserId,
          now,
          now,
          payoutId,
        ]
      );

      if (action === 'mark_paid') {
        // Settle payable commissions up to payout amount FIFO
        const payables = this.db.queryAll(
          "SELECT id, commission_amount_cents FROM affiliate_commissions WHERE affiliate_id = ? AND status IN ('approved', 'payable') ORDER BY created_at ASC",
          [String(payout.affiliate_id)]
        );
        let remaining = Number(payout.amount_cents || 0);
        for (const c of payables) {
          if (remaining <= 0) break;
          const amt = Number(c.commission_amount_cents || 0);
          if (amt <= remaining) {
            this.db.runStmt("UPDATE affiliate_commissions SET status = 'paid', payout_id = ?, updated_at = ? WHERE id = ?", [
              payoutId,
              now,
              String(c.id),
            ]);
            remaining -= amt;
          }
        }
      }

      if (aff) {
        this.db.createNotificationInternal(
          String(aff.user_id),
          `Affiliate Payout ${nextStatus === 'paid' ? 'Paid' : nextStatus === 'approved' ? 'Approved' : 'Rejected'}`,
          `Your payout of $${(Number(payout.amount_cents) / 100).toFixed(2)} status changed to ${nextStatus}.`,
          'affiliate'
        );
      }
      this.db.insertAuditStmt(adminUserId, `affiliate_payout_${action}`, 'affiliate_payout', payoutId, input);
      this.db.execRaw('COMMIT');
      this.db.persistSqlJs();
      return this.db.queryOne('SELECT * FROM affiliate_payouts WHERE id = ?', [payoutId])!;
    } catch (err) {
      this.db.execRaw('ROLLBACK');
      throw err;
    }
  }

  // =========================================================================
  // 4. Website Security Scanner Domains & Async Scan Jobs
  // =========================================================================

  getScannerSettings(): Record<string, unknown> {
    const r = this.db.queryOne("SELECT * FROM scanner_settings WHERE id = 'default' LIMIT 1");
    return r
      ? {
          website_scanner_enabled: Boolean(r.website_scanner_enabled),
          passive_mode_allowed: Boolean(r.passive_mode_allowed),
          require_verification_for_deep: Boolean(r.require_verification_for_deep),
          max_crawl_pages: Number(r.max_crawl_pages || 10),
          request_timeout_ms: Number(r.request_timeout_ms || 8000),
          max_response_bytes: Number(r.max_response_bytes || 2097152),
          user_agent: String(r.user_agent || 'AJK-CodeDoctor-SecurityScanner/1.0'),
          allow_exposed_path_probe: Boolean(r.allow_exposed_path_probe),
          updated_at: String(r.updated_at),
        }
      : {
          website_scanner_enabled: true,
          passive_mode_allowed: true,
          require_verification_for_deep: true,
          max_crawl_pages: 10,
          request_timeout_ms: 8000,
          max_response_bytes: 2097152,
          user_agent: 'AJK-CodeDoctor-SecurityScanner/1.0',
          allow_exposed_path_probe: true,
        };
  }

  updateScannerSettings(patch: Record<string, unknown>, adminUserId: string): Record<string, unknown> {
    const cur = this.getScannerSettings();
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT OR REPLACE INTO scanner_settings (
        id, website_scanner_enabled, passive_mode_allowed, require_verification_for_deep,
        max_crawl_pages, request_timeout_ms, max_response_bytes, user_agent, allow_exposed_path_probe, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        (patch.website_scanner_enabled !== undefined ? Boolean(patch.website_scanner_enabled) : Boolean(cur.website_scanner_enabled)) ? 1 : 0,
        (patch.passive_mode_allowed !== undefined ? Boolean(patch.passive_mode_allowed) : Boolean(cur.passive_mode_allowed)) ? 1 : 0,
        (patch.require_verification_for_deep !== undefined ? Boolean(patch.require_verification_for_deep) : Boolean(cur.require_verification_for_deep)) ? 1 : 0,
        Math.max(1, Math.min(50, Number(patch.max_crawl_pages ?? cur.max_crawl_pages ?? 10))),
        Math.max(2000, Math.min(20000, Number(patch.request_timeout_ms ?? cur.request_timeout_ms ?? 8000))),
        Math.max(131072, Math.min(10485760, Number(patch.max_response_bytes ?? cur.max_response_bytes ?? 2097152))),
        String(patch.user_agent ?? cur.user_agent).trim().slice(0, 140),
        (patch.allow_exposed_path_probe !== undefined ? Boolean(patch.allow_exposed_path_probe) : Boolean(cur.allow_exposed_path_probe)) ? 1 : 0,
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'update_scanner_settings', 'scanner_settings', 'default', patch);
    this.db.persistSqlJs();
    return this.getScannerSettings();
  }

  createOrGetDomainVerification(
    userId: string,
    domainRaw: string,
    method: 'dns_txt' | 'html_file' | 'meta_tag' = 'dns_txt'
  ): Record<string, unknown> {
    const cleanDomain = domainRaw.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
    if (!cleanDomain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanDomain)) {
      throw new Error('Enter a valid public domain name (e.g. example.com).');
    }
    const now = new Date().toISOString();
    const existing = this.db.queryOne('SELECT * FROM website_domains WHERE user_id = ? AND domain = ? LIMIT 1', [userId, cleanDomain]);
    if (existing) {
      this.db.runStmt('UPDATE website_domains SET verification_method = ?, updated_at = ? WHERE id = ?', [
        method,
        now,
        String(existing.id),
      ]);
      this.db.persistSqlJs();
      return this.db.queryOne('SELECT * FROM website_domains WHERE id = ?', [String(existing.id)])!;
    }
    const id = makeId('dom');
    const token = `ajk-verify-${generateToken(12)}`;
    this.db.runStmt(
      `INSERT INTO website_domains (
        id, user_id, domain, verification_method, verification_token, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'unverified', ?, ?)`,
      [id, userId, cleanDomain, method, token, now, now]
    );
    this.db.persistSqlJs();
    return this.db.queryOne('SELECT * FROM website_domains WHERE id = ?', [id])!;
  }

  listUserDomains(userId: string): Record<string, unknown>[] {
    return this.db.queryAll('SELECT * FROM website_domains WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [userId]);
  }

  listAllDomainsAdmin(): Record<string, unknown>[] {
    return this.db.queryAll(
      `SELECT d.*, u.email AS user_email
       FROM website_domains d LEFT JOIN users u ON u.id = d.user_id
       ORDER BY d.created_at DESC LIMIT 200`
    );
  }

  getVerifiedDomainForUser(userId: string, hostname: string): Record<string, unknown> | null {
    const clean = hostname.trim().toLowerCase();
    return this.db.queryOne(
      "SELECT * FROM website_domains WHERE user_id = ? AND domain = ? AND status = 'verified' LIMIT 1",
      [userId, clean]
    );
  }

  updateDomainVerificationStatus(domainId: string, verified: boolean, errorMsg = ''): Record<string, unknown> {
    const now = new Date().toISOString();
    this.db.runStmt(
      `UPDATE website_domains
       SET status = ?, verified_at = ?, last_checked_at = ?, last_error = ?, updated_at = ?
       WHERE id = ?`,
      [verified ? 'verified' : 'failed', verified ? now : null, now, errorMsg.slice(0, 300), now, domainId]
    );
    this.db.persistSqlJs();
    return this.db.queryOne('SELECT * FROM website_domains WHERE id = ?', [domainId])!;
  }

  deleteUserDomain(userId: string, domainId: string, isAdmin = false): boolean {
    const changes = isAdmin
      ? this.db.runStmt('DELETE FROM website_domains WHERE id = ?', [domainId])
      : this.db.runStmt('DELETE FROM website_domains WHERE id = ? AND user_id = ?', [domainId, userId]);
    if (changes > 0) this.db.persistSqlJs();
    return changes > 0;
  }

  countWebsiteScansToday(userId: string): number {
    const prefix = new Date().toISOString().slice(0, 10);
    return Number(
      this.db.queryOne("SELECT COUNT(*) AS c FROM website_scan_jobs WHERE user_id = ? AND created_at LIKE ?", [
        userId,
        `${prefix}%`,
      ])?.c ?? 0
    );
  }

  createWebsiteScanJob(input: {
    user_id: string;
    target_url: string;
    hostname: string;
    scan_mode: 'passive' | 'verified_deep';
    domain_verified: boolean;
  }): Record<string, unknown> {
    const id = makeId('wscan');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO website_scan_jobs (
        id, user_id, target_url, hostname, scan_mode, domain_verified, status, progress_pct,
        current_stage, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 5, 'Validating URL and SSRF policy', ?, ?)`,
      [id, input.user_id, input.target_url, input.hostname, input.scan_mode, input.domain_verified ? 1 : 0, now, now]
    );
    this.db.runStmt(
      `INSERT INTO usage_events (id, user_id, event_type, quantity, bytes_delta, metadata_json, created_at)
       VALUES (?, ?, 'website_scan', 1, 0, ?, ?)`,
      [makeId('use'), input.user_id, JSON.stringify({ scan_job_id: id, hostname: input.hostname }), now]
    );
    this.db.persistSqlJs();
    return this.db.queryOne('SELECT * FROM website_scan_jobs WHERE id = ?', [id])!;
  }

  updateWebsiteScanJob(
    jobId: string,
    patch: {
      status?: string;
      progress_pct?: number;
      current_stage?: string;
      risk_score?: number;
      findings_count?: number;
      critical_count?: number;
      high_count?: number;
      medium_count?: number;
      low_count?: number;
      result_json?: string;
      error_message?: string;
      started_at?: string;
      completed_at?: string;
    }
  ): void {
    const cur = this.db.queryOne('SELECT * FROM website_scan_jobs WHERE id = ?', [jobId]);
    if (!cur) return;
    // Do not overwrite user-requested cancellation unless explicitly marking cancelled
    if (String(cur.status) === 'cancelled' && patch.status !== 'cancelled') return;

    const now = new Date().toISOString();
    this.db.runStmt(
      `UPDATE website_scan_jobs
       SET status = ?, progress_pct = ?, current_stage = ?, risk_score = ?, findings_count = ?,
           critical_count = ?, high_count = ?, medium_count = ?, low_count = ?, result_json = ?,
           error_message = ?, started_at = ?, completed_at = ?, updated_at = ?
       WHERE id = ?`,
      [
        patch.status ?? cur.status,
        patch.progress_pct ?? cur.progress_pct,
        (patch.current_stage ?? cur.current_stage ?? '').toString().slice(0, 120),
        patch.risk_score ?? cur.risk_score,
        patch.findings_count ?? cur.findings_count,
        patch.critical_count ?? cur.critical_count,
        patch.high_count ?? cur.high_count,
        patch.medium_count ?? cur.medium_count,
        patch.low_count ?? cur.low_count,
        patch.result_json ?? cur.result_json,
        (patch.error_message ?? cur.error_message ?? '').toString().slice(0, 400),
        patch.started_at ?? cur.started_at,
        patch.completed_at ?? cur.completed_at,
        now,
        jobId,
      ]
    );
    this.db.persistSqlJs();
  }

  cancelWebsiteScanJob(userId: string, jobId: string, isAdmin = false): boolean {
    const job = this.db.queryOne('SELECT * FROM website_scan_jobs WHERE id = ?', [jobId]);
    if (!job) return false;
    if (!isAdmin && String(job.user_id) !== userId) return false;
    if (['completed', 'completed_with_warnings', 'failed', 'cancelled'].includes(String(job.status))) return false;
    const now = new Date().toISOString();
    this.db.runStmt(
      "UPDATE website_scan_jobs SET status = 'cancelled', current_stage = 'Cancelled by user', completed_at = ?, updated_at = ? WHERE id = ?",
      [now, now, jobId]
    );
    this.db.persistSqlJs();
    return true;
  }

  getWebsiteScanJob(jobId: string): Record<string, unknown> | null {
    return this.db.queryOne('SELECT * FROM website_scan_jobs WHERE id = ? LIMIT 1', [jobId]);
  }

  listWebsiteScanJobs(userId?: string, limit = 100): Record<string, unknown>[] {
    if (userId) {
      return this.db.queryAll(
        `SELECT id, user_id, target_url, hostname, scan_mode, domain_verified, status, progress_pct,
                current_stage, risk_score, findings_count, critical_count, high_count, medium_count, low_count,
                error_message, started_at, completed_at, created_at, updated_at
         FROM website_scan_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
        [userId, limit]
      );
    }
    return this.db.queryAll(
      `SELECT w.id, w.user_id, u.email AS user_email, w.target_url, w.hostname, w.scan_mode, w.domain_verified,
              w.status, w.progress_pct, w.current_stage, w.risk_score, w.findings_count, w.critical_count,
              w.high_count, w.medium_count, w.low_count, w.error_message, w.started_at, w.completed_at, w.created_at
       FROM website_scan_jobs w LEFT JOIN users u ON u.id = w.user_id
       ORDER BY w.created_at DESC LIMIT ?`,
      [limit]
    );
  }

  // =========================================================================
  // 5. Centralized Branding & Website Content Management
  // =========================================================================

  getBrandingBundle(): BrandingPublicBundle {
    const meta = this.db.queryOne("SELECT * FROM branding_meta WHERE id = 'default' LIMIT 1");
    const customRows = this.db.queryAll('SELECT * FROM branding_settings');
    const customMap = new Map(customRows.map((r) => [String(r.slot_key), r]));

    const slots = {} as Record<BrandingSlotKey, BrandingSlotInfo>;
    for (const slotKey of BRANDING_SLOTS) {
      const info = getSlotMetadata(slotKey);
      const custom = customMap.get(slotKey);
      if (custom && String(custom.data_url || '')) {
        slots[slotKey] = {
          slot_key: slotKey,
          label: info.label,
          recommended_size: info.recommended_size,
          mime_type: String(custom.mime_type || 'image/png'),
          data_url: String(custom.data_url),
          is_custom: true,
          public_url: `/api/branding/asset/${slotKey}`,
          updated_at: String(custom.updated_at),
        };
      } else {
        const fb = getFallbackSlotAsset(slotKey);
        slots[slotKey] = {
          slot_key: slotKey,
          label: info.label,
          recommended_size: info.recommended_size,
          mime_type: fb.mime,
          data_url: `data:${fb.mime};base64,${fb.buffer.toString('base64')}`,
          is_custom: false,
          public_url: `/api/branding/asset/${slotKey}`,
          updated_at: '',
        };
      }
    }

    return {
      brand_name: String(meta?.brand_name || 'AJK CodeDoctor AI'),
      tagline: String(meta?.tagline || 'Code & Website Security Platform'),
      footer_copyright: String(meta?.footer_copyright || '© 2026 AJK CodeDoctor AI. All Rights Reserved.'),
      primary_accent_hex: String(meta?.primary_accent_hex || '#2563EB'),
      slots,
    };
  }

  upsertBrandingSlot(slotKey: BrandingSlotKey, dataUrl: string, adminUserId: string): BrandingSlotInfo {
    if (!BRANDING_SLOTS.includes(slotKey)) throw new Error('Invalid branding slot.');
    const check = validateBrandImageDataUrl(dataUrl);
    if (!check.ok) throw new Error(check.error);
    const now = new Date().toISOString();
    this.db.runStmt(
      'INSERT OR REPLACE INTO branding_settings (slot_key, mime_type, data_url, updated_by, updated_at) VALUES (?, ?, ?, ?, ?)',
      [slotKey, check.mime, check.cleanDataUrl, adminUserId, now]
    );
    this.db.insertAuditStmt(adminUserId, 'update_branding_slot', 'branding', slotKey, { mime: check.mime });
    this.db.persistSqlJs();
    return this.getBrandingBundle().slots[slotKey];
  }

  resetBrandingSlot(slotKey: BrandingSlotKey, adminUserId: string): BrandingSlotInfo {
    this.db.runStmt('DELETE FROM branding_settings WHERE slot_key = ?', [slotKey]);
    this.db.insertAuditStmt(adminUserId, 'reset_branding_slot', 'branding', slotKey, {});
    this.db.persistSqlJs();
    return this.getBrandingBundle().slots[slotKey];
  }

  updateBrandingMeta(
    patch: { brand_name?: string; tagline?: string; footer_copyright?: string; primary_accent_hex?: string },
    adminUserId: string
  ): BrandingPublicBundle {
    const cur = this.getBrandingBundle();
    const accent = /^#[0-9a-f]{6}$/i.test(String(patch.primary_accent_hex || ''))
      ? String(patch.primary_accent_hex)
      : cur.primary_accent_hex;
    this.db.runStmt(
      `INSERT OR REPLACE INTO branding_meta (id, brand_name, tagline, footer_copyright, primary_accent_hex, updated_at)
       VALUES ('default', ?, ?, ?, ?, ?)`,
      [
        String(patch.brand_name ?? cur.brand_name).trim().slice(0, 100),
        String(patch.tagline ?? cur.tagline).trim().slice(0, 180),
        String(patch.footer_copyright ?? cur.footer_copyright).trim().slice(0, 220),
        accent,
        new Date().toISOString(),
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'update_branding_meta', 'branding_meta', 'default', patch);
    this.db.persistSqlJs();
    return this.getBrandingBundle();
  }

  listWebsiteContent(onlyActive = false): Record<string, unknown>[] {
    const sql = onlyActive
      ? 'SELECT * FROM website_content WHERE is_active = 1 ORDER BY sort_order ASC, created_at DESC'
      : 'SELECT * FROM website_content ORDER BY sort_order ASC, created_at DESC';
    return this.db.queryAll(sql).map((r) => ({
      ...r,
      is_active: Boolean(r.is_active),
    }));
  }

  upsertWebsiteContent(
    input: {
      id?: string;
      content_type?: 'slider' | 'banner' | 'announcement' | 'faq';
      title: string;
      subtitle?: string;
      cta_label?: string;
      cta_url?: string;
      image_data_url?: string;
      placement?: string;
      sort_order?: number;
      is_active?: boolean;
      starts_at?: string | null;
      ends_at?: string | null;
    },
    adminUserId: string
  ): Record<string, unknown> {
    const title = String(input.title || '').trim().slice(0, 160);
    if (!title) throw new Error('Content title is required.');
    let cleanImage = '';
    if (input.image_data_url) {
      const imgCheck = validateBrandImageDataUrl(input.image_data_url, 2 * 1024 * 1024);
      if (!imgCheck.ok) throw new Error(imgCheck.error);
      cleanImage = imgCheck.cleanDataUrl;
    }

    const now = new Date().toISOString();
    const existing = input.id ? this.db.queryOne('SELECT * FROM website_content WHERE id = ?', [input.id]) : null;
    const id = existing ? String(existing.id) : makeId('wcnt');

    this.db.runStmt(
      `INSERT OR REPLACE INTO website_content (
        id, content_type, title, subtitle, cta_label, cta_url, image_data_url,
        placement, sort_order, is_active, starts_at, ends_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.content_type || (existing ? String(existing.content_type) : 'slider'),
        title,
        String(input.subtitle ?? existing?.subtitle ?? '').slice(0, 400),
        String(input.cta_label ?? existing?.cta_label ?? '').slice(0, 60),
        String(input.cta_url ?? existing?.cta_url ?? '').slice(0, 240),
        cleanImage || String(existing?.image_data_url || ''),
        String(input.placement ?? existing?.placement ?? 'home_hero').slice(0, 40),
        Number.isFinite(Number(input.sort_order)) ? Number(input.sort_order) : Number(existing?.sort_order ?? 1),
        input.is_active === false ? 0 : 1,
        input.starts_at ?? existing?.starts_at ?? null,
        input.ends_at ?? existing?.ends_at ?? null,
        existing ? String(existing.created_at) : now,
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'upsert_website_content', 'website_content', id, { title });
    this.db.persistSqlJs();
    return this.db.queryOne('SELECT * FROM website_content WHERE id = ?', [id])!;
  }

  deleteWebsiteContent(contentId: string, adminUserId: string): boolean {
    const changes = this.db.runStmt('DELETE FROM website_content WHERE id = ?', [contentId]);
    if (changes > 0) {
      this.db.insertAuditStmt(adminUserId, 'delete_website_content', 'website_content', contentId, {});
      this.db.persistSqlJs();
    }
    return changes > 0;
  }

  // =========================================================================
  // 6. Email / SMTP Settings & Dispatch Logs
  // =========================================================================

  getEmailSettingsAdmin(): Record<string, unknown> {
    const r = this.db.queryOne("SELECT * FROM email_settings WHERE id = 'default' LIMIT 1");
    if (!r) return { enabled: false, smtp_host: '', smtp_port: 587, smtp_secure: false, smtp_user: '', smtp_pass_configured: false, from_name: 'AJK CodeDoctor AI', from_email: '' };
    const pass = decryptSecret(String(r.encrypted_smtp_pass || ''), this.db.storageDir);
    return {
      enabled: Boolean(r.enabled),
      smtp_host: String(r.smtp_host || ''),
      smtp_port: Number(r.smtp_port || 587),
      smtp_secure: Boolean(r.smtp_secure),
      smtp_user: String(r.smtp_user || ''),
      smtp_pass_configured: Boolean(pass),
      smtp_pass_masked: pass ? maskSecret(pass) : '',
      from_name: String(r.from_name || 'AJK CodeDoctor AI'),
      from_email: String(r.from_email || ''),
      reply_to: String(r.reply_to || ''),
      updated_at: String(r.updated_at),
    };
  }

  getEmailSettingsServerOnly(): {
    enabled: boolean;
    smtp_host: string;
    smtp_port: number;
    smtp_secure: boolean;
    smtp_user: string;
    smtp_pass: string;
    from_name: string;
    from_email: string;
    reply_to: string;
  } {
    const r = this.db.queryOne("SELECT * FROM email_settings WHERE id = 'default' LIMIT 1");
    if (!r) {
      return { enabled: false, smtp_host: '', smtp_port: 587, smtp_secure: false, smtp_user: '', smtp_pass: '', from_name: 'AJK CodeDoctor AI', from_email: '', reply_to: '' };
    }
    return {
      enabled: Boolean(r.enabled),
      smtp_host: String(r.smtp_host || ''),
      smtp_port: Number(r.smtp_port || 587),
      smtp_secure: Boolean(r.smtp_secure),
      smtp_user: String(r.smtp_user || ''),
      smtp_pass: decryptSecret(String(r.encrypted_smtp_pass || ''), this.db.storageDir),
      from_name: String(r.from_name || 'AJK CodeDoctor AI'),
      from_email: String(r.from_email || ''),
      reply_to: String(r.reply_to || ''),
    };
  }

  updateEmailSettings(patch: Record<string, unknown>, adminUserId: string): Record<string, unknown> {
    const row = this.db.queryOne("SELECT * FROM email_settings WHERE id = 'default' LIMIT 1");
    let encPass = row ? String(row.encrypted_smtp_pass || '') : '';
    if (patch.clear_smtp_pass) {
      encPass = '';
    } else if (typeof patch.smtp_pass === 'string' && patch.smtp_pass.trim()) {
      encPass = encryptSecret(patch.smtp_pass.trim(), this.db.storageDir);
    }
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT OR REPLACE INTO email_settings (
        id, enabled, smtp_host, smtp_port, smtp_secure, smtp_user, encrypted_smtp_pass,
        from_name, from_email, reply_to, templates_json, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
      [
        (patch.enabled !== undefined ? Boolean(patch.enabled) : Boolean(row?.enabled)) ? 1 : 0,
        String(patch.smtp_host ?? row?.smtp_host ?? '').trim().slice(0, 160),
        Math.max(1, Math.min(65535, Number(patch.smtp_port ?? row?.smtp_port ?? 587))),
        (patch.smtp_secure !== undefined ? Boolean(patch.smtp_secure) : Boolean(row?.smtp_secure)) ? 1 : 0,
        String(patch.smtp_user ?? row?.smtp_user ?? '').trim().slice(0, 160),
        encPass,
        String(patch.from_name ?? row?.from_name ?? 'AJK CodeDoctor AI').trim().slice(0, 120),
        String(patch.from_email ?? row?.from_email ?? '').trim().slice(0, 160),
        String(patch.reply_to ?? row?.reply_to ?? '').trim().slice(0, 160),
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'update_email_settings', 'email_settings', 'default', {
      enabled: Boolean(patch.enabled),
      smtp_host: patch.smtp_host,
    });
    this.db.persistSqlJs();
    return this.getEmailSettingsAdmin();
  }

  logEmailDispatch(recipient: string, subject: string, templateKey: string, status: 'sent' | 'failed' | 'skipped_unconfigured', errorMessage = ''): void {
    this.db.runStmt(
      'INSERT INTO email_logs (id, recipient, subject, template_key, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [makeId('eml'), recipient.slice(0, 160), subject.slice(0, 200), templateKey, status, errorMessage.slice(0, 300), new Date().toISOString()]
    );
    this.db.persistSqlJs();
  }

  listEmailLogs(limit = 100): Record<string, unknown>[] {
    return this.db.queryAll('SELECT * FROM email_logs ORDER BY created_at DESC LIMIT ?', [limit]);
  }

  // =========================================================================
  // 7. Binance Pay Merchant Secrets & Idempotent Webhook Log
  // =========================================================================

  getBinancePayConfigServerOnly(): {
    is_enabled: boolean;
    merchant_id: string;
    api_key: string;
    secret_key: string;
    certificate_sn: string;
    webhook_public_cert_pem: string;
    api_base_url: string;
    default_pay_currency: string;
  } {
    const row = this.db.queryOne("SELECT * FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    let cfg: Record<string, unknown> = {};
    let secrets: Record<string, string> = {};
    try {
      cfg = JSON.parse(String(row?.config_json || '{}'));
    } catch {
      cfg = {};
    }
    try {
      const dec = decryptSecret(String(row?.encrypted_secrets_json || ''), this.db.storageDir);
      if (dec) secrets = JSON.parse(dec);
    } catch {
      secrets = {};
    }

    return {
      is_enabled: Boolean(row?.is_enabled),
      merchant_id: String(secrets.merchant_id || cfg.merchant_id || process.env.BINANCE_PAY_MERCHANT_ID || ''),
      api_key: String(secrets.api_key || process.env.BINANCE_PAY_API_KEY || ''),
      secret_key: String(secrets.secret_key || process.env.BINANCE_PAY_SECRET_KEY || ''),
      certificate_sn: String(secrets.certificate_sn || cfg.certificate_sn || ''),
      webhook_public_cert_pem: String(secrets.webhook_public_cert_pem || ''),
      api_base_url: String(cfg.api_base_url || 'https://bpay.binanceapi.com'),
      default_pay_currency: String(cfg.default_pay_currency || 'USDT'),
    };
  }

  getBinancePayConfigAdminView(): Record<string, unknown> {
    const s = this.getBinancePayConfigServerOnly();
    const row = this.db.queryOne("SELECT * FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    return {
      is_enabled: s.is_enabled,
      merchant_id_configured: Boolean(s.merchant_id),
      merchant_id_masked: s.merchant_id ? maskSecret(s.merchant_id) : '',
      api_key_configured: Boolean(s.api_key),
      api_key_masked: s.api_key ? maskSecret(s.api_key) : '',
      secret_key_configured: Boolean(s.secret_key),
      secret_key_masked: s.secret_key ? maskSecret(s.secret_key) : '',
      certificate_sn: s.certificate_sn,
      webhook_cert_configured: Boolean(s.webhook_public_cert_pem),
      api_base_url: s.api_base_url,
      default_pay_currency: s.default_pay_currency,
      instructions_text: String(row?.instructions_text || ''),
      updated_at: row ? String(row.updated_at) : '',
    };
  }

  saveBinancePayConfig(
    input: {
      is_enabled?: boolean;
      merchant_id?: string;
      api_key?: string;
      secret_key?: string;
      certificate_sn?: string;
      webhook_public_cert_pem?: string;
      api_base_url?: string;
      default_pay_currency?: string;
      instructions_text?: string;
    },
    adminUserId: string
  ): Record<string, unknown> {
    const cur = this.getBinancePayConfigServerOnly();
    const nextSecrets = {
      merchant_id: input.merchant_id?.trim() || cur.merchant_id,
      api_key: input.api_key?.trim() || cur.api_key,
      secret_key: input.secret_key?.trim() || cur.secret_key,
      certificate_sn: input.certificate_sn?.trim() || cur.certificate_sn,
      webhook_public_cert_pem: input.webhook_public_cert_pem?.trim() || cur.webhook_public_cert_pem,
    };
    const nextCfg = {
      api_base_url: (input.api_base_url?.trim() || cur.api_base_url || 'https://bpay.binanceapi.com').replace(/\/+$/, ''),
      default_pay_currency: (input.default_pay_currency?.trim() || cur.default_pay_currency || 'USDT').toUpperCase(),
    };
    const enc = encryptSecret(JSON.stringify(nextSecrets), this.db.storageDir);
    const now = new Date().toISOString();

    this.db.runStmt(
      `UPDATE payment_providers
       SET is_enabled = ?, instructions_text = COALESCE(?, instructions_text), config_json = ?, encrypted_secrets_json = ?, updated_at = ?
       WHERE provider_key = 'binance_pay'`,
      [
        (input.is_enabled !== undefined ? Boolean(input.is_enabled) : cur.is_enabled) ? 1 : 0,
        input.instructions_text !== undefined ? String(input.instructions_text).slice(0, 1000) : null,
        JSON.stringify(nextCfg),
        enc,
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'update_binance_pay_config', 'payment_provider', 'binance_pay', {
      is_enabled: Boolean(input.is_enabled ?? cur.is_enabled),
      default_pay_currency: nextCfg.default_pay_currency,
    });
    this.db.persistSqlJs();
    return this.getBinancePayConfigAdminView();
  }

  recordWebhookEventOnce(input: {
    provider_key: string;
    event_id: string;
    event_type: string;
    payment_id?: string | null;
    merchant_trade_no?: string | null;
    signature_valid: boolean;
    payload_json: string;
  }): { isDuplicate: boolean } {
    const existing = this.db.queryOne('SELECT id FROM payment_webhooks WHERE event_id = ?', [input.event_id]);
    if (existing) return { isDuplicate: true };
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO payment_webhooks (
        id, provider_key, event_id, event_type, payment_id, merchant_trade_no, signature_valid, payload_json, processed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('pwh'),
        input.provider_key,
        input.event_id,
        input.event_type,
        input.payment_id || null,
        input.merchant_trade_no || null,
        input.signature_valid ? 1 : 0,
        input.payload_json.slice(0, 8000),
        now,
        now,
      ]
    );
    this.db.persistSqlJs();
    return { isDuplicate: false };
  }

  // =========================================================================
  // 8. API Keys, Security Events & Cross-Analytics
  // =========================================================================

  listUserApiKeys(userId: string): Record<string, unknown>[] {
    return this.db.queryAll(
      'SELECT id, user_id, name, key_prefix, scopes_json, last_used_at, expires_at, revoked_at, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
  }

  createUserApiKey(userId: string, nameRaw: string, scopes: string[] = ['scan', 'history']): { key_record: Record<string, unknown>; raw_key: string } {
    const name = String(nameRaw || 'CLI / API Token').trim().slice(0, 80);
    const rawKey = `ajk_key_${generateToken(24)}`;
    const prefix = rawKey.slice(0, 14);
    const id = makeId('apk');
    const now = new Date().toISOString();
    this.db.runStmt(
      `INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, scopes_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, name, prefix, hashToken(rawKey), JSON.stringify(scopes), now]
    );
    this.db.persistSqlJs();
    return {
      key_record: this.db.queryOne('SELECT id, user_id, name, key_prefix, scopes_json, created_at FROM api_keys WHERE id = ?', [id])!,
      raw_key: rawKey,
    };
  }

  revokeUserApiKey(userId: string, keyId: string, isAdmin = false): boolean {
    const now = new Date().toISOString();
    const changes = isAdmin
      ? this.db.runStmt('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL', [now, keyId])
      : this.db.runStmt('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL', [
          now,
          keyId,
          userId,
        ]);
    if (changes > 0) this.db.persistSqlJs();
    return changes > 0;
  }

  recordSecurityEvent(
    eventType: string,
    severity: 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL',
    userId: string | null,
    ipAddress: string,
    target: string,
    details: unknown
  ): void {
    this.db.runStmt(
      `INSERT INTO security_events (id, event_type, severity, user_id, ip_address, target, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('sev'),
        eventType.slice(0, 80),
        severity,
        userId,
        ipAddress.slice(0, 80),
        target.slice(0, 200),
        JSON.stringify(details ?? {}).slice(0, 2000),
        new Date().toISOString(),
      ]
    );
    this.db.persistSqlJs();
  }

  listSecurityEvents(limit = 150): Record<string, unknown>[] {
    return this.db.queryAll(
      `SELECT e.*, u.email AS user_email
       FROM security_events e LEFT JOIN users u ON u.id = e.user_id
       ORDER BY e.created_at DESC LIMIT ?`,
      [limit]
    );
  }

  getSecurityScannerAnalytics(): Record<string, unknown> {
    const totalWebsiteScans = Number(this.db.queryOne('SELECT COUNT(*) AS c FROM website_scan_jobs')?.c ?? 0);
    const verifiedDomains = Number(this.db.queryOne("SELECT COUNT(*) AS c FROM website_domains WHERE status = 'verified'")?.c ?? 0);
    const failedWebsiteScans = Number(this.db.queryOne("SELECT COUNT(*) AS c FROM website_scan_jobs WHERE status = 'failed'")?.c ?? 0);
    const totalFindings = Number(this.db.queryOne('SELECT COALESCE(SUM(findings_count), 0) AS s FROM website_scan_jobs')?.s ?? 0);
    const totalCritical = Number(this.db.queryOne('SELECT COALESCE(SUM(critical_count), 0) AS s FROM website_scan_jobs')?.s ?? 0);
    const totalHigh = Number(this.db.queryOne('SELECT COALESCE(SUM(high_count), 0) AS s FROM website_scan_jobs')?.s ?? 0);
    const avgRiskRow = this.db.queryOne("SELECT COALESCE(AVG(risk_score), 0) AS avg_risk FROM website_scan_jobs WHERE status IN ('completed', 'completed_with_warnings')");

    return {
      total_website_scans: totalWebsiteScans,
      verified_domains: verifiedDomains,
      failed_website_scans: failedWebsiteScans,
      total_website_findings: totalFindings,
      critical_findings: totalCritical,
      high_findings: totalHigh,
      average_risk_score: Math.round(Number(avgRiskRow?.avg_risk ?? 0)),
    };
  }

  getDownloadAnalytics(): Record<string, unknown> {
    const totalDownloads = Number(this.db.queryOne('SELECT COUNT(*) AS c FROM software_download_logs')?.c ?? 0);
    const failedDownloads = Number(this.db.queryOne("SELECT COUNT(*) AS c FROM software_download_logs WHERE status = 'failed'")?.c ?? 0);
    const byOs = this.db.queryAll(
      `SELECT os_platform, artifact_type, COUNT(*) AS download_count
       FROM software_download_logs GROUP BY os_platform, artifact_type ORDER BY download_count DESC`
    );
    const byRelease = this.db.queryAll(
      `SELECT r.version, r.title, COUNT(l.id) AS download_count
       FROM software_releases r LEFT JOIN software_download_logs l ON l.release_id = r.id
       GROUP BY r.id ORDER BY download_count DESC`
    );
    return {
      total_downloads: totalDownloads,
      failed_downloads: failedDownloads,
      by_os: byOs,
      by_release: byRelease,
    };
  }

  // Multi-OS Release Artifact Helpers
  attachMultiOsReleaseArtifact(
    releaseId: string,
    osSlot: string,
    fileName: string,
    storageName: string,
    sha256: string,
    sizeBytes: number,
    adminUserId: string
  ): Record<string, unknown> {
    const rel = this.db.queryOne('SELECT * FROM software_releases WHERE id = ?', [releaseId]);
    if (!rel) throw new Error('Release record not found.');
    let artifacts: Record<string, unknown> = {};
    try {
      artifacts = JSON.parse(String(rel.artifacts_json || '{}'));
    } catch {
      artifacts = {};
    }
    const cleanSlot = osSlot.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const safeFileName = path.basename(fileName).replace(/[^\w\s.\-()]/g, '_');
    artifacts[cleanSlot] = {
      slot: cleanSlot,
      file_name: safeFileName,
      storage_name: path.basename(storageName),
      sha256,
      size_bytes: sizeBytes,
      enabled: true,
      uploaded_at: new Date().toISOString(),
    };
    const now = new Date().toISOString();
    this.db.runStmt('UPDATE software_releases SET artifacts_json = ?, updated_at = ? WHERE id = ?', [
      JSON.stringify(artifacts),
      now,
      releaseId,
    ]);
    // Also mirror windows_setup / windows_portable into legacy columns seamlessly
    if (cleanSlot === 'windows_setup' || cleanSlot === 'setup') {
      this.db.runStmt(
        'UPDATE software_releases SET setup_file_name = ?, setup_storage_name = ?, setup_sha256 = ?, setup_size_bytes = ? WHERE id = ?',
        [safeFileName, path.basename(storageName), sha256, sizeBytes, releaseId]
      );
    } else if (cleanSlot === 'windows_portable' || cleanSlot === 'portable') {
      this.db.runStmt(
        'UPDATE software_releases SET portable_file_name = ?, portable_storage_name = ?, portable_sha256 = ?, portable_size_bytes = ? WHERE id = ?',
        [safeFileName, path.basename(storageName), sha256, sizeBytes, releaseId]
      );
    }
    this.db.insertAuditStmt(adminUserId, 'upload_multi_os_artifact', 'software_release', releaseId, {
      os_slot: cleanSlot,
      file_name: safeFileName,
      sha256,
    });
    this.db.persistSqlJs();
    return artifacts[cleanSlot] as Record<string, unknown>;
  }

  toggleMultiOsArtifactEnabled(
    releaseId: string,
    osSlot: string,
    enabled: boolean,
    adminUserId: string
  ): Record<string, unknown> {
    const rel = this.db.queryOne('SELECT * FROM software_releases WHERE id = ?', [releaseId]);
    if (!rel) throw new Error('Release record not found.');
    let artifacts: Record<string, { slot?: string; file_name?: string; storage_name?: string; sha256?: string; size_bytes?: number; uploaded_at?: string; enabled?: boolean }> = {};
    try {
      artifacts = JSON.parse(String(rel.artifacts_json || '{}'));
    } catch {
      artifacts = {};
    }
    const cleanSlot = osSlot.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const entry = artifacts[cleanSlot];
    if (!entry) throw new Error(`Artifact slot "${cleanSlot}" not found on this release.`);
    entry.enabled = Boolean(enabled);
    artifacts[cleanSlot] = entry;
    this.db.runStmt('UPDATE software_releases SET artifacts_json = ?, updated_at = ? WHERE id = ?', [
      JSON.stringify(artifacts),
      new Date().toISOString(),
      releaseId,
    ]);
    this.db.insertAuditStmt(adminUserId, 'toggle_release_artifact', 'software_release', releaseId, {
      os_slot: cleanSlot,
      enabled: Boolean(enabled),
    });
    this.db.persistSqlJs();
    return entry as Record<string, unknown>;
  }

  getMultiOsReleaseArtifactPath(releaseId: string, osSlot: string): { filePath: string; fileName: string; sha256: string; osPlatform: string; sizeBytes: number } | null {
    const rel = this.db.queryOne('SELECT * FROM software_releases WHERE id = ? LIMIT 1', [releaseId]);
    if (!rel) return null;
    const cleanSlot = osSlot.trim().toLowerCase();
    let artifacts: Record<string, { file_name?: string; storage_name?: string; sha256?: string; enabled?: boolean }> = {};
    try {
      artifacts = JSON.parse(String(rel.artifacts_json || '{}'));
    } catch {
      artifacts = {};
    }
    const entry = artifacts[cleanSlot];
    if (entry && entry.enabled !== false && entry.storage_name && entry.file_name) {
      const full = path.join(this.db.releasesDir, path.basename(entry.storage_name));
      if (fs.existsSync(full)) {
        const stat = fs.statSync(full);
        if (stat.isFile() && stat.size > 0) {
          const osPlatform = getPlatformForSlot(cleanSlot);
          return { filePath: full, fileName: entry.file_name, sha256: entry.sha256 || '', osPlatform, sizeBytes: stat.size };
        }
      }
    }
    return null;
  }
}
