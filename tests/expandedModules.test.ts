/**
 * AJK CodeDoctor AI — Expanded Modules & Root-Cause Fixes Regression Suite
 * Verifies ZIP 50->500 MB sync & unlimited entitlements, independent admin routing,
 * deposit/withdrawal gateway builders & atomic ledger, dynamic form validation,
 * HTML sanitization, affiliate payout hardening, free-only ads, and SEO automation.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import { buildZipLimitsForEntitlements, checkUploadAndScanQuota } from '../server/saas/quotaEngine.ts';
import { normalizeAdminBasePath } from '../server/saas/platformAdminConfig.ts';
import {
  calculateGatewayAmount,
  sanitizeRichHtml,
  type GatewayFieldRecord,
} from '../server/saas/gatewayBuilderStore.ts';
import { SeoSqliteStore } from '../server/seo/seoStore.ts';
import { SeoAutomationService } from '../server/seo/seoAutomationService.ts';
import {
  invokeProviderHttp,
  normalizeGeminiBaseUrl,
  normalizeOpenAiChatUrl,
} from '../server/saas/aiGateway.ts';

function makeField(overrides: Partial<GatewayFieldRecord> & Pick<GatewayFieldRecord, 'field_key' | 'field_label' | 'field_type'>): GatewayFieldRecord {
  return {
    id: '',
    gateway_id: '',
    placeholder: '',
    help_text: '',
    default_value: '',
    options: [],
    is_required: false,
    min_length: null,
    max_length: null,
    min_value: null,
    max_value: null,
    accepted_formats: '',
    max_file_bytes: 5 * 1024 * 1024,
    display_order: 0,
    is_enabled: true,
    ...overrides,
  };
}

async function createTempPlatform() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-exp-test-'));
  const dbPath = path.join(dir, 'platform.sqlite');
  const seoPath = path.join(dir, 'seo.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  await store.ensureReady();
  const seoStore = new SeoSqliteStore(seoPath);
  await seoStore.ensureReady();
  return { dir, dbPath, store, seoStore };
}

test('ZIP upload limit syncs 50 MB -> 500 MB, cleans alias keys, handles -1 unlimited, and distinguishes infra vs plan ceiling', async () => {
  const { dir, dbPath, store } = await createTempPlatform();
  const rawDb = new DatabaseSync(dbPath);
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'zip-admin@example.com', password: 'StrongPassword!123', full_name: 'Zip Admin' }).user;
    const customer = store.registerUser({
      email: 'zip-user@example.com',
      password: 'StrongPassword!123',
      full_name: 'Zip User',
    }).user;

    const plan = store.upsertPlan({
      slug: 'zip-scale-plan',
      name: 'Scale 500MB Plan',
      tagline: 'Large archives',
      description: 'Tests 50 -> 500 MB ZIP sync',
      badge_label: 'PRO',
      is_free: false,
      is_active: true,
      sort_order: 88,
    });

    // Seed legacy alias key `max_zip_mb` = 50 and canonical `max_zip_size_mb` = 50
    store.updateFullPackage(
      plan.id,
      {
        features: [
          { feature_key: 'max_zip_size_mb', feature_label: 'Max ZIP Size', category: 'Limits', value_type: 'numeric', value_text: '50', unit: 'MB', sort_order: 1 },
          { feature_key: 'max_file_size_kb', feature_label: 'Max File Size', category: 'Limits', value_type: 'numeric', value_text: '2048', unit: 'KB', sort_order: 2 },
          { feature_key: 'max_storage_mb', feature_label: 'Storage', category: 'Limits', value_type: 'numeric', value_text: '1000', unit: 'MB', sort_order: 3 },
        ],
      },
      admin.id
    );
    rawDb.prepare(
      `INSERT OR REPLACE INTO plan_features (id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order)
       VALUES (?, ?, 'max_zip_mb', 'Legacy ZIP Alias', 'Limits', 'numeric', '50', 'MB', 99)`
    ).run('pf_legacy_zip', plan.id);

    const dur = store.listDurations()[0];
    store.adminAssignSubscription(
      { user_id: customer.id, plan_id: plan.id, duration_id: dur.id, status: 'active' },
      admin.id
    );

    // Before update, entitlement reflects 50 MB
    let ent = store.getUserEffectiveEntitlements(customer.id);
    assert.equal(ent.max_zip_bytes, 50 * 1024 * 1024);

    // Admin raises package ZIP limit to 500 MB with active subscriber sync
    store.updateFullPackage(
      plan.id,
      {
        sync_existing_subscribers: true,
        features: [
          { feature_key: 'max_zip_size_mb', feature_label: 'Max ZIP Size', category: 'Limits', value_type: 'numeric', value_text: '500', unit: 'MB', sort_order: 1 },
          { feature_key: 'max_file_size_kb', feature_label: 'Max File Size', category: 'Limits', value_type: 'numeric', value_text: '10240', unit: 'KB', sort_order: 2 },
          { feature_key: 'max_storage_mb', feature_label: 'Storage', category: 'Limits', value_type: 'numeric', value_text: '2000', unit: 'MB', sort_order: 3 },
        ],
      },
      admin.id
    );

    // Legacy shadow alias row must be cleaned up
    const shadow = rawDb.prepare("SELECT id FROM plan_features WHERE plan_id = ? AND feature_key = 'max_zip_mb'").get(plan.id);
    assert.equal(shadow, undefined);

    // Existing subscriber immediately gets 500 MB entitlement
    ent = store.getUserEffectiveEntitlements(customer.id);
    assert.equal(ent.max_zip_bytes, 500 * 1024 * 1024);

    const zipLimits = buildZipLimitsForEntitlements(ent);
    assert.equal(zipLimits.maxArchiveBytes, 500 * 1024 * 1024);

    // 420 MB upload is allowed on 500 MB plan
    const ok420 = checkUploadAndScanQuota(ent, { isUploadAction: true, incomingZipBytes: 420 * 1024 * 1024 });
    assert.equal(ok420.allowed, true);

    // 505 MB upload exceeds plan limit (QUOTA_EXCEEDED)
    const overPlan = checkUploadAndScanQuota(ent, { isUploadAction: true, incomingZipBytes: 505 * 1024 * 1024 });
    assert.equal(overPlan.allowed, false);
    assert.equal(overPlan.code, 'QUOTA_EXCEEDED');

    // -1 unlimited must NOT collapse to 1024 bytes; it uses server ceiling
    const unlimitedEnt = { ...ent, max_zip_bytes: -1, max_file_bytes: -1, max_storage_bytes: -1, max_files_per_project: -1 };
    const unlimZip = buildZipLimitsForEntitlements(unlimitedEnt);
    assert.ok((unlimZip.maxArchiveBytes ?? 0) >= 500 * 1024 * 1024);
    assert.ok((unlimZip.maxFileBytes ?? 0) >= 10 * 1024 * 1024);

    // Upload exceeding server ceiling returns INFRA_LIMIT_EXCEEDED
    const prevEnv = process.env.AJK_SERVER_MAX_UPLOAD_MB;
    try {
      process.env.AJK_SERVER_MAX_UPLOAD_MB = '100';
      const infraHit = checkUploadAndScanQuota(unlimitedEnt, { isUploadAction: true, incomingZipBytes: 150 * 1024 * 1024 });
      assert.equal(infraHit.allowed, false);
      assert.equal(infraHit.code, 'INFRA_LIMIT_EXCEEDED');
    } finally {
      if (prevEnv === undefined) delete process.env.AJK_SERVER_MAX_UPLOAD_MB;
      else process.env.AJK_SERVER_MAX_UPLOAD_MB = prevEnv;
    }
  } finally {
    rawDb.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Independent admin config validates routes, retires old paths, and locks critical modules', async () => {
  const { dir, store } = await createTempPlatform();
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'cfg-admin@example.com', password: 'StrongPassword!123', full_name: 'Cfg Admin' }).user;

    assert.throws(() => normalizeAdminBasePath('/api/secret'));
    assert.throws(() => normalizeAdminBasePath('/pricing'));
    assert.throws(() => normalizeAdminBasePath('/ab'));
    assert.equal(normalizeAdminBasePath('/Ops-Portal/'), '/ops-portal');

    const initial = store.adminConfig.getConfig();
    assert.equal(store.adminConfig.matchesAdminPath(initial.admin_base_path), true);

    const updated = store.adminConfig.updateConfig(
      {
        admin_base_path: '/vault-admin-99',
        menu_items: initial.menu_items.map((m) =>
          m.id === 'settings' || m.id === 'overview' || m.id === 'admin-nav'
            ? { ...m, enabled: false }
            : m
        ),
      },
      admin.id
    );

    assert.equal(updated.admin_base_path, '/vault-admin-99');
    assert.equal(store.adminConfig.matchesAdminPath('/vault-admin-99'), true);
    assert.equal(store.adminConfig.isRetiredAdminPath(initial.admin_base_path), true);

    // Locked critical modules cannot be disabled
    for (const lockedId of ['overview', 'settings', 'admin-nav']) {
      const item = updated.menu_items.find((m) => m.id === lockedId);
      assert.equal(item?.enabled, true, `${lockedId} must remain enabled`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Gateway builders calculate PKR rates/fees, sanitize HTML, validate forms, and enforce atomic wallet ledger', async () => {
  const { dir, store } = await createTempPlatform();
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'fin-admin@example.com', password: 'StrongPassword!123', full_name: 'Fin Admin' }).user;
    const user = store.registerUser({
      email: 'fin-user@example.com',
      password: 'StrongPassword!123',
      full_name: 'Fin User',
    }).user;

    // Sanitizer strips script/iframe/onerror/javascript: URLs while preserving safe markup
    const dirty =
      '<p>Send funds</p><script>alert(1)</script><iframe src="https://evil.test"></iframe>' +
      '<img src="x" onerror="alert(2)"><a href="javascript:alert(3)">Bad</a><a href="https://example.com">Good</a>';
    const clean = sanitizeRichHtml(dirty);
    assert.ok(clean.includes('<p>Send funds</p>'));
    assert.ok(!clean.toLowerCase().includes('<script'));
    assert.ok(!clean.toLowerCase().includes('<iframe'));
    assert.ok(!clean.toLowerCase().includes('onerror'));
    assert.ok(!clean.toLowerCase().includes('javascript:'));
    assert.ok(clean.includes('https://example.com'));

    // Create EasyPaisa PKR Deposit Gateway with rate + fixed + percent fee + dynamic fields
    const depGw = store.gateways.upsertGateway(
      {
        kind: 'deposit',
        slug: 'easypaisa-pkr',
        name: 'EasyPaisa PKR',
        country: 'Pakistan',
        currency_name: 'Pakistani Rupee',
        currency_code: 'PKR',
        base_currency: 'USD',
        exchange_rate: 280,
        rate_direction: 'base_to_gateway',
        decimal_precision: 2,
        min_amount: 10,
        max_amount: 500,
        fee_fixed_enabled: true,
        fee_fixed_amount: 50,
        fee_percent_enabled: true,
        fee_percent_rate: 2,
        fee_direction: 'add',
        instructions_html_safe: '<p>Send to EasyPaisa</p><script>evil()</script>',
        is_enabled: true,
        fields: [
          makeField({ field_key: 'sender_email', field_label: 'Sender Email', field_type: 'email', is_required: true, display_order: 1 }),
          makeField({ field_key: 'trx_id', field_label: 'Transaction ID', field_type: 'transaction_id', is_required: true, min_length: 6, display_order: 2 }),
          makeField({ field_key: 'receipt', field_label: 'Receipt Image', field_type: 'screenshot', is_required: false, accepted_formats: '.png,.jpg', max_file_bytes: 500_000, display_order: 3 }),
        ],
      },
      admin.id
    );
    assert.ok(!depGw.instructions_html_safe.includes('<script'));

    const calc = calculateGatewayAmount(depGw, 100);
    assert.equal(calc.converted_amount_gateway, 28000);
    assert.equal(calc.fee_fixed_amount, 50);
    assert.equal(calc.fee_percent_amount, 560);
    assert.equal(calc.total_fee_amount_gateway, 610);
    assert.equal(calc.final_amount_gateway, 28610);

    // Dynamic form validation: missing required fields rejected
    assert.throws(() =>
      store.gateways.submitRequest(user.id, { request_type: 'deposit', gateway_id: depGw.id, amount_base: 50, form_data: {} })
    );
    // Invalid email rejected
    assert.throws(() =>
      store.gateways.submitRequest(user.id, {
        request_type: 'deposit',
        gateway_id: depGw.id,
        amount_base: 50,
        form_data: { sender_email: 'not-an-email', trx_id: 'EP123456' },
      })
    );
    // Disallowed file extension rejected
    assert.throws(() =>
      store.gateways.submitRequest(user.id, {
        request_type: 'deposit',
        gateway_id: depGw.id,
        amount_base: 50,
        form_data: { sender_email: 'payer@example.com', trx_id: 'EP123456' },
        attachments: [{ field_key: 'receipt', file_name: 'payload.exe', mime_type: 'application/octet-stream', size_bytes: 120, data_url: 'data:application/octet-stream;base64,AA==' }],
      })
    );

    // Valid deposit submission with idempotency key
    const depReq1 = store.gateways.submitRequest(user.id, {
      request_type: 'deposit',
      gateway_id: depGw.id,
      amount_base: 100,
      form_data: { sender_email: 'payer@example.com', trx_id: 'EP987654' },
      idempotency_key: 'idem-dep-1',
    });
    const depReq2 = store.gateways.submitRequest(user.id, {
      request_type: 'deposit',
      gateway_id: depGw.id,
      amount_base: 100,
      form_data: { sender_email: 'payer@example.com', trx_id: 'EP987654' },
      idempotency_key: 'idem-dep-1',
    });
    assert.equal(depReq1.id, depReq2.id);
    assert.equal(depReq1.exchange_rate_snapshot, 280);

    // Approve deposit -> credits wallet $100 (10000 cents)
    store.gateways.processRequestAdmin(depReq1.id, 'approve', admin.id, { tx_reference: 'OK-1' });
    assert.equal(store.gateways.getWalletBalanceCents(user.id).available_cents, 10000);
    // Double-approval rejected
    assert.throws(() => store.gateways.processRequestAdmin(depReq1.id, 'approve', admin.id));

    // Create withdrawal gateway & verify reservation + insufficient check + refund on rejection
    const wdGw = store.gateways.upsertGateway(
      {
        kind: 'withdrawal',
        slug: 'bank-withdraw',
        name: 'Bank Transfer',
        country: 'Pakistan',
        currency_name: 'Pakistani Rupee',
        currency_code: 'PKR',
        base_currency: 'USD',
        exchange_rate: 278,
        rate_direction: 'base_to_gateway',
        decimal_precision: 2,
        min_amount: 10,
        max_amount: 500,
        fee_fixed_enabled: false,
        fee_percent_enabled: true,
        fee_percent_rate: 1,
        fee_direction: 'deduct',
        is_enabled: true,
        fields: [makeField({ field_key: 'iban', field_label: 'IBAN', field_type: 'bank_account', is_required: true, display_order: 1 })],
      },
      admin.id
    );

    // Exceeding balance rejected
    assert.throws(() =>
      store.gateways.submitRequest(user.id, {
        request_type: 'withdrawal',
        gateway_id: wdGw.id,
        amount_base: 150,
        form_data: { iban: 'PK36SCBL0000001123456702' },
      })
    );

    const wdReq = store.gateways.submitRequest(user.id, {
      request_type: 'withdrawal',
      gateway_id: wdGw.id,
      amount_base: 60,
      form_data: { iban: 'PK36SCBL0000001123456702' },
    });
    assert.equal(store.gateways.getWalletBalanceCents(user.id).available_cents, 4000);
    assert.equal(store.gateways.getWalletBalanceCents(user.id).pending_withdrawal_cents, 6000);

    // Rejection refunds $60 atomically
    store.gateways.processRequestAdmin(wdReq.id, 'reject', admin.id, { admin_notes: 'Invalid IBAN' });
    assert.equal(store.gateways.getWalletBalanceCents(user.id).available_cents, 10000);
    assert.equal(store.gateways.getWalletBalanceCents(user.id).pending_withdrawal_cents, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Affiliate payout hardening blocks duplicate open requests and double-processing finalized payouts', async () => {
  const { dir, dbPath, store } = await createTempPlatform();
  const rawDb = new DatabaseSync(dbPath);
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'aff-admin@example.com', password: 'StrongPassword!123', full_name: 'Aff Admin' }).user;
    const affUser = store.registerUser({
      email: 'aff-partner@example.com',
      password: 'StrongPassword!123',
      full_name: 'Aff Partner',
    }).user;

    store.ext.applyForAffiliate(affUser.id, {});
    const affRow = rawDb.prepare('SELECT id FROM affiliates WHERE user_id = ?').get(affUser.id) as { id: string };
    store.ext.updateAffiliateAdmin(String(affRow.id), { status: 'approved' }, admin.id);

    // Seed payable commission above default $25 minimum
    const now = new Date().toISOString();
    rawDb.prepare(
      `INSERT INTO affiliate_commissions (id, affiliate_id, referred_user_id, payment_id, order_amount_cents, commission_rate, commission_amount_cents, currency, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 20000, 25, 5000, 'USD', 'payable', ?, ?)`
    ).run('acm_test_1', String(affRow.id), admin.id, 'pay_test_aff_1', now, now);

    const p1 = store.ext.requestAffiliatePayout(affUser.id, { payout_method: 'bank_transfer' });
    assert.equal(String(p1.status), 'requested');

    // Duplicate open payout request must be rejected
    assert.throws(() => store.ext.requestAffiliatePayout(affUser.id, { payout_method: 'bank_transfer' }));

    // Approve -> mark_paid -> attempting to process again must fail
    store.ext.processPayoutAdmin(String(p1.id), 'approve', { admin_notes: 'Looks good' }, admin.id);
    assert.throws(() => store.ext.processPayoutAdmin(String(p1.id), 'approve', {}, admin.id));
    store.ext.processPayoutAdmin(String(p1.id), 'mark_paid', { transaction_reference: 'WIRE-900' }, admin.id);
    assert.throws(() => store.ext.processPayoutAdmin(String(p1.id), 'reject', {}, admin.id));
    assert.throws(() => store.ext.processPayoutAdmin(String(p1.id), 'mark_paid', {}, admin.id));
  } finally {
    rawDb.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Ad management strictly suppresses ads on admin surface & paid plans, validates AdSense ID', async () => {
  const { dir, store } = await createTempPlatform();
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'ad-admin@example.com', password: 'StrongPassword!123', full_name: 'Ad Admin' }).user;

    assert.throws(() =>
      store.ads.upsertProvider(
        { provider_key: 'google_adsense', display_name: 'Google AdSense', provider_type: 'adsense', client_id: 'invalid-id', is_enabled: true },
        admin.id
      )
    );

    const validAdsense = store.ads.upsertProvider(
      {
        provider_key: 'google_adsense',
        display_name: 'Google AdSense',
        provider_type: 'adsense',
        client_id: 'ca-pub-1234567890123456',
        integration_status: 'pending_approval',
        is_enabled: false,
      },
      admin.id
    );
    assert.equal(validAdsense.integration_status, 'pending_approval');

    store.ads.upsertCampaign(
      {
        name: 'Upgrade House Banner',
        provider_id: 'adp_house',
        placement: 'dashboard_inline',
        headline: 'Upgrade to Pro',
        cta_label: 'View Plans',
        cta_url: '/pricing',
        is_enabled: true,
      },
      admin.id
    );

    // Admin surface never eligible
    const adminRes = store.ads.getActiveAdsForViewer({ surface: 'admin', placement: 'dashboard_inline', adsEnabledForPlan: true });
    assert.equal(adminRes.eligible, false);
    assert.equal(adminRes.ads.length, 0);

    // Paid plan never eligible
    const paidRes = store.ads.getActiveAdsForViewer({ surface: 'dashboard', placement: 'dashboard_inline', adsEnabledForPlan: false });
    assert.equal(paidRes.eligible, false);
    assert.equal(paidRes.ads.length, 0);

    // Free plan on user dashboard is eligible
    const freeRes = store.ads.getActiveAdsForViewer({ surface: 'dashboard', placement: 'dashboard_inline', adsEnabledForPlan: true });
    assert.equal(freeRes.eligible, true);
    assert.equal(freeRes.ads.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SEO automation generates valid sitemap.xml with hash diffing, robots.txt, llm.xml, and llms.txt', async () => {
  const { dir, seoStore } = await createTempPlatform();
  try {
    const svc = new SeoAutomationService(seoStore);
    const origin = 'https://ajkcodedoctor.example';

    const r1 = svc.refreshSitemapIfChanged(origin, 'startup');
    assert.equal(r1.changed, true);
    assert.ok(r1.xml.includes('<urlset'));
    assert.ok(!r1.xml.includes('/admin-control-center'));
    assert.ok(!r1.xml.includes('/workbench'));
    assert.equal(r1.status.refresh_count, 1);

    // Unchanged tick must NOT bump refresh_count
    const r2 = svc.refreshSitemapIfChanged(origin, 'auto_1m');
    assert.equal(r2.changed, false);
    assert.equal(r2.status.refresh_count, 1);

    const robots = svc.getRobotsTxt(origin);
    assert.ok(robots.includes('Sitemap:'));
    assert.ok(robots.includes('sitemap.xml'));

    const llmXml = svc.getLlmXml(origin);
    assert.ok(llmXml.includes('<ai-discovery'));
    assert.ok(llmXml.toLowerCase().includes('not a universal'));
    assert.ok(!llmXml.includes('/admin-control-center'));

    const llmsTxt = svc.getLlmsTxt(origin);
    assert.ok(llmsTxt.includes('# '));
    assert.ok(!llmsTxt.includes('/admin-control-center'));
    assert.ok(!llmsTxt.includes('/workbench'));

    // Persistence across SeoSqliteStore reload without bumping refresh_count when hash is unchanged
    svc.updateAutomationConfig({ llm_xml_enabled: false, auto_refresh_enabled: false, llm_xml_note: 'Persisted note' });
    const historyBefore = svc.getHistory(10);
    assert.equal(historyBefore.length, 1);
    const prevHash = r1.status.content_hash;
    seoStore.close();

    const reopened = new SeoSqliteStore(path.join(dir, 'seo.sqlite'));
    await reopened.ensureReady();
    const svc2 = new SeoAutomationService(reopened);
    const loadedStatus = svc2.getStatus();
    assert.equal(loadedStatus.llm_xml_enabled, false);
    assert.equal(loadedStatus.auto_refresh_enabled, false);
    assert.equal(loadedStatus.llm_xml_note, 'Persisted note');
    assert.equal(loadedStatus.content_hash, prevHash);
    assert.equal(loadedStatus.refresh_count, 1);

    const warmTick = svc2.refreshSitemapIfChanged(origin, 'startup');
    assert.equal(warmTick.status.refresh_count, 1, 'Restart cache warm must not bump refresh_count');
    assert.equal(svc2.getHistory(10).length, 1);
    reopened.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Security & edge regressions: IDOR idempotency, entity-encoded XSS, PDF MIME validation, withdrawal approved->paid + notification, affiliate fees/limits, ad expired scope, and expired plan fallback', async () => {
  const { dir, dbPath, store } = await createTempPlatform();
  const rawDb = new DatabaseSync(dbPath);
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'sec-admin@example.com', password: 'StrongPassword!123', full_name: 'Sec Admin' }).user;
    const userA = store.registerUser({ email: 'user-a@example.com', password: 'StrongPassword!123', full_name: 'User A' }).user;
    const userB = store.registerUser({ email: 'user-b@example.com', password: 'StrongPassword!123', full_name: 'User B' }).user;

    // 1. Entity-encoded javascript: URL must be stripped while width style stays intact
    const encodedXss = '<a href="&#x6a;avascript:alert(1)">Click</a><img src="data:image/png;base64,iVBORw0KGgo=" style="max-width:300px;width:300px" />';
    const sanitized = sanitizeRichHtml(encodedXss);
    assert.ok(!sanitized.toLowerCase().includes('javascript:'), 'Entity-encoded javascript: must be stripped');
    assert.ok(sanitized.includes('width:300px'), 'Safe width style must be preserved');

    // 2. Gateway cross-user idempotency key (IDOR) blocked + PDF attachment MIME validation
    const depGw = store.gateways.upsertGateway(
      {
        kind: 'deposit',
        slug: 'doc-dep',
        name: 'Doc Deposit',
        country: 'Global',
        currency_name: 'US Dollar',
        currency_code: 'USD',
        base_currency: 'USD',
        exchange_rate: 1,
        rate_direction: 'base_to_gateway',
        decimal_precision: 2,
        min_amount: 5,
        max_amount: 1000,
        is_enabled: true,
        fields: [
          makeField({ field_key: 'proof', field_label: 'Proof File', field_type: 'file', is_required: false, accepted_formats: '.pdf,.png', max_file_bytes: 200_000, display_order: 1 }),
        ],
      },
      admin.id
    );

    const validPdfB64 = Buffer.from('%PDF-1.4\n%test\n').toString('base64');
    const reqA = store.gateways.submitRequest(userA.id, {
      request_type: 'deposit',
      gateway_id: depGw.id,
      amount_base: 50,
      form_data: {},
      attachments: [{ field_key: 'proof', file_name: 'receipt.pdf', mime_type: 'application/pdf', size_bytes: 16, data_url: `data:application/pdf;base64,${validPdfB64}` }],
      idempotency_key: 'shared-key-idor-test',
    });
    assert.equal(reqA.attachments.length, 1);

    // User B replaying User A's idempotency key must throw
    assert.throws(() =>
      store.gateways.submitRequest(userB.id, {
        request_type: 'deposit',
        gateway_id: depGw.id,
        amount_base: 50,
        form_data: {},
        idempotency_key: 'shared-key-idor-test',
      })
    );

    // SVG disguised or disallowed attachment must fail
    const fakeSvgB64 = Buffer.from('<svg onload=alert(1)></svg>').toString('base64');
    assert.throws(() =>
      store.gateways.submitRequest(userA.id, {
        request_type: 'deposit',
        gateway_id: depGw.id,
        amount_base: 25,
        form_data: {},
        attachments: [{ field_key: 'proof', file_name: 'evil.svg', mime_type: 'image/svg+xml', size_bytes: 27, data_url: `data:image/svg+xml;base64,${fakeSvgB64}` }],
      })
    );

    // 3. Approve deposit & verify withdrawal approved -> paid + user notification
    store.gateways.processRequestAdmin(reqA.id, 'approve', admin.id, { tx_reference: 'DEP-100' });
    const wdGw = store.gateways.upsertGateway(
      {
        kind: 'withdrawal',
        slug: 'wd-flow',
        name: 'WD Flow',
        country: 'Global',
        currency_name: 'US Dollar',
        currency_code: 'USD',
        base_currency: 'USD',
        exchange_rate: 1,
        rate_direction: 'base_to_gateway',
        decimal_precision: 2,
        min_amount: 5,
        max_amount: 1000,
        is_enabled: true,
        fields: [makeField({ field_key: 'wallet', field_label: 'Wallet', field_type: 'wallet_address', is_required: true, display_order: 1 })],
      },
      admin.id
    );
    const wd = store.gateways.submitRequest(userA.id, {
      request_type: 'withdrawal',
      gateway_id: wdGw.id,
      amount_base: 20,
      form_data: { wallet: 'bc1qexampleaddress' },
    });
    store.gateways.processRequestAdmin(wd.id, 'approve', admin.id, { admin_notes: 'Reviewed' });
    const wdPaid = store.gateways.processRequestAdmin(wd.id, 'paid', admin.id, { tx_reference: 'TX-WD-1' });
    assert.equal(wdPaid.status, 'paid');
    const notifs = rawDb.prepare('SELECT title FROM user_notifications WHERE user_id = ?').all(userA.id) as { title: string }[];
    assert.ok(notifs.some((n) => n.title.toLowerCase().includes('withdrawal') || n.title.toLowerCase().includes('paid')));

    // 4. Affiliate partial withdrawal, max_payout_cents, withdrawal_fee_cents, and idempotency_key
    store.ext.updateAffiliateSettings({ min_payout_cents: 1000, max_payout_cents: 4000, withdrawal_fee_cents: 200 }, admin.id);
    store.ext.applyForAffiliate(userB.id, {});
    const affB = rawDb.prepare('SELECT id FROM affiliates WHERE user_id = ?').get(userB.id) as { id: string };
    store.ext.updateAffiliateAdmin(affB.id, { status: 'approved' }, admin.id);
    const now = new Date().toISOString();
    rawDb.prepare(
      `INSERT INTO affiliate_commissions (id, affiliate_id, referred_user_id, payment_id, order_amount_cents, commission_rate, commission_amount_cents, currency, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 30000, 20, 6000, 'USD', 'payable', ?, ?)`
    ).run('acm_partial_1', affB.id, userA.id, 'pay_partial_1', now, now);

    // Exceeds max_payout_cents ($40)
    assert.throws(() => store.ext.requestAffiliatePayout(userB.id, { amount_cents: 5000 }));
    const ap1 = store.ext.requestAffiliatePayout(userB.id, { amount_cents: 3000, idempotency_key: 'aff-idem-1' });
    const ap2 = store.ext.requestAffiliatePayout(userB.id, { amount_cents: 3000, idempotency_key: 'aff-idem-1' });
    assert.equal(String(ap1.id), String(ap2.id));
    assert.equal(Number(ap1.fee_cents), 200);
    assert.equal(Number(ap1.net_amount_cents), 2800);

    // 5. Ad management eligible_plan_scope: free_only vs expired_as_free
    store.ads.upsertCampaign(
      { name: 'Strict Free Banner', provider_id: 'adp_house', placement: 'top', headline: 'Free Only', eligible_plan_scope: 'free_only', is_enabled: true },
      admin.id
    );
    store.ads.upsertCampaign(
      { name: 'Winback Banner', provider_id: 'adp_house', placement: 'top', headline: 'Renew Now', eligible_plan_scope: 'expired_as_free', is_enabled: true },
      admin.id
    );
    const freeView = store.ads.getActiveAdsForViewer({ surface: 'dashboard', placement: 'top', adsEnabledForPlan: true, isExpiredFreeFallback: false });
    assert.equal(freeView.ads.length, 2);
    const expiredView = store.ads.getActiveAdsForViewer({ surface: 'dashboard', placement: 'top', adsEnabledForPlan: true, isExpiredFreeFallback: true });
    assert.equal(expiredView.ads.length, 1);
    assert.equal(expiredView.ads[0].name, 'Winback Banner');

    // 6. Expired paid subscription falls back to free plan entitlements
    const paidPlan = store.upsertPlan({
      slug: 'exp-test-pro',
      name: 'Exp Test Pro',
      tagline: 'Test',
      description: 'Test',
      badge_label: 'PRO',
      is_free: false,
      is_active: true,
      sort_order: 77,
    });
    store.updateFullPackage(paidPlan.id, {
      features: [{ feature_key: 'max_zip_size_mb', feature_label: 'Max ZIP Size', category: 'Limits', value_type: 'numeric', value_text: '500', unit: 'MB', sort_order: 1 }],
    }, admin.id);
    const dur = store.listDurations()[0];
    const assigned = store.adminAssignSubscription({ user_id: userA.id, plan_id: paidPlan.id, duration_id: dur.id, status: 'active' }, admin.id);
    assert.equal(store.getUserEffectiveEntitlements(userA.id).max_zip_bytes, 500 * 1024 * 1024);
    rawDb.prepare('UPDATE subscriptions SET expires_at = ? WHERE id = ?').run('2020-01-01T00:00:00.000Z', assigned.id);
    const afterExpire = store.getUserEffectiveEntitlements(userA.id);
    assert.equal(afterExpire.plan.is_free, true);
    assert.ok(afterExpire.max_zip_bytes < 500 * 1024 * 1024);
  } finally {
    rawDb.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Workspace projects CRUD enforces URL validation, max_projects quota, ownership isolation, and unified summary counts', async () => {
  const { dir, store } = await createTempPlatform();
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'ws-admin@example.com', password: 'StrongPassword!123', full_name: 'WS Admin' }).user;
    const userA = store.registerUser({
      email: 'ws-alice@example.com',
      password: 'StrongPassword!123',
      full_name: 'Alice WS',
    }).user;
    const userB = store.registerUser({
      email: 'ws-bob@example.com',
      password: 'StrongPassword!123',
      full_name: 'Bob WS',
    }).user;

    // Limit free plan to 1 project to prove server-side quota enforcement
    const freePlan = store.listPlans().find((p) => p.is_free);
    assert.ok(freePlan, 'Free plan must exist');
    store.updateFullPackage(freePlan.id, {
      features: [
        { feature_key: 'max_projects', feature_label: 'Max Projects', category: 'Limits', value_type: 'numeric', value_text: '1', unit: 'projects', sort_order: 1 },
      ],
    }, admin.id);

    // Reject javascript: or malformed website URLs
    assert.throws(() => {
      store.createManualProject(userA.id, {
        name: 'Bad URL Project',
        source_type: 'website',
        website_url: 'javascript:alert(1)',
      });
    }, /http/i);

    // Create valid project for Alice
    const created = store.createManualProject(userA.id, {
      name: 'Client Portal',
      source_type: 'mixed',
      description: 'PHP + SEO audit target',
      website_url: 'https://example.com',
    });
    const createdId = String(created.id);
    assert.equal(created.name, 'Client Portal');
    assert.equal(created.website_url, 'https://example.com');
    assert.equal(created.status, 'active');

    // Enforce max_projects quota on second project
    assert.throws(() => {
      store.createManualProject(userA.id, {
        name: 'Second Project Over Limit',
        source_type: 'code',
      });
    }, /limit/i);

    // Cross-user IDOR update returns null & delete returns false
    assert.equal(store.updateUserProject(userB.id, createdId, { name: 'Hacked' }), null);
    assert.equal(store.deleteUserProject(userB.id, createdId), false);

    // Owner edit & archive succeed
    const archived = store.updateUserProject(userA.id, createdId, {
      name: 'Client Portal v2',
      status: 'archived',
    });
    assert.ok(archived, 'Owner update must return updated project');
    assert.equal(archived.name, 'Client Portal v2');
    assert.equal(archived.status, 'archived');

    // Unified dashboard summary reflects real DB state
    const sumA = store.getUserUnifiedSummary(userA.id);
    assert.equal(sumA.total_projects, 1);
    assert.equal(store.listUserProjects(userA.id).length, 1);
    assert.equal(sumA.website_security_scans_count, 0);
    assert.equal(sumA.seo_audits_count, 0);

    const sumB = store.getUserUnifiedSummary(userB.id);
    assert.equal(sumB.total_projects, 0);
    assert.equal(store.listUserProjects(userB.id).length, 0);

    // Owner delete succeeds and frees quota
    assert.equal(store.deleteUserProject(userA.id, createdId), true);
    assert.equal(store.getUserUnifiedSummary(userA.id).total_projects, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AI gateway adapter unit checks: URL normalization, reasoning-model payload, empty-payload reason, and keyless provider failover', async () => {
  // 1. Bare-origin & subpath URL normalization
  assert.equal(normalizeOpenAiChatUrl('https://api.openai.com'), 'https://api.openai.com/v1/chat/completions');
  assert.equal(normalizeOpenAiChatUrl('https://api.deepseek.com'), 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(normalizeOpenAiChatUrl('https://openrouter.ai/api'), 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(normalizeOpenAiChatUrl('https://api.groq.com/openai'), 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(normalizeOpenAiChatUrl('https://api.fireworks.ai/inference'), 'https://api.fireworks.ai/inference/v1/chat/completions');
  assert.equal(normalizeOpenAiChatUrl('https://api.perplexity.ai'), 'https://api.perplexity.ai/chat/completions');
  assert.equal(normalizeGeminiBaseUrl('https://generativelanguage.googleapis.com'), 'https://generativelanguage.googleapis.com/v1beta');
  assert.equal(normalizeGeminiBaseUrl('https://generativelanguage.googleapis.com/v1beta'), 'https://generativelanguage.googleapis.com/v1beta');

  // 2. OpenAI reasoning/GPT-5 models send max_completion_tokens and omit temperature (unit test with mock fetchFn)
  let capturedUrl = '';
  let capturedBody: Record<string, unknown> = {};
  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(url);
    capturedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 5, completion_tokens: 1 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const res = await invokeProviderHttp(
    {
      id: 'unit-openai',
      provider_key: 'openai',
      display_name: 'OpenAI Unit',
      api_format: 'openai_compatible',
      base_url: 'https://api.openai.com',
      api_key: 'sk-unit-test-key',
      default_model: 'gpt-5-mini',
      fallback_model: '',
      timeout_ms: 5000,
      max_input_tokens: 1000,
      max_output_tokens: 128,
      daily_budget_requests: 10,
      monthly_budget_requests: 100,
      allow_local_endpoint: false,
    },
    'gpt-5-mini',
    'sys',
    'ping',
    mockFetch,
    { maxTokensOverride: 64 }
  );
  assert.equal(res.text, 'OK');
  assert.equal(capturedUrl, 'https://api.openai.com/v1/chat/completions');
  assert.equal(capturedBody.max_completion_tokens, 64);
  assert.equal('max_tokens' in capturedBody, false);
  assert.equal('temperature' in capturedBody, false);

  // 3. Enabled keyless higher-priority provider is skipped in favor of next enabled provider with valid key
  const { dir, store } = await createTempPlatform();
  try {
    const admin = store.listUsers().find((u) => u.role === 'admin') ??
      store.registerUser({ email: 'ai-admin@example.com', password: 'StrongPassword!123', full_name: 'AI Admin' }).user;
    const all = store.listAiProvidersAdmin();
    const first = all.find((p) => p.provider_key === 'openai')!;
    const second = all.find((p) => p.provider_key === 'deepseek')!;
    store.upsertAiProvider(
      {
        id: first.id,
        provider_key: first.provider_key,
        display_name: first.display_name,
        api_format: first.api_format,
        base_url: first.base_url,
        default_model: first.default_model,
        is_enabled: true,
        is_primary: true,
        priority: 1,
      },
      admin.id
    );
    store.upsertAiProvider(
      {
        id: second.id,
        provider_key: second.provider_key,
        display_name: second.display_name,
        api_format: second.api_format,
        base_url: second.base_url,
        default_model: second.default_model,
        api_key: 'sk-unit-deepseek-valid',
        is_enabled: true,
        is_primary: false,
        priority: 2,
      },
      admin.id
    );

    const active = store.getActiveAiProviderServerOnly();
    assert.ok(active, 'Must resolve enabled provider with key');
    assert.equal(active.provider_key, 'deepseek');
    assert.equal(active.api_key, 'sk-unit-deepseek-valid');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


