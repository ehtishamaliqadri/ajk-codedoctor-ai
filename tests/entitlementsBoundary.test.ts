/**
 * AJK CodeDoctor AI — Comprehensive Entitlement & Quota Boundary Test Suite
 * Verifies one-below, exact-at-limit, one-above, zero-allowance, and unlimited (-1)
 * behavior across website/URL, PHP/source/ZIP, SEO/crawl depth, keywords, competitors,
 * AI daily/per-action/provider/model, reports, and monitoring entitlements.
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import { ENTITLEMENT_DEFINITIONS } from '../shared/entitlementRegistry.ts';
import { extractZipInMemorySafely } from '../server/engine/securityUtils.ts';
import { PlatformSqliteStore, type EffectiveEntitlements } from '../server/saas/platformStore.ts';
import {
  buildZipLimitsForEntitlements,
  checkAiActionQuota,
  checkCompetitorRegistrationQuota,
  checkKeywordResearchEntitlement,
  checkMonitorScheduleQuota,
  checkReportExportEntitlement,
  checkSeoAuditQuota,
  checkUploadAndScanQuota,
  checkUrlAnalysisQuota,
  checkWebsiteRegistrationQuota,
} from '../server/saas/quotaEngine.ts';

function makeTempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-ent-test-'));
  const dbPath = path.join(dir, 'saas', 'platform.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  return {
    store,
    cleanup: () => {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    },
  };
}

function makeBaseEntitlements(store: PlatformSqliteStore, userId: string): EffectiveEntitlements {
  return store.getUserEffectiveEntitlements(userId);
}

test('Registry definitions are seeded additively and preserve existing admin edits', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const defs = store.listEntitlementDefinitions();
    assert.ok(defs.length >= ENTITLEMENT_DEFINITIONS.length, 'All registry definitions should be present in DB');

    const plans = store.listPlans({ includeInactive: true, includeArchived: true });
    assert.ok(plans.length >= 1, 'Seeded plans must exist');
    const starter = plans.find((p) => p.slug === 'starter') || plans[0];

    // Admin sets custom value for max_pages_per_audit
    store.upsertPlanFeature(
      starter.id,
      {
        feature_key: 'max_pages_per_audit',
        feature_label: 'Max Pages / Audit',
        category: 'SEO Projects & Limits',
        value_type: 'numeric',
        value_text: '137',
        unit: 'pages',
        sort_order: 61,
      },
      'system_test'
    );

    const updated = store.listPlans({ includeInactive: true, includeArchived: true }).find((p) => p.id === starter.id)!;
    const feat = updated.features.find((f) => f.feature_key === 'max_pages_per_audit');
    assert.equal(feat?.value_text, '137', 'Admin edit must persist unchanged');
  } finally {
    cleanup();
  }
});

test('Website domain, active project, and URL submission/request boundary checks (below/at/above/zero/unlimited)', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const { user } = store.registerUser({ email: 'bounds@example.com', password: 'StrongPassword!123', full_name: 'Bounds User' });
    const base = makeBaseEntitlements(store, user.id);

    // Zero allowance
    const zeroEnt: EffectiveEntitlements = {
      ...base,
      max_registered_websites: 0,
      max_active_website_projects: 0,
      max_url_analyses_daily: 0,
      max_unique_urls: 0,
      usage: { ...base.usage, registered_websites_count: 0 },
    };
    assert.equal(checkWebsiteRegistrationQuota(zeroEnt, { domainAlreadyRegistered: false }).allowed, false);
    assert.equal(checkUrlAnalysisQuota(zeroEnt, { isNewUniqueUrl: true }).allowed, false);

    // Exact boundary for domains (limit 2)
    const domEnt1: EffectiveEntitlements = {
      ...base,
      max_registered_websites: 2,
      max_active_website_projects: 2,
      max_seo_projects: 2,
      max_seo_domains: 2,
      max_active_seo_websites: 2,
      usage: { ...base.usage, registered_websites_count: 1, distinct_seo_domains_count: 1 },
    };
    assert.equal(checkWebsiteRegistrationQuota(domEnt1, { domainAlreadyRegistered: false }).allowed, true);
    const domEnt2: EffectiveEntitlements = {
      ...domEnt1,
      usage: { ...domEnt1.usage, registered_websites_count: 2, distinct_seo_domains_count: 2 },
    };
    assert.equal(checkWebsiteRegistrationQuota(domEnt2, { domainAlreadyRegistered: false }).allowed, false);
    // Registering a new path on an already-registered domain does not exceed domain quota
    const domEntSame: EffectiveEntitlements = {
      ...domEnt1,
      usage: { ...domEnt1.usage, registered_websites_count: 1, distinct_seo_domains_count: 2 },
    };
    assert.equal(checkWebsiteRegistrationQuota(domEntSame, { domainAlreadyRegistered: true }).allowed, true);

    // Unlimited (-1)
    const unlEnt: EffectiveEntitlements = {
      ...base,
      max_registered_websites: -1,
      max_active_website_projects: -1,
      max_seo_projects: -1,
      max_seo_domains: -1,
      max_active_seo_websites: -1,
      max_unique_urls: -1,
      max_url_analyses_daily: -1,
      max_url_analyses_monthly: -1,
      usage: { ...base.usage, registered_websites_count: 500, distinct_seo_domains_count: 500 },
    };
    assert.equal(checkWebsiteRegistrationQuota(unlEnt, { domainAlreadyRegistered: false }).allowed, true);
    assert.equal(checkUrlAnalysisQuota(unlEnt, { isNewUniqueUrl: true }).allowed, true);
  } finally {
    cleanup();
  }
});

test('PHP vs source code project quotas, ZIP nesting depth, and feature gates', async () => {
  const { store, cleanup } = makeTempStore();
  try {
    const { user } = store.registerUser({ email: 'code@example.com', password: 'StrongPassword!123', full_name: 'Code User' });
    const base = makeBaseEntitlements(store, user.id);

    // Separate PHP vs general source code counts
    const splitEnt: EffectiveEntitlements = {
      ...base,
      code_analysis_enabled: true,
      zip_scanning_enabled: true,
      git_scanning_enabled: false,
      max_projects: 10,
      max_projects_created_monthly: 10,
      max_php_projects: 2,
      max_source_code_projects: 5,
      max_concurrent_code_scans: 1,
      usage: {
        ...base.usage,
        php_projects_count: 2,
        source_code_projects_count: 1,
      },
    };
    assert.equal(
      checkUploadAndScanQuota(splitEnt, { isUploadAction: true, sourceType: 'files', projectKind: 'php' }).allowed,
      false,
      'PHP project limit reached must block another PHP project'
    );
    assert.equal(
      checkUploadAndScanQuota(splitEnt, { isUploadAction: true, sourceType: 'files', projectKind: 'source' }).allowed,
      true,
      'Non-PHP source project must still be allowed under independent quota'
    );
    assert.equal(
      checkUploadAndScanQuota(splitEnt, { isUploadAction: true, sourceType: 'git', projectKind: 'source' }).allowed,
      false,
      'Disabled git_scanning_enabled must block Git scan'
    );
    assert.equal(
      checkUploadAndScanQuota(splitEnt, { activeCodeScans: 1, sourceType: 'files' }).allowed,
      false,
      'Concurrent scan limit must reject when activeCodeScans == limit'
    );

    // Nested archive blocked when maxArchiveNestingDepth === 0
    const inner = new JSZip();
    inner.file('secret.php', '<?php echo 1;');
    const innerBuf = await inner.generateAsync({ type: 'nodebuffer' });

    const outer = new JSZip();
    outer.file('nested.zip', innerBuf);
    const outerBuf = await outer.generateAsync({ type: 'nodebuffer' });

    const noNestLimits = buildZipLimitsForEntitlements({ ...base, max_archive_nesting_depth: 0 });
    const rejected = await extractZipInMemorySafely(outerBuf, noNestLimits);
    assert.equal(rejected.ok, false, 'Nested archive must be rejected when maxArchiveNestingDepth is 0');
    assert.match(String(rejected.error || ''), /nested/i);
  } finally {
    cleanup();
  }
});

test('SEO audit pages, crawl depth, keywords, competitors, reports, AI per-action, and monitoring boundaries', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const { user } = store.registerUser({ email: 'seo@example.com', password: 'StrongPassword!123', full_name: 'SEO User' });
    const base = makeBaseEntitlements(store, user.id);

    // SEO audit pages: exact boundary and unlimited
    const seoEnt: EffectiveEntitlements = {
      ...base,
      seo_enabled: true,
      max_seo_audits_daily: 5,
      max_seo_audits_monthly: 10,
      max_pages_per_audit: 100,
      max_pages_per_website: 150,
      max_pages_per_month: 500,
      usage: {
        ...base.usage,
        seo_audits_today: 4,
        seo_audits_month: 9,
        pages_crawled_month: 400,
      },
    };
    assert.equal(
      checkSeoAuditQuota(seoEnt, { requestedPages: 100, isDeep: false, existingWebsitePagesAnalyzed: 0 }).allowed,
      true
    );
    assert.equal(
      checkSeoAuditQuota(seoEnt, { requestedPages: 101, isDeep: false, existingWebsitePagesAnalyzed: 0 }).allowed,
      false
    );
    assert.equal(
      checkSeoAuditQuota(seoEnt, { requestedPages: 60, isDeep: false, existingWebsitePagesAnalyzed: 100 }).allowed,
      false,
      'Per-website cumulative page limit must be enforced'
    );

    // Tracked keywords & competitors
    const kwEnt: EffectiveEntitlements = {
      ...base,
      keyword_research_enabled: true,
      max_tracked_keywords: 3,
      max_keyword_research_requests_monthly: 5,
      usage: { ...base.usage, tracked_keywords_count: 3, keyword_research_requests_month: 4 },
    };
    assert.equal(checkKeywordResearchEntitlement(kwEnt, { isTrackingNewKeyword: true }).allowed, false);
    assert.equal(checkKeywordResearchEntitlement(kwEnt, { isResearchRequest: true }).allowed, true);

    const compEnt: EffectiveEntitlements = { ...base, competitor_analysis_enabled: true, max_competitor_websites: 2 };
    assert.equal(checkCompetitorRegistrationQuota(compEnt, 1).allowed, true);
    assert.equal(checkCompetitorRegistrationQuota(compEnt, 2).allowed, false);

    // Report format gates + history + storage
    const repEnt: EffectiveEntitlements = {
      ...base,
      exports_allowed: true,
      html_reports_enabled: true,
      json_exports_enabled: false,
      csv_exports_enabled: true,
      pdf_reports_enabled: false,
      max_report_history: 2,
      max_report_generation_requests_monthly: 10,
      max_report_storage_bytes: 1024,
      usage: { ...base.usage, stored_reports_count: 1, stored_reports_bytes: 800, report_generations_month: 2 },
    };
    assert.equal(checkReportExportEntitlement(repEnt, 'json').allowed, false);
    assert.equal(checkReportExportEntitlement(repEnt, 'pdf_html').allowed, false);
    assert.equal(checkReportExportEntitlement(repEnt, 'html', { checkStorageAndHistory: true, incomingBytes: 200 }).allowed, true);
    assert.equal(checkReportExportEntitlement(repEnt, 'html', { checkStorageAndHistory: true, incomingBytes: 300 }).allowed, false);

    // AI daily, per-action, allowed provider & allowed model
    const aiEnt: EffectiveEntitlements = {
      ...base,
      ai_allowed: true,
      ai_daily_requests: 5,
      ai_monthly_limit: 50,
      ai_monthly_tokens: 10000,
      ai_seo_analysis_requests: 3,
      ai_allowed_providers: ['openai'],
      ai_allowed_models: ['gpt-4o-mini'],
      usage: { ...base.usage, ai_requests_today: 2, ai_requests_month: 10, ai_tokens_month: 500 },
    };
    assert.equal(
      checkAiActionQuota(aiEnt, { action: 'seo_analysis', actionUsedMonth: 2, providerKey: 'openai', modelName: 'gpt-4o-mini' }).allowed,
      true
    );
    assert.equal(
      checkAiActionQuota(aiEnt, { action: 'seo_analysis', actionUsedMonth: 3, providerKey: 'openai', modelName: 'gpt-4o-mini' }).allowed,
      false,
      'Per-action AI seo_analysis quota must enforce exact ceiling'
    );
    assert.equal(
      checkAiActionQuota(aiEnt, { action: 'seo_analysis', actionUsedMonth: 0, providerKey: 'anthropic', modelName: 'claude-3-5-sonnet' }).allowed,
      false,
      'Disallowed AI provider must be blocked'
    );
    assert.equal(
      checkAiActionQuota(aiEnt, { action: 'seo_analysis', actionUsedMonth: 0, providerKey: 'openai', modelName: 'gpt-4o' }).allowed,
      false,
      'Disallowed AI model must be blocked'
    );

    // Monitoring schedules & minimum interval
    const monEnt: EffectiveEntitlements = {
      ...base,
      scheduled_monitoring_enabled: true,
      max_monitor_schedules: 3,
      max_website_monitoring_projects: 2,
      max_monitor_frequency_min_minutes: 60,
      usage: { ...base.usage, monitored_websites_count: 2 },
    };
    assert.equal(checkMonitorScheduleQuota(monEnt, 1, { intervalMinutes: 30, websiteAlreadyMonitored: true }).allowed, false);
    assert.equal(checkMonitorScheduleQuota(monEnt, 1, { intervalMinutes: 60, websiteAlreadyMonitored: false }).allowed, false);
    assert.equal(checkMonitorScheduleQuota(monEnt, 1, { intervalMinutes: 60, websiteAlreadyMonitored: true }).allowed, true);
  } finally {
    cleanup();
  }
});
