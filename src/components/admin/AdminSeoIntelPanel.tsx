/**
 * AJK CodeDoctor AI — Admin SEO, AEO, GEO, AI Visibility & BeyondSEO Control Center
 * Covers overview analytics, crawl policies, website registry, jobs, audits, rules registry,
 * BeyondSEO MIT capability map, PageSpeed Insights API key test, and generated reports.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import React, { useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import {
  seoIntelApi,
  type AuditRunItem,
  type AuthorityProviderConfigItem,
  type CrawlJobItem,
  type CrawlQueueSnapshot,
  type ManagedWebsite,
  type MonitorRunItem,
  type MonitorScheduleItem,
  type ReportListItem,
} from '../../seoIntelApi';

type AdminSeoTab = 'overview' | 'settings' | 'authority' | 'schedules' | 'websites' | 'jobs' | 'audits' | 'rules' | 'reports';

export function AdminSeoIntelPanel() {
  const [tab, setTab] = useState<AdminSeoTab>('overview');
  const [stats, setStats] = useState<Record<string, unknown>>({});
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [psiKeyDraft, setPsiKeyDraft] = useState('');
  const [psiResult, setPsiResult] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [websites, setWebsites] = useState<ManagedWebsite[]>([]);
  const [jobs, setJobs] = useState<CrawlJobItem[]>([]);
  const [audits, setAudits] = useState<AuditRunItem[]>([]);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [rules, setRules] = useState<{ rule_id: string; discipline: string; category: string; title: string; source_reference: string; last_reviewed_at: string; severity: string; version: string }[]>([]);
  const [caps, setCaps] = useState<{ capability: string; discipline: string; integration_status: string; implementation_module: string; notes: string }[]>([]);
  const [licenseNote, setLicenseNote] = useState('');
  const [guidanceNote, setGuidanceNote] = useState('');
  const [psiStrategy, setPsiStrategy] = useState<'mobile' | 'desktop' | 'both'>('both');
  const [schedules, setSchedules] = useState<MonitorScheduleItem[]>([]);
  const [monitorRuns, setMonitorRuns] = useState<MonitorRunItem[]>([]);
  const [capsInfo, setCapsInfo] = useState<{ js_renderer: { available: boolean; engine: string; executable_path: string | null; external_api_configured?: boolean; reason: string }; monitor_worker_enabled: boolean; crawl_queue?: CrawlQueueSnapshot } | null>(null);
  const [authProviders, setAuthProviders] = useState<AuthorityProviderConfigItem[]>([]);
  const [authKeyDrafts, setAuthKeyDrafts] = useState<Record<string, string>>({});
  const [authTestResults, setAuthTestResults] = useState<Record<string, string>>({});

  const loadAll = async () => {
    setErrorMsg(null);
    try {
      const [ov, w, j, a, r, rep, sch, cap, ap] = await Promise.all([
        seoIntelApi.adminGetOverview(),
        seoIntelApi.adminListWebsites(),
        seoIntelApi.adminListJobs(),
        seoIntelApi.adminListAudits(),
        seoIntelApi.adminListRules(),
        seoIntelApi.adminListReports(),
        seoIntelApi.adminListSchedules().catch(() => ({ schedules: [] as MonitorScheduleItem[], runs: [] as MonitorRunItem[] })),
        seoIntelApi.adminGetCapabilities().catch(() => null),
        seoIntelApi.adminListAuthorityProviders().catch(() => ({ providers: [] as AuthorityProviderConfigItem[] })),
      ]);
      setStats(ov.stats);
      setSettings(ov.settings);
      setLicenseNote(ov.beyondseo_license_notice);
      setGuidanceNote(ov.google_ai_guidance);
      setWebsites(w.websites);
      setJobs(j.jobs);
      setAudits(a.audits);
      setRules(r.rules);
      setCaps(r.beyondseo_capabilities);
      setReports(rep.reports);
      setSchedules(sch.schedules);
      setMonitorRuns(sch.runs);
      setCapsInfo(cap);
      setAuthProviders(ap.providers);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load SEO Intelligence admin state.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);
    try {
      const patch: Record<string, unknown> = { ...settings };
      if (psiKeyDraft.trim()) patch.pagespeed_api_key = psiKeyDraft.trim();
      const res = await seoIntelApi.adminUpdateSettings(patch);
      setSettings(res.settings);
      setPsiKeyDraft('');
      setNotice('Saved SEO Intelligence & crawler policy settings.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">SEO, AEO, GEO &amp; AI Visibility Control Center</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Global crawler policies, website registry, audit jobs, rules registry, and BeyondSEO integration status.</p>
        </div>
        <button type="button" onClick={() => void loadAll()} className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['overview', 'Overview'],
            ['settings', 'Crawl Policies & Keys'],
            ['authority', 'Authority APIs (DA/DR/TF)'],
            ['schedules', 'Schedules & Queue'],
            ['websites', 'Website Registry'],
            ['jobs', 'Crawl Jobs'],
            ['audits', 'Audits'],
            ['rules', 'Rules & BeyondSEO Map'],
            ['reports', 'Reports'],
          ] as [AdminSeoTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === id ? 'bg-slate-900 text-white dark:bg-sky-600' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg && <div className="p-3 text-xs border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 rounded">{errorMsg}</div>}
      {notice && <div className="p-3 text-xs border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 rounded">{notice}</div>}

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Registered Websites', stats.registered_websites],
              ['Verified Domains', stats.verified_domains],
              ['Total Crawl Jobs', stats.total_crawl_jobs],
              ['Pages Crawled', stats.total_pages_crawled],
              ['Audit Runs', stats.total_audit_runs],
              ['Open Findings', stats.total_open_findings],
              ['AI Visibility Tests', stats.total_ai_visibility_tests],
              ['Verified Backlinks', stats.verified_backlinks],
              ['Competitors Tracked', stats.total_competitors],
              ['Keywords Saved', stats.total_keywords],
              ['Reports Generated', stats.total_reports],
              ['Standards Rules', rules.length],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-3 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900">
                <div className="text-[11px] text-slate-500">{String(label)}</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">{String(val ?? 0)}</div>
              </div>
            ))}
          </div>
          <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 space-y-2">
            <div><strong className="text-slate-900 dark:text-slate-100">Official AI Guidance Alignment:</strong> {guidanceNote}</div>
            <div><strong className="text-slate-900 dark:text-slate-100">BeyondSEO Attribution:</strong> {licenseNote}</div>
            <div><strong className="text-slate-900 dark:text-slate-100">Scheduled Monitoring:</strong> Not active (no background cron worker in this runtime; admins and users trigger audits on demand).</div>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span>Infrastructure Ceiling: Max Pages / Audit</span>
              <input type="number" min={1} max={2000} value={String(settings.global_max_pages_per_audit ?? 50)} onChange={(e) => setSettings({ ...settings, global_max_pages_per_audit: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              <span className="block text-[10px] text-slate-400">Hard server safety ceiling. Requests exceeding this return an explicit notice rather than silently clamping package limits.</span>
            </label>
            <label className="space-y-1 block">
              <span>Infrastructure Ceiling: Max Crawl Depth</span>
              <input type="number" min={0} max={10} value={String(settings.global_max_depth ?? 4)} onChange={(e) => setSettings({ ...settings, global_max_depth: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              <span className="block text-[10px] text-slate-400">Hard server safety ceiling for link-follow depth across all plans (0–10).</span>
            </label>
            <label className="space-y-1 block">
              <span>Crawl Timeout (ms)</span>
              <input type="number" min={2000} max={25000} value={String(settings.crawl_timeout_ms ?? 8000)} onChange={(e) => setSettings({ ...settings, crawl_timeout_ms: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label className="space-y-1 block">
              <span>Crawl Delay (ms)</span>
              <input type="number" min={0} max={2000} value={String(settings.crawl_delay_ms ?? 150)} onChange={(e) => setSettings({ ...settings, crawl_delay_ms: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label className="space-y-1 block">
              <span>Max Concurrent Jobs / User</span>
              <input type="number" min={1} max={10} value={String(settings.max_concurrent_jobs ?? 2)} onChange={(e) => setSettings({ ...settings, max_concurrent_jobs: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label className="space-y-1 block">
              <span>Report Retention (days)</span>
              <input type="number" min={7} max={3650} value={String(settings.report_retention_days ?? 90)} onChange={(e) => setSettings({ ...settings, report_retention_days: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            </label>
          </div>

          <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            {[
              ['crawler_enabled', 'Crawler Enabled'],
              ['seo_module_enabled', 'SEO Module'],
              ['aeo_module_enabled', 'AEO Module'],
              ['geo_module_enabled', 'GEO Module'],
              ['ai_visibility_module_enabled', 'AI Visibility'],
              ['competitor_module_enabled', 'Competitors'],
              ['backlink_module_enabled', 'Backlinks'],
              ['local_seo_module_enabled', 'Local SEO'],
              ['scheduled_monitoring_enabled', 'Scheduled Monitoring'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-1.5">
                <input type="checkbox" checked={Boolean(settings[key])} onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })} />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="font-medium text-slate-900 dark:text-slate-100">
              Google PageSpeed Insights API Key (Optional — Encrypted)
              <span className="ml-2 font-normal text-slate-500">
                {settings.has_pagespeed_api_key ? `Saved: ${String(settings.pagespeed_api_key_masked)}` : 'Not configured'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input type="password" value={psiKeyDraft} onChange={(e) => setPsiKeyDraft(e.target.value)} placeholder="Paste new API key to replace" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 flex-1 min-w-[200px]" />
              <select value={psiStrategy} onChange={(e) => setPsiStrategy(e.target.value as 'mobile' | 'desktop' | 'both')} className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value="mobile">Mobile</option>
                <option value="desktop">Desktop</option>
                <option value="both">Mobile + Desktop</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const res = await seoIntelApi.adminTestPageSpeed({ url: 'https://example.com', api_key: psiKeyDraft || undefined, strategy: psiStrategy });
                  setPsiResult(res.result.available ? `Connected (${psiStrategy}): score ${res.result.performance_score ?? 'N/A'} (${res.result.note})` : `Unavailable: ${res.result.note}`);
                }}
                className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Test Connection
              </button>
            </div>
            {psiResult && <div className="text-[11px] text-slate-600 dark:text-slate-400">{psiResult}</div>}
          </div>

          <button type="submit" className="px-4 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5" /> Save Settings
          </button>
        </form>
      )}

      {tab === 'authority' && (
        <div className="space-y-4 text-xs">
          <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">
            Configure official third-party domain authority providers. API keys are encrypted at rest on the server and never exposed in browser responses. Unconfigured or failing providers always return explicit unavailable states — scores are never fabricated.
          </div>
          {authProviders.map((p) => (
            <div key={p.provider_key} className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{p.display_name}</div>
                  <div className="text-[11px] text-slate-500">{p.pricing_note}</div>
                </div>
                <label className="flex items-center gap-1.5 font-medium">
                  <input
                    type="checkbox"
                    checked={p.enabled}
                    onChange={async (e) => {
                      const res = await seoIntelApi.adminUpdateAuthorityProvider(p.provider_key, { enabled: e.target.checked });
                      setAuthProviders((prev) => prev.map((x) => (x.provider_key === p.provider_key ? res.provider : x)));
                      setNotice(`${p.display_name} ${e.target.checked ? 'enabled' : 'disabled'}.`);
                    }}
                  />
                  <span>{p.enabled ? 'Enabled' : 'Disabled'}</span>
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <label className="md:col-span-2 space-y-1 block">
                  <span>API Key / Token ({p.has_api_key ? `Saved: ${p.api_key_masked}` : 'Not configured'})</span>
                  <input
                    type="password"
                    value={authKeyDrafts[p.provider_key] || ''}
                    onChange={(e) => setAuthKeyDrafts({ ...authKeyDrafts, [p.provider_key]: e.target.value })}
                    placeholder="Paste API key to save/replace"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                  />
                </label>
                <label className="space-y-1 block">
                  <span>Cache TTL (hours)</span>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    defaultValue={p.cache_ttl_hours}
                    onBlur={async (e) => {
                      const res = await seoIntelApi.adminUpdateAuthorityProvider(p.provider_key, { cache_ttl_hours: Number(e.target.value) });
                      setAuthProviders((prev) => prev.map((x) => (x.provider_key === p.provider_key ? res.provider : x)));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                  />
                </label>
                <label className="space-y-1 block">
                  <span>Daily User Limit</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    defaultValue={p.daily_limit}
                    onBlur={async (e) => {
                      const res = await seoIntelApi.adminUpdateAuthorityProvider(p.provider_key, { daily_limit: Number(e.target.value) });
                      setAuthProviders((prev) => prev.map((x) => (x.provider_key === p.provider_key ? res.provider : x)));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                  />
                </label>
              </div>
              {p.provider_key === 'ahrefs' && (
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={p.use_free_endpoint}
                    onChange={async (e) => {
                      const res = await seoIntelApi.adminUpdateAuthorityProvider('ahrefs', { use_free_endpoint: e.target.checked });
                      setAuthProviders((prev) => prev.map((x) => (x.provider_key === 'ahrefs' ? res.provider : x)));
                    }}
                  />
                  <span>Use free public endpoint (/v3/public/domain-rating-free — requires API key &amp; attribution)</span>
                </label>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const draft = (authKeyDrafts[p.provider_key] || '').trim();
                    const res = await seoIntelApi.adminUpdateAuthorityProvider(p.provider_key, { api_key: draft || undefined });
                    setAuthProviders((prev) => prev.map((x) => (x.provider_key === p.provider_key ? res.provider : x)));
                    setAuthKeyDrafts({ ...authKeyDrafts, [p.provider_key]: '' });
                    setNotice(`Saved ${p.display_name} settings.`);
                  }}
                  className="px-3 py-1.5 bg-slate-900 dark:bg-sky-600 text-white rounded flex items-center gap-1.5"
                >
                  <Save className="w-3 h-3" /> Save Key
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await seoIntelApi.adminTestAuthorityProvider(p.provider_key, {
                      domain: 'example.com',
                      api_key: (authKeyDrafts[p.provider_key] || '').trim() || undefined,
                      use_free_endpoint: p.use_free_endpoint,
                    });
                    setAuthProviders((prev) => prev.map((x) => (x.provider_key === p.provider_key ? res.provider : x)));
                    setAuthTestResults({
                      ...authTestResults,
                      [p.provider_key]: `${res.result.status}${res.result.error_message ? ` — ${res.result.error_message}` : ''}`,
                    });
                  }}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Test Connection
                </button>
                {p.has_api_key && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await seoIntelApi.adminUpdateAuthorityProvider(p.provider_key, { clear_api_key: true, enabled: false });
                      setAuthProviders((prev) => prev.map((x) => (x.provider_key === p.provider_key ? res.provider : x)));
                      setNotice(`Cleared saved API key for ${p.display_name}.`);
                    }}
                    className="px-3 py-1.5 text-red-600 border border-red-200 dark:border-red-900 rounded"
                  >
                    Remove Key
                  </button>
                )}
                <span className="text-[11px] text-slate-500 ml-auto">
                  Last status: <strong className="font-mono">{p.last_status}</strong>
                  {p.last_tested_at ? ` (${new Date(p.last_tested_at).toLocaleString()})` : ''}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">{p.attribution_note}</div>
              {(authTestResults[p.provider_key] || p.last_error) && (
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Test output: {authTestResults[p.provider_key] || p.last_error}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'schedules' && (
        <div className="space-y-4 text-xs">
          <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-medium text-slate-900 dark:text-slate-100">Runtime Capabilities &amp; Priority Crawl Queue</div>
              <div className="text-slate-500">
                Monitor Worker: <strong className="text-slate-800 dark:text-slate-200">{capsInfo?.monitor_worker_enabled ? 'Enabled' : 'Disabled'}</strong>
                <span className="mx-2" aria-hidden="true">·</span>
                Headless JS Renderer: <strong className="text-slate-800 dark:text-slate-200">{capsInfo?.js_renderer.available ? `Available (${capsInfo.js_renderer.engine})` : 'Unavailable (raw HTTP fallback)'}</strong>
                {capsInfo?.crawl_queue && (
                  <>
                    <span className="mx-2" aria-hidden="true">·</span>
                    Queue: <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                      {capsInfo.crawl_queue.running_count} running / {capsInfo.crawl_queue.queued_count} queued ({capsInfo.crawl_queue.completed_count} done, {capsInfo.crawl_queue.failed_count} failed)
                    </strong>
                  </>
                )}
              </div>
              {capsInfo && !capsInfo.js_renderer.available && <div className="text-[11px] text-slate-500">{capsInfo.js_renderer.reason}</div>}
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await seoIntelApi.adminTickSchedules();
                setNotice(`Worker tick executed: ${JSON.stringify(res.summary)}`);
                await loadAll();
              }}
              className="px-3 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded font-medium"
            >
              Run Worker Tick Now
            </button>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 font-medium">Active &amp; Paused Schedules ({schedules.length})</div>
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Website ID</th><th className="py-2 px-3">Mode</th><th className="py-2 px-3">Status</th><th className="py-2 px-3">Next Run</th><th className="py-2 px-3 text-right">Failures</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {schedules.map((s) => (
                  <tr key={s.id}><td className="py-2 px-3 font-mono text-[11px]">{s.website_id}</td><td className="py-2 px-3">{s.scan_mode}</td><td className="py-2 px-3">{s.enabled ? s.last_status : 'paused'}</td><td className="py-2 px-3 tabular-nums text-slate-500">{new Date(s.next_run_at).toLocaleString()}</td><td className="py-2 px-3 text-right font-mono tabular-nums">{s.failure_count}</td></tr>
                ))}
                {schedules.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No monitoring schedules created yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 font-medium">Recent Monitor Runs ({monitorRuns.length})</div>
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Started</th><th className="py-2 px-3">Schedule</th><th className="py-2 px-3">Status</th><th className="py-2 px-3">Error</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {monitorRuns.map((mr) => (
                  <tr key={mr.id}><td className="py-2 px-3 tabular-nums text-slate-500">{new Date(mr.started_at).toLocaleString()}</td><td className="py-2 px-3 font-mono text-[11px]">{mr.schedule_id}</td><td className="py-2 px-3">{mr.status}</td><td className="py-2 px-3 text-slate-500">{mr.error_message || '—'}</td></tr>
                ))}
                {monitorRuns.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-500">No monitor executions recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'websites' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Website</th><th className="py-2 px-3">Owner ID</th><th className="py-2 px-3 text-right">SEO</th><th className="py-2 px-3">Last Scan</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {websites.map((w) => (
                <tr key={w.id}><td className="py-2 px-3 font-medium">{w.name} <span className="text-slate-500 font-normal">({w.domain})</span></td><td className="py-2 px-3 font-mono text-[11px]">{w.user_id}</td><td className="py-2 px-3 text-right font-mono tabular-nums">{w.latest_scores?.overall_seo ?? 'N/A'}</td><td className="py-2 px-3 tabular-nums text-slate-500">{w.last_scanned_at ? new Date(w.last_scanned_at).toLocaleString() : 'Never'}</td></tr>
              ))}
              {websites.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-500">No websites registered.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'jobs' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Target</th><th className="py-2 px-3">Mode</th><th className="py-2 px-3">Status</th><th className="py-2 px-3 text-right">Pages</th><th className="py-2 px-3">Created</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {jobs.map((j) => (
                <tr key={j.id}><td className="py-2 px-3 break-all">{j.target_url}</td><td className="py-2 px-3">{j.scan_mode}</td><td className="py-2 px-3">{j.status}</td><td className="py-2 px-3 text-right font-mono tabular-nums">{j.pages_inspected}</td><td className="py-2 px-3 tabular-nums text-slate-500">{new Date(j.created_at).toLocaleString()}</td></tr>
              ))}
              {jobs.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No crawl jobs recorded.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audits' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Audit ID</th><th className="py-2 px-3">Mode</th><th className="py-2 px-3 text-right">Overall SEO</th><th className="py-2 px-3 text-right">Pages</th><th className="py-2 px-3">Date</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {audits.map((a) => (
                <tr key={a.id}><td className="py-2 px-3 font-mono text-[11px]">{a.id}</td><td className="py-2 px-3">{a.scan_mode}</td><td className="py-2 px-3 text-right font-mono tabular-nums">{a.scores?.overall_seo ?? 'N/A'}</td><td className="py-2 px-3 text-right font-mono tabular-nums">{a.summary?.pages_inspected ?? 0}</td><td className="py-2 px-3 tabular-nums text-slate-500">{new Date(a.created_at).toLocaleString()}</td></tr>
              ))}
              {audits.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No audits yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'rules' && (
        <div className="space-y-4">
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">BeyondSEO Capability Integration Map (MIT License)</div>
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Capability</th><th className="py-2 px-3">Status</th><th className="py-2 px-3">Module</th><th className="py-2 px-3">Notes</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {caps.map((c, i) => (
                  <tr key={i}><td className="py-2 px-3 font-medium">{c.capability}</td><td className="py-2 px-3 whitespace-nowrap">{c.integration_status.replace(/_/g, ' ')}</td><td className="py-2 px-3 font-mono text-[11px]">{c.implementation_module}</td><td className="py-2 px-3 text-slate-500">{c.notes}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">Extensible Standards Rules Registry ({rules.length})</div>
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Rule</th><th className="py-2 px-3">Discipline</th><th className="py-2 px-3">Severity</th><th className="py-2 px-3">Title &amp; Reference</th><th className="py-2 px-3">Reviewed</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rules.map((r) => (
                  <tr key={r.rule_id}><td className="py-2 px-3 font-mono">{r.rule_id}</td><td className="py-2 px-3">{r.discipline}</td><td className="py-2 px-3">{r.severity}</td><td className="py-2 px-3"><div className="font-medium">{r.title}</div><div className="text-[11px] text-slate-500">{r.source_reference}</div></td><td className="py-2 px-3 tabular-nums text-slate-500">{r.last_reviewed_at}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Title</th><th className="py-2 px-3">Format</th><th className="py-2 px-3">Website ID</th><th className="py-2 px-3">Created</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reports.map((r) => (
                <tr key={r.id}><td className="py-2 px-3 font-medium">{r.title}</td><td className="py-2 px-3 uppercase">{r.format}</td><td className="py-2 px-3 font-mono text-[11px]">{r.website_id}</td><td className="py-2 px-3 tabular-nums text-slate-500">{new Date(r.created_at).toLocaleString()}</td></tr>
              ))}
              {reports.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-500">No reports generated yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
