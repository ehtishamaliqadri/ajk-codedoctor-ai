/**
 * AJK CodeDoctor AI — Persistent Database-Backed Scheduled Website Monitoring Worker
 * Supports timezone-aware next-run scheduling, lease-based locking, idempotency keys,
 * retry backoff, concurrency caps, cancellation, package quota checks, retention cleanup,
 * and administrator failure notifications.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import os from 'node:os';
import type { PlatformSqliteStore } from '../saas/platformStore.ts';
import { checkSeoAuditQuota } from '../saas/quotaEngine.ts';
import type { DnsLookupAllFn } from '../scanner/ssrfGuard.ts';
import { runSafeWebsiteCrawl } from './crawlerEngine.ts';
import { runComprehensiveWebsiteAudit } from './auditEngine.ts';
import type { MonitorScheduleRecord, ScanMode } from './websiteIntelStore.ts';

export interface MonitorTickOptions {
  workerId?: string;
  maxConcurrent?: number;
  leaseSeconds?: number;
  appVersion?: string;
  fetchFn?: typeof fetch;
  lookupFn?: DnsLookupAllFn;
  allowLocalForTests?: boolean;
  now?: Date;
}

export interface MonitorTickSummary {
  worker_id: string;
  claimed: number;
  succeeded: number;
  retried: number;
  failed: number;
  skipped_quota: number;
  cancelled: number;
  pruned_runs: number;
  executed_run_ids: string[];
}

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function computeNextRunIso(
  fromDate: Date,
  intervalMinutes: number,
  timezone = 'UTC'
): string {
  const safeInterval = Math.max(15, Math.min(43200, Math.round(intervalMinutes))); // 15m .. 30d
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  const next = new Date(fromDate.getTime() + safeInterval * 60_000);
  // Format verification in target timezone to avoid invalid DST edge cases
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: safeTz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(next);
  } catch {
    // Fallback to raw UTC addition
  }
  return next.toISOString();
}

function resolveScheduleLimits(
  mode: ScanMode,
  entMaxPages: number,
  entMaxDepth: number,
  globalMaxPages: number,
  globalMaxDepth: number
): { pageLimit: number; maxDepth: number } {
  const pkgPages = entMaxPages === -1 ? Math.max(globalMaxPages, 2000) : Math.max(1, entMaxPages);
  const pkgDepth = entMaxDepth === -1 ? Math.max(globalMaxDepth, 10) : Math.max(0, entMaxDepth);
  const effectivePages = globalMaxPages > 0 ? Math.min(pkgPages, globalMaxPages) : pkgPages;
  const effectiveDepth = globalMaxDepth >= 0 ? Math.min(pkgDepth, globalMaxDepth) : pkgDepth;
  switch (mode) {
    case 'homepage_quick':
      return { pageLimit: 1, maxDepth: 0 };
    case 'priority_pages':
      return { pageLimit: Math.max(1, Math.min(10, effectivePages)), maxDepth: Math.min(1, effectiveDepth) };
    case 'full_crawl':
      return { pageLimit: Math.max(1, effectivePages), maxDepth: effectiveDepth };
    default:
      return { pageLimit: Math.max(1, effectivePages), maxDepth: effectiveDepth };
  }
}

export async function runMonitorWorkerTick(
  store: PlatformSqliteStore,
  opts: MonitorTickOptions = {}
): Promise<MonitorTickSummary> {
  const workerId = opts.workerId || `wrk_${os.hostname().slice(0, 12)}_${process.pid}`;
  const now = opts.now ?? new Date();
  const settings = store.seoIntel.getSettings();
  const maxConcurrent = Math.max(1, Math.min(10, opts.maxConcurrent ?? settings.max_concurrent_jobs ?? 2));
  const leaseSeconds = Math.max(30, Math.min(900, opts.leaseSeconds ?? 180));
  const appVersion = opts.appVersion || '0.1.0';

  const summary: MonitorTickSummary = {
    worker_id: workerId,
    claimed: 0,
    succeeded: 0,
    retried: 0,
    failed: 0,
    skipped_quota: 0,
    cancelled: 0,
    pruned_runs: 0,
    executed_run_ids: [],
  };

  // Prune old monitor history according to configured retention days
  summary.pruned_runs = store.seoIntel.pruneOldMonitorRuns(settings.report_retention_days || 90);

  if (!settings.crawler_enabled) {
    return summary;
  }

  const dueSchedules = store.seoIntel.claimDueMonitorSchedules({
    workerId,
    limit: maxConcurrent,
    leaseSeconds,
    nowIso: now.toISOString(),
  });
  summary.claimed = dueSchedules.length;

  for (const schedule of dueSchedules) {
    const idempotencyKey = `${schedule.id}:${schedule.next_run_at || now.toISOString()}`;
    const existingRun = store.seoIntel.getMonitorRunByIdempotencyKey(idempotencyKey);
    if (existingRun) {
      // Idempotency safeguard: skip duplicate execution
      store.seoIntel.releaseMonitorScheduleLock(schedule.id, workerId, {
        next_run_at: computeNextRunIso(now, schedule.interval_minutes, schedule.timezone),
        last_status: existingRun.status,
      });
      continue;
    }

    const attempt = schedule.retry_count + 1;
    const runRecord = store.seoIntel.createMonitorRun({
      schedule_id: schedule.id,
      website_id: schedule.website_id,
      user_id: schedule.user_id,
      status: 'running',
      attempt,
      idempotency_key: idempotencyKey,
    });
    summary.executed_run_ids.push(runRecord.id);

    try {
      const website = store.seoIntel.getWebsiteById(schedule.website_id, schedule.user_id);
      if (!website || website.status !== 'active') {
        store.seoIntel.finishMonitorRun(runRecord.id, 'cancelled', null, 'Website archived or removed.');
        store.seoIntel.releaseMonitorScheduleLock(schedule.id, workerId, {
          enabled: false,
          last_status: 'cancelled',
          last_error: 'Website archived or removed.',
          last_run_at: now.toISOString(),
          next_run_at: computeNextRunIso(now, schedule.interval_minutes, schedule.timezone),
        });
        summary.cancelled += 1;
        continue;
      }

      // Check backend subscription entitlement + quota before crawling
      const ent = store.getUserEffectiveEntitlements(schedule.user_id);
      if (!ent.scheduled_monitoring_enabled) {
        const msg = `Scheduled monitoring disabled on plan "${ent.plan.name}".`;
        store.seoIntel.finishMonitorRun(runRecord.id, 'skipped_quota', null, msg);
        store.seoIntel.releaseMonitorScheduleLock(schedule.id, workerId, {
          last_status: 'skipped_quota',
          last_error: msg,
          last_run_at: now.toISOString(),
          next_run_at: computeNextRunIso(now, schedule.interval_minutes, schedule.timezone),
        });
        summary.skipped_quota += 1;
        continue;
      }

      const limits = resolveScheduleLimits(
        schedule.scan_mode,
        ent.max_pages_per_audit,
        ent.max_crawl_depth,
        settings.global_max_pages_per_audit,
        settings.global_max_depth
      );
      const qCheck = checkSeoAuditQuota(ent, {
        requestedPages: limits.pageLimit,
        isDeep: false,
        includeSecurity: false,
        activeCrawlJobs: store.seoIntel.countActiveCrawlJobs(schedule.user_id),
      });
      if (!qCheck.allowed) {
        const msg = qCheck.error || 'Quota exceeded for scheduled audit.';
        store.seoIntel.finishMonitorRun(runRecord.id, 'skipped_quota', null, msg);
        store.seoIntel.releaseMonitorScheduleLock(schedule.id, workerId, {
          last_status: 'skipped_quota',
          last_error: msg,
          last_run_at: now.toISOString(),
          next_run_at: computeNextRunIso(now, schedule.interval_minutes, schedule.timezone),
        });
        summary.skipped_quota += 1;
        continue;
      }

      const crawlJob = store.seoIntel.createCrawlJob({
        website_id: website.id,
        user_id: schedule.user_id,
        scan_mode: schedule.scan_mode,
        target_url: website.primary_url,
        page_limit: limits.pageLimit,
        max_depth: limits.maxDepth,
      });

      const crawlResult = await runSafeWebsiteCrawl({
        start_url: website.primary_url,
        page_limit: limits.pageLimit,
        max_depth: limits.maxDepth,
        crawl_delay_ms: opts.allowLocalForTests ? 0 : settings.crawl_delay_ms,
        timeout_ms: settings.crawl_timeout_ms,
        check_external_links_sample: opts.allowLocalForTests ? 0 : 2,
        should_cancel: () => store.seoIntel.isCrawlCancelRequested(crawlJob.id),
        lookupFn: opts.lookupFn,
        fetchFn: opts.fetchFn,
        allowLocalForTests: opts.allowLocalForTests,
      });

      store.seoIntel.saveCrawlJobResult(crawlJob.id, {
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

      if (crawlResult.status === 'failed') {
        throw new Error(crawlResult.error_message || 'Scheduled crawl failed.');
      }

      store.seoIntel.incrementUsageCounter(schedule.user_id, 'seo_audits', 1, 'daily');
      store.seoIntel.incrementUsageCounter(schedule.user_id, 'seo_audits', 1, 'monthly');
      store.seoIntel.incrementUsageCounter(schedule.user_id, 'url_analyses', 1, 'daily');
      store.seoIntel.incrementUsageCounter(schedule.user_id, 'url_analyses', 1, 'monthly');
      store.seoIntel.incrementUsageCounter(schedule.user_id, 'pages_crawled', Math.max(1, crawlResult.coverage.pages_inspected), 'monthly');

      const backlinks = store.seoIntel.listBacklinks(website.id, schedule.user_id);
      const output = runComprehensiveWebsiteAudit({
        websiteUrl: website.primary_url,
        pages: crawlResult.pages,
        crawlState: crawlResult.state,
        profile: website.profile,
        backlinks,
        pagespeed: null,
      });

      const auditRun = store.seoIntel.saveAuditRun({
        website_id: website.id,
        user_id: schedule.user_id,
        job_id: crawlJob.id,
        scan_mode: `scheduled:${schedule.scan_mode}`,
        output,
        providers_used: ['Native SSRF-Safe Crawler (Scheduled Worker)'],
        app_version: appVersion,
      });

      store.seoIntel.finishMonitorRun(runRecord.id, 'completed', auditRun.id, '');
      store.seoIntel.releaseMonitorScheduleLock(schedule.id, workerId, {
        last_status: 'completed',
        last_error: '',
        last_run_at: now.toISOString(),
        retry_count: 0,
        next_run_at: computeNextRunIso(now, schedule.interval_minutes, schedule.timezone),
      });
      summary.succeeded += 1;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Scheduled monitoring execution failed.';
      const canRetry = schedule.retry_count < schedule.max_retries;
      const nextRetryMinutes = canRetry ? Math.min(120, Math.pow(2, schedule.retry_count) * 5) : schedule.interval_minutes;

      store.seoIntel.finishMonitorRun(runRecord.id, canRetry ? 'retrying' : 'failed', null, errMsg);
      store.seoIntel.releaseMonitorScheduleLock(schedule.id, workerId, {
        last_status: canRetry ? 'retrying' : 'failed',
        last_error: errMsg,
        last_run_at: now.toISOString(),
        retry_count: canRetry ? schedule.retry_count + 1 : 0,
        failure_count: schedule.failure_count + 1,
        next_run_at: new Date(now.getTime() + nextRetryMinutes * 60_000).toISOString(),
      });

      if (canRetry) {
        summary.retried += 1;
      } else {
        summary.failed += 1;
        if (schedule.notify_on_failure) {
          notifyFailureSafe(store, schedule, errMsg);
        }
      }
    }
  }

  return summary;
}

function notifyFailureSafe(store: PlatformSqliteStore, schedule: MonitorScheduleRecord, errMsg: string): void {
  try {
    store.cms.notifyAdmins({
      category: 'system',
      severity: 'warning',
      title: 'Scheduled Website Monitor Failed',
      message: `Schedule ${schedule.id} for website ${schedule.website_id} failed after retries: ${errMsg.slice(0, 240)}`,
      metadata: {
        schedule_id: schedule.id,
        website_id: schedule.website_id,
        user_id: schedule.user_id,
        failure_count: schedule.failure_count + 1,
      },
    });
  } catch {
    // Non-fatal notification failure
  }
}

export interface MonitorSchedulerHandle {
  stop: () => void;
  isRunning: () => boolean;
}

export function startMonitorSchedulerLoop(
  store: PlatformSqliteStore,
  opts: { intervalMs?: number; appVersion?: string } = {}
): MonitorSchedulerHandle {
  const intervalMs = Math.max(15_000, opts.intervalMs ?? Number(process.env.MONITOR_POLL_INTERVAL_MS || 60_000));
  let active = true;
  let inFlight = false;

  const tick = async () => {
    if (!active || inFlight) return;
    inFlight = true;
    try {
      await runMonitorWorkerTick(store, { appVersion: opts.appVersion });
    } catch (err) {
      console.error('[monitor-worker] Tick error:', err instanceof Error ? err.message : err);
    } finally {
      inFlight = false;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();

  return {
    stop: () => {
      active = false;
      clearInterval(timer);
    },
    isRunning: () => active,
  };
}
