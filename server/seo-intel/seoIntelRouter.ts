/**
 * AJK CodeDoctor AI — Website Intelligence, SEO, AEO, GEO, AI Visibility & Reporting REST Router
 * Mounted under /api/v1 in server/saas/apiV1Router.ts.
 * Enforces authentication, ownership isolation, SSRF protection, and backend subscription quotas.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import express from 'express';
import type { PlatformSqliteStore } from '../saas/platformStore.ts';
import {
  checkAiVisibilityQuota,
  checkBacklinkCheckQuota,
  checkCompetitorQuota,
  checkCompetitorRegistrationQuota,
  checkKeywordResearchEntitlement,
  checkMonitorScheduleQuota,
  checkReportExportEntitlement,
  checkSeoAuditQuota,
  checkWebsiteRegistrationQuota,
} from '../saas/quotaEngine.ts';
import { executeAuthorizedAiAssist } from '../saas/aiGateway.ts';
import { fetchSafeUrl, parseAndValidatePublicUrl, type DnsLookupAllFn } from '../scanner/ssrfGuard.ts';
import { runWebsiteSecurityScanJob } from '../scanner/websiteScanner.ts';
import {
  compareAuditRuns,
  computeReputationEvidence,
  fetchPageSpeedComparison,
  fetchPageSpeedInsights,
  generateAuditReportContent,
  runComprehensiveWebsiteAudit,
  type WebsiteBusinessProfile,
} from './auditEngine.ts';
import { parseHtmlPage, runSafeWebsiteCrawl } from './crawlerEngine.ts';
import { executeAiVisibilityTest, generateVisibilityQueries } from './aiVisibilityService.ts';
import {
  fetchAhrefsDomainRating,
  fetchAllConfiguredAuthorityMetrics,
  fetchMajesticMetrics,
  fetchMozUrlMetrics,
  runDomainInfrastructureAudit,
  type AuthorityProviderSnapshot,
} from './domainIntelService.ts';
import { resolveJobPriorityForEntitlement, sharedCrawlJobQueue, type JobPriority } from './crawlJobQueue.ts';
import { probeJsRendererCapability } from './jsRenderer.ts';
import { computeNextRunIso, isValidTimezone, runMonitorWorkerTick } from './monitorWorker.ts';
import { BEYONDSEO_CAPABILITY_MAP, BEYONDSEO_LICENSE_NOTICE, GOOGLE_AI_GUIDANCE_NOTE, STANDARDS_RULES_REGISTRY } from './standardsRegistry.ts';
import type { AuditFindingRecord, ScanMode } from './websiteIntelStore.ts';

export interface SeoIntelRouterOptions {
  appVersion: string;
  requireAuth: express.RequestHandler;
  requireAdmin: express.RequestHandler;
  fetchFn?: typeof fetch;
  lookupFn?: DnsLookupAllFn;
  allowLocalForTests?: boolean;
}

function resolveScanModeParams(
  mode: ScanMode,
  entMaxPages: number,
  entMaxDepth: number,
  globalMaxPages: number,
  globalMaxDepth: number
): {
  pageLimit: number;
  maxDepth: number;
  runSeo: boolean;
  runSecurity: boolean;
  isDeep: boolean;
  ceilingNotice: string | null;
} {
  const pkgPages = entMaxPages === -1 ? Math.max(globalMaxPages, 2000) : Math.max(1, entMaxPages);
  const pkgDepth = entMaxDepth === -1 ? Math.max(globalMaxDepth, 10) : Math.max(0, entMaxDepth);
  const infraPagesActive = globalMaxPages > 0 && pkgPages > globalMaxPages;
  const infraDepthActive = globalMaxDepth >= 0 && pkgDepth > globalMaxDepth;
  const effectivePages = infraPagesActive ? globalMaxPages : pkgPages;
  const effectiveDepth = infraDepthActive ? globalMaxDepth : pkgDepth;

  const notices: string[] = [];
  if (infraPagesActive) {
    notices.push(`Infrastructure safety ceiling limits crawl to ${globalMaxPages} pages/audit (your package allows ${entMaxPages === -1 ? 'unlimited' : entMaxPages}).`);
  }
  if (infraDepthActive) {
    notices.push(`Infrastructure safety ceiling limits crawl depth to ${globalMaxDepth} (your package allows ${entMaxDepth === -1 ? 'unlimited' : entMaxDepth}).`);
  }
  const ceilingNotice = notices.length > 0 ? notices.join(' ') : null;

  switch (mode) {
    case 'homepage_quick':
      return { pageLimit: 1, maxDepth: 0, runSeo: true, runSecurity: false, isDeep: false, ceilingNotice: null };
    case 'priority_pages':
      return { pageLimit: Math.max(1, Math.min(10, effectivePages)), maxDepth: Math.min(1, effectiveDepth), runSeo: true, runSecurity: false, isDeep: false, ceilingNotice };
    case 'full_crawl':
      return { pageLimit: Math.max(1, effectivePages), maxDepth: effectiveDepth, runSeo: true, runSecurity: false, isDeep: false, ceilingNotice };
    case 'custom_url':
      return { pageLimit: 1, maxDepth: 0, runSeo: true, runSecurity: false, isDeep: false, ceilingNotice: null };
    case 'deep_verified':
      return { pageLimit: Math.max(1, effectivePages), maxDepth: effectiveDepth, runSeo: true, runSecurity: true, isDeep: true, ceilingNotice };
    case 'security_only':
      return { pageLimit: 1, maxDepth: 0, runSeo: false, runSecurity: true, isDeep: false, ceilingNotice: null };
    case 'seo_plus_security':
      return { pageLimit: Math.max(1, effectivePages), maxDepth: effectiveDepth, runSeo: true, runSecurity: true, isDeep: false, ceilingNotice };
    case 'seo_only':
    case 'standard_seo':
    default:
      return { pageLimit: Math.max(1, effectivePages), maxDepth: effectiveDepth, runSeo: true, runSecurity: false, isDeep: false, ceilingNotice };
  }
}

export function createSeoIntelRouter(store: PlatformSqliteStore, opts: SeoIntelRouterOptions): express.Router {
  const router = express.Router();
  const { requireAuth, requireAdmin, appVersion } = opts;

  const getUserId = (req: express.Request): string => {
    const u = (req as unknown as { saasUser?: { id: string } }).saasUser;
    return u?.id || '';
  };

  // ==================== USER WEBSITE INTELLIGENCE ROUTES ====================

  router.get('/websites', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const includeArchived = req.query.include_archived === 'true';
    const websites = store.seoIntel.listWebsitesByUser(uid, includeArchived);
    const ent = store.getUserEffectiveEntitlements(uid);
    res.json({
      websites,
      entitlements: {
        max_registered_websites: ent.max_registered_websites,
        max_pages_per_audit: ent.max_pages_per_audit,
        max_pages_per_month: ent.max_pages_per_month,
        max_seo_audits_monthly: ent.max_seo_audits_monthly,
        max_security_scans_monthly: ent.max_security_scans_monthly,
        max_deep_audits_monthly: ent.max_deep_audits_monthly,
        max_ai_visibility_tests_monthly: ent.max_ai_visibility_tests_monthly,
        max_ai_visibility_queries_monthly: ent.max_ai_visibility_queries_monthly,
        max_competitor_analyses_monthly: ent.max_competitor_analyses_monthly,
        max_backlink_checks_monthly: ent.max_backlink_checks_monthly,
        seo_enabled: ent.seo_enabled,
        aeo_enabled: ent.aeo_enabled,
        geo_enabled: ent.geo_enabled,
        ai_visibility_enabled: ent.ai_visibility_enabled,
        competitor_analysis_enabled: ent.competitor_analysis_enabled,
        backlink_analysis_enabled: ent.backlink_analysis_enabled,
        local_seo_enabled: ent.local_seo_enabled,
        international_seo_enabled: ent.international_seo_enabled,
        scheduled_monitoring_enabled: ent.scheduled_monitoring_enabled,
        max_monitor_schedules: ent.max_monitor_schedules,
        js_rendering_enabled: ent.js_rendering_enabled,
        keyword_research_enabled: ent.keyword_research_enabled,
        max_research_api_calls_monthly: ent.max_research_api_calls_monthly,
        pdf_reports_enabled: ent.pdf_reports_enabled,
        verified_domains_limit: ent.verified_domains_limit,
        priority_processing_enabled: ent.priority_processing_enabled,
      },
      usage: {
        registered_websites_count: ent.usage.registered_websites_count,
        websites_scanned_today: ent.usage.websites_scanned_today,
        websites_scanned_month: ent.usage.websites_scanned_month,
        pages_crawled_month: ent.usage.pages_crawled_month,
        seo_audits_month: ent.usage.seo_audits_month,
        security_scans_month: ent.usage.security_scans_month,
        deep_audits_month: ent.usage.deep_audits_month,
        ai_visibility_tests_month: ent.usage.ai_visibility_tests_month,
        ai_visibility_queries_month: ent.usage.ai_visibility_queries_month,
        competitor_analyses_month: ent.usage.competitor_analyses_month,
        backlink_checks_month: ent.usage.backlink_checks_month,
        active_monitor_schedules_count: ent.usage.active_monitor_schedules_count,
        research_api_calls_month: ent.usage.research_api_calls_month,
      },
    });
  });

  router.post('/websites', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const body = (req.body || {}) as { name?: string; primary_url?: string; category?: string; business_type?: string; profile?: WebsiteBusinessProfile };
    if (!body.primary_url?.trim()) {
      res.status(400).json({ error: 'primary_url is required.' });
      return;
    }

    try {
      const withScheme = /^https?:\/\//i.test(body.primary_url.trim()) ? body.primary_url.trim() : `https://${body.primary_url.trim()}`;
      const validated = await parseAndValidatePublicUrl(withScheme, { lookupFn: opts.lookupFn, allowLocalForTests: opts.allowLocalForTests });
      const normalizedDomain = validated.hostname.toLowerCase().replace(/^www\./, '');
      const existingWebsites = store.seoIntel.listWebsitesByUser(uid, false);
      const domainAlreadyRegistered = existingWebsites.some((w) => w.domain.toLowerCase() === normalizedDomain);
      const ent = store.getUserEffectiveEntitlements(uid);
      const quota = checkWebsiteRegistrationQuota(ent, { domainAlreadyRegistered, isSeoProject: true });
      if (!quota.allowed) {
        res.status(quota.code === 'ACCOUNT_SUSPENDED' ? 403 : 429).json({ error: quota.error, code: quota.code, limit_name: quota.limit_name });
        return;
      }
      const website = store.seoIntel.createWebsite(uid, {
        name: String(body.name || ''),
        primary_url: withScheme,
        category: body.category,
        business_type: body.business_type,
        profile: body.profile,
      });
      res.status(201).json({ website });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid or restricted website URL.' });
    }
  });

  router.get('/websites/:id', requireAuth, (req, res) => {
    const website = store.seoIntel.getWebsiteById(String(req.params.id), getUserId(req));
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ website });
  });

  router.put('/websites/:id', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const body = (req.body || {}) as { name?: string; primary_url?: string; category?: string; business_type?: string; status?: 'active' | 'archived'; domain_id?: string | null };
    try {
      if (body.primary_url) {
        const withScheme = /^https?:\/\//i.test(body.primary_url.trim()) ? body.primary_url.trim() : `https://${body.primary_url.trim()}`;
        await parseAndValidatePublicUrl(withScheme, { lookupFn: opts.lookupFn, allowLocalForTests: opts.allowLocalForTests });
        body.primary_url = withScheme;
      }
      const updated = store.seoIntel.updateWebsite(String(req.params.id), uid, body);
      if (!updated) {
        res.status(404).json({ error: 'Website not found.' });
        return;
      }
      res.json({ website: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not update website.' });
    }
  });

  router.put('/websites/:id/profile', requireAuth, (req, res) => {
    const updated = store.seoIntel.updateWebsiteProfile(String(req.params.id), getUserId(req), (req.body || {}) as WebsiteBusinessProfile);
    if (!updated) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ website: updated });
  });

  router.delete('/websites/:id', requireAuth, (req, res) => {
    const ok = store.seoIntel.deleteWebsite(String(req.params.id), getUserId(req));
    if (!ok) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/websites/:id/dashboard', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const audits = store.seoIntel.listAuditRunsByWebsite(website.id, uid);
    const latestRun = audits[0] ?? null;
    const findings = latestRun ? store.seoIntel.listFindings({ website_id: website.id, user_id: uid, run_id: latestRun.id }) : [];
    const crawls = store.seoIntel.listCrawlJobsByWebsite(website.id, uid);
    const keywords = store.seoIntel.listKeywords(website.id, uid);
    const competitors = store.seoIntel.listCompetitors(website.id, uid);
    const backlinks = store.seoIntel.listBacklinks(website.id, uid);
    const reputation = computeReputationEvidence(backlinks);
    const aiVisibilityTests = store.seoIntel.listAiVisibilityTests(website.id, uid);
    const recommendations = latestRun ? store.seoIntel.listRecommendations(website.id, uid, latestRun.id) : [];
    const reports = store.seoIntel.listReportsByWebsite(website.id, uid);
    const verifiedDom = store.ext.getVerifiedDomainForUser(uid, website.domain);

    res.json({
      website,
      domain_verified: Boolean(verifiedDom),
      verified_domain: verifiedDom || null,
      latest_audit: latestRun,
      audits_count: audits.length,
      recent_audits: audits.slice(0, 10),
      findings_summary: {
        total: findings.length,
        open: findings.filter((f) => f.status === 'open').length,
        critical: findings.filter((f) => f.severity === 'critical').length,
        high: findings.filter((f) => f.severity === 'high').length,
        medium: findings.filter((f) => f.severity === 'medium').length,
        low: findings.filter((f) => f.severity === 'low').length,
        fixed_or_verified: findings.filter((f) => f.status === 'fixed' || f.status === 'verified').length,
      },
      latest_crawl: crawls[0] ?? null,
      counts: {
        keywords: keywords.length,
        competitors: competitors.length,
        backlinks: backlinks.length,
        ai_visibility_tests: aiVisibilityTests.length,
        recommendations: recommendations.length,
        reports: reports.length,
      },
      reputation,
      guidance_note: GOOGLE_AI_GUIDANCE_NOTE,
    });
  });

  // ---- Crawl & Comprehensive Audit ----
  router.post('/websites/:id/crawl', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }

    const body = (req.body || {}) as {
      scan_mode?: ScanMode;
      custom_url?: string;
      priority_urls?: string[];
      page_limit?: number;
      include_pagespeed?: boolean;
    };

    const settings = store.seoIntel.getSettings();
    if (!settings.crawler_enabled) {
      res.status(503).json({ error: 'Website crawler is currently disabled by administrator.' });
      return;
    }

    const scanMode: ScanMode = body.scan_mode || settings.default_scan_mode || 'standard_seo';
    const ent = store.getUserEffectiveEntitlements(uid);
    const modeParams = resolveScanModeParams(
      scanMode,
      ent.max_pages_per_audit,
      ent.max_crawl_depth,
      settings.global_max_pages_per_audit,
      settings.global_max_depth
    );
    const requestedPages = body.page_limit
      ? Math.max(1, body.page_limit)
      : modeParams.pageLimit;

    // Deep scan requires verified domain ownership
    const verifiedDom = store.ext.getVerifiedDomainForUser(uid, website.domain);
    if (modeParams.isDeep && !verifiedDom) {
      res.status(403).json({ error: `Verified domain ownership is required for Deep Audit mode on "${website.domain}". Verify your domain first.` });
      return;
    }

    // Explicit page ceiling rejection instead of silent reduction when caller requests more than allowed
    if (modeParams.runSeo && body.page_limit && body.page_limit > modeParams.pageLimit) {
      const isInfra = modeParams.pageLimit < (ent.max_pages_per_audit === -1 ? 2000 : ent.max_pages_per_audit);
      res.status(429).json({
        error: isInfra
          ? `Requested ${body.page_limit} pages exceeds infrastructure ceiling (${modeParams.pageLimit} pages/audit). ${modeParams.ceilingNotice || ''}`
          : `Requested ${body.page_limit} pages exceeds your ${ent.plan.name} plan limit of ${ent.max_pages_per_audit} pages per audit.`,
        code: isInfra ? 'INFRA_LIMIT_EXCEEDED' : 'QUOTA_EXCEEDED',
        limit_name: isInfra ? 'global_max_pages_per_audit' : 'max_pages_per_audit',
        package_limit: ent.max_pages_per_audit,
        infrastructure_ceiling: settings.global_max_pages_per_audit,
      });
      return;
    }

    const monthPrefix = new Date().toISOString().slice(0, 7);
    const recentAudits = store.seoIntel.listAuditRunsByWebsite(website.id, uid);
    const websiteAlreadyAuditedThisMonth = recentAudits.some((a) => String(a.created_at || '').startsWith(monthPrefix));
    const existingWebsitePagesAnalyzed = store.getDistinctPagesAnalyzedForWebsite(website.id, uid);

    const quota = checkSeoAuditQuota(ent, {
      requestedPages: modeParams.runSeo ? Math.min(requestedPages, modeParams.pageLimit) : 0,
      isDeep: modeParams.isDeep,
      includeSecurity: modeParams.runSecurity,
      activeCrawlJobs: store.seoIntel.countActiveCrawlJobs(uid),
      websiteAlreadyAuditedThisMonth,
      existingWebsitePagesAnalyzed,
    });
    if (!quota.allowed) {
      res.status(quota.code === 'ACCOUNT_SUSPENDED' ? 403 : 429).json({ error: quota.error, code: quota.code, limit_name: quota.limit_name });
      return;
    }

    const targetUrl = scanMode === 'custom_url' && body.custom_url?.trim() ? body.custom_url.trim() : website.primary_url;
    try {
      await parseAndValidatePublicUrl(targetUrl, { lookupFn: opts.lookupFn, allowLocalForTests: opts.allowLocalForTests });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Blocked or invalid target URL.' });
      return;
    }

    let securityJobId: string | null = null;
    if (modeParams.runSecurity) {
      const secJob = store.ext.createWebsiteScanJob({
        user_id: uid,
        target_url: targetUrl,
        hostname: website.domain,
        scan_mode: modeParams.isDeep ? 'verified_deep' : 'passive',
        domain_verified: Boolean(verifiedDom),
      });
      securityJobId = String(secJob.id);
      store.seoIntel.incrementUsageCounter(uid, 'security_scans', 1, 'monthly');
      void runWebsiteSecurityScanJob(store, securityJobId);
    }

    if (!modeParams.runSeo) {
      res.json({ ok: true, scan_mode: scanMode, security_job_id: securityJobId, message: 'Security scan launched.' });
      return;
    }

    const job = store.seoIntel.createCrawlJob({
      website_id: website.id,
      user_id: uid,
      scan_mode: scanMode,
      target_url: targetUrl,
      page_limit: requestedPages,
      max_depth: modeParams.maxDepth,
    });

    const jobPriority = resolveJobPriorityForEntitlement(
      Boolean(ent.priority_processing_enabled),
      (body as { priority?: JobPriority }).priority
    );

    const crawlResult = await new Promise<Awaited<ReturnType<typeof runSafeWebsiteCrawl>>>((resolveQueue, rejectQueue) => {
      sharedCrawlJobQueue.enqueue({
        job_id: job.id,
        user_id: uid,
        website_id: website.id,
        priority: jobPriority,
        max_retries: 0,
        run: async () => {
          try {
            const out = await runSafeWebsiteCrawl({
              start_url: targetUrl,
              page_limit: requestedPages,
              max_depth: modeParams.maxDepth,
              crawl_delay_ms: opts.allowLocalForTests ? 0 : settings.crawl_delay_ms,
              timeout_ms: settings.crawl_timeout_ms,
              priority_urls: body.priority_urls,
              check_external_links_sample: opts.allowLocalForTests ? 0 : 4,
              should_cancel: () => store.seoIntel.isCrawlCancelRequested(job.id),
              lookupFn: opts.lookupFn,
              fetchFn: opts.fetchFn,
              allowLocalForTests: opts.allowLocalForTests,
            });
            resolveQueue(out);
          } catch (err) {
            rejectQueue(err);
            throw err;
          }
        },
      });
    });

    store.seoIntel.saveCrawlJobResult(job.id, {
      status: crawlResult.status,
      pages_inspected: crawlResult.coverage.pages_inspected,
      pages_blocked: crawlResult.coverage.pages_blocked,
      pages_incomplete: crawlResult.coverage.pages_incomplete,
      pages_discovered: crawlResult.coverage.pages_discovered,
      state: crawlResult.state,
      warnings: crawlResult.warnings,
      error_message: crawlResult.error_message,
      pages: crawlResult.pages,
    });

    store.seoIntel.incrementUsageCounter(uid, 'seo_audits', 1, 'daily');
    store.seoIntel.incrementUsageCounter(uid, 'seo_audits', 1, 'monthly');
    store.seoIntel.incrementUsageCounter(uid, 'url_analyses', 1, 'daily');
    store.seoIntel.incrementUsageCounter(uid, 'url_analyses', 1, 'monthly');
    store.seoIntel.incrementUsageCounter(uid, 'pages_crawled', Math.max(1, crawlResult.coverage.pages_inspected), 'monthly');
    if (modeParams.isDeep) store.seoIntel.incrementUsageCounter(uid, 'deep_audits', 1, 'monthly');

    const providersUsed = ['Native SSRF-Safe Crawler'];
    let pagespeed = null;
    if (body.include_pagespeed) {
      const psiKey = store.seoIntel.getPageSpeedApiKeyServerOnly();
      if (psiKey) {
        pagespeed = await fetchPageSpeedInsights(targetUrl, psiKey, 'mobile', opts.fetchFn);
        if (pagespeed.available) providersUsed.push('Google PageSpeed Insights API');
      }
    }

    const backlinks = store.seoIntel.listBacklinks(website.id, uid);
    const auditOutput = runComprehensiveWebsiteAudit({
      websiteUrl: targetUrl,
      pages: crawlResult.pages,
      crawlState: crawlResult.state,
      profile: website.profile,
      backlinks,
      pagespeed,
    });

    const auditRun = store.seoIntel.saveAuditRun({
      website_id: website.id,
      user_id: uid,
      job_id: job.id,
      security_job_id: securityJobId,
      scan_mode: scanMode,
      output: auditOutput,
      providers_used: providersUsed,
      app_version: appVersion,
    });

    res.json({
      crawl_job: store.seoIntel.getCrawlJobById(job.id, uid),
      audit_run: auditRun,
      coverage: crawlResult.coverage,
      warnings: modeParams.ceilingNotice ? [modeParams.ceilingNotice, ...crawlResult.warnings] : crawlResult.warnings,
      ceiling_notice: modeParams.ceilingNotice,
      effective_limits: {
        page_limit: modeParams.pageLimit,
        max_depth: modeParams.maxDepth,
        package_max_pages_per_audit: ent.max_pages_per_audit,
        package_max_crawl_depth: ent.max_crawl_depth,
        infrastructure_max_pages_per_audit: settings.global_max_pages_per_audit,
        infrastructure_max_depth: settings.global_max_depth,
      },
      security_job_id: securityJobId,
      pagespeed,
    });
  });

  router.get('/websites/:id/crawls', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ crawls: store.seoIntel.listCrawlJobsByWebsite(website.id, uid) });
  });

  router.get('/crawls/:jobId', requireAuth, (req, res) => {
    const job = store.seoIntel.getCrawlJobById(String(req.params.jobId), getUserId(req));
    if (!job) {
      res.status(404).json({ error: 'Crawl job not found.' });
      return;
    }
    const pages = store.seoIntel.getCrawlPages(job.id);
    res.json({ job, pages });
  });

  router.post('/crawls/:jobId/cancel', requireAuth, (req, res) => {
    const job = store.seoIntel.requestCancelCrawlJob(String(req.params.jobId), getUserId(req));
    if (!job) {
      res.status(404).json({ error: 'Crawl job not found.' });
      return;
    }
    res.json({ job });
  });

  router.post('/crawls/:jobId/resume', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const job = store.seoIntel.getCrawlJobById(String(req.params.jobId), uid);
    if (!job) {
      res.status(404).json({ error: 'Crawl job not found.' });
      return;
    }
    if (job.state.queue.length === 0) {
      res.json({ job, message: 'No remaining URLs in crawl queue to resume.' });
      return;
    }
    const website = store.seoIntel.getWebsiteById(job.website_id, uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const ent = store.getUserEffectiveEntitlements(uid);
    const extraLimit = Math.min(job.page_limit + 10, ent.max_pages_per_audit === -1 ? 100 : ent.max_pages_per_audit);
    const existingPages = store.seoIntel.getCrawlPages(job.id);
    const resCrawl = await runSafeWebsiteCrawl({
      start_url: job.target_url,
      page_limit: extraLimit,
      max_depth: job.max_depth,
      crawl_delay_ms: opts.allowLocalForTests ? 0 : 120,
      resume_state: job.state,
      existing_pages: existingPages,
      lookupFn: opts.lookupFn,
      fetchFn: opts.fetchFn,
      allowLocalForTests: opts.allowLocalForTests,
    });
    store.seoIntel.saveCrawlJobResult(job.id, {
      status: resCrawl.status,
      pages_inspected: resCrawl.coverage.pages_inspected,
      pages_blocked: resCrawl.coverage.pages_blocked,
      pages_incomplete: resCrawl.coverage.pages_incomplete,
      pages_discovered: resCrawl.coverage.pages_discovered,
      state: resCrawl.state,
      warnings: resCrawl.warnings,
      error_message: resCrawl.error_message,
      pages: resCrawl.pages,
    });
    const addedPages = Math.max(0, resCrawl.coverage.pages_inspected - existingPages.length);
    if (addedPages > 0) store.seoIntel.incrementUsageCounter(uid, 'pages_crawled', addedPages, 'monthly');
    res.json({ job: store.seoIntel.getCrawlJobById(job.id, uid), added_pages: addedPages });
  });

  // ---- Audits, Compare & Findings ----
  router.get('/websites/:id/audits', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ audits: store.seoIntel.listAuditRunsByWebsite(website.id, uid) });
  });

  router.get('/websites/:id/audits/compare', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const audits = store.seoIntel.listAuditRunsByWebsite(website.id, uid);
    const baseId = String(req.query.baseline_id || audits[1]?.id || '');
    const currId = String(req.query.current_id || audits[0]?.id || '');
    const baseRun = audits.find((a) => a.id === baseId);
    const currRun = audits.find((a) => a.id === currId);
    if (!baseRun || !currRun || baseRun.id === currRun.id) {
      res.status(400).json({ error: 'At least two distinct audit runs are required for before/after comparison.' });
      return;
    }
    const baseFindings = store.seoIntel.listFindings({ website_id: website.id, user_id: uid, run_id: baseRun.id });
    const currFindings = store.seoIntel.listFindings({ website_id: website.id, user_id: uid, run_id: currRun.id });
    const diff = compareAuditRuns(
      { id: baseRun.id, scores: baseRun.scores, summary: baseRun.summary as { pages_inspected?: number }, findings: baseFindings },
      { id: currRun.id, scores: currRun.scores, summary: currRun.summary as { pages_inspected?: number }, findings: currFindings }
    );
    res.json({ comparison: diff, baseline_date: baseRun.created_at, current_date: currRun.created_at });
  });

  router.get('/websites/:id/findings', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const findings = store.seoIntel.listFindings({
      website_id: website.id,
      user_id: uid,
      run_id: req.query.run_id ? String(req.query.run_id) : undefined,
      discipline: req.query.discipline ? String(req.query.discipline) : undefined,
      severity: req.query.severity ? String(req.query.severity) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    res.json({ findings });
  });

  router.put('/findings/:findingId/status', requireAuth, (req, res) => {
    const status = String((req.body || {}).status || '') as AuditFindingRecord['status'];
    try {
      const ok = store.seoIntel.updateFindingStatus(String(req.params.findingId), getUserId(req), status);
      if (!ok) {
        res.status(404).json({ error: 'Finding not found.' });
        return;
      }
      res.json({ ok: true, status });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid status.' });
    }
  });

  // ---- Keywords ----
  router.get('/websites/:id/keywords', requireAuth, (req, res) => {
    const uid = getUserId(req);
    if (!store.seoIntel.getWebsiteById(String(req.params.id), uid)) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ keywords: store.seoIntel.listKeywords(String(req.params.id), uid) });
  });

  router.post('/websites/:id/keywords', requireAuth, (req, res) => {
    const uid = getUserId(req);
    if (!store.seoIntel.getWebsiteById(String(req.params.id), uid)) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const ent = store.getUserEffectiveEntitlements(uid);
    const kwCheck = checkKeywordResearchEntitlement(ent, { isTrackingNewKeyword: true });
    if (!kwCheck.allowed) {
      res.status(kwCheck.code === 'QUOTA_EXCEEDED' ? 429 : 403).json({ error: kwCheck.error, code: kwCheck.code, limit_name: kwCheck.limit_name });
      return;
    }
    const body = (req.body || {}) as { keyword?: string; category?: string; intent?: string; target_url?: string; country?: string; language?: string };
    if (!body.keyword?.trim()) {
      res.status(400).json({ error: 'keyword is required.' });
      return;
    }
    const keyword = store.seoIntel.addKeyword(String(req.params.id), uid, {
      keyword: body.keyword,
      category: body.category,
      intent: body.intent,
      target_url: body.target_url,
      country: body.country,
      language: body.language,
      data_source: 'manual',
      confidence: 'unmeasured',
    });
    res.status(201).json({ keyword });
  });

  router.delete('/websites/:id/keywords/:kwId', requireAuth, (req, res) => {
    const ok = store.seoIntel.deleteKeyword(String(req.params.kwId), getUserId(req));
    if (!ok) {
      res.status(404).json({ error: 'Keyword not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---- Competitors ----
  router.get('/websites/:id/competitors', requireAuth, (req, res) => {
    const uid = getUserId(req);
    if (!store.seoIntel.getWebsiteById(String(req.params.id), uid)) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ competitors: store.seoIntel.listCompetitors(String(req.params.id), uid) });
  });

  router.post('/websites/:id/competitors', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const ent = store.getUserEffectiveEntitlements(uid);
    const currentProjectCompetitors = store.getCompetitorCountForWebsite(website.id, uid);
    const regQuota = checkCompetitorRegistrationQuota(ent, currentProjectCompetitors);
    if (!regQuota.allowed) {
      res.status(regQuota.code === 'ACCOUNT_SUSPENDED' ? 403 : 429).json({ error: regQuota.error, code: regQuota.code, limit_name: regQuota.limit_name });
      return;
    }
    const body = (req.body || {}) as { name?: string; url?: string; selection_reason?: string; notes?: string; run_snapshot?: boolean };
    if (body.run_snapshot) {
      const quota = checkCompetitorQuota(ent);
      if (!quota.allowed) {
        res.status(quota.code === 'ACCOUNT_SUSPENDED' ? 403 : 429).json({ error: quota.error, code: quota.code, limit_name: quota.limit_name });
        return;
      }
    }
    if (!body.url?.trim()) {
      res.status(400).json({ error: 'Competitor url is required.' });
      return;
    }
    try {
      const withScheme = /^https?:\/\//i.test(body.url.trim()) ? body.url.trim() : `https://${body.url.trim()}`;
      const val = await parseAndValidatePublicUrl(withScheme, { lookupFn: opts.lookupFn, allowLocalForTests: opts.allowLocalForTests });
      const competitor = store.seoIntel.addCompetitor(website.id, uid, {
        name: body.name || val.hostname,
        url: withScheme,
        selection_reason: body.selection_reason,
        notes: body.notes,
      });
      if (body.run_snapshot) {
        try {
          const started = Date.now();
          const fetchRes = await fetchSafeUrl(withScheme, { timeoutMs: 7000, maxBytes: 800 * 1024, lookupFn: opts.lookupFn, fetchFn: opts.fetchFn, allowLocalForTests: opts.allowLocalForTests });
          const parsed = parseHtmlPage(fetchRes.bodyText, fetchRes.finalUrl, val.hostname, {
            status_code: fetchRes.status,
            redirect_chain: fetchRes.redirectChain,
            response_ms: Date.now() - started,
            headers: fetchRes.headers,
            body_bytes: fetchRes.bodyBytes,
            crawl_depth: 0,
            discovered_from: 'competitor_snapshot',
          });
          store.seoIntel.updateCompetitorAudit(competitor.id, uid, {
            status_code: parsed.status_code,
            title: parsed.title,
            meta_description_length: parsed.meta_description.length,
            h1_count: parsed.h1_list.length,
            word_count: parsed.word_count,
            schema_types: parsed.schema_blocks.flatMap((b) => b.types),
            response_ms: parsed.response_ms,
            has_faq: parsed.has_faq_content,
            note: 'Deterministic homepage snapshot only. Traffic, domain authority, and backlink counts are not fabricated.',
            checked_at: new Date().toISOString(),
          });
          store.seoIntel.incrementUsageCounter(uid, 'competitor_analyses', 1, 'monthly');
        } catch {
          // Non-fatal snapshot failure
        }
      }
      const hydrated = store.seoIntel.listCompetitors(website.id, uid).find((c) => c.id === competitor.id);
      res.status(201).json({ competitor: hydrated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid competitor URL.' });
    }
  });

  router.delete('/websites/:id/competitors/:compId', requireAuth, (req, res) => {
    const ok = store.seoIntel.deleteCompetitor(String(req.params.compId), getUserId(req));
    if (!ok) {
      res.status(404).json({ error: 'Competitor not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---- Backlinks & Reputation Evidence ----
  router.get('/websites/:id/backlinks', requireAuth, (req, res) => {
    const uid = getUserId(req);
    if (!store.seoIntel.getWebsiteById(String(req.params.id), uid)) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const backlinks = store.seoIntel.listBacklinks(String(req.params.id), uid);
    const reputation = computeReputationEvidence(backlinks);
    res.json({ backlinks, reputation });
  });

  router.post('/websites/:id/backlinks', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const body = (req.body || {}) as { source_url?: string; target_url?: string; anchor_text?: string; rel_attr?: string; link_status?: string; source_type?: string; notes?: string };
    if (!body.source_url?.trim()) {
      res.status(400).json({ error: 'source_url is required.' });
      return;
    }
    const safeStatuses = ['prospect', 'unverified'];
    const initialStatus = safeStatuses.includes(body.link_status || '') ? (body.link_status as 'prospect' | 'unverified') : 'prospect';
    const backlink = store.seoIntel.addBacklink(website.id, uid, {
      source_url: body.source_url,
      target_url: body.target_url || website.primary_url,
      anchor_text: body.anchor_text,
      rel_attr: body.rel_attr,
      link_status: initialStatus,
      source_type: body.source_type || 'manual',
      notes: body.notes,
    });
    res.status(201).json({ backlink });
  });

  router.post('/websites/:id/backlinks/:blId/verify', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const ent = store.getUserEffectiveEntitlements(uid);
    const quota = checkBacklinkCheckQuota(ent);
    if (!quota.allowed) {
      res.status(quota.code === 'ACCOUNT_SUSPENDED' ? 403 : 429).json({ error: quota.error, code: quota.code });
      return;
    }
    const bl = store.seoIntel.listBacklinks(website.id, uid).find((b) => b.id === String(req.params.blId));
    if (!bl) {
      res.status(404).json({ error: 'Backlink record not found.' });
      return;
    }
    try {
      const fetchRes = await fetchSafeUrl(bl.source_url, {
        timeoutMs: 7000,
        maxBytes: 600 * 1024,
        lookupFn: opts.lookupFn,
        fetchFn: opts.fetchFn,
        allowLocalForTests: opts.allowLocalForTests,
      });
      store.seoIntel.incrementUsageCounter(uid, 'backlink_checks', 1, 'monthly');
      if (fetchRes.status >= 400) {
        const updated = store.seoIntel.updateBacklinkVerification(bl.id, uid, {
          status_code: fetchRes.status,
          link_status: fetchRes.status === 404 ? 'broken' : 'inaccessible',
          evidence: `Source URL returned HTTP ${fetchRes.status}.`,
        });
        res.json({ backlink: updated });
        return;
      }
      const targetDomain = website.domain.toLowerCase().replace(/^www\./, '');
      const htmlLower = fetchRes.bodyText.toLowerCase();
      const linkRe = new RegExp(`<a\\b[^>]*href=["'][^"']*${targetDomain.replace(/\./g, '\\.')}[^"']*["'][^>]*>([\\s\\S]*?)<\\/a>`, 'i');
      const m = linkRe.exec(fetchRes.bodyText);
      if (m) {
        const tagMatch = m[0];
        const relMatch = /\brel\s*=\s*["']([^"']*)["']/i.exec(tagMatch);
        const anchor = m[1].replace(/<[^>]+>/g, '').trim().slice(0, 120);
        const updated = store.seoIntel.updateBacklinkVerification(bl.id, uid, {
          status_code: fetchRes.status,
          link_status: 'verified_backlink',
          anchor_text: anchor,
          rel_attr: relMatch?.[1] || '',
          evidence: `Verified <a href> referencing ${targetDomain} (HTTP ${fetchRes.status}).`,
        });
        res.json({ backlink: updated });
        return;
      }
      const brandName = (website.profile.business_name || website.name || '').toLowerCase();
      if (htmlLower.includes(targetDomain) || (brandName.length >= 3 && htmlLower.includes(brandName))) {
        const updated = store.seoIntel.updateBacklinkVerification(bl.id, uid, {
          status_code: fetchRes.status,
          link_status: 'verified_mention',
          evidence: `Page text mentions brand/domain without an active hyperlink (HTTP ${fetchRes.status}).`,
        });
        res.json({ backlink: updated });
        return;
      }
      const updated = store.seoIntel.updateBacklinkVerification(bl.id, uid, {
        status_code: fetchRes.status,
        link_status: 'unverified',
        evidence: `Page reachable (HTTP ${fetchRes.status}), but neither hyperlink nor brand mention was found.`,
      });
      res.json({ backlink: updated });
    } catch (err) {
      const updated = store.seoIntel.updateBacklinkVerification(bl.id, uid, {
        status_code: null,
        link_status: 'inaccessible',
        evidence: err instanceof Error ? err.message : 'Unable to fetch source URL.',
      });
      res.json({ backlink: updated });
    }
  });

  router.delete('/websites/:id/backlinks/:blId', requireAuth, (req, res) => {
    const ok = store.seoIntel.deleteBacklink(String(req.params.blId), getUserId(req));
    if (!ok) {
      res.status(404).json({ error: 'Backlink record not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---- AI Visibility ----
  router.get('/websites/:id/ai-visibility', requireAuth, (req, res) => {
    const uid = getUserId(req);
    if (!store.seoIntel.getWebsiteById(String(req.params.id), uid)) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ tests: store.seoIntel.listAiVisibilityTests(String(req.params.id), uid) });
  });

  router.post('/websites/:id/ai-visibility/run', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const body = (req.body || {}) as {
      custom_queries?: string[];
      max_queries?: number;
      preferred_research_provider_key?: string;
      allow_simulated_fallback?: boolean;
    };
    const keywords = store.seoIntel.listKeywords(website.id, uid).map((k) => k.keyword);
    const competitors = store.seoIntel.listCompetitors(website.id, uid);
    const queries = body.custom_queries?.length
      ? body.custom_queries.filter((q) => q.trim()).slice(0, 15).map((q) => ({ query: q.trim(), topic: 'Custom', intent: 'informational' as const }))
      : generateVisibilityQueries({
          brandName: website.profile.business_name || website.name,
          domain: website.domain,
          primaryKeywords: keywords.length ? keywords : website.profile.primary_keywords || [],
          services: website.profile.services_products || [],
          competitors: competitors.map((c) => c.name),
          location: website.profile.target_locations?.[0] || website.profile.local_nap?.city,
          maxQueries: body.max_queries ?? 6,
        });

    const ent = store.getUserEffectiveEntitlements(uid);
    const quota = checkAiVisibilityQuota(ent, queries.length);
    if (!quota.allowed) {
      res.status(quota.code === 'ACCOUNT_SUSPENDED' ? 403 : 429).json({ error: quota.error, code: quota.code, limit_name: quota.limit_name });
      return;
    }

    const result = await executeAiVisibilityTest({
      store,
      userId: uid,
      brandName: website.profile.business_name || website.name,
      domain: website.domain,
      queries,
      competitors: competitors.map((c) => ({ name: c.name, domain: c.domain })),
      preferredResearchProviderKey: body.preferred_research_provider_key,
      allowSimulatedModelFallback: Boolean(body.allow_simulated_fallback),
      fetchFn: opts.fetchFn,
    });

    const saved = store.seoIntel.saveAiVisibilityTest({
      website_id: website.id,
      user_id: uid,
      observations: result.observations,
      metrics: result.metrics,
      providers_used: result.providers_used,
    });
    store.seoIntel.incrementUsageCounter(uid, 'ai_visibility_tests', 1, 'monthly');
    store.seoIntel.incrementUsageCounter(uid, 'ai_visibility_queries', queries.length, 'monthly');

    res.json({ test: { id: saved.id, created_at: saved.created_at, ...result } });
  });

  // ---- AI Assist (grounded in deterministic finding) ----
  router.post('/websites/:id/ai-assist', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const body = (req.body || {}) as { title?: string; description?: string; affected_url?: string; action?: 'seo_analysis' | 'explain_issue' | 'suggest_fix' | 'refactoring_guidance' | 'report_summary' };
    const action = body.action && ['seo_analysis', 'explain_issue', 'suggest_fix', 'refactoring_guidance', 'report_summary'].includes(body.action)
      ? body.action
      : 'seo_analysis';
    const result = await executeAuthorizedAiAssist(
      store,
      uid,
      {
        action,
        finding_title: String(body.title || website.name),
        finding_description: String(body.description || 'Provide practical SEO/AEO/GEO improvement guidance grounded in factual crawl evidence.'),
        finding_file_path: String(body.affected_url || website.primary_url),
        language_hint: 'html',
      },
      opts.fetchFn
    );
    res.status(result.status_code).json({ ...result, is_ai_generated: true });
  });

  // ---- Recommendations ----
  router.get('/websites/:id/recommendations', requireAuth, (req, res) => {
    const uid = getUserId(req);
    if (!store.seoIntel.getWebsiteById(String(req.params.id), uid)) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const recs = store.seoIntel.listRecommendations(String(req.params.id), uid, req.query.run_id ? String(req.query.run_id) : undefined);
    res.json({ recommendations: recs });
  });

  router.put('/recommendations/:recId/status', requireAuth, (req, res) => {
    const allowed = ['open', 'planned', 'in_progress', 'done', 'dismissed'];
    const status = String((req.body || {}).status || '');
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const ok = store.seoIntel.updateRecommendationStatus(String(req.params.recId), getUserId(req), status as 'open' | 'planned' | 'in_progress' | 'done' | 'dismissed');
    if (!ok) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }
    res.json({ ok: true, status });
  });

  // ---- Reports ----
  router.get('/websites/:id/reports', requireAuth, (req, res) => {
    const uid = getUserId(req);
    if (!store.seoIntel.getWebsiteById(String(req.params.id), uid)) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    res.json({ reports: store.seoIntel.listReportsByWebsite(String(req.params.id), uid) });
  });

  router.post('/websites/:id/reports/generate', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const body = (req.body || {}) as { format?: 'html' | 'json' | 'csv' | 'pdf_html'; run_id?: string };
    const format = (['html', 'json', 'csv', 'pdf_html'].includes(body.format || '') ? body.format : 'html') as 'html' | 'json' | 'csv' | 'pdf_html';
    const ent = store.getUserEffectiveEntitlements(uid);
    const check = checkReportExportEntitlement(ent, format);
    if (!check.allowed) {
      res.status(403).json({ error: check.error, code: check.code });
      return;
    }
    const audits = store.seoIntel.listAuditRunsByWebsite(website.id, uid);
    const run = body.run_id ? audits.find((a) => a.id === body.run_id) : audits[0];
    if (!run) {
      res.status(400).json({ error: 'Run at least one audit before generating a report.' });
      return;
    }
    const findings = store.seoIntel.listFindings({ website_id: website.id, user_id: uid, run_id: run.id });
    const recs = store.seoIntel.listRecommendations(website.id, uid, run.id);
    const competitors = store.seoIntel.listCompetitors(website.id, uid);
    const backlinks = store.seoIntel.listBacklinks(website.id, uid);
    const generated = generateAuditReportContent({
      format,
      website: { name: website.name, domain: website.domain, primary_url: website.primary_url },
      run,
      findings,
      recommendations: recs,
      competitors: competitors.map((c) => ({ name: c.name, domain: c.domain })),
      backlinkSummary: computeReputationEvidence(backlinks) as unknown as Record<string, unknown>,
    });
    const incomingBytes = Buffer.byteLength(generated.content, 'utf8');
    const storageCheck = checkReportExportEntitlement(ent, format, {
      incomingBytes,
      checkStorageAndHistory: true,
    });
    if (!storageCheck.allowed) {
      res.status(storageCheck.code === 'QUOTA_EXCEEDED' ? 429 : 403).json({
        error: storageCheck.error,
        code: storageCheck.code,
        limit_name: storageCheck.limit_name,
      });
      return;
    }
    const saved = store.seoIntel.saveReport({
      website_id: website.id,
      run_id: run.id,
      user_id: uid,
      format,
      title: `${website.name} — ${format.toUpperCase()} Report`,
      mime_type: generated.mimeType,
      extension: generated.extension,
      content_text: generated.content,
    });
    store.seoIntel.incrementUsageCounter(uid, 'report_generations', 1, 'monthly');
    res.status(201).json({ report: saved });
  });

  router.get('/reports/:reportId/download', requireAuth, (req, res) => {
    const rpt = store.seoIntel.getReportById(String(req.params.reportId), getUserId(req));
    if (!rpt) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const safeName = rpt.title.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60);
    res.setHeader('Content-Type', rpt.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.${rpt.extension}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(rpt.content_text);
  });

  // ---- Scheduled Website Monitoring ----
  router.get('/websites/:id/schedules', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const schedules = store.seoIntel.listMonitorSchedulesByWebsite(website.id, uid);
    const runs = store.seoIntel.listMonitorRunsByWebsite(website.id, uid, 30);
    res.json({ schedules, runs });
  });

  router.post('/websites/:id/schedules', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const ent = store.getUserEffectiveEntitlements(uid);
    const activeCount = store.seoIntel.countActiveMonitorSchedules(uid);
    const body = (req.body || {}) as {
      scan_mode?: ScanMode;
      interval_minutes?: number;
      timezone?: string;
      enabled?: boolean;
      max_retries?: number;
      notify_on_failure?: boolean;
    };
    const intervalMinutes = Math.max(15, Math.min(43200, Math.round(Number(body.interval_minutes || 1440))));
    const existingForSite = store.seoIntel.listMonitorSchedulesByWebsite(website.id, uid).some((s) => s.enabled);
    const qCheck = checkMonitorScheduleQuota(ent, activeCount, {
      intervalMinutes,
      websiteAlreadyMonitored: existingForSite,
    });
    if (!qCheck.allowed) {
      res.status(qCheck.code === 'QUOTA_EXCEEDED' ? 429 : 403).json({ error: qCheck.error, code: qCheck.code, limit_name: qCheck.limit_name });
      return;
    }
    const tz = body.timezone?.trim() || 'UTC';
    if (!isValidTimezone(tz)) {
      res.status(400).json({ error: `Invalid IANA timezone "${tz}".` });
      return;
    }
    const allowedModes: ScanMode[] = ['homepage_quick', 'priority_pages', 'standard_seo', 'full_crawl'];
    const mode = allowedModes.includes(body.scan_mode || 'standard_seo') ? (body.scan_mode as ScanMode) : 'standard_seo';
    const nextRunAt = computeNextRunIso(new Date(), intervalMinutes, tz);
    const schedule = store.seoIntel.createMonitorSchedule({
      website_id: website.id,
      user_id: uid,
      scan_mode: mode,
      interval_minutes: intervalMinutes,
      timezone: tz,
      enabled: body.enabled !== false,
      next_run_at: nextRunAt,
      max_retries: body.max_retries,
      notify_on_failure: body.notify_on_failure,
    });
    res.status(201).json({ schedule });
  });

  router.put('/schedules/:scheduleId', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const id = String(req.params.scheduleId);
    const existing = store.seoIntel.getMonitorScheduleById(id, uid);
    if (!existing) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    const body = (req.body || {}) as {
      scan_mode?: ScanMode;
      interval_minutes?: number;
      timezone?: string;
      enabled?: boolean;
      max_retries?: number;
      notify_on_failure?: boolean;
    };
    const nextInterval = body.interval_minutes ?? existing.interval_minutes;
    if ((body.enabled === true && !existing.enabled) || body.interval_minutes !== undefined) {
      const ent = store.getUserEffectiveEntitlements(uid);
      const activeCount = body.enabled === true && !existing.enabled
        ? store.seoIntel.countActiveMonitorSchedules(uid)
        : Math.max(0, store.seoIntel.countActiveMonitorSchedules(uid) - 1);
      const qCheck = checkMonitorScheduleQuota(ent, activeCount, {
        intervalMinutes: nextInterval,
        websiteAlreadyMonitored: true,
      });
      if (!qCheck.allowed) {
        res.status(qCheck.code === 'QUOTA_EXCEEDED' ? 429 : 403).json({ error: qCheck.error, code: qCheck.code, limit_name: qCheck.limit_name });
        return;
      }
    }
    if (body.timezone && !isValidTimezone(body.timezone)) {
      res.status(400).json({ error: `Invalid IANA timezone "${body.timezone}".` });
      return;
    }
    const nextTz = body.timezone ?? existing.timezone;
    const updated = store.seoIntel.updateMonitorSchedule(id, uid, {
      scan_mode: body.scan_mode,
      interval_minutes: nextInterval,
      timezone: nextTz,
      enabled: body.enabled,
      max_retries: body.max_retries,
      notify_on_failure: body.notify_on_failure,
      next_run_at: body.interval_minutes ? computeNextRunIso(new Date(), nextInterval, nextTz) : undefined,
    });
    res.json({ schedule: updated });
  });

  router.delete('/schedules/:scheduleId', requireAuth, (req, res) => {
    const ok = store.seoIntel.deleteMonitorSchedule(String(req.params.scheduleId), getUserId(req));
    if (!ok) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/schedules/:scheduleId/run-now', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const id = String(req.params.scheduleId);
    const existing = store.seoIntel.getMonitorScheduleById(id, uid);
    if (!existing) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    const pastIso = new Date(Date.now() - 1000).toISOString();
    store.seoIntel.updateMonitorSchedule(id, uid, { enabled: true, next_run_at: pastIso });
    const summary = await runMonitorWorkerTick(store, {
      appVersion,
      maxConcurrent: 1,
      fetchFn: opts.fetchFn,
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
    });
    res.json({ summary, schedule: store.seoIntel.getMonitorScheduleById(id, uid) });
  });

  // ---- Domain Infrastructure (DNS / TLS / Canonical / RDAP) ----
  router.get('/websites/:id/infrastructure', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const snapshot = store.seoIntel.getLatestDomainInfraSnapshot(website.id, uid);
    res.json({ snapshot, domain: website.domain });
  });

  router.post('/websites/:id/infrastructure/refresh', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    try {
      const includeRdap = (req.body || {}).include_rdap !== false;
      const snapshot = await runDomainInfrastructureAudit(website.primary_url, {
        fetchFn: opts.fetchFn,
        lookupFn: opts.lookupFn,
        allowLocalForTests: opts.allowLocalForTests,
        includeRdap,
      });
      store.seoIntel.saveDomainInfraSnapshot(website.id, uid, website.domain, snapshot);
      res.json({ snapshot });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Domain infrastructure audit failed.' });
    }
  });

  // ---- Official Authority Metrics (Moz / Ahrefs / Majestic — zero invented scores) ----
  router.get('/websites/:id/authority-metrics', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const configs = store.seoIntel.listAuthorityProvidersServerOnly();
    const providers = configs.map((cfg) => {
      const cached = store.seoIntel.getCachedDomainIntel<AuthorityProviderSnapshot>(website.domain, cfg.provider_key);
      if (cached) return { ...cached, cached: true };
      const status = !cfg.enabled ? 'disabled' : !cfg.api_key.trim() ? 'not_configured' : 'not_configured';
      const msg = !cfg.enabled
        ? `${cfg.display_name} is disabled by administrator.`
        : !cfg.api_key.trim()
          ? `${cfg.display_name} API key not configured. No fabricated scores are displayed.`
          : 'Not fetched yet. Click Refresh to query this provider.';
      return {
        provider: cfg.provider_key,
        provider_name: cfg.display_name,
        status,
        target: website.domain,
        endpoint_used: cfg.base_url,
        retrieved_at: '',
        cached: false,
        http_status: null,
        error_message: msg,
        attribution: cfg.attribution_note,
        metrics: [],
      };
    });
    res.json({ domain: website.domain, providers });
  });

  router.post('/websites/:id/authority-metrics/refresh', requireAuth, async (req, res) => {
    const uid = getUserId(req);
    const website = store.seoIntel.getWebsiteById(String(req.params.id), uid);
    if (!website) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }
    const forceRefresh = Boolean((req.body || {}).force_refresh);
    const configs = store.seoIntel.listAuthorityProvidersServerOnly();
    const results: AuthorityProviderSnapshot[] = [];
    const toFetch = [];

    for (const cfg of configs) {
      if (!forceRefresh) {
        const cached = store.seoIntel.getCachedDomainIntel<AuthorityProviderSnapshot>(website.domain, cfg.provider_key);
        if (cached) {
          results.push({ ...cached, cached: true });
          continue;
        }
      }
      const dailyUsed = store.seoIntel.getUsageCounter(uid, `authority_${cfg.provider_key}`, 'daily');
      if (cfg.enabled && cfg.api_key.trim() && cfg.daily_limit && dailyUsed >= cfg.daily_limit) {
        results.push({
          provider: cfg.provider_key,
          provider_name: cfg.display_name,
          status: 'rate_limited',
          target: website.domain,
          endpoint_used: cfg.base_url,
          retrieved_at: new Date().toISOString(),
          cached: false,
          http_status: null,
          error_message: `Daily lookup cap (${cfg.daily_limit}) reached for ${cfg.display_name}.`,
          attribution: cfg.attribution_note,
          metrics: [],
        });
        continue;
      }
      toFetch.push(cfg);
    }

    if (toFetch.length > 0) {
      const fetched = await fetchAllConfiguredAuthorityMetrics(toFetch, website.domain, opts.fetchFn);
      const fetchedByKey = new Map(fetched.map((s) => [s.provider, s]));
      for (const cfg of toFetch) {
        const snap = fetchedByKey.get(cfg.provider_key);
        if (!snap) continue;
        if (snap.status === 'available') {
          store.seoIntel.saveCachedDomainIntel(website.domain, cfg.provider_key, snap, cfg.cache_ttl_hours ?? 72);
          store.seoIntel.incrementUsageCounter(uid, `authority_${cfg.provider_key}`, 1, 'daily');
        }
        results.push(snap);
      }
    }

    res.json({ domain: website.domain, providers: results });
  });

  // ---- User Crawl Queue Status (own jobs only) ----
  router.get('/crawl-queue/status', requireAuth, (req, res) => {
    const uid = getUserId(req);
    const snap = sharedCrawlJobQueue.snapshot();
    res.json({
      global_concurrency: snap.global_concurrency,
      per_user_concurrency: snap.per_user_concurrency,
      running_count: snap.running_count,
      queued_count: snap.queued_count,
      my_jobs: snap.queue.filter((j) => j.user_id === uid),
    });
  });

  // ==================== PUBLIC STANDARDS METADATA ====================
  router.get('/seo-intel/standards', async (_req, res) => {
    const jsRenderer = await probeJsRendererCapability();
    res.json({
      rules: STANDARDS_RULES_REGISTRY,
      beyondseo_capabilities: BEYONDSEO_CAPABILITY_MAP,
      beyondseo_license_notice: BEYONDSEO_LICENSE_NOTICE,
      google_ai_guidance: GOOGLE_AI_GUIDANCE_NOTE,
      js_renderer: jsRenderer,
    });
  });

  // ==================== ADMIN SEO INTELLIGENCE ROUTES ====================
  router.get('/admin/seo-intel/overview', requireAdmin, (_req, res) => {
    res.json({
      stats: store.seoIntel.getAdminOverviewStats(),
      settings: store.seoIntel.getSettings(),
      rules_count: STANDARDS_RULES_REGISTRY.length,
      beyondseo_license_notice: BEYONDSEO_LICENSE_NOTICE,
      google_ai_guidance: GOOGLE_AI_GUIDANCE_NOTE,
    });
  });

  router.get('/admin/seo-intel/settings', requireAdmin, (_req, res) => {
    res.json({ settings: store.seoIntel.getSettings() });
  });

  router.put('/admin/seo-intel/settings', requireAdmin, (req, res) => {
    const updated = store.seoIntel.updateSettings(req.body || {});
    res.json({ settings: updated });
  });

  router.get('/admin/seo-intel/websites', requireAdmin, (_req, res) => {
    res.json({ websites: store.seoIntel.listAllWebsitesAdmin(200) });
  });

  router.get('/admin/seo-intel/jobs', requireAdmin, (_req, res) => {
    res.json({ jobs: store.seoIntel.listAllCrawlJobsAdmin(100) });
  });

  router.get('/admin/seo-intel/audits', requireAdmin, (_req, res) => {
    res.json({ audits: store.seoIntel.listAllAuditRunsAdmin(100) });
  });

  router.get('/admin/seo-intel/reports', requireAdmin, (_req, res) => {
    res.json({ reports: store.seoIntel.listAllReportsAdmin(100) });
  });

  router.get('/admin/seo-intel/rules', requireAdmin, (_req, res) => {
    res.json({ rules: STANDARDS_RULES_REGISTRY, beyondseo_capabilities: BEYONDSEO_CAPABILITY_MAP });
  });

  router.post('/admin/seo-intel/pagespeed-test', requireAdmin, async (req, res) => {
    const body = (req.body || {}) as { url?: string; api_key?: string; strategy?: 'mobile' | 'desktop' | 'both' };
    const url = String(body.url || 'https://example.com');
    const apiKey = String(body.api_key || '') || store.seoIntel.getPageSpeedApiKeyServerOnly();
    const strategy = body.strategy === 'desktop' || body.strategy === 'both' ? body.strategy : 'mobile';
    if (strategy === 'both') {
      const comparison = await fetchPageSpeedComparison(url, apiKey, 'both', opts.fetchFn);
      const primary = comparison.mobile || comparison.desktop;
      res.json({ result: primary, comparison });
      return;
    }
    const result = await fetchPageSpeedInsights(url, apiKey, strategy, opts.fetchFn);
    res.json({ result });
  });

  router.get('/admin/seo-intel/schedules', requireAdmin, (_req, res) => {
    res.json({
      schedules: store.seoIntel.listAllMonitorSchedulesAdmin(100),
      runs: store.seoIntel.listRecentMonitorRunsAdmin(100),
    });
  });

  router.post('/admin/seo-intel/schedules/tick', requireAdmin, async (_req, res) => {
    const summary = await runMonitorWorkerTick(store, {
      appVersion,
      fetchFn: opts.fetchFn,
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
    });
    res.json({ summary });
  });

  router.get('/admin/seo-intel/capabilities', requireAdmin, async (_req, res) => {
    res.json({
      js_renderer: await probeJsRendererCapability(true),
      monitor_worker_enabled: (process.env.MONITOR_WORKER_ENABLED || 'true').toLowerCase() !== 'false',
      crawl_queue: sharedCrawlJobQueue.snapshot(),
    });
  });

  // ---- Admin Live Crawl Queue ----
  router.get('/admin/seo-intel/crawl-queue', requireAdmin, (_req, res) => {
    res.json({ queue: sharedCrawlJobQueue.snapshot() });
  });

  // ---- Admin Official Authority Metrics Providers (Moz / Ahrefs / Majestic) ----
  router.get('/admin/seo-intel/authority-providers', requireAdmin, (_req, res) => {
    res.json({ providers: store.seoIntel.listAuthorityProvidersPublic() });
  });

  router.put('/admin/seo-intel/authority-providers/:key', requireAdmin, async (req, res) => {
    const key = String(req.params.key || '').toLowerCase() as 'moz' | 'ahrefs' | 'majestic';
    if (!['moz', 'ahrefs', 'majestic'].includes(key)) {
      res.status(400).json({ error: 'Invalid provider key. Allowed: moz, ahrefs, majestic.' });
      return;
    }
    const body = (req.body || {}) as {
      enabled?: boolean;
      api_key?: string;
      clear_api_key?: boolean;
      base_url?: string;
      use_free_endpoint?: boolean;
      cache_ttl_hours?: number;
      daily_limit?: number;
    };
    if (body.base_url?.trim()) {
      try {
        await parseAndValidatePublicUrl(body.base_url.trim(), { lookupFn: opts.lookupFn, allowLocalForTests: opts.allowLocalForTests });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid provider base_url.' });
        return;
      }
    }
    const updated = store.seoIntel.upsertAuthorityProvider(key, body);
    res.json({ provider: updated });
  });

  router.post('/admin/seo-intel/authority-providers/:key/test', requireAdmin, async (req, res) => {
    const key = String(req.params.key || '').toLowerCase() as 'moz' | 'ahrefs' | 'majestic';
    if (!['moz', 'ahrefs', 'majestic'].includes(key)) {
      res.status(400).json({ error: 'Invalid provider key. Allowed: moz, ahrefs, majestic.' });
      return;
    }
    const body = (req.body || {}) as { domain?: string; api_key?: string; use_free_endpoint?: boolean };
    const saved = store.seoIntel.getAuthorityProviderServerOnly(key);
    const effective = {
      ...saved,
      enabled: true,
      api_key: body.api_key?.trim() || saved.api_key,
      use_free_endpoint: body.use_free_endpoint !== undefined ? body.use_free_endpoint : saved.use_free_endpoint,
    };
    const targetDomain = String(body.domain || 'example.com').trim();
    const result =
      key === 'moz'
        ? await fetchMozUrlMetrics(effective, targetDomain, opts.fetchFn)
        : key === 'ahrefs'
          ? await fetchAhrefsDomainRating(effective, targetDomain, opts.fetchFn)
          : await fetchMajesticMetrics(effective, targetDomain, opts.fetchFn);
    store.seoIntel.updateAuthorityProviderTestStatus(key, result.status, result.error_message || '');
    res.json({ result, provider: store.seoIntel.listAuthorityProvidersPublic().find((p) => p.provider_key === key) });
  });

  return router;
}
