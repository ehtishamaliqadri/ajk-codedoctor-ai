/**
 * AJK CodeDoctor AI — Unified Reports Center & Unified Scan History
 * Merges code scans, website security scans, SEO crawl jobs, SEO audit reports,
 * and AI visibility tests into searchable, filterable views with real downloads.
 * Preserves the full SQLite Backup/Restore/Clear code history workflow.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  Search,
  Trash2,
} from 'lucide-react';
import { exportReportFile, exportWebsiteScanReport } from '../../api';
import { seoIntelApi } from '../../seoIntelApi';
import type { ScanHistoryItem, WorkbenchSection } from '../../types';
import type { UnifiedDashboardSummary } from '../../workspaceApi';
import { ScanHistoryView } from '../HistoryAndReports';

type ReportCategory = 'all' | 'code' | 'website-security' | 'seo' | 'ai-visibility';

interface UnifiedReportsViewProps {
  summary: UnifiedDashboardSummary | null;
  codeHistory: ScanHistoryItem[];
  onOpenCodeScan: (id: string) => void;
  onNavigate: (section: WorkbenchSection, intelTab?: string) => void;
}

function parseJsonSafe(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const val = JSON.parse(raw);
    return val && typeof val === 'object' ? (val as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function UnifiedReportsView({
  summary,
  codeHistory,
  onOpenCodeScan,
  onNavigate,
}: UnifiedReportsViewProps) {
  const [category, setCategory] = useState<ReportCategory>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const webJobs = summary?.website_scans ?? [];
  const seoReports = summary?.seo_reports ?? [];
  const aiTests = summary?.ai_visibility_tests ?? [];

  const q = search.trim().toLowerCase();

  const filteredCode = useMemo(
    () =>
      (category === 'all' || category === 'code')
        ? codeHistory.filter(
            (i) => !q || i.project_label.toLowerCase().includes(q) || i.scan_mode.toLowerCase().includes(q)
          )
        : [],
    [category, codeHistory, q]
  );

  const filteredWeb = useMemo(
    () =>
      (category === 'all' || category === 'website-security')
        ? webJobs.filter(
            (j) =>
              !q ||
              (j.hostname || '').toLowerCase().includes(q) ||
              (j.target_url || '').toLowerCase().includes(q)
          )
        : [],
    [category, webJobs, q]
  );

  const filteredSeo = useMemo(
    () =>
      (category === 'all' || category === 'seo')
        ? seoReports.filter(
            (r) =>
              !q ||
              r.title.toLowerCase().includes(q) ||
              (r.domain || '').toLowerCase().includes(q) ||
              (r.website_name || '').toLowerCase().includes(q)
          )
        : [],
    [category, seoReports, q]
  );

  const filteredAi = useMemo(
    () =>
      (category === 'all' || category === 'ai-visibility')
        ? aiTests.filter(
            (t) =>
              !q ||
              (t.domain || '').toLowerCase().includes(q) ||
              (t.website_name || '').toLowerCase().includes(q)
          )
        : [],
    [category, aiTests, q]
  );

  const totalShown =
    filteredCode.length + filteredWeb.length + filteredSeo.length + filteredAi.length;

  const runDownload = async (key: string, fn: () => Promise<void>) => {
    setBusyId(key);
    setErrorMsg(null);
    try {
      await fn();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to export report.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Reports Center
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Download verified HTML, JSON, CSV, and SEO audit reports across code scans, website security checks, and AI visibility tests.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter reports..."
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs w-fit">
        {(
          [
            { id: 'all', label: `All (${codeHistory.length + webJobs.length + seoReports.length + aiTests.length})` },
            { id: 'code', label: `Code (${codeHistory.length})` },
            { id: 'website-security', label: `Website Security (${webJobs.length})` },
            { id: 'seo', label: `SEO Reports (${seoReports.length})` },
            { id: 'ai-visibility', label: `AI Visibility (${aiTests.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategory(tab.id)}
            className={`px-3 py-1.5 font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-colors ${
              category === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {totalShown === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <FileSpreadsheet className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No matching reports available yet. Complete a scan or generate an SEO audit report first.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('new-scan')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Start New Scan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCode.map((item) => (
            <div
              key={`rep-code-${item.id}`}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenCodeScan(item.id)}
                    className="font-display font-semibold text-sm text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 text-left truncate cursor-pointer"
                  >
                    {item.project_label}
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    Code Scan
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  <span>{item.scan_mode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.summary.files_examined} files</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.summary.failed_count} failed</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(item.created_at).toLocaleDateString()}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {(['html', 'json', 'csv'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={busyId === `code-${item.id}-${fmt}`}
                    onClick={() =>
                      void runDownload(`code-${item.id}-${fmt}`, () => exportReportFile(item.id, fmt))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md cursor-pointer disabled:opacity-60 ${
                      fmt === 'html'
                        ? 'font-semibold text-white bg-blue-700 hover:bg-blue-800'
                        : 'font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {filteredWeb.map((job) => (
            <div
              key={`rep-ws-${job.id}`}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('website-scanner')}
                    className="font-display font-semibold text-sm text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 text-left truncate cursor-pointer"
                  >
                    {job.hostname || job.target_url}
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    Website Security
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  <span>{job.scan_mode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{job.findings_count} findings</span>
                  <span aria-hidden="true">·</span>
                  <span>{job.critical_count} critical</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(job.created_at).toLocaleDateString()}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {(['html', 'json', 'csv'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={busyId === `ws-${job.id}-${fmt}`}
                    onClick={() =>
                      void runDownload(`ws-${job.id}-${fmt}`, () =>
                        exportWebsiteScanReport(job.id, fmt)
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md cursor-pointer disabled:opacity-60 ${
                      fmt === 'html'
                        ? 'font-semibold text-white bg-blue-700 hover:bg-blue-800'
                        : 'font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {filteredSeo.map((rep) => (
            <div
              key={`rep-seo-${rep.id}`}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                    {rep.title}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    SEO Report
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  <span>{rep.domain || rep.website_name || 'Website'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{rep.format.toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(rep.created_at).toLocaleDateString()}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={busyId === `seo-${rep.id}`}
                  onClick={() =>
                    void runDownload(`seo-${rep.id}`, () =>
                      seoIntelApi.downloadReportBlob(
                        rep.id,
                        `${rep.domain || 'seo-report'}-${rep.id.slice(0, 8)}.${rep.extension || rep.format}`
                      )
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download {rep.format.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('seo-intel', 'reports')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open SEO Hub
                </button>
              </div>
            </div>
          ))}

          {filteredAi.map((test) => {
            const metrics = parseJsonSafe(test.metrics_json);
            const mentionRate =
              typeof metrics.mention_rate_pct === 'number'
                ? `${metrics.mention_rate_pct}% mention rate`
                : `${test.queries_count} queries`;
            return (
              <div
                key={`rep-ai-${test.id}`}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {test.domain || test.website_name || 'AI Visibility Test'}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                      AI Visibility
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    <span>{mentionRate}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(test.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onNavigate('ai-intel', 'ai_visibility')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Inspect Visibility Results
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface UnifiedScanHistoryViewProps {
  history: ScanHistoryItem[];
  summary: UnifiedDashboardSummary | null;
  onOpenScan: (id: string) => void;
  onDeleteScan: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onHistoryRestored: () => Promise<void>;
  onStartNewScan: () => void;
  onNavigate: (section: WorkbenchSection, intelTab?: string) => void;
}

interface MergedHistoryRow {
  key: string;
  id: string;
  target: string;
  category: 'code' | 'website-security' | 'seo-crawl';
  categoryLabel: string;
  mode: string;
  startedAt: string;
  status: string;
  itemsCount: string;
  findingsCount: string;
}

function normalizeStatusKey(raw: string): string {
  const s = raw.toUpperCase();
  if (s.includes('COMPLET')) return 'COMPLETED';
  if (s.includes('RUN') || s.includes('PEND') || s.includes('QUEUE')) return 'RUNNING';
  if (s.includes('CANCEL')) return 'CANCELLED';
  if (s.includes('FAIL') || s.includes('ERROR')) return 'FAILED';
  return s;
}

export function UnifiedScanHistoryView({
  history,
  summary,
  onOpenScan,
  onDeleteScan,
  onClearAll,
  onHistoryRestored,
  onStartNewScan,
  onNavigate,
}: UnifiedScanHistoryViewProps) {
  const [viewMode, setViewMode] = useState<'unified' | 'code-backup'>('unified');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'code' | 'website-security' | 'seo-crawl'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'COMPLETED' | 'RUNNING' | 'FAILED' | 'CANCELLED'>('all');

  const mergedRows = useMemo<MergedHistoryRow[]>(() => {
    const rows: MergedHistoryRow[] = [];

    for (const c of history) {
      rows.push({
        key: `code-${c.id}`,
        id: c.id,
        target: c.project_label,
        category: 'code',
        categoryLabel: 'Code Scan',
        mode: c.scan_mode,
        startedAt: c.created_at,
        status: 'COMPLETED',
        itemsCount: `${c.summary.files_examined} files`,
        findingsCount: `${c.summary.failed_count} failed / ${c.summary.warning_count} warn`,
      });
    }

    for (const w of summary?.website_scans ?? []) {
      rows.push({
        key: `ws-${w.id}`,
        id: w.id,
        target: w.hostname || w.target_url,
        category: 'website-security',
        categoryLabel: 'Website Security',
        mode: w.scan_mode,
        startedAt: w.started_at || w.created_at,
        status: normalizeStatusKey(w.status),
        itemsCount: `${w.progress_pct}%`,
        findingsCount: `${w.findings_count} findings (${w.critical_count} crit)`,
      });
    }

    for (const j of summary?.crawl_jobs ?? []) {
      rows.push({
        key: `seo-${j.id}`,
        id: j.id,
        target: j.domain || j.target_url,
        category: 'seo-crawl',
        categoryLabel: 'SEO Crawl',
        mode: j.scan_mode,
        startedAt: j.started_at || j.created_at,
        status: normalizeStatusKey(j.status),
        itemsCount: `${j.pages_inspected} pages`,
        findingsCount: j.pages_blocked > 0 ? `${j.pages_blocked} blocked` : '—',
      });
    }

    return rows.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }, [history, summary]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedRows.filter((row) => {
      if (categoryFilter !== 'all' && row.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (
        q &&
        !row.target.toLowerCase().includes(q) &&
        !row.mode.toLowerCase().includes(q) &&
        !row.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [mergedRows, search, categoryFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Scan History
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Unified log of code scans, website security scans, and SEO crawls. Manage SQLite backup/restore under Code History &amp; DB Backup.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setViewMode('unified')}
            className={`px-3 py-1.5 font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'unified'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All Activity ({mergedRows.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('code-backup')}
            className={`px-3 py-1.5 font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'code-backup'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Code History &amp; DB Backup
          </button>
        </div>
      </div>

      {viewMode === 'code-backup' ? (
        <ScanHistoryView
          history={history}
          onOpenScan={onOpenScan}
          onDeleteScan={onDeleteScan}
          onClearAll={onClearAll}
          onHistoryRestored={onHistoryRestored}
          onStartNewScan={onStartNewScan}
        />
      ) : (
        <>
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search target, domain, mode, or ID..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              aria-label="Filter scan category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | 'code' | 'website-security' | 'seo-crawl')
              }
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="all">All Categories</option>
              <option value="code">Code Scans</option>
              <option value="website-security">Website Security</option>
              <option value="seo-crawl">SEO Crawls</option>
            </select>

            <select
              aria-label="Filter scan status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'all' | 'COMPLETED' | 'RUNNING' | 'FAILED' | 'CANCELLED'
                )
              }
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="all">All Statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="RUNNING">Running</option>
              <option value="FAILED">Failed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No scans match your current filters yet.
              </p>
              <button
                type="button"
                onClick={onStartNewScan}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                Run New Scan
              </button>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">ID</th>
                      <th className="py-2.5 px-4">Target / Project</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Scope</th>
                      <th className="py-2.5 px-4">Findings</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filtered.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                          {row.id.slice(0, 8)}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-[200px] truncate">
                          {row.target}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.categoryLabel}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {row.mode}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                          {new Date(row.startedAt).toLocaleString()}
                        </td>
                        <td
                          className={`py-3 px-4 font-medium whitespace-nowrap ${
                            row.status === 'FAILED'
                              ? 'text-red-700 dark:text-red-400'
                              : row.status === 'COMPLETED'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {row.status}
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {row.itemsCount}
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {row.findingsCount}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            {row.category === 'code' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onOpenScan(row.id)}
                                  className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Open
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete scan ${row.target}`}
                                  onClick={() => void onDeleteScan(row.id)}
                                  className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {row.category === 'website-security' && (
                              <button
                                type="button"
                                onClick={() => onNavigate('website-scanner')}
                                className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open
                              </button>
                            )}
                            {row.category === 'seo-crawl' && (
                              <button
                                type="button"
                                onClick={() => onNavigate('seo-intel', 'crawls')}
                                className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
