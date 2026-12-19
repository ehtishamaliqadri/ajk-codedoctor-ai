/**
 * AJK CodeDoctor AI — Comprehensive SaaS Platform Tests
 * Covers pricing math, coupons, custom multi-year durations, unified auth & lockout,
 * session revocation, unlimited/numeric quotas, payment verification & webhooks,
 * software release access gating & SHA-256, and AI gateway redaction/SSRF/budget checks.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { executeAuthorizedAiAssist } from '../server/saas/aiGateway.ts';
import { createApiV1Router } from '../server/saas/apiV1Router.ts';
import { encryptSecret, decryptSecret, maskSecret, sha256Buffer } from '../server/saas/cryptoUtils.ts';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import { calculateSubscriptionPrice, validatePricingRuleInput } from '../server/saas/pricingEngine.ts';
import { checkUploadAndScanQuota } from '../server/saas/quotaEngine.ts';

function makeTempStore(): { dir: string; store: PlatformSqliteStore } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-saas-test-'));
  const dbPath = path.join(dir, 'saas', 'platform.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  return { dir, store };
}

test('pricingEngine computes percent/fixed discounts, multi-year pricing, coupons, and rejects negative results', () => {
  const errNeg = validatePricingRuleInput({
    base_price_cents: 1000,
    discount_type: 'fixed',
    discount_value: 1500,
  });
  assert.ok(errNeg, 'Discount exceeding base price must be rejected');

  const computed5y = calculateSubscriptionPrice(
    {
      base_price_cents: 60000,
      discount_type: 'percent',
      discount_value: 25,
    },
    60,
    {
      code: 'LAUNCH10',
      discount_type: 'percent',
      discount_value: 10,
      min_plan_slug: 'pro',
      expires_at: null,
      is_active: true,
    },
    'pro'
  );
  // Base = 60000, 25% plan discount = 15000 -> subtotal 45000, 10% coupon = 4500 -> final 40500
  assert.equal(computed5y.plan_discount_cents, 15000);
  assert.equal(computed5y.coupon_discount_cents, 4500);
  assert.equal(computed5y.final_price_cents, 40500);
  assert.equal(computed5y.effective_monthly_cents, 675);
});

test('cryptoUtils encrypts & decrypts secrets cleanly with AES-256-GCM and masks output', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-crypto-'));
  try {
    const cipher = encryptSecret('sk-live-super-secret-token-98765', tmp);
    assert.notEqual(cipher.includes('super-secret'), true);
    const plain = decryptSecret(cipher, tmp);
    assert.equal(plain, 'sk-live-super-secret-token-98765');
    assert.equal(maskSecret(plain), 'sk-l••••8765');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('PlatformSqliteStore enforces admin bootstrap, auth lockout, session revocation, and starter plan defaults', async () => {
  const { dir, store } = makeTempStore();
  try {
    assert.equal(store.getAdminBootstrapStatus().has_admin, false);
    const adminRes = store.claimInitialAdmin({
      email: 'founder@ajkcodedoctor.example',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongAdminPassword!1',
    });
    assert.equal(adminRes.user.role, 'admin');
    assert.equal(store.getAdminBootstrapStatus().has_admin, true);

    assert.throws(() =>
      store.claimInitialAdmin({
        email: 'attacker@example.com',
        full_name: 'Attacker',
        password: 'Password1234',
      })
    );

    const reg = store.registerUser({
      email: 'dev@example.com',
      full_name: 'Dev Tester',
      password: 'DevPassword123',
      client_type: 'web',
    });
    const regEnt = store.getUserEffectiveEntitlements(reg.user.id);
    assert.equal(reg.user.role, 'user');
    assert.equal(regEnt.plan.slug, 'free');
    assert.equal(regEnt.ai_allowed, false);

    // Revoke session stops token authentication immediately
    assert.ok(store.verifyBearerToken(`Bearer ${reg.token}`));
    const revoked = store.revokeAllUserSessions(reg.user.id, adminRes.user.id);
    assert.equal(revoked, 1);
    assert.equal(store.verifyBearerToken(`Bearer ${reg.token}`), null);

    // Lockout after 5 failed attempts
    for (let i = 0; i < 5; i++) {
      assert.throws(() =>
        store.loginUser({ email: 'dev@example.com', password: 'WrongPassword', client_type: 'web' })
      );
    }
    assert.throws(
      () => store.loginUser({ email: 'dev@example.com', password: 'DevPassword123', client_type: 'web' }),
      /locked/i
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Desktop installer releases enforce verified artifacts, RBAC, extension checks, MIME headers, and non-destructive edits', async () => {
  const { dir, store } = makeTempStore();
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1', createApiV1Router(store, { appVersion: '0.1.0' }));
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    const admin = store.claimInitialAdmin({
      email: 'admin-dl@example.com',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongAdminPassword!1',
    });
    const regularUser = store.registerUser({
      email: 'user-dl@example.com',
      full_name: 'Regular User',
      password: 'Password123',
    });

    // 1. Admin creates release record
    const relRes = await fetch(`${baseUrl}/admin/releases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({
        version: '0.1.0',
        title: 'Desktop Test Build',
        channel: 'stable',
        architecture: 'x64',
        min_os: 'Linux x86_64',
        os_platform: 'cross-platform',
        access_level: 'public',
        published: true,
        is_latest: true,
      }),
    });
     const relText = await relRes.text();
     if (relRes.status !== 200) {
       console.error('RELEASE FAIL:', relText);
     }
     assert.equal(relRes.status, 200);
     const created = JSON.parse(relText) as { release: { id: string } };
    const relId = created.release.id;

    // 2. Non-admin blocked from uploading or deleting
    const userUpload = await fetch(`${baseUrl}/admin/releases/${relId}/upload-os/linux_deb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regularUser.token}` },
      body: JSON.stringify({ file_name: 'app.deb', content_base64: Buffer.from('deb').toString('base64') }),
    });
    assert.equal(userUpload.status, 403);

    // 3. Disallowed script / mismatched extensions rejected (400)
    const badExt = await fetch(`${baseUrl}/admin/releases/${relId}/upload-os/linux_deb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ file_name: 'shell.php.deb', content_base64: Buffer.from('bad').toString('base64') }),
    });
    assert.equal(badExt.status, 400);

    const wrongSlotExt = await fetch(`${baseUrl}/admin/releases/${relId}/upload-os/linux_deb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ file_name: 'installer.exe', content_base64: Buffer.from('MZ').toString('base64') }),
    });
    assert.equal(wrongSlotExt.status, 400);

    // 4. Upload real AppImage (via raw application/octet-stream) and .deb (via JSON base64)
    const appImageBuf = Buffer.from('ELF_TEST_APPIMAGE_BINARY_PAYLOAD');
    const debBuf = Buffer.from('!<arch>\ndebian-binary-test-payload');

    const upAppImg = await fetch(`${baseUrl}/admin/releases/${relId}/upload-os/linux_appimage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent('AJK-CodeDoctor-AI-0.1.0.AppImage'),
        Authorization: `Bearer ${admin.token}`,
      },
      body: appImageBuf,
    });
    assert.equal(upAppImg.status, 200);

    const upDeb = await fetch(`${baseUrl}/admin/releases/${relId}/upload-os/linux_deb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({
        file_name: 'AJK-CodeDoctor-AI-0.1.0.deb',
        content_base64: debBuf.toString('base64'),
      }),
    });
    assert.equal(upDeb.status, 200);

    // 5. Non-destructive metadata update preserves attached artifacts
    const editRes = await fetch(`${baseUrl}/admin/releases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({
        id: relId,
        version: '0.1.0',
        title: 'Desktop Test Build Updated',
        notes: 'Updated notes without wiping binaries',
        published: true,
        is_latest: true,
      }),
    });
    assert.equal(editRes.status, 200);
    const editedBody = (await editRes.json()) as {
      release: {
        title: string;
        artifacts: Record<string, { available?: boolean; storage_name?: string; sha256: string }>;
      };
    };
    assert.equal(editedBody.release.title, 'Desktop Test Build Updated');
    assert.equal(editedBody.release.artifacts.linux_appimage.available, true);
    assert.equal(editedBody.release.artifacts.linux_deb.available, true);
    assert.equal(editedBody.release.artifacts.linux_deb.storage_name, undefined, 'Public release JSON must never leak server storage_name');

    // 6. HEAD & GET verification with MIME headers and exact SHA-256
    const headAppImg = await fetch(`${baseUrl}/releases/${relId}/download-os/linux_appimage`, { method: 'HEAD' });
    assert.equal(headAppImg.status, 200);
    assert.equal(headAppImg.headers.get('content-type'), 'application/vnd.appimage');
    assert.equal(headAppImg.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headAppImg.headers.get('x-artifact-sha256'), sha256Buffer(appImageBuf));

    const getDeb = await fetch(`${baseUrl}/releases/${relId}/download-os/linux_deb`);
    assert.equal(getDeb.status, 200);
    assert.equal(getDeb.headers.get('content-type'), 'application/vnd.debian.binary-package');
    assert.match(getDeb.headers.get('content-disposition') || '', /attachment; filename="AJK-CodeDoctor-AI-0\.1\.0\.deb"/);
    const downloadedDeb = Buffer.from(await getDeb.arrayBuffer());
    assert.equal(sha256Buffer(downloadedDeb), sha256Buffer(debBuf));

    // 7. Path-traversal slot attempt blocked cleanly
    const travRes = await fetch(`${baseUrl}/releases/${relId}/download-os/..%2Fetc%2Fpasswd`);
    assert.equal(travRes.status, 400);

    // 8. Disable linux_deb artifact -> unavailable (404)
    const toggleOff = await fetch(`${baseUrl}/admin/releases/${relId}/artifacts/linux_deb`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(toggleOff.status, 200);
    const disabledDl = await fetch(`${baseUrl}/releases/${relId}/download-os/linux_deb`);
    assert.equal(disabledDl.status, 404);

    // 9. Admin analytics & delete
    const adminList = await fetch(`${baseUrl}/admin/releases`, {
      headers: { Authorization: `Bearer ${admin.token}` },
    });
    assert.equal(adminList.status, 200);
    const adminListData = (await adminList.json()) as { analytics: { total_downloads: number } };
    assert.equal(adminListData.analytics.total_downloads >= 1, true);

    const delRes = await fetch(`${baseUrl}/admin/releases/${relId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${admin.token}` },
    });
    assert.equal(delRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test('Package builder supports unlimited new plans, custom multi-year durations, archiving, and quota checks', async () => {
  const { dir, store } = makeTempStore();
  try {
    const admin = store.claimInitialAdmin({
      email: 'admin@example.com',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongAdminPassword!1',
    });

    // Add 7-year custom duration (84 months)
    const dur7y = store.upsertDuration(
      { slug: '7y', label: '7 Years', months: 84, sort_order: 65, is_active: true },
      admin.user.id
    );
    assert.equal(dur7y.months, 84);

    // Create unlimited custom plan
    const customPlan = store.upsertPlan(
      {
        slug: 'agency-unlimited',
        name: 'Agency Unlimited',
        tagline: 'Unlimited capacity plan',
        description: 'Custom unlimited tier',
        badge_label: 'Custom',
        is_free: false,
        sort_order: 90,
        is_active: true,
      },
      admin.user.id
    );

    store.upsertPlanFeature(
      customPlan.id,
      {
        feature_key: 'max_projects',
        feature_label: 'Saved Projects',
        category: 'Quotas',
        value_type: 'unlimited',
        value_text: 'unlimited',
        unit: '',
        sort_order: 1,
      },
      admin.user.id
    );

    store.upsertPlanDurationPricing(
      customPlan.id,
      {
        duration_id: dur7y.id,
        base_price_cents: 140000,
        discount_type: 'percent',
        discount_value: 30,
        promo_label: '7-Year Founders Discount',
        is_available: true,
      },
      admin.user.id
    );

    const dup = store.duplicatePlan(customPlan.id, admin.user.id);
    assert.ok(dup.slug.startsWith('agency-unlimited-copy'));

    // Archive preserves plan row while hiding from active public listing
    store.setPlanLifecycle(dup.id, 'archive', admin.user.id);
    const publicPlans = store.listPlans({ includeInactive: false, includeArchived: false });
    assert.equal(publicPlans.some((p) => p.id === dup.id), false);
    assert.equal(publicPlans.some((p) => p.id === customPlan.id), true);

    // Free user quota check blocks oversized ZIP or exceeded daily scans
    const dev = store.registerUser({
      email: 'quota@example.com',
      full_name: 'Quota Dev',
      password: 'Password123',
    });
    const overZipCheck = checkUploadAndScanQuota(store.getUserEffectiveEntitlements(dev.user.id), {
      incomingZipBytes: 150 * 1024 * 1024,
      isUploadAction: true,
    });
    assert.equal(overZipCheck.allowed, false);
    assert.equal(overZipCheck.limit_name, 'max_zip_size_mb');
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Payment webhook HMAC verification, manual approval, refund downgrade, and HTTP API lifecycle work end-to-end', async () => {
  const { dir, store } = makeTempStore();
  process.env.AJK_PAYMENT_WEBHOOK_SECRET = 'test_webhook_secret_123';

  const app = express();
  app.use(express.json());
  app.use('/api/v1', createApiV1Router(store, { appVersion: '0.1.0' }));
  const server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  try {
    const admin = store.claimInitialAdmin({
      email: 'owner@example.com',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongOwnerPassword!1',
    });
    const customer = store.registerUser({
      email: 'buyer@example.com',
      full_name: 'Buyer One',
      password: 'BuyerPassword123',
    });
    const plans = store.listPlans({ includeInactive: false, includeArchived: false });
    const proPlan = plans.find((p) => p.slug === 'professional')!;
    const annualDur = store.listDurations(true).find((d) => d.months === 12)!;

    // 0. Test manual bank checkout + admin manual approval flow
    const manualCustomer = store.registerUser({
      email: 'bankbuyer@example.com',
      full_name: 'Bank Buyer',
      password: 'BuyerPassword123',
    });
    const manualOrder = store.createCheckoutOrder({
      user_id: manualCustomer.user.id,
      plan_id: proPlan.id,
      duration_id: annualDur.id,
      provider_key: 'manual_bank',
      bank_reference: 'BANK-REF-2026-001',
    });
    assert.equal(manualOrder.payment!.status, 'pending');
    store.confirmPaymentAndActivate(String(manualOrder.payment!.id), admin.user.id, 'bank-ref-001');
    assert.equal(store.getUserEffectiveEntitlements(manualCustomer.user.id).plan.slug, 'professional');

    // Enable stripe_webhook provider as an admin before stripe checkout
    store.upsertPaymentProvider(
      {
        provider_key: 'stripe_webhook',
        display_name: 'Stripe Webhook',
        provider_type: 'webhook',
        is_enabled: true,
        instructions_text: '',
      },
      admin.user.id
    );

    // 1. Checkout via Stripe webhook provider creates PENDING order (never active until webhook/admin verifies)
    const order = store.createCheckoutOrder({
      user_id: customer.user.id,
      plan_id: proPlan.id,
      duration_id: annualDur.id,
      provider_key: 'stripe_webhook',
    });
    assert.equal(order.payment!.status, 'pending');
    assert.equal(store.getUserEffectiveEntitlements(customer.user.id).plan.slug, 'free');

    // 2. Reject invalid webhook signature
    const webhookPayload = JSON.stringify({ payment_id: order.payment!.id, event_type: 'payment.succeeded' });
    const badRes = await fetch(`${baseUrl}/webhooks/payment/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ajk-signature': 'deadbeef' },
      body: webhookPayload,
    });
    assert.equal(badRes.status, 401);

    // 3. Valid HMAC webhook activates Pro subscription immediately
    const validSig = crypto
      .createHmac('sha256', process.env.AJK_PAYMENT_WEBHOOK_SECRET)
      .update(webhookPayload)
      .digest('hex');
    const goodRes = await fetch(`${baseUrl}/webhooks/payment/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ajk-signature': validSig },
      body: webhookPayload,
    });
    assert.equal(goodRes.status, 200);
    assert.equal(store.getUserEffectiveEntitlements(customer.user.id).plan.slug, 'professional');

    // 4. Release binary upload + subscription download gate
    const rel = store.upsertRelease(
      {
        version: '0.2.0',
        title: 'Pro Subscriber Release',
        access_level: 'subscription',
        published: true,
        is_latest: true,
      },
      admin.user.id
    );
    const dummyBin = Buffer.from('MZ_DUMMY_INSTALLER_PAYLOAD_FOR_TESTING');
    const storageName = `${rel.id}_setup.exe`;
    fs.writeFileSync(path.join(store.releasesDir, storageName), dummyBin);
    store.attachReleaseArtifact(rel.id, 'setup', 'AJK-Setup-0.2.0.exe', storageName, sha256Buffer(dummyBin), dummyBin.byteLength, admin.user.id);

    // Unauthenticated download is blocked (401)
    const anonDl = await fetch(`${baseUrl}/releases/${rel.id}/download/setup`);
    assert.equal(anonDl.status, 401);

    // Paid Pro user download succeeds (200) and matches SHA-256 header
    const proDl = await fetch(`${baseUrl}/releases/${rel.id}/download/setup`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(proDl.status, 200);
    assert.equal(proDl.headers.get('x-artifact-sha256'), sha256Buffer(dummyBin));

    // 5. Refund reverts customer to Free cleanly
    store.rejectOrRefundPayment(String(order.payment!.id), 'refund', 'Customer requested refund', admin.user.id);
    assert.equal(store.getUserEffectiveEntitlements(customer.user.id).plan.slug, 'free');
  } finally {
    delete process.env.AJK_PAYMENT_WEBHOOK_SECRET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AI Gateway enforces disabled toggle, paid plan gate, SSRF guard, secret redaction, and safe success', async () => {
  const { dir, store } = makeTempStore();
  try {
    const admin = store.claimInitialAdmin({
      email: 'admin@example.com',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongAdminPassword!1',
    });
    const freeUser = store.registerUser({
      email: 'free@example.com',
      full_name: 'Free Dev',
      password: 'Password123',
    });
    const proUser = store.registerUser({
      email: 'pro@example.com',
      full_name: 'Pro Dev',
      password: 'Password123',
    });

    const proPlan = store.listPlans({ includeInactive: true, includeArchived: true }).find((p) => p.slug === 'professional')!;
    const monthlyDur = store.listDurations(true).find((d) => d.months === 1)!;
    store.adminAssignSubscription(
      { user_id: proUser.user.id, plan_id: proPlan.id, duration_id: monthlyDur.id, status: 'active' },
      admin.user.id
    );

    // 1. Free plan denied even when AI system is enabled
    const freeRes = await executeAuthorizedAiAssist(store, freeUser.user.id, {
      action: 'explain_issue',
      finding_title: 'SQL Injection Risk',
      finding_description: 'Raw input concatenated into query',
      finding_file_path: 'index.php',
    });
    assert.equal(freeRes.ok, false);
    assert.equal(freeRes.code, 'AI_PLAN_REQUIRED');

    // 2. Pro plan denied cleanly when no provider is configured
    const unconfRes = await executeAuthorizedAiAssist(store, proUser.user.id, {
      action: 'explain_issue',
      finding_title: 'SQL Injection Risk',
      finding_description: 'Raw input concatenated into query',
      finding_file_path: 'index.php',
    });
    assert.equal(unconfRes.ok, false);
    assert.equal(unconfRes.code, 'AI_NOT_CONFIGURED');

    // 3. Configure SSRF localhost blocked unless allow_local_endpoint is enabled
    store.upsertAiProvider(
      {
        provider_key: 'openai_mock',
        display_name: 'Mock OpenAI',
        api_format: 'openai_compatible',
        base_url: 'http://127.0.0.1:9999/v1',
        api_key: 'sk-test-secret-key',
        default_model: 'gpt-4o-mini',
        is_enabled: true,
        is_primary: true,
        allow_local_endpoint: false,
      },
      admin.user.id
    );
    const ssrfBlocked = await executeAuthorizedAiAssist(store, proUser.user.id, {
      action: 'suggest_fix',
      finding_title: 'Secret Exposure',
      finding_description: 'Hardcoded key',
      finding_file_path: 'config.php',
    });
    assert.equal(ssrfBlocked.ok, false);
    assert.match(ssrfBlocked.error || '', /Blocked unsafe AI provider endpoint/i);

    // 4. Enable HTTPS provider with mock fetch & verify secret redaction before sending upstream
    store.upsertAiProvider(
      {
        provider_key: 'openai_mock',
        display_name: 'Mock OpenAI HTTPS',
        api_format: 'openai_compatible',
        base_url: 'https://api.example-ai.test/v1',
        api_key: 'sk-live-secret-9999',
        default_model: 'gpt-4o-mini',
        is_enabled: true,
        is_primary: true,
      },
      admin.user.id
    );

    let capturedBody = '';
    const mockFetch: typeof fetch = async (_url, init) => {
      capturedBody = String(init?.body || '');
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Use PDO prepared statements with bound parameters.' } }],
          usage: { prompt_tokens: 45, completion_tokens: 18 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const successRes = await executeAuthorizedAiAssist(
      store,
      proUser.user.id,
      {
        action: 'suggest_fix',
        finding_title: 'DB Credential Exposure',
        finding_description: 'Hardcoded DB_PASSWORD',
        finding_file_path: '.env',
        code_snippet: 'DB_PASSWORD=SuperSecretRawPassword123\nAWS_SECRET_ACCESS_KEY=AKIAIOSFODNN7EXAMPLE',
      },
      mockFetch
    );
    assert.equal(successRes.ok, true);
    assert.equal(capturedBody.includes('SuperSecretRawPassword123'), false, 'Secrets must be redacted before AI prompt dispatch');
    assert.match(successRes.response_markdown || '', /prepared statements/i);

    // 5. Global AI switch off disables AI for everyone immediately
    store.updateSettings({ ai_system_enabled: false }, admin.user.id);
    const disabledRes = await executeAuthorizedAiAssist(store, proUser.user.id, {
      action: 'explain_issue',
      finding_title: 'Test',
      finding_description: 'Test',
      finding_file_path: 'a.php',
    });
    assert.equal(disabledRes.ok, false);
    assert.equal(disabledRes.code, 'AI_SYSTEM_DISABLED');
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
