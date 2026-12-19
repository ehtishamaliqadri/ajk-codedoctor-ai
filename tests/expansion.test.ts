/**
 * AJK CodeDoctor AI — Comprehensive Platform Expansion Integration Tests
 * Covers mandatory 401 auth enforcement, soft-delete & restore, advanced coupons,
 * full affiliate lifecycle (click -> signup -> commission -> refund reversal -> payout),
 * payment method fees & accounting P&L, Binance Pay RSA-SHA256 webhooks & idempotency,
 * SSRF guard & website scanner + exports, multi-language analyzers + file_breakdown,
 * branding SVG XSS validation, and transactional SMTP email dispatch.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { buildProjectContext, executeScan } from '../server/engine/scanRunner.ts';
import { createApiV1Router } from '../server/saas/apiV1Router.ts';
import { verifyAndProcessBinanceWebhook } from '../server/saas/binancePay.ts';
import { validateBrandImageDataUrl } from '../server/saas/brandingService.ts';
import { sendTestEmail } from '../server/saas/emailService.ts';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import { calculateSubscriptionPrice } from '../server/saas/pricingEngine.ts';
import { isBlockedIpAddress, parseAndValidatePublicUrl, type SafeFetchResponse } from '../server/scanner/ssrfGuard.ts';
import {
  analyzeWebsiteSnapshot,
  generateWebsiteScanCsvReport,
  generateWebsiteScanHtmlReport,
  verifyDomainOwnership,
} from '../server/scanner/websiteScanner.ts';

async function makeTempStore(): Promise<{ dir: string; store: PlatformSqliteStore }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-expansion-test-'));
  const dbPath = path.join(dir, 'saas', 'platform.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  await store.ensureReady();
  return { dir, store };
}

test('HTTP API enforces 401 on protected routes when unauthenticated and rejects suspended/deleted sessions', async () => {
  const { dir, store } = await makeTempStore();
  const app = express();
  app.use(express.json());
  app.use('/api/v1', createApiV1Router(store, { appVersion: '0.1.0' }));

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    const protectedEndpoints: [string, string][] = [
      ['GET', '/account/overview'],
      ['GET', '/scanner/jobs'],
      ['POST', '/scanner/jobs'],
      ['GET', '/affiliates/me'],
      ['GET', '/admin/overview'],
      ['POST', '/account/subscriptions/checkout'],
    ];

    for (const [method, endpoint] of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? '{}' : undefined,
      });
      assert.equal(res.status, 401, `${method} ${endpoint} must return HTTP 401 without auth`);
    }

    const admin = store.claimInitialAdmin({
      email: 'admin@ajk-test.local',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongAdminPassword!1',
    });
    const user = store.registerUser({
      email: 'member@ajk-test.local',
      full_name: 'Member One',
      password: 'MemberPassword123',
      client_type: 'web',
    });
    const keyCreated = store.ext.createUserApiKey(user.user.id, 'CI Runner');
    assert.ok(keyCreated.raw_key.startsWith('ajk_key_'));

    // Authenticated request works
    const okRes = await fetch(`${baseUrl}/account/overview`, {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    assert.equal(okRes.status, 200);

    // Soft-delete immediately revokes session and blocks token
    store.softDeleteUser(user.user.id, admin.user.id, 'Audit test soft-delete');
    const blockedRes = await fetch(`${baseUrl}/account/overview`, {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    assert.equal(blockedRes.status, 401);

    const apiKeysAfter = store.ext.listUserApiKeys(user.user.id);
    assert.ok(apiKeysAfter[0]?.revoked_at, 'API keys must be revoked upon soft delete');

    // Admin restore reactivates account
    const restored = store.restoreSoftDeletedUser(user.user.id, admin.user.id);
    assert.equal(restored.status, 'active');
    assert.equal(restored.deleted_at, null);
  } finally {
    server.close();
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Advanced coupon engine enforces min_purchase_cents, max_discount_cents, and per-user limits', async () => {
  const { dir, store } = await makeTempStore();
  try {
    const admin = store.claimInitialAdmin({
      email: 'admin@ajk-test.local',
      full_name: 'Admin',
      password: 'StrongAdminPassword!1',
    });
    const buyer = store.registerUser({
      email: 'buyer@ajk-test.local',
      full_name: 'Buyer One',
      password: 'BuyerPassword123',
    });

    const proPlan = store.getPlanBySlug('professional');
    assert.ok(proPlan, 'Default Pro plan must exist');
    const monthly = proPlan.pricing[0];
    assert.ok(monthly);

    const coupon = store.upsertCoupon(
      {
        code: 'CAP500',
        name: 'Capped 50% Promo',
        discount_type: 'percent',
        discount_value: 50,
        min_purchase_cents: 1000,
        max_discount_cents: 500,
        per_user_limit: 1,
        is_active: true,
      },
      admin.user.id
    );

    // Discount should cap at 500 cents even when 50% of 2900 would be 1450
    const breakdown = calculateSubscriptionPrice(
      { base_price_cents: 2900, discount_type: 'none', discount_value: 0 },
      1,
      { ...coupon, user_redemptions_count: 0 },
      'professional'
    );
    assert.equal(breakdown.coupon_applied, true);
    assert.equal(breakdown.coupon_discount_cents, 500);
    assert.equal(breakdown.final_price_cents, 2400);

    // Minimum purchase check blocks smaller orders
    const tooSmall = calculateSubscriptionPrice(
      { base_price_cents: 500, discount_type: 'none', discount_value: 0 },
      1,
      { ...coupon, user_redemptions_count: 0 },
      'professional'
    );
    assert.equal(tooSmall.coupon_applied, false);
    assert.match(tooSmall.coupon_rejection_reason || '', /Minimum purchase/i);

    // Recording a redemption enforces per_user_limit on subsequent calculation
    const order = store.createCheckoutOrder({
      user_id: buyer.user.id,
      plan_id: proPlan.id,
      duration_id: monthly.duration_id,
      provider_key: 'manual_bank',
      bank_reference: 'REF-COUPON-001',
      coupon_code: 'CAP500',
    });
    store.confirmPaymentAndActivate(String(order.payment.id), admin.user.id, 'BANK-CONFIRMED-01');
    assert.equal(store.ext.getUserCouponRedemptionCount(coupon.id, buyer.user.id), 1);

    const analytics = store.ext.getCouponAnalytics().find((c) => c.code === 'CAP500');
    assert.ok(analytics);
    assert.equal(Number(analytics.verified_redemptions), 1);

    assert.throws(
      () =>
        store.createCheckoutOrder({
          user_id: buyer.user.id,
          plan_id: proPlan.id,
          duration_id: monthly.duration_id,
          provider_key: 'manual_bank',
          bank_reference: 'REF-COUPON-002',
          coupon_code: 'CAP500',
        }),
      /per-user redemption limit/i
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Affiliate system tracks clicks, ?ref= signup, commissions, refund reversal, and FIFO payout settlement', async () => {
  const { dir, store } = await makeTempStore();
  try {
    const admin = store.claimInitialAdmin({
      email: 'admin@ajk-test.local',
      full_name: 'Admin',
      password: 'StrongAdminPassword!1',
    });
    // Immediate maturity (0 hold days) and low min payout for end-to-end payout testing
    store.ext.updateAffiliateSettings(
      {
        enabled: true,
        hold_days: 0,
        min_payout_cents: 100,
        default_first_rate: 25,
      },
      admin.user.id
    );

    const partner = store.registerUser({
      email: 'partner@ajk-test.local',
      full_name: 'Partner Ali',
      password: 'PartnerPassword123',
    });
    const aff = store.ext.applyForAffiliate(partner.user.id, {
      preferred_code: 'ALIPRO',
      payout_method: 'binance_uid',
      payout_details: { uid: '99887766' },
    });
    store.ext.updateAffiliateAdmin(String(aff.id), { status: 'approved', first_commission_rate: 25 }, admin.user.id);

    const clickRes = store.ext.recordAffiliateClick('ALIPRO', '203.0.113.10', 'TestAgent/1.0', '/pricing');
    assert.equal(clickRes.recorded, true);

    const customer = store.registerUser({
      email: 'referred-customer@ajk-test.local',
      full_name: 'Customer Two',
      password: 'CustomerPassword123',
      referral_code: 'ALIPRO',
    });
    assert.equal(customer.user.referred_by_affiliate_id, String(aff.id));

    const proPlan = store.getPlanBySlug('professional')!;
    const dur = proPlan.pricing[0]!;

    // First order -> confirmed -> earns 25% commission -> later refunded -> reverses commission
    const order1 = store.createCheckoutOrder({
      user_id: customer.user.id,
      plan_id: proPlan.id,
      duration_id: dur.duration_id,
      provider_key: 'manual_bank',
      bank_reference: 'REF-AFF-1',
    });
    store.confirmPaymentAndActivate(String(order1.payment.id), admin.user.id, 'EXT-AFF-1');

    let dash = store.ext.getAffiliateDashboard(partner.user.id) as {
      stats: { clicks: number; signups: number; payable_cents: number; reversed_cents: number; paid_cents: number };
      commissions: Record<string, unknown>[];
    };
    assert.equal(dash.stats.clicks, 1);
    assert.equal(dash.stats.signups, 1);
    const expectedComm1 = Math.round((Number(order1.payment.final_amount_cents) * 25) / 100);
    assert.equal(dash.stats.payable_cents, expectedComm1);

    // Refund order 1 -> commission must automatically reverse
    store.rejectOrRefundPayment(String(order1.payment.id), 'refund', 'Customer requested refund', admin.user.id);
    dash = store.ext.getAffiliateDashboard(partner.user.id) as typeof dash;
    assert.equal(dash.stats.payable_cents, 0);
    assert.equal(dash.stats.reversed_cents, expectedComm1);

    // Second customer referred by ALIPRO -> purchase -> payout request -> mark_paid FIFO
    const customer2 = store.registerUser({
      email: 'referred-customer2@ajk-test.local',
      full_name: 'Customer Three',
      password: 'CustomerPassword123',
      referral_code: 'ALIPRO',
    });
    const order2 = store.createCheckoutOrder({
      user_id: customer2.user.id,
      plan_id: proPlan.id,
      duration_id: dur.duration_id,
      provider_key: 'manual_bank',
      bank_reference: 'REF-AFF-2',
    });
    store.confirmPaymentAndActivate(String(order2.payment.id), admin.user.id, 'EXT-AFF-2');

    const payoutReq = store.ext.requestAffiliatePayout(partner.user.id, { payout_method: 'binance_uid' });
    assert.equal(payoutReq.status, 'requested');

    const paidPayout = store.ext.processPayoutAdmin(
      String(payoutReq.id),
      'mark_paid',
      { transaction_reference: 'TXN-BPAY-991' },
      admin.user.id
    );
    assert.equal(paidPayout.status, 'paid');

    dash = store.ext.getAffiliateDashboard(partner.user.id) as typeof dash;
    assert.equal(dash.stats.payable_cents, 0);
    assert.equal(dash.stats.paid_cents, expectedComm1);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Payment Method Builder fees, custom fields, and Accounting P&L calculate real Net Profit', async () => {
  const { dir, store } = await makeTempStore();
  try {
    const admin = store.claimInitialAdmin({
      email: 'admin@ajk-test.local',
      full_name: 'Admin',
      password: 'StrongAdminPassword!1',
    });
    const user = store.registerUser({
      email: 'payer@ajk-test.local',
      full_name: 'Payer',
      password: 'PayerPassword123',
    });

    // Build a custom gateway with 5% fee and required custom field
    store.upsertPaymentProvider(
      {
        provider_key: 'jazzcash_manual',
        display_name: 'JazzCash Business',
        provider_type: 'custom_manual',
        is_enabled: true,
        instructions_text: 'Send payment to Till ID 12345.',
        fee_type: 'percent',
        fee_value: 5,
        required_fields: [{ key: 'sender_phone', label: 'Sender Phone Number', required: true }],
      },
      admin.user.id
    );

    const proPlan = store.getPlanBySlug('professional')!;
    const dur = proPlan.pricing[0]!;

    // Missing required custom field must throw
    assert.throws(
      () =>
        store.createCheckoutOrder({
          user_id: user.user.id,
          plan_id: proPlan.id,
          duration_id: dur.duration_id,
          provider_key: 'jazzcash_manual',
        }),
      /Sender Phone Number is required/i
    );

    const order = store.createCheckoutOrder({
      user_id: user.user.id,
      plan_id: proPlan.id,
      duration_id: dur.duration_id,
      provider_key: 'jazzcash_manual',
      custom_fields: { sender_phone: '03001234567' },
    });
    const finalAmount = Number(order.payment.final_amount_cents);
    const expectedFee = Math.round((finalAmount * 5) / 100);
    assert.equal(Number(order.payment.fee_cents), expectedFee);

    store.confirmPaymentAndActivate(String(order.payment.id), admin.user.id, 'JC-TX-55');
    store.ext.upsertExpense(
      { title: 'Cloud Hosting', category: 'Infrastructure', amount_cents: 400 },
      admin.user.id
    );

    const acct = store.ext.getAccountingOverview() as Record<string, number>;
    assert.equal(acct.gross_revenue_cents, finalAmount);
    assert.equal(acct.processing_fees_cents, expectedFee);
    assert.equal(acct.expenses_total_cents, 400);
    assert.equal(acct.net_profit_cents, finalAmount - expectedFee - 400);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Binance Pay masks secrets, verifies RSA-SHA256 webhooks, activates subscription, and deduplicates replays', async () => {
  const { dir, store } = await makeTempStore();
  try {
    const admin = store.claimInitialAdmin({
      email: 'admin@ajk-test.local',
      full_name: 'Admin',
      password: 'StrongAdminPassword!1',
    });
    const buyer = store.registerUser({
      email: 'crypto-buyer@ajk-test.local',
      full_name: 'Crypto Buyer',
      password: 'CryptoPassword123',
    });

    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

    const adminView = store.ext.saveBinancePayConfig(
      {
        is_enabled: true,
        merchant_id: '9876543210',
        api_key: 'bp_live_api_key_secret_999',
        secret_key: 'bp_live_secret_key_888',
        certificate_sn: 'CERT_SN_001',
        webhook_public_cert_pem: publicPem,
        default_pay_currency: 'USDT',
      },
      admin.user.id
    );
    assert.equal(adminView.api_key_configured, true);
    assert.equal(String(adminView.api_key_masked).includes('bp_live_api_key'), false);

    const proPlan = store.getPlanBySlug('professional')!;
    const dur = proPlan.pricing[0]!;
    const order = store.createCheckoutOrder({
      user_id: buyer.user.id,
      plan_id: proPlan.id,
      duration_id: dur.duration_id,
      provider_key: 'binance_pay',
    });
    const tradeNo = `AJKTESTTRADE${Date.now()}`;
    store.attachBinanceOrderMeta(String(order.payment.id), {
      merchant_trade_no: tradeNo,
      prepay_id: 'prepay_12345',
      checkout_url: 'https://pay.binance.com/test',
      qr_content: 'https://pay.binance.com/qr',
    });

    const rawBody = JSON.stringify({
      bizType: 'PAY',
      bizIdStr: '900100200300',
      bizStatus: 'PAY_SUCCESS',
      data: JSON.stringify({ merchantTradeNo: tradeNo, transactionId: 'BP_TX_777' }),
    });
    const ts = String(Date.now());
    const nonce = 'noncehex123456';
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${ts}\n${nonce}\n${rawBody}\n`);
    const validSig = signer.sign(privateKey, 'base64');

    // Invalid signature must fail with 401
    const badRes = await verifyAndProcessBinanceWebhook(store, rawBody, {
      'binancepay-timestamp': ts,
      'binancepay-nonce': nonce,
      'binancepay-signature': Buffer.from('tampered').toString('base64'),
    });
    assert.equal(badRes.ok, false);
    assert.equal(badRes.statusCode, 401);

    // Valid signature activates subscription
    const okRes = await verifyAndProcessBinanceWebhook(store, rawBody, {
      'binancepay-timestamp': ts,
      'binancepay-nonce': nonce,
      'binancepay-signature': validSig,
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.returnCode, 'SUCCESS');
    assert.equal(okRes.duplicate, undefined);

    const updatedPay = store.getPaymentByIdOrTradeNo(tradeNo)!;
    assert.equal(updatedPay.status, 'succeeded');
    const ent = store.getUserEffectiveEntitlements(buyer.user.id);
    assert.equal(ent.plan.slug, 'professional');

    // Replaying identical event is idempotent and flagged duplicate
    const replayRes = await verifyAndProcessBinanceWebhook(store, rawBody, {
      'binancepay-timestamp': ts,
      'binancepay-nonce': nonce,
      'binancepay-signature': validSig,
    });
    assert.equal(replayRes.ok, true);
    assert.equal(replayRes.duplicate, true);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SSRF Guard blocks private CIDRs/localhost and Domain Verification validates DNS TXT, HTML file, and Meta tag', async () => {
  assert.equal(isBlockedIpAddress('127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('169.254.169.254'), true);
  assert.equal(isBlockedIpAddress('10.0.0.1'), true);
  assert.equal(isBlockedIpAddress('172.16.5.4'), true);
  assert.equal(isBlockedIpAddress('192.168.1.1'), true);
  assert.equal(isBlockedIpAddress('::1'), true);
  assert.equal(isBlockedIpAddress('fc00::1'), true);
  assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('93.184.216.34'), false);

  await assert.rejects(() => parseAndValidatePublicUrl('http://localhost:3000'), /SSRF Guard/i);
  await assert.rejects(() => parseAndValidatePublicUrl('http://169.254.169.254/latest/meta-data'), /SSRF Guard/i);
  await assert.rejects(
    () =>
      parseAndValidatePublicUrl('https://rebind.example.com', {
        lookupFn: async () => [{ address: '10.20.30.40', family: 4 }],
      }),
    /SSRF Guard/i
  );

  // DNS TXT verification
  const dnsOk = await verifyDomainOwnership('example.com', 'ajk-verify-tok123', 'dns_txt', {
    resolveTxtFn: async () => [['ajk-verify-tok123']],
  });
  assert.equal(dnsOk.verified, true);

  // Well-known HTML verification using mock public DNS + mock fetch
  const htmlFileOk = await verifyDomainOwnership('example.com', 'ajk-verify-tok456', 'html_file', {
    fetchOpts: {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchFn: async () => new Response('ajk-verify-tok456', { status: 200 }),
    },
  });
  assert.equal(htmlFileOk.verified, true);

  // HTML Meta Tag verification
  const metaOk = await verifyDomainOwnership('example.com', 'ajk-verify-tok789', 'meta_tag', {
    fetchOpts: {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchFn: async () =>
        new Response('<html><head><meta name="ajk-codedoctor-verify" content="ajk-verify-tok789"></head></html>', {
          status: 200,
        }),
    },
  });
  assert.equal(metaOk.verified, true);
});

test('Website Security Scanner detects security issues, separates SEO checks, and exports HTML & CSV', () => {
  const response: SafeFetchResponse = {
    finalUrl: 'https://demo.example.com/',
    status: 200,
    headers: {
      server: 'nginx/1.18.0',
      'x-powered-by': 'PHP/8.1.2',
      'access-control-allow-origin': '*',
      'access-control-allow-credentials': 'true',
    },
    setCookies: ['PHPSESSID=abc123; Path=/'],
    bodyText:
      '<html><head><title>Short</title></head><body><h1>One</h1><script src="http://cdn.example.com/app.js"></script><form action="http://demo.example.com/login"></form></body></html>',
    bodyBytes: 180,
    redirectChain: [],
  };

  const report = analyzeWebsiteSnapshot({
    jobId: 'wscan_test_01',
    targetUrl: 'https://demo.example.com/',
    scanMode: 'verified_deep',
    domainVerified: true,
    response,
    responseMs: 95,
    tls: {
      checked: true,
      https: true,
      protocol: 'TLSv1.3',
      cipher: 'TLS_AES_256_GCM_SHA384',
      subject: 'demo.example.com',
      issuer: 'Let\'s Encrypt',
      valid_from: new Date(Date.now() - 86400_000).toISOString(),
      valid_to: new Date(Date.now() + 5 * 86400_000).toISOString(),
      days_remaining: 5,
      authorized: true,
      authorization_error: '',
    },
    exposedPaths: [{ path: '/.env', status: 200, evidence: 'APP_KEY=base64:secret' }],
    robotsOk: true,
    sitemapOk: false,
    crawledPages: [{ url: 'https://demo.example.com/', status: 200, title: 'Short', response_ms: 95 }],
  });

  assert.ok(report.security_findings.some((f) => f.title.includes('.env')));
  assert.ok(report.security_findings.some((f) => f.title.includes('CORS')));
  assert.ok(report.security_findings.some((f) => f.category === 'Cookies'));
  assert.ok(report.security_findings.some((f) => f.category === 'Mixed Content'));
  assert.ok(report.seo_checks.some((c) => c.id === 'SEO-ROBOTS' && c.status === 'PASS'));
  assert.ok(report.risk_score > 0);

  const htmlOut = generateWebsiteScanHtmlReport(report, 'AJK CodeDoctor AI');
  assert.ok(htmlOut.includes('Website Security &amp; Technical Audit'));
  const csvOut = generateWebsiteScanCsvReport(report);
  assert.ok(csvOut.includes('Finding ID'));
  assert.ok(csvOut.includes('.env'));
});

test('Multi-language code analyzers (Python, HTML, CSS) detect issues and populate file_breakdown', () => {
  const ctx = buildProjectContext('MultiLang App', [
    {
      relative_path: 'backend/app.py',
      size: 200,
      content: [
        'import pickle, yaml',
        'def run(user_input):',
        '    cursor.execute(f"SELECT * FROM users WHERE id = {user_input}")',
        '    return yaml.load(user_input)',
      ].join('\n'),
    },
    {
      relative_path: 'frontend/index.html',
      size: 160,
      content: '<a href="https://ext.example.com" target="_blank">Link</a><script src="http://cdn.example.com/a.js"></script>',
    },
    {
      relative_path: 'frontend/style.css',
      size: 90,
      content: '@import url("http://fonts.example.com/f.css");\n.x { width: expression(alert(1)); }',
    },
  ]);

  const report = executeScan(ctx, 'custom', ['security']);
  assert.ok(report.findings.some((f) => f.check_id === 'PY-SEC-SQLI'));
  assert.ok(report.findings.some((f) => f.check_id === 'PY-SEC-YAML'));
  assert.ok(report.findings.some((f) => f.check_id === 'HTML-SEC-TABNABBING'));
  assert.ok(report.findings.some((f) => f.check_id === 'CSS-SEC-EXPR'));
  assert.ok(Array.isArray(report.file_breakdown) && report.file_breakdown.length === 3);
  assert.equal(report.file_breakdown![0].file_path, 'backend/app.py');
});

test('Branding validator blocks SVG XSS payloads and Transactional Email logs unconfigured vs mock dispatch honestly', async () => {
  const maliciousSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8').toString('base64');
  const xssCheck = validateBrandImageDataUrl(`data:image/svg+xml;base64,${maliciousSvg}`);
  assert.equal(xssCheck.ok, false);

  const safeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', 'utf8').toString('base64');
  const okCheck = validateBrandImageDataUrl(`data:image/svg+xml;base64,${safeSvg}`);
  assert.equal(okCheck.ok, true);

  const { dir, store } = await makeTempStore();
  try {
    const admin = store.claimInitialAdmin({
      email: 'admin@ajk-test.local',
      full_name: 'Admin',
      password: 'StrongAdminPassword!1',
    });

    // Unconfigured SMTP skips cleanly and logs skipped_unconfigured
    const skipped = await sendTestEmail(store, 'qa@ajk-test.local');
    assert.equal(skipped.sent, false);
    assert.equal(skipped.configured, false);
    let logs = store.ext.listEmailLogs(10);
    assert.equal(logs[0]?.status, 'skipped_unconfigured');

    // Configured SMTP with custom transport logs sent
    store.ext.updateEmailSettings(
      {
        enabled: true,
        smtp_host: 'smtp.example.com',
        smtp_port: 587,
        smtp_user: 'mailer@example.com',
        smtp_pass: 'secretpass',
        from_email: 'noreply@ajkcodedoctor.example',
      },
      admin.user.id
    );
    const dispatched = await sendTestEmail(store, 'qa@ajk-test.local', async (_cfg, msg) => {
      assert.equal(msg.to, 'qa@ajk-test.local');
    });
    assert.equal(dispatched.sent, true);
    assert.equal(dispatched.configured, true);
    logs = store.ext.listEmailLogs(10);
    assert.equal(logs[0]?.status, 'sent');
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
