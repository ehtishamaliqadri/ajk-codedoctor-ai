/**
 * AJK CodeDoctor AI — Website Intelligence, SEO, AEO, GEO & AI Visibility Workspace
 * Multi-website registry, 24-section modular business/SEO setup, 9-mode crawler,
 * deterministic findings workflow, keywords, AI visibility testing, competitors,
 * backlink verification, conservative reputation score, 30/60/90-day plans, reports & diffs.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  seoIntelApi,
  type AiVisibilityTestItem,
  type AuditFindingItem,
  type AuditRunItem,
  type AuthorityProviderSnapshotItem,
  type BacklinkItem,
  type CompetitorItem,
  type CrawlJobItem,
  type DomainInfrastructureSnapshot,
  type KeywordItem,
  type ManagedWebsite,
  type MonitorRunItem,
  type MonitorScheduleItem,
  type RecommendationItem,
  type ReportListItem,
  type ReputationSummary,
  type SeoScanMode,
  type WebsiteBusinessProfile,
} from '../../seoIntelApi';

type WorkspaceTab =
  | 'overview'
  | 'setup'
  | 'crawls'
  | 'findings'
  | 'infrastructure'
  | 'keywords'
  | 'ai_visibility'
  | 'competitors'
  | 'backlinks'
  | 'monitoring'
  | 'recommendations'
  | 'reports'
  | 'compare';

const SCAN_MODES: { value: SeoScanMode; label: string; desc: string }[] = [
  { value: 'homepage_quick', label: 'Homepage Quick Check', desc: '1 page, depth 0' },
  { value: 'priority_pages', label: 'Priority Pages Audit', desc: 'Up to 10 key pages' },
  { value: 'standard_seo', label: 'Standard SEO Audit', desc: 'Up to 15 pages, depth 2' },
  { value: 'full_crawl', label: 'Full Crawl (Plan Limit)', desc: 'Up to plan & global limit' },
  { value: 'custom_url', label: 'Custom URL Scan', desc: 'Single specified page' },
  { value: 'deep_verified', label: 'Deep Verified Domain Audit', desc: 'Requires verified ownership' },
  { value: 'seo_only', label: 'SEO Only', desc: 'Crawler & SEO/AEO/GEO only' },
  { value: 'security_only', label: 'Security Only', desc: 'Launches existing security scanner' },
  { value: 'seo_plus_security', label: 'SEO + Security Combined', desc: 'Runs both audits together' },
];

function fmtScore(val: number | null | undefined): string {
  if (val === null || val === undefined) return 'N/A';
  return `${val}/100`;
}

function splitCsv(s: string): string[] {
  return s.split(',').map((x) => x.trim()).filter(Boolean);
}

export function WebsiteIntelHub({
  onOpenSecurityScanner,
  initialTab = 'overview',
  heading = 'Websites & SEO Intelligence',
  subtitle,
}: {
  onOpenSecurityScanner?: () => void;
  initialTab?: WorkspaceTab;
  heading?: string;
  subtitle?: string;
}) {
  const [websites, setWebsites] = useState<ManagedWebsite[]>([]);
  const [entitlements, setEntitlements] = useState<Record<string, unknown>>({});
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add website form
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newCategory, setNewCategory] = useState('saas');
  const [newBizType, setNewBizType] = useState('software');

  // Selected website state
  const [dashboard, setDashboard] = useState<{
    website: ManagedWebsite;
    domain_verified: boolean;
    latest_audit: AuditRunItem | null;
    recent_audits: AuditRunItem[];
    findings_summary: Record<string, number>;
    latest_crawl: CrawlJobItem | null;
    counts: Record<string, number>;
    reputation: ReputationSummary;
    guidance_note: string;
  } | null>(null);

  const [scanMode, setScanMode] = useState<SeoScanMode>('standard_seo');
  const [customUrl, setCustomUrl] = useState('');
  const [includePsi, setIncludePsi] = useState(false);
  const [profileDraft, setProfileDraft] = useState<WebsiteBusinessProfile>({});

  const [crawls, setCrawls] = useState<CrawlJobItem[]>([]);
  const [findings, setFindings] = useState<AuditFindingItem[]>([]);
  const [fDisc, setFDisc] = useState('all');
  const [fSev, setFSev] = useState('all');
  const [fStatus, setFStatus] = useState('all');
  const [fSearch, setFSearch] = useState('');
  const [aiNote, setAiNote] = useState<{ title: string; text: string } | null>(null);

  const [keywords, setKeywords] = useState<KeywordItem[]>([]);
  const [kwInput, setKwInput] = useState('');
  const [kwIntent, setKwIntent] = useState('commercial');

  const [competitors, setCompetitors] = useState<CompetitorItem[]>([]);
  const [compName, setCompName] = useState('');
  const [compUrl, setCompUrl] = useState('');
  const [compSnapshot, setCompSnapshot] = useState(true);

  const [backlinks, setBacklinks] = useState<BacklinkItem[]>([]);
  const [reputation, setReputation] = useState<ReputationSummary | null>(null);
  const [blSource, setBlSource] = useState('');
  const [blNotes, setBlNotes] = useState('');

  const [aiTests, setAiTests] = useState<AiVisibilityTestItem[]>([]);
  const [allowSim, setAllowSim] = useState(false);
  const [customAiQueries, setCustomAiQueries] = useState('');

  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [compareData, setCompareData] = useState<{
    baseline_date: string;
    current_date: string;
    comparison: {
      score_deltas: Record<string, number | null>;
      new_issues: { rule_id: string; title: string; severity: string; affected_url: string }[];
      resolved_issues: { rule_id: string; title: string; severity: string; affected_url: string }[];
      unchanged_count: number;
      coverage_delta: { inspected_delta: number; baseline_inspected: number; current_inspected: number };
    };
  } | null>(null);
  const [schedules, setSchedules] = useState<MonitorScheduleItem[]>([]);
  const [monitorRuns, setMonitorRuns] = useState<MonitorRunItem[]>([]);
  const [schedMode, setSchedMode] = useState<SeoScanMode>('standard_seo');
  const [schedInterval, setSchedInterval] = useState(1440);
  const [schedTz, setSchedTz] = useState('UTC');
  const [infraSnapshot, setInfraSnapshot] = useState<DomainInfrastructureSnapshot | null>(null);
  const [authorityProviders, setAuthorityProviders] = useState<AuthorityProviderSnapshotItem[]>([]);

  const loadList = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await seoIntelApi.listWebsites();
      setWebsites(res.websites);
      setEntitlements(res.entitlements);
      setUsage(res.usage);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load websites.');
    } finally {
      setLoading(false);
    }
  };

  const loadWebsiteWorkspace = async (id: string) => {
    setErrorMsg(null);
    try {
      const d = await seoIntelApi.getDashboard(id);
      setDashboard(d);
      setProfileDraft(d.website.profile || {});
      const [c, f, kw, cmp, bl, aiv, rec, rpt, sch, inf, auth] = await Promise.all([
        seoIntelApi.listCrawls(id),
        seoIntelApi.listFindings(id, { run_id: d.latest_audit?.id }),
        seoIntelApi.listKeywords(id),
        seoIntelApi.listCompetitors(id),
        seoIntelApi.listBacklinks(id),
        seoIntelApi.listAiVisibility(id),
        seoIntelApi.listRecommendations(id),
        seoIntelApi.listReports(id),
        seoIntelApi.listSchedules(id).catch(() => ({ schedules: [] as MonitorScheduleItem[], runs: [] as MonitorRunItem[] })),
        seoIntelApi.getInfrastructure(id).catch(() => ({ domain: '', snapshot: null as DomainInfrastructureSnapshot | null })),
        seoIntelApi.getAuthorityMetrics(id).catch(() => ({ domain: '', providers: [] as AuthorityProviderSnapshotItem[] })),
      ]);
      setCrawls(c.crawls);
      setFindings(f.findings);
      setKeywords(kw.keywords);
      setCompetitors(cmp.competitors);
      setBacklinks(bl.backlinks);
      setReputation(bl.reputation);
      setAiTests(aiv.tests);
      setRecs(rec.recommendations);
      setReports(rpt.reports);
      setSchedules(sch.schedules);
      setMonitorRuns(sch.runs);
      setInfraSnapshot(inf.snapshot);
      setAuthorityProviders(auth.providers);
      setCompareData(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load website workspace.');
    }
  };

  useEffect(() => {
    void loadList();
  }, []);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (selectedId) void loadWebsiteWorkspace(selectedId);
  }, [selectedId]);

  const handleAddWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await seoIntelApi.createWebsite({
        name: newName,
        primary_url: newUrl,
        category: newCategory,
        business_type: newBizType,
      });
      setShowAdd(false);
      setNewName('');
      setNewUrl('');
      await loadList();
      setSelectedId(res.website.id);
      setNotice(`Added website "${res.website.name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add website.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunCrawl = async () => {
    if (!selectedId) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await seoIntelApi.runCrawl(selectedId, {
        scan_mode: scanMode,
        custom_url: scanMode === 'custom_url' ? customUrl : undefined,
        include_pagespeed: includePsi,
      });
      setNotice(
        res.message ||
          `Completed ${scanMode.replace(/_/g, ' ')}: inspected ${res.crawl_job?.pages_inspected ?? 0} page(s), ${res.audit_run?.summary?.critical_count ?? 0} critical / ${res.audit_run?.summary?.high_count ?? 0} high findings.`
      );
      await loadWebsiteWorkspace(selectedId);
      await loadList();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Crawl failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await seoIntelApi.updateProfile(selectedId, profileDraft);
      setNotice('Saved website business & SEO setup.');
      await loadWebsiteWorkspace(selectedId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleFilterFindings = async () => {
    if (!selectedId) return;
    const res = await seoIntelApi.listFindings(selectedId, {
      run_id: dashboard?.latest_audit?.id,
      discipline: fDisc,
      severity: fSev,
      status: fStatus,
      search: fSearch,
    });
    setFindings(res.findings);
  };

  const handleAskAi = async (f: AuditFindingItem) => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const res = await seoIntelApi.askAiAssist(selectedId, {
        title: f.title,
        description: `${f.explanation} Evidence: ${f.evidence} Current fix: ${f.recommended_fix}`,
        affected_url: f.affected_url,
        action: 'suggest_fix',
      });
      if (res.ok && res.response_markdown) {
        setAiNote({ title: `AI Suggestion (${res.provider_name || 'AI'} · ${res.model_used || ''}): ${f.title}`, text: res.response_markdown });
      } else {
        setErrorMsg(res.error || 'AI assistance is not available right now.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI assist failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadCompare = async () => {
    if (!selectedId) return;
    setErrorMsg(null);
    try {
      const data = await seoIntelApi.compareAudits(selectedId);
      setCompareData(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Comparison requires at least two completed audits.');
    }
  };

  const formatQuota = (val: unknown) => (val === -1 ? 'Unlimited' : val === undefined || val === null ? '—' : String(val));

  if (!selectedId) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{heading}</h2>
            {subtitle && <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>}
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Registered: {usage.registered_websites_count ?? websites.length} / {formatQuota(entitlements.max_registered_websites)}
              <span className="mx-2" aria-hidden="true">·</span>
              Scanned this month: {usage.websites_scanned_month ?? 0}
              <span className="mx-2" aria-hidden="true">·</span>
              Crawled pages: {usage.pages_crawled_month ?? 0} / {formatQuota(entitlements.max_pages_per_month)}
              <span className="mx-2" aria-hidden="true">·</span>
              SEO audits: {usage.seo_audits_month ?? 0} / {formatQuota(entitlements.max_seo_audits_monthly)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenSecurityScanner && (
              <button
                type="button"
                onClick={onOpenSecurityScanner}
                className="px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5" /> Security Scanner
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAdd(!showAdd)}
              className="px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-sky-600 text-white rounded-md hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Website
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 text-xs border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 rounded-md">
            {errorMsg}
          </div>
        )}
        {notice && (
          <div className="p-3 text-xs border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 rounded-md">
            {notice}
          </div>
        )}

        {showAdd && (
          <form onSubmit={handleAddWebsite} className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">Register a Website</div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Website Name" required className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100" />
              <input value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://example.com" required className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100" />
              <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="Category (e.g. SaaS)" className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100" />
              <input value={newBizType} onChange={(e) => setNewBizType(e.target.value)} placeholder="Business Type" className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100" />
            </div>
            <div className="flex items-center gap-2">
              <button disabled={busy} type="submit" className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-sky-600 text-white rounded hover:opacity-90 disabled:opacity-50">
                {busy ? 'Adding…' : 'Save Website'}
              </button>
              <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 text-xs text-slate-600 dark:text-slate-400">
                Cancel
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="text-xs text-slate-500 py-8">Loading websites…</div>
        ) : websites.length === 0 ? (
          <div className="p-8 border border-slate-200 dark:border-slate-800 rounded-md text-center space-y-3 bg-white dark:bg-slate-900">
            <Globe className="w-8 h-8 mx-auto text-slate-400" />
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">No websites registered yet</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Add your first website to configure SEO/business context, run SSRF-safe crawls, track Technical/On-Page/AEO/GEO findings, and generate evidence-based reports.
            </p>
            <button type="button" onClick={() => setShowAdd(true)} className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-sky-600 text-white rounded-md">
              Add First Website
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Website</th>
                  <th className="py-2.5 px-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium text-right">Overall SEO</th>
                  <th className="py-2.5 px-3 font-medium text-right">AEO</th>
                  <th className="py-2.5 px-3 font-medium text-right">GEO</th>
                  <th className="py-2.5 px-3 font-medium">Last Audited</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {websites.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <button type="button" onClick={() => { setSelectedId(w.id); setTab('overview'); }} className="font-medium text-slate-900 dark:text-slate-100 hover:underline text-left">
                        {w.name}
                      </button>
                      <div className="text-[11px] text-slate-500">{w.domain}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400">{w.category}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">{fmtScore(w.latest_scores?.overall_seo)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">{fmtScore(w.latest_scores?.aeo)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">{fmtScore(w.latest_scores?.geo)}</td>
                    <td className="py-3 px-3 text-slate-500 tabular-nums">{w.last_scanned_at ? new Date(w.last_scanned_at).toLocaleDateString() : 'Not scanned'}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => { setSelectedId(w.id); setTab('overview'); }} className="text-sky-600 dark:text-sky-400 hover:underline font-medium">Open</button>
                      <button
                        type="button"
                        aria-label={`Delete ${w.name}`}
                        onClick={async () => {
                          if (!confirm(`Delete "${w.name}" and its crawl/audit history?`)) return;
                          await seoIntelApi.deleteWebsite(w.id);
                          await loadList();
                        }}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  const w = dashboard?.website;
  const audit = dashboard?.latest_audit;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={() => { setSelectedId(null); setDashboard(null); }} className="p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
            <ArrowLeft className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">{w?.name || 'Loading…'}</h2>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {w?.primary_url}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {dashboard?.domain_verified ? 'Domain Verified' : 'Unverified Domain'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {w?.last_scanned_at ? `Last Audit ${new Date(w.last_scanned_at).toLocaleString()}` : 'Never Audited'}
            </div>
          </div>
        </div>
        <button type="button" onClick={() => selectedId && void loadWebsiteWorkspace(selectedId)} className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['overview', 'Overview'],
            ['setup', 'Setup'],
            ['crawls', 'Crawl & Run'],
            ['findings', 'Findings'],
            ['infrastructure', 'DNS / Authority'],
            ['keywords', 'Keywords'],
            ['ai_visibility', 'AI Visibility'],
            ['competitors', 'Competitors'],
            ['backlinks', 'Backlinks'],
            ['monitoring', 'Monitoring'],
            ['recommendations', '30/60/90d Plan'],
            ['reports', 'Reports'],
            ['compare', 'Compare'],
          ] as [WorkspaceTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              if (id === 'compare') void handleLoadCompare();
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
              tab === id
                ? 'bg-slate-900 text-white dark:bg-sky-600'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg && <div className="p-3 text-xs border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 rounded-md">{errorMsg}</div>}
      {notice && <div className="p-3 text-xs border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 rounded-md">{notice}</div>}

      {/* OVERVIEW */}
      {tab === 'overview' && dashboard && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            {[
              ['Overall SEO', audit?.scores.overall_seo],
              ['Technical SEO', audit?.scores.technical_seo],
              ['On-Page SEO', audit?.scores.on_page_seo],
              ['Content SEO', audit?.scores.content_seo],
              ['Schema', audit?.scores.schema_seo],
              ['Performance (Lab)', audit?.scores.performance_lab],
              ['AEO Readiness', audit?.scores.aeo],
              ['GEO Fundamentals', audit?.scores.geo],
              ['Local SEO', audit?.scores.local_seo],
              ['Reputation Evidence', dashboard.reputation.score],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-3 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{String(label)}</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">{fmtScore(val as number | null | undefined)}</div>
              </div>
            ))}
          </div>

          <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="font-medium text-slate-900 dark:text-slate-100">Measurement Summary &amp; Coverage</div>
            <div>
              Inspected Pages: <span className="font-mono tabular-nums">{audit?.summary.pages_inspected ?? 0}</span>
              <span className="mx-2">·</span>
              Discovered: <span className="font-mono tabular-nums">{audit?.summary.pages_discovered ?? 0}</span>
              <span className="mx-2">·</span>
              Blocked: <span className="font-mono tabular-nums">{audit?.summary.pages_blocked ?? 0}</span>
              <span className="mx-2">·</span>
              Incomplete: <span className="font-mono tabular-nums">{audit?.summary.pages_incomplete ?? 0}</span>
            </div>
            <div>
              Open Findings: <span className="font-mono tabular-nums">{dashboard.findings_summary.open ?? 0}</span>
              <span className="mx-2">·</span>
              Critical: <span className="font-mono tabular-nums">{dashboard.findings_summary.critical ?? 0}</span>
              <span className="mx-2">·</span>
              High: <span className="font-mono tabular-nums">{dashboard.findings_summary.high ?? 0}</span>
              <span className="mx-2">·</span>
              Verified Backlinks: <span className="font-mono tabular-nums">{dashboard.reputation.verified_backlinks}</span>
            </div>
            <p className="text-[11px] text-slate-500 pt-1">{dashboard.guidance_note}</p>
            {dashboard.reputation.score === null && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">Reputation note: {dashboard.reputation.note}</p>
            )}
          </div>

          {(audit?.summary?.extracted_keywords?.length ?? 0) > 0 && (
            <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="font-medium text-slate-900 dark:text-slate-100">Extracted Topic Phrases (Observed from Crawled HTML)</div>
              <p className="text-[11px] text-slate-500">Derived directly from page titles, headings, meta descriptions, and visible text — search volume and CPC require an external keyword provider.</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                {audit?.summary?.extracted_keywords?.slice(0, 14).map((kw) => (
                  <span key={kw.phrase}>{kw.phrase} ({kw.count})</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SETUP */}
      {tab === 'setup' && (
        <form onSubmit={handleSaveProfile} className="space-y-4 p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-xs">
          <div className="font-medium text-sm text-slate-900 dark:text-slate-100">Business, Entity, Keyword &amp; Local SEO Profile</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Business / Brand Name</span>
              <input value={profileDraft.business_name || ''} onChange={(e) => setProfileDraft({ ...profileDraft, business_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Industry</span>
              <input value={profileDraft.industry || ''} onChange={(e) => setProfileDraft({ ...profileDraft, industry: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Primary Keywords (comma-separated)</span>
              <input value={(profileDraft.primary_keywords || []).join(', ')} onChange={(e) => setProfileDraft({ ...profileDraft, primary_keywords: splitCsv(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Services / Products (comma-separated)</span>
              <input value={(profileDraft.services_products || []).join(', ')} onChange={(e) => setProfileDraft({ ...profileDraft, services_products: splitCsv(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Target Locations / Cities (comma-separated)</span>
              <input value={(profileDraft.target_locations || []).join(', ')} onChange={(e) => setProfileDraft({ ...profileDraft, target_locations: splitCsv(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Languages (comma-separated)</span>
              <input value={(profileDraft.languages || []).join(', ')} onChange={(e) => setProfileDraft({ ...profileDraft, languages: splitCsv(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Local SEO City</span>
              <input value={profileDraft.local_nap?.city || ''} onChange={(e) => setProfileDraft({ ...profileDraft, local_nap: { ...profileDraft.local_nap, city: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Local SEO Phone</span>
              <input value={profileDraft.local_nap?.phone || ''} onChange={(e) => setProfileDraft({ ...profileDraft, local_nap: { ...profileDraft.local_nap, phone: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Author / Maintainer (E-E-A-T)</span>
              <input value={profileDraft.author_eeat?.author_name || ''} onChange={(e) => setProfileDraft({ ...profileDraft, author_eeat: { ...profileDraft.author_eeat, author_name: e.target.value } })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-600 dark:text-slate-400">Search Console Property (metadata)</span>
              <input value={profileDraft.integrations_meta?.gsc_property || ''} onChange={(e) => setProfileDraft({ ...profileDraft, integrations_meta: { ...profileDraft.integrations_meta, gsc_property: e.target.value } })} placeholder="sc-domain:example.com" className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </label>
          </div>
          <label className="space-y-1 block">
            <span className="text-slate-600 dark:text-slate-400">Business Summary &amp; Audience</span>
            <textarea rows={3} value={profileDraft.business_summary || ''} onChange={(e) => setProfileDraft({ ...profileDraft, business_summary: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
          </label>
          <button disabled={busy} type="submit" className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-sky-600 text-white rounded hover:opacity-90 disabled:opacity-50">
            {busy ? 'Saving…' : 'Save Setup'}
          </button>
        </form>
      )}

      {/* CRAWLS */}
      {tab === 'crawls' && (
        <div className="space-y-4">
          <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">Launch Website Audit</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <select value={scanMode} onChange={(e) => setScanMode(e.target.value as SeoScanMode)} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
                {SCAN_MODES.map((m) => (
                  <option key={m.value} value={m.value}>{m.label} ({m.desc})</option>
                ))}
              </select>
              {scanMode === 'custom_url' && (
                <input value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder="https://example.com/page" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              )}
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={includePsi} onChange={(e) => setIncludePsi(e.target.checked)} />
                Query PageSpeed Insights (if admin key set)
              </label>
            </div>
            <button disabled={busy} type="button" onClick={handleRunCrawl} className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-sky-600 text-white rounded hover:opacity-90 disabled:opacity-50">
              {busy ? 'Running Crawl & Audit…' : 'Start Audit'}
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                  <th className="py-2 px-3">Mode</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Inspected</th>
                  <th className="py-2 px-3 text-right">Blocked</th>
                  <th className="py-2 px-3 text-right">Queued</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {crawls.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 px-3">{c.scan_mode}</td>
                    <td className="py-2 px-3">{c.status}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{c.pages_inspected}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{c.pages_blocked}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{c.state?.queue?.length ?? 0}</td>
                    <td className="py-2 px-3 tabular-nums text-slate-500">{new Date(c.created_at).toLocaleString()}</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      {(c.state?.queue?.length ?? 0) > 0 && (
                        <button type="button" onClick={async () => { setBusy(true); try { await seoIntelApi.resumeCrawl(c.id); await loadWebsiteWorkspace(selectedId); } finally { setBusy(false); } }} className="text-sky-600 dark:text-sky-400 hover:underline">
                          Resume
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {crawls.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-500">No crawl jobs yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FINDINGS */}
      {tab === 'findings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <input value={fSearch} onChange={(e) => setFSearch(e.target.value)} placeholder="Search rule, title, URL…" className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <select value={fDisc} onChange={(e) => setFDisc(e.target.value)} className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="all">All Disciplines</option>
              <option value="technical_seo">Technical SEO</option>
              <option value="on_page_seo">On-Page SEO</option>
              <option value="content_seo">Content SEO</option>
              <option value="schema">Schema</option>
              <option value="performance">Performance</option>
              <option value="aeo">AEO</option>
              <option value="geo">GEO</option>
              <option value="local_seo">Local SEO</option>
            </select>
            <select value={fSev} onChange={(e) => setFSev(e.target.value)} className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="info">Info</option>
            </select>
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} className="px-2 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="planned">Planned</option>
              <option value="in_progress">In Progress</option>
              <option value="fixed">Fixed</option>
              <option value="verified">Verified</option>
              <option value="dismissed">Dismissed</option>
            </select>
            <button type="button" onClick={handleFilterFindings} className="px-3 py-1.5 bg-slate-900 dark:bg-sky-600 text-white rounded flex items-center gap-1">
              <Search className="w-3.5 h-3.5" /> Filter
            </button>
          </div>

          {aiNote && (
            <div className="p-4 border border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 rounded-md space-y-1 text-xs">
              <div className="flex justify-between items-center font-medium text-slate-900 dark:text-slate-100">
                <span>{aiNote.title}</span>
                <button type="button" onClick={() => setAiNote(null)} className="text-slate-500">Close</button>
              </div>
              <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">{aiNote.text}</p>
            </div>
          )}

          <div className="space-y-2">
            {findings.map((f) => (
              <div key={f.id} className="p-3 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {f.title}
                    <span className="ml-2 font-normal text-slate-500">
                      {f.rule_id} · {f.severity} · {f.discipline.replace(/_/g, ' ')} · Effort: {f.effort}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void handleAskAi(f)} className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> AI Fix
                    </button>
                    <select
                      value={f.status}
                      onChange={async (e) => {
                        await seoIntelApi.updateFindingStatus(f.id, e.target.value as AuditFindingItem['status']);
                        await handleFilterFindings();
                      }}
                      className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                    >
                      <option value="open">Open</option>
                      <option value="planned">Planned</option>
                      <option value="in_progress">In Progress</option>
                      <option value="fixed">Fixed</option>
                      <option value="verified">Verified</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                  </div>
                </div>
                <div className="text-slate-500 break-all">{f.affected_url}</div>
                <div className="text-slate-600 dark:text-slate-300">Evidence: {f.evidence}</div>
                <div className="text-slate-700 dark:text-slate-200">Fix: {f.recommended_fix}</div>
              </div>
            ))}
            {findings.length === 0 && <div className="py-8 text-center text-xs text-slate-500">No findings match the current filter.</div>}
          </div>
        </div>
      )}

      {/* DOMAIN INFRASTRUCTURE & AUTHORITY METRICS */}
      {tab === 'infrastructure' && (
        <div className="space-y-4 text-xs">
          <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">Domain Infrastructure Checks (DNS, TLS, Canonical &amp; RDAP)</div>
                <p className="text-[11px] text-slate-500">Real network observations from server resolver, TLS handshake, HTTP redirect probes, and public RDAP. No third-party authority scores are guessed.</p>
              </div>
              <button
                disabled={busy}
                type="button"
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg(null);
                  try {
                    const res = await seoIntelApi.refreshInfrastructure(selectedId, true);
                    setInfraSnapshot(res.snapshot);
                    setNotice('Refreshed DNS, TLS, canonical redirect, and RDAP checks.');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Infrastructure check failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded font-medium disabled:opacity-50"
              >
                {busy ? 'Inspecting…' : 'Run Infrastructure Check'}
              </button>
            </div>
            {infraSnapshot ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="font-medium text-slate-900 dark:text-slate-100">DNS Records ({infraSnapshot.dns.resolved ? 'Resolved' : 'Unresolved'})</div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">A: {infraSnapshot.dns.a.join(', ') || 'none'}</div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">AAAA: {infraSnapshot.dns.aaaa.join(', ') || 'none'}</div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">NS: {infraSnapshot.dns.ns.slice(0, 4).join(', ') || 'none'}</div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">MX: {infraSnapshot.dns.mx.slice(0, 3).map((m) => `${m.exchange} (${m.priority})`).join(', ') || 'none'}</div>
                </div>
                <div className="space-y-1">
                  <div className="font-medium text-slate-900 dark:text-slate-100">TLS / HTTPS &amp; Canonical Consistency</div>
                  <div className="text-slate-600 dark:text-slate-300">
                    TLS Valid: <strong>{infraSnapshot.tls.available ? (infraSnapshot.tls.valid ? 'Yes' : 'No') : 'Unavailable'}</strong>
                    {infraSnapshot.tls.days_remaining !== null && ` · Expires in ${infraSnapshot.tls.days_remaining}d`}
                    {infraSnapshot.tls.protocol && ` · ${infraSnapshot.tls.protocol}`}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    HTTP→HTTPS Redirect: <strong>{infraSnapshot.canonical_checks.http_redirects_to_https === null ? 'Unknown' : infraSnapshot.canonical_checks.http_redirects_to_https ? 'Yes' : 'No'}</strong>
                    {' · '}
                    www/Apex Match: <strong>{infraSnapshot.canonical_checks.www_consistent === null ? 'Unknown' : infraSnapshot.canonical_checks.www_consistent ? 'Consistent' : 'Mismatch'}</strong>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    RDAP Domain Age: <strong>{infraSnapshot.rdap.available && infraSnapshot.rdap.estimated_age_years !== null ? `${infraSnapshot.rdap.estimated_age_years} yrs` : 'Unavailable'}</strong>
                    {infraSnapshot.rdap.registrar && ` · ${infraSnapshot.rdap.registrar}`}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-slate-500">No infrastructure snapshot saved yet. Click Run Infrastructure Check to inspect live DNS, TLS, redirect, and RDAP records.</div>
            )}
          </div>

          <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">Official Third-Party Authority Metrics (Moz / Ahrefs / Majestic)</div>
                <p className="text-[11px] text-slate-500">Returned directly from admin-configured official APIs with caching. Unavailable when API keys are not configured — never invented.</p>
              </div>
              <button
                disabled={busy}
                type="button"
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg(null);
                  try {
                    const res = await seoIntelApi.refreshAuthorityMetrics(selectedId, false);
                    setAuthorityProviders(res.providers);
                    setNotice('Refreshed authority metrics from configured providers.');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Authority lookup failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 font-medium disabled:opacity-50"
              >
                Refresh Authority Data
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {authorityProviders.map((prov) => (
                <div key={prov.provider} className="p-3 border border-slate-200 dark:border-slate-800 rounded space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{prov.provider_name}</span>
                    <span className="font-mono text-[10px] text-slate-500">{prov.status}{prov.cached ? ' (cached)' : ''}</span>
                  </div>
                  {prov.metrics.length > 0 && prov.status === 'available' ? (
                    <div className="space-y-1">
                      {prov.metrics.map((m) => (
                        <div key={m.metric_key} className="flex justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-400">{m.metric_label}</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">{m.value ?? 'Unavailable'}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500">{prov.error_message || 'Unavailable (provider not configured).'}</div>
                  )}
                  <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {prov.provider === 'ahrefs' ? (
                      <>
                        <a href="https://ahrefs.com/" target="_blank" rel="noopener noreferrer" className="underline">Domain Rating by Ahrefs</a>
                      </>
                    ) : (
                      prov.attribution
                    )}
                  </div>
                </div>
              ))}
              {authorityProviders.length === 0 && (
                <div className="text-slate-500">Authority provider status will appear after loading.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* KEYWORDS */}
      {tab === 'keywords' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <input value={kwInput} onChange={(e) => setKwInput(e.target.value)} placeholder="Target keyword phrase" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 flex-1 min-w-[200px]" />
            <select value={kwIntent} onChange={(e) => setKwIntent(e.target.value)} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="informational">Informational</option>
              <option value="commercial">Commercial</option>
              <option value="transactional">Transactional</option>
              <option value="navigational">Navigational</option>
            </select>
            <button
              type="button"
              onClick={async () => {
                if (!kwInput.trim()) return;
                await seoIntelApi.addKeyword(selectedId, { keyword: kwInput.trim(), intent: kwIntent });
                setKwInput('');
                await loadWebsiteWorkspace(selectedId);
              }}
              className="px-4 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded"
            >
              Add Keyword
            </button>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Keyword</th><th className="py-2 px-3">Intent</th><th className="py-2 px-3">Volume</th><th className="py-2 px-3">Source</th><th className="py-2 px-3 text-right">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {keywords.map((k) => (
                  <tr key={k.id}>
                    <td className="py-2 px-3 font-medium">{k.keyword}</td>
                    <td className="py-2 px-3">{k.intent}</td>
                    <td className="py-2 px-3 font-mono tabular-nums">{k.search_volume ?? 'Unavailable'}</td>
                    <td className="py-2 px-3 text-slate-500">{k.data_source} · {k.confidence}</td>
                    <td className="py-2 px-3 text-right"><button type="button" onClick={async () => { await seoIntelApi.deleteKeyword(selectedId, k.id); await loadWebsiteWorkspace(selectedId); }} className="text-red-600">Remove</button></td>
                  </tr>
                ))}
                {keywords.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No keywords configured.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AI VISIBILITY */}
      {tab === 'ai_visibility' && (
        <div className="space-y-4">
          <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="font-medium text-sm text-slate-900 dark:text-slate-100">AI Search Visibility Testing</div>
            <p className="text-slate-500">
              Uses configured research providers (Perplexity, Tavily, Brave, Exa, SerpAPI) for <span className="font-medium">actual_observed</span> checks.
              Optional LLM fallback is explicitly flagged as <span className="font-medium">simulated_model_test</span> and never presented as live rankings.
            </p>
            <textarea rows={2} value={customAiQueries} onChange={(e) => setCustomAiQueries(e.target.value)} placeholder="Optional custom queries (one per line). Leave blank to auto-generate from profile & keywords." className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={allowSim} onChange={(e) => setAllowSim(e.target.checked)} />
              Allow simulated LLM fallback if no live research API key is configured
            </label>
            <button
              disabled={busy}
              type="button"
              onClick={async () => {
                setBusy(true);
                setErrorMsg(null);
                try {
                  const custom = customAiQueries.split('\n').map((s) => s.trim()).filter(Boolean);
                  await seoIntelApi.runAiVisibility(selectedId, { custom_queries: custom.length ? custom : undefined, max_queries: 6, allow_simulated_fallback: allowSim });
                  await loadWebsiteWorkspace(selectedId);
                  setNotice('AI visibility test run saved.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'AI visibility test failed.');
                } finally {
                  setBusy(false);
                }
              }}
              className="px-4 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded disabled:opacity-50"
            >
              {busy ? 'Running Queries…' : 'Run AI Visibility Test'}
            </button>
          </div>
          {aiTests.map((t) => (
            <div key={t.id} className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="flex flex-wrap justify-between gap-2 font-medium">
                <span>Test {new Date(t.created_at).toLocaleString()}</span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  Observed: {t.metrics.actual_observed_count} · Simulated: {t.metrics.simulated_count} · Unavailable: {t.metrics.unavailable_count} · Mention Rate: {t.metrics.brand_mention_rate === null ? 'N/A' : `${t.metrics.brand_mention_rate}%`}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {t.observations.map((o, i) => (
                  <div key={i} className="py-2 space-y-0.5">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {o.query} <span className="font-normal text-slate-500">· {o.observation_type} · {o.platform} · Brand: {o.brand_mentioned ? 'Yes' : 'No'} · Cited: {o.website_cited ? 'Yes' : 'No'}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">{o.response_excerpt || o.missing_info}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* COMPETITORS */}
      {tab === 'competitors' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs items-center">
            <input value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="Competitor name" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <input value={compUrl} onChange={(e) => setCompUrl(e.target.value)} placeholder="https://competitor.com" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 flex-1 min-w-[200px]" />
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={compSnapshot} onChange={(e) => setCompSnapshot(e.target.checked)} /> Snapshot</label>
            <button
              disabled={busy}
              type="button"
              onClick={async () => {
                if (!compUrl.trim()) return;
                setBusy(true);
                setErrorMsg(null);
                try {
                  await seoIntelApi.addCompetitor(selectedId, { name: compName, url: compUrl, run_snapshot: compSnapshot });
                  setCompName(''); setCompUrl('');
                  await loadWebsiteWorkspace(selectedId);
                } catch (err) { setErrorMsg(err instanceof Error ? err.message : 'Failed to add competitor.'); }
                finally { setBusy(false); }
              }}
              className="px-4 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded"
            >
              Add Competitor
            </button>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Competitor</th><th className="py-2 px-3 text-right">Words</th><th className="py-2 px-3 text-right">H1s</th><th className="py-2 px-3">Schemas</th><th className="py-2 px-3 text-right">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {competitors.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 px-3"><div className="font-medium">{c.name}</div><div className="text-[11px] text-slate-500">{c.domain}</div></td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{String(c.last_audit?.word_count ?? '—')}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{String(c.last_audit?.h1_count ?? '—')}</td>
                    <td className="py-2 px-3 text-slate-500">{Array.isArray(c.last_audit?.schema_types) ? (c.last_audit.schema_types as string[]).join(', ') || 'none' : '—'}</td>
                    <td className="py-2 px-3 text-right"><button type="button" onClick={async () => { await seoIntelApi.deleteCompetitor(selectedId, c.id); await loadWebsiteWorkspace(selectedId); }} className="text-red-600">Remove</button></td>
                  </tr>
                ))}
                {competitors.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No competitors added.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BACKLINKS */}
      {tab === 'backlinks' && (
        <div className="space-y-4">
          {reputation && (
            <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-xs space-y-1">
              <div className="font-medium text-slate-900 dark:text-slate-100">
                Conservative Reputation Evidence Score: <span className="font-mono tabular-nums">{fmtScore(reputation.score)}</span> ({reputation.confidence} confidence)
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Verified Backlinks: {reputation.verified_backlinks} · Verified Mentions: {reputation.verified_mentions} · Prospects/Unverified: {reputation.prospects_unverified} · Unique Domains: {reputation.unique_referring_domains}
              </div>
              <div className="text-[11px] text-slate-500">{reputation.note}</div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            <input value={blSource} onChange={(e) => setBlSource(e.target.value)} placeholder="https://referring-site.com/article" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 flex-1 min-w-[220px]" />
            <input value={blNotes} onChange={(e) => setBlNotes(e.target.value)} placeholder="Notes (optional)" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!blSource.trim()) return;
                await seoIntelApi.addBacklink(selectedId, { source_url: blSource.trim(), notes: blNotes });
                setBlSource(''); setBlNotes('');
                await loadWebsiteWorkspace(selectedId);
              }}
              className="px-4 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded"
            >
              Add Source
            </button>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Source URL</th><th className="py-2 px-3">Status</th><th className="py-2 px-3">Evidence</th><th className="py-2 px-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {backlinks.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 px-3 break-all">{b.source_url}</td>
                    <td className="py-2 px-3 whitespace-nowrap">{b.link_status}</td>
                    <td className="py-2 px-3 text-slate-500">{b.evidence || 'Not yet verified'}</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap space-x-2">
                      <button type="button" onClick={async () => { setBusy(true); try { await seoIntelApi.verifyBacklink(selectedId, b.id); await loadWebsiteWorkspace(selectedId); } catch (err) { setErrorMsg(err instanceof Error ? err.message : 'Verification failed.'); } finally { setBusy(false); } }} className="text-sky-600 dark:text-sky-400 hover:underline">Verify</button>
                      <button type="button" onClick={async () => { await seoIntelApi.deleteBacklink(selectedId, b.id); await loadWebsiteWorkspace(selectedId); }} className="text-red-600">Delete</button>
                    </td>
                  </tr>
                ))}
                {backlinks.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-500">No backlink observations or prospects recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SCHEDULED MONITORING */}
      {tab === 'monitoring' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErrorMsg(null);
              try {
                await seoIntelApi.createSchedule(selectedId, {
                  scan_mode: schedMode,
                  interval_minutes: schedInterval,
                  timezone: schedTz || 'UTC',
                  enabled: true,
                  notify_on_failure: true,
                });
                await loadWebsiteWorkspace(selectedId);
                setNotice('Monitoring schedule created.');
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Unable to create monitoring schedule.');
              } finally {
                setBusy(false);
              }
            }}
            className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end"
          >
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Scan Mode</span>
              <select value={schedMode} onChange={(e) => setSchedMode(e.target.value as SeoScanMode)} className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value="homepage_quick">Homepage Quick Check</option>
                <option value="priority_pages">Priority Pages Audit</option>
                <option value="standard_seo">Standard SEO Audit</option>
                <option value="full_crawl">Full Crawl (Plan Limit)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Frequency</span>
              <select value={schedInterval} onChange={(e) => setSchedInterval(Number(e.target.value))} className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value={60}>Hourly (60 min)</option>
                <option value={360}>Every 6 hours</option>
                <option value={1440}>Daily (24 hours)</option>
                <option value={10080}>Weekly (7 days)</option>
                <option value={43200}>Monthly (30 days)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400">IANA Timezone</span>
              <input value={schedTz} onChange={(e) => setSchedTz(e.target.value)} placeholder="UTC" className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            </label>
            <button disabled={busy} type="submit" className="px-3.5 py-2 bg-slate-900 dark:bg-sky-600 text-white rounded font-medium disabled:opacity-50">
              Add Schedule
            </button>
          </form>

          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                  <th className="py-2 px-3">Mode</th>
                  <th className="py-2 px-3">Interval</th>
                  <th className="py-2 px-3">Timezone</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Next Run</th>
                  <th className="py-2 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 px-3 font-medium">{s.scan_mode}</td>
                    <td className="py-2 px-3 tabular-nums">{s.interval_minutes >= 1440 ? `${Math.round(s.interval_minutes / 1440)}d` : `${s.interval_minutes}m`}</td>
                    <td className="py-2 px-3 font-mono text-[11px]">{s.timezone}</td>
                    <td className="py-2 px-3">{s.enabled ? s.last_status : 'paused'}</td>
                    <td className="py-2 px-3 tabular-nums text-slate-500">{new Date(s.next_run_at).toLocaleString()}</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap space-x-2">
                      <button type="button" onClick={async () => { await seoIntelApi.runScheduleNow(s.id); await loadWebsiteWorkspace(selectedId); setNotice('Schedule executed.'); }} className="text-sky-600 dark:text-sky-400 hover:underline">Run Now</button>
                      <button type="button" onClick={async () => { await seoIntelApi.updateSchedule(s.id, { enabled: !s.enabled }); await loadWebsiteWorkspace(selectedId); }} className="text-slate-600 dark:text-slate-300 hover:underline">{s.enabled ? 'Pause' : 'Resume'}</button>
                      <button type="button" onClick={async () => { await seoIntelApi.deleteSchedule(s.id); await loadWebsiteWorkspace(selectedId); }} className="text-red-600 hover:underline">Delete</button>
                    </td>
                  </tr>
                ))}
                {schedules.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">No monitoring schedules configured for this website.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">Execution History ({monitorRuns.length})</div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                  <th className="py-2 px-3">Started</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Attempt</th>
                  <th className="py-2 px-3">Audit Run</th>
                  <th className="py-2 px-3">Note / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {monitorRuns.map((mr) => (
                  <tr key={mr.id}>
                    <td className="py-2 px-3 tabular-nums text-slate-500">{new Date(mr.started_at).toLocaleString()}</td>
                    <td className="py-2 px-3">{mr.status}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{mr.attempt}</td>
                    <td className="py-2 px-3 font-mono text-[11px]">{mr.audit_run_id || '—'}</td>
                    <td className="py-2 px-3 text-slate-500">{mr.error_message || 'Completed cleanly'}</td>
                  </tr>
                ))}
                {monitorRuns.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No scheduled executions recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 30/60/90d RECOMMENDATIONS */}
      {tab === 'recommendations' && (
        <div className="space-y-4">
          {(['30d', '60d', '90d'] as const).map((phase) => {
            const items = recs.filter((r) => r.phase === phase);
            return (
              <div key={phase} className="border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {phase === '30d' ? 'First 30 Days — High-Impact Fixes' : phase === '60d' ? 'Days 31–60 — Structural & Content' : 'Days 61–90 — Authority & Refinement'}
                  <span className="ml-2 text-xs font-normal text-slate-500 tabular-nums">({items.length})</span>
                </div>
                {items.length === 0 ? <div className="text-xs text-slate-500">No items in this phase.</div> : items.map((r) => (
                  <div key={r.id} className="border-t border-slate-100 dark:border-slate-800 pt-2 flex flex-wrap justify-between gap-2 text-xs">
                    <div className="space-y-0.5 flex-1 min-w-[220px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{r.title} <span className="font-normal text-slate-500">· Effort: {r.effort}</span></div>
                      <div className="text-slate-600 dark:text-slate-300">{r.recommendation}</div>
                    </div>
                    <select
                      value={r.status}
                      onChange={async (e) => {
                        await seoIntelApi.updateRecommendationStatus(r.id, e.target.value as RecommendationItem['status']);
                        await loadWebsiteWorkspace(selectedId);
                      }}
                      className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 h-8"
                    >
                      <option value="open">Open</option>
                      <option value="planned">Planned</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Done</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {(['html', 'json', 'csv', 'pdf_html'] as const).map((fmt) => (
              <button
                key={fmt}
                disabled={busy}
                type="button"
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg(null);
                  try {
                    const res = await seoIntelApi.generateReport(selectedId, { format: fmt });
                    await loadWebsiteWorkspace(selectedId);
                    setNotice(`Generated ${res.report.format.toUpperCase()} report.`);
                  } catch (err) { setErrorMsg(err instanceof Error ? err.message : 'Report generation failed.'); }
                  finally { setBusy(false); }
                }}
                className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
              >
                Generate {fmt === 'pdf_html' ? 'Printable PDF Report' : fmt.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto bg-white dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500"><th className="py-2 px-3">Report</th><th className="py-2 px-3">Format</th><th className="py-2 px-3">Created</th><th className="py-2 px-3 text-right">Download</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 font-medium">{r.title}</td>
                    <td className="py-2 px-3 uppercase">{r.format}</td>
                    <td className="py-2 px-3 text-slate-500 tabular-nums">{new Date(r.created_at).toLocaleString()}</td>
                    <td className="py-2 px-3 text-right">
                      <button type="button" onClick={() => void seoIntelApi.downloadReportBlob(r.id, `${r.title.replace(/[^a-zA-Z0-9._-]+/g, '_')}.${r.extension}`)} className="text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1">
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    </td>
                  </tr>
                ))}
                {reports.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-500">No reports generated yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COMPARE */}
      {tab === 'compare' && (
        <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900 text-xs space-y-3">
          {!compareData ? (
            <div className="text-slate-500">Run at least two audits on this website to inspect score deltas, resolved issues, new regressions, and coverage changes.</div>
          ) : (
            <>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                Baseline ({new Date(compareData.baseline_date).toLocaleDateString()}) → Current ({new Date(compareData.current_date).toLocaleDateString()})
              </div>
              <div className="flex flex-wrap gap-3 font-mono tabular-nums">
                {Object.entries(compareData.comparison.score_deltas).map(([k, v]) => (
                  <span key={k} className="text-slate-700 dark:text-slate-300">{k.replace(/_/g, ' ')}: {v === null ? 'N/A' : v > 0 ? `+${v}` : String(v)}</span>
                ))}
              </div>
              <div>
                Resolved: <span className="font-mono">{compareData.comparison.resolved_issues.length}</span> · New: <span className="font-mono">{compareData.comparison.new_issues.length}</span> · Unchanged: <span className="font-mono">{compareData.comparison.unchanged_count}</span>
              </div>
            </>
          )}
        </div>
      )}

      {w?.primary_url && (
        <div className="text-[11px] text-slate-500 flex items-center gap-1">
          <ExternalLink className="w-3 h-3" /> Safe passive crawling respects robots.txt and validates every redirect hop against private/internal IP ranges.
        </div>
      )}
    </div>
  );
}
