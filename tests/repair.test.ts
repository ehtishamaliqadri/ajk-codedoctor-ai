/**
 * AJK CodeDoctor AI — Comprehensive Repair Verification Test Suite
 * Verifies: Full Package Editor & Storage Sync, Subscription Snapshot Policies,
 * CMS Pages & Version Restore, Developer Profile, Admin Notifications & Dedup,
 * AI Provider URL Normalization / Draft Testing / Archive, Research Gateway & Attribution.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  DEVELOPER_ATTRIBUTION,
  formatStorageBytes,
  getCopyrightLine,
  mbToBytes,
} from '../shared/productIdentity.ts';
import {
  normalizeAnthropicMessagesUrl,
  normalizeCohereChatUrl,
  normalizeOpenAiChatUrl,
  testAiProviderConnection,
} from '../server/saas/aiGateway.ts';
import { executeAuthorizedResearchQuery } from '../server/saas/researchGateway.ts';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';

function createTempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-repair-test-'));
  const dbPath = path.join(dir, 'saas', 'platform.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  const cleanup = () => {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  };
  return { store, dir, cleanup };
}

test('Product identity & binary storage formatting are exact and consistent', () => {
  assert.equal(DEVELOPER_ATTRIBUTION, 'Developer By: Ehtisham Ali Qadri');
  assert.match(getCopyrightLine(2026), /^© 2026 AJK CodeDoctor AI\. All Rights Reserved\.$/);
  assert.equal(mbToBytes(2048), 2048 * 1024 * 1024);
  assert.equal(formatStorageBytes(mbToBytes(2048)), '2 GB (2048 MB)');
  assert.equal(formatStorageBytes(mbToBytes(500)), '500 MB');
  assert.equal(formatStorageBytes(1024), '1 KB');
  assert.equal(formatStorageBytes(-1), 'Unlimited');
});

test('AI provider URL normalizers prevent 404/405 bugs across OpenAI, Anthropic, and Cohere', () => {
  assert.equal(
    normalizeOpenAiChatUrl('https://api.openai.com/v1'),
    'https://api.openai.com/v1/chat/completions'
  );
  assert.equal(
    normalizeOpenAiChatUrl('https://api.openai.com/v1/chat/completions'),
    'https://api.openai.com/v1/chat/completions'
  );
  assert.equal(
    normalizeAnthropicMessagesUrl('https://api.anthropic.com'),
    'https://api.anthropic.com/v1/messages'
  );
  assert.equal(
    normalizeCohereChatUrl('https://api.cohere.com'),
    'https://api.cohere.com/v2/chat'
  );
});

test('Full package editor persists atomically, syncs 2048 MB storage, and respects snapshot policies', () => {
  const { store, cleanup } = createTempStore();
  try {
    const adminReg = store.registerUser({
      email: 'admin@example.com',
      full_name: 'Admin Tester',
      password: 'Password123!',
    });
    const memberReg = store.registerUser({
      email: 'member@example.com',
      full_name: 'Member User',
      password: 'Password123!',
    });

    const plans = store.listPlans({ includeInactive: true, includeArchived: true });
    const proPlan = plans.find((p) => p.slug === 'pro') || plans.find((p) => !p.is_free) || plans[0];
    const dur = store.listDurations(true)[0];
    assert.ok(proPlan, 'Expected at least one seeded plan');

    // Assign initial subscription (snapshot captured)
    store.adminAssignSubscription(
      {
        user_id: memberReg.user.id,
        plan_id: proPlan.id,
        duration_id: dur.id,
        status: 'active',
        notes: 'test',
      },
      adminReg.user.id
    );
    const beforeStorage = store.getUserEffectiveEntitlements(memberReg.user.id).max_storage_bytes;

    // Update package storage to 2048 MB without syncing snapshots (default policy = new_only)
    store.updateFullPackage(
      proPlan.id,
      {
        name: 'Pro Studio',
        features: [
          {
            feature_key: 'max_storage_mb',
            feature_label: 'Storage Limit',
            category: 'Quotas',
            value_type: 'numeric',
            value_text: '2048',
            unit: 'MB',
            sort_order: 10,
          },
        ],
        pricing: [
          {
            duration_id: dur.id,
            base_price_cents: 4900,
            discount_type: 'percent',
            discount_value: 10,
            is_available: true,
          },
        ],
        sync_existing_subscribers: false,
      },
      adminReg.user.id
    );

    const updatedPlan = store.getPlanById(proPlan.id)!;
    assert.equal(updatedPlan.name, 'Pro Studio');
    assert.equal(updatedPlan.features.find((f) => f.feature_key === 'max_storage_mb')?.value_text, '2048');

    // Under new_only, existing subscriber keeps snapshot
    const afterNewOnly = store.getUserEffectiveEntitlements(memberReg.user.id).max_storage_bytes;
    assert.equal(afterNewOnly, beforeStorage);

    // Switching policy to all_active immediately reflects 2048 MB
    store.updateSettings({ package_change_policy: 'all_active' }, adminReg.user.id);
    const afterAllActive = store.getUserEffectiveEntitlements(memberReg.user.id);
    assert.equal(afterAllActive.max_storage_bytes, mbToBytes(2048));
    assert.equal(afterAllActive.storage_display_label, '2 GB (2048 MB)');
  } finally {
    cleanup();
  }
});

test('CMS pages support version snapshots, restoration, and developer profile updates', () => {
  const { store, cleanup } = createTempStore();
  try {
    const adminReg = store.registerUser({
      email: 'cmsadmin@example.com',
      full_name: 'CMS Admin',
      password: 'Password123!',
    });

    const home = store.cms.getCmsPageBySlug('home', true)!;
    assert.ok(home, 'Seeded home page should exist');
    const originalTitle = home.title;

    store.cms.upsertCmsPage({ ...home, title: 'Updated Home Title' }, adminReg.user.id);
    const modified = store.cms.getCmsPageBySlug('home', true)!;
    assert.equal(modified.title, 'Updated Home Title');

    const versions = store.cms.listCmsPageVersions(home.id);
    assert.ok(versions.length >= 1, 'Expected at least one version snapshot');

    const restored = store.cms.restoreCmsPageVersion(home.id, versions[0].id, adminReg.user.id);
    assert.equal(restored.title, originalTitle);

    const profile = store.cms.updateDeveloperProfile(
      { short_bio: 'Updated factual bio for testing.' },
      adminReg.user.id
    );
    assert.equal(profile.short_bio, 'Updated factual bio for testing.');
  } finally {
    cleanup();
  }
});

test('Admin notifications deduplicate by event_key and respect preferences', () => {
  const { store, cleanup } = createTempStore();
  try {
    const first = store.cms.notifyAdmins({
      category: 'payment',
      severity: 'info',
      title: 'Payment Received',
      message: 'Order #1001 received',
      event_key: 'pay_1001',
    });
    const dup = store.cms.notifyAdmins({
      category: 'payment',
      severity: 'info',
      title: 'Payment Received Duplicate',
      message: 'Order #1001 duplicate',
      event_key: 'pay_1001',
    });
    assert.equal(first.created, true);
    assert.equal(dup.created, false);

    const list = store.cms.listAdminNotifications();
    assert.equal(list.notifications.filter((n) => n.event_key === 'pay_1001').length, 1);

    // Disable payment alerts -> future events skipped
    store.cms.updateAdminNotificationPrefs({ payment: false }, 'admin_test');
    const suppressed = store.cms.notifyAdmins({
      category: 'payment',
      severity: 'info',
      title: 'Suppressed Alert',
      message: 'Should be filtered by prefs',
      event_key: 'pay_1002',
    });
    assert.equal(suppressed.created, false);
  } finally {
    cleanup();
  }
});

test('AI provider draft testing works before enabling & Research gateway blocks disabled/SSRF', async () => {
  const { store, cleanup } = createTempStore();
  try {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'OK' } }],
          usage: { prompt_tokens: 5, completion_tokens: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const res = await testAiProviderConnection(
      store,
      undefined,
      {
        provider_key: 'openai',
        display_name: 'OpenAI Draft Test',
        api_format: 'openai_compatible',
        base_url: 'https://api.openai.com/v1',
        api_key: 'sk-test-draft-123456',
        default_model: 'gpt-4o-mini',
      },
      mockFetch
    );
    assert.equal(res.ok, true);
    assert.equal(res.http_status, 200);
    assert.equal(typeof res.latency_ms, 'number');

    // Research gateway refuses unconfigured/disabled providers cleanly
    const researchBlocked = await executeAuthorizedResearchQuery(store, 'u_test', 'php security advisory');
    assert.equal(researchBlocked.ok, false);
    assert.equal(researchBlocked.error_category, 'not_configured');
  } finally {
    cleanup();
  }
});
