/**
 * AJK CodeDoctor AI — Production Readiness Regression Test Suite
 * Verifies scheduled monitoring worker, idempotency, retries, failure notifications,
 * package entitlement lifecycle, SSRF-guarded JS renderer fallback, CWV mobile+desktop,
 * verified SQLite backup/restore round-trip, and production licensing/config integrity.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import { checkKeywordResearchEntitlement, checkMonitorScheduleQuota } from '../server/saas/quotaEngine.ts';
import { fetchPageSpeedComparison } from '../server/seo-intel/auditEngine.ts';
import { probeJsRendererCapability, renderPageWithJsIfAvailable } from '../server/seo-intel/jsRenderer.ts';
import { computeNextRunIso, isValidTimezone, runMonitorWorkerTick } from '../server/seo-intel/monitorWorker.ts';
import { runDatabaseBackup } from '../scripts/backup-db.ts';
import { runDatabaseRestore } from '../scripts/restore-db.ts';

const ROOT = path.resolve(process.cwd());

async function createTempPlatformStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-prod-test-'));
  const dbPath = path.join(dir, 'platform.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  await store.ensureReady();
  return { dir, dbPath, store };
}

test('timezone validation and next-run scheduling helper work reliably', () => {
  assert.equal(isValidTimezone('UTC'), true);
  assert.equal(isValidTimezone('Asia/Karachi'), true);
  assert.equal(isValidTimezone('Invalid/Zone_XYZ'), false);

  const base = new Date('2026-12-18T10:00:00.000Z');
  const nextDaily = computeNextRunIso(base, 1440, 'Asia/Karachi');
  assert.equal(nextDaily, '2026-12-19T10:00:00.000Z');
  // Minimum interval clamped to 15 minutes
  const nextMin = computeNextRunIso(base, 1, 'UTC');
  assert.equal(nextMin, '2026-12-18T10:15:00.000Z');
});

test('scheduled monitoring worker executes due audit, enforces idempotency, retries failures, and notifies admins', async () => {
  const { dir, dbPath, store } = await createTempPlatformStore();
  let reopenStore: PlatformSqliteStore | null = null;
  try {
    const reg = store.registerUser({
      email: 'monitor-test@example.com',
      password: 'StrongPassword!123',
      full_name: 'Monitor Tester',
    });
    const adminUser =
      store.listUsers()[0] ??
      store.registerUser({
        email: 'admin-mon@example.com',
        password: 'AdminPassword!123',
        full_name: 'Admin Tester',
      }).user;

    // Assign a plan with scheduled monitoring enabled and max_monitor_schedules = 1
    const plan = store.upsertPlan({
      slug: 'prod-monitor-plan',
      name: 'Monitor QA Plan',
      tagline: 'QA tier',
      description: 'End-to-end test package',
      badge_label: 'QA',
      is_free: false,
      is_active: true,
      sort_order: 99,
    });
    store.updateFullPackage(
      plan.id,
      {
        features: [
          { feature_key: 'scheduled_monitoring_enabled', feature_label: 'Scheduled Monitoring', category: 'Monitoring', value_type: 'boolean', value_text: 'true', unit: '', sort_order: 1 },
          { feature_key: 'max_monitor_schedules', feature_label: 'Max Schedules', category: 'Monitoring', value_type: 'numeric', value_text: '1', unit: 'schedules', sort_order: 2 },
          { feature_key: 'keyword_research_enabled', feature_label: 'Keywords', category: 'Research', value_type: 'boolean', value_text: 'false', unit: '', sort_order: 3 },
          { feature_key: 'max_seo_audits_monthly', feature_label: 'Audits', category: 'SEO', value_type: 'numeric', value_text: '10', unit: 'audits', sort_order: 4 },
          { feature_key: 'max_pages_per_month', feature_label: 'Pages', category: 'SEO', value_type: 'numeric', value_text: '100', unit: 'pages', sort_order: 5 },
        ],
      },
      adminUser.id
    );
    const monthlyDur = store.listDurations()[0];
    store.adminAssignSubscription(
      { user_id: reg.user.id, plan_id: plan.id, duration_id: monthlyDur.id, status: 'active' },
      adminUser.id
    );

    const entBefore = store.getUserEffectiveEntitlements(reg.user.id);
    assert.equal(entBefore.scheduled_monitoring_enabled, true);
    assert.equal(entBefore.max_monitor_schedules, 1);
    assert.equal(checkKeywordResearchEntitlement(entBefore).allowed, false);
    assert.equal(checkMonitorScheduleQuota(entBefore, 0).allowed, true);
    assert.equal(checkMonitorScheduleQuota(entBefore, 1).allowed, false);

    const website = store.seoIntel.createWebsite(reg.user.id, {
      name: 'QA Target Site',
      primary_url: 'https://qa-monitor.example/',
    });
    const dueIso = '2026-12-01T00:00:00.000Z';
    const sched = store.seoIntel.createMonitorSchedule({
      website_id: website.id,
      user_id: reg.user.id,
      scan_mode: 'homepage_quick',
      interval_minutes: 1440,
      timezone: 'UTC',
      enabled: true,
      next_run_at: dueIso,
      max_retries: 0,
      notify_on_failure: true,
    });

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /\n', { status: 200 });
      if (url.includes('sitemap')) return new Response('', { status: 404 });
      if (url.includes('indexnow')) return new Response('', { status: 404 });
      return new Response(
        '<!doctype html><html lang="en"><head><title>QA Monitor Home Page</title><meta name="description" content="Valid description for scheduled audit verification." /><meta name="viewport" content="width=device-width,initial-scale=1" /></head><body><h1>Welcome QA</h1><p>Deterministic scheduled monitoring verification content.</p></body></html>',
        { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }
      );
    };

    const tick1 = await runMonitorWorkerTick(store, {
      workerId: 'test-worker-1',
      fetchFn: mockFetch,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      now: new Date('2026-12-01T00:05:00.000Z'),
    });
    assert.equal(tick1.claimed, 1);
    assert.equal(tick1.succeeded, 1);
    assert.equal(store.seoIntel.listAuditRunsByWebsite(website.id, reg.user.id).length, 1);

    // Re-running same due timestamp must be skipped by idempotency key
    store.seoIntel.updateMonitorSchedule(sched.id, reg.user.id, { next_run_at: dueIso });
    const tickDup = await runMonitorWorkerTick(store, {
      workerId: 'test-worker-2',
      fetchFn: mockFetch,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      now: new Date('2026-12-01T00:06:00.000Z'),
    });
    assert.equal(tickDup.succeeded, 0);
    assert.equal(store.seoIntel.listAuditRunsByWebsite(website.id, reg.user.id).length, 1);

    // Failure path triggers admin notification (max_retries = 0)
    const failDueIso = '2026-12-02T00:00:00.000Z';
    store.seoIntel.updateMonitorSchedule(sched.id, reg.user.id, { next_run_at: failDueIso });
    const failTick = await runMonitorWorkerTick(store, {
      workerId: 'test-worker-3',
      fetchFn: async () => {
        throw new Error('Upstream network timeout');
      },
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      now: new Date('2026-12-02T00:05:00.000Z'),
    });
    assert.equal(failTick.failed, 1);
    const adminNotifs = store.cms.listAdminNotifications({ limit: 20 }).notifications;
    assert.equal(
      adminNotifs.some((n) => n.title.includes('Scheduled Website Monitor Failed')),
      true
    );

    // Retention pruning removes backdated runs
    store.close();
    const rawDb = new DatabaseSync(dbPath);
    try {
      rawDb.exec("UPDATE website_monitor_runs SET started_at = '2020-01-01T00:00:00.000Z'");
    } finally {
      rawDb.close();
    }
    reopenStore = new PlatformSqliteStore(dbPath);
    await reopenStore.ensureReady();
    const pruned = reopenStore.seoIntel.pruneOldMonitorRuns(30);
    assert.ok(pruned >= 1);
  } finally {
    reopenStore?.close();
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('jsRenderer blocks SSRF targets and honestly reports unavailable when Playwright/Chromium missing', async () => {
  const blocked = await renderPageWithJsIfAvailable('http://127.0.0.1:8080/internal-admin');
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.html, '');

  const cap = await probeJsRendererCapability(true);
  if (!cap.available) {
    const res = await renderPageWithJsIfAvailable('https://example.com/', {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
    });
    assert.equal(res.status, 'unavailable');
    assert.equal(res.html, '');
  } else {
    assert.equal(cap.engine, 'playwright_chromium');
  }
});

test('PageSpeed Insights comparison distinguishes mobile CrUX field data vs desktop lab-only data', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const u = new URL(String(input));
    const strategy = u.searchParams.get('strategy');
    if (strategy === 'mobile') {
      return new Response(
        JSON.stringify({
          lighthouseResult: {
            categories: { performance: { score: 0.78 } },
            audits: { 'largest-contentful-paint': { numericValue: 2600 }, 'cumulative-layout-shift': { numericValue: 0.08 } },
          },
          loadingExperience: {
            metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2450 }, INTERACTION_TO_NEXT_PAINT: { percentile: 180 } },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        lighthouseResult: {
          categories: { performance: { score: 0.94 } },
          audits: { 'largest-contentful-paint': { numericValue: 1300 }, 'cumulative-layout-shift': { numericValue: 0.02 } },
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const res = await fetchPageSpeedComparison('https://example.com/', 'TEST_KEY_MOCK', 'both', mockFetch);
  assert.equal(res.mobile?.available, true);
  assert.equal(res.mobile?.field_data_present, true);
  assert.equal(res.mobile?.inp_ms, 180);
  assert.equal(res.desktop?.available, true);
  assert.equal(res.desktop?.field_data_present, false);
  assert.equal(res.desktop?.performance_score, 94);
});

test('backup and restore scripts verify SHA-256 manifests and reject tampered files', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-bak-test-'));
  try {
    const storageSrc = path.join(tmp, 'src-storage');
    const storageDest = path.join(tmp, 'dst-storage');
    const bakDir = path.join(tmp, 'backups');
    fs.mkdirSync(path.join(storageSrc, 'saas'), { recursive: true });
    fs.writeFileSync(path.join(storageSrc, 'saas', 'platform.sqlite'), 'FAKE_SQLITE_BYTES_V1');

    const backup = runDatabaseBackup(storageSrc, bakDir);
    assert.equal(backup.files.length, 1);

    const restored = runDatabaseRestore(backup.backupDir, storageDest);
    assert.deepEqual(restored.restored, ['platform.sqlite']);
    assert.equal(fs.readFileSync(path.join(storageDest, 'saas', 'platform.sqlite'), 'utf8'), 'FAKE_SQLITE_BYTES_V1');

    // Second restore produces a safety .bak copy
    const restored2 = runDatabaseRestore(backup.backupDir, storageDest);
    assert.equal(restored2.safetyBackups.length, 1);

    // Tampered backup must be rejected
    fs.writeFileSync(path.join(backup.backupDir, 'platform.sqlite'), 'TAMPERED_BYTES');
    assert.throws(() => runDatabaseRestore(backup.backupDir, storageDest), /SHA-256 mismatch/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('production licensing, deployment configs, and env templates exist without real secret leaks', () => {
  const requiredFiles = [
    'LICENSE',
    'COPYRIGHT.md',
    'THIRD_PARTY_NOTICES.md',
    'LICENSES/MIT.txt',
    '.env.example',
    '.env.production.example',
    '.htaccess',
    'DEPLOYMENT.md',
    'deploy/nginx.conf.example',
    'deploy/apache-vhost.conf.example',
    'deploy/ecosystem.config.cjs',
    'deploy/cron.example',
  ];
  for (const rel of requiredFiles) {
    const full = path.join(ROOT, rel);
    assert.equal(fs.existsSync(full), true, `Missing required file: ${rel}`);
    const content = fs.readFileSync(full, 'utf8');
    assert.equal(/AIza[0-9A-Za-z\-_]{35}|sk-[a-zA-Z0-9]{20,}/.test(content), false, `Secret-like pattern detected in ${rel}`);
  }
  const license = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8');
  assert.ok(license.includes('MIT License'));
  assert.ok(license.includes('Ehtisham Ali Qadri'));
});
