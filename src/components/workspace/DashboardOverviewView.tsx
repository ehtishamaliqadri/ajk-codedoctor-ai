/**
 * AJK CodeDoctor AI — Real Account Overview Dashboard
 * Shows strictly database-backed counts, subscription timeline, quota meters,
 * quick scan actions, and unified recent activity across code, website, SEO & AI.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import {
  ArrowRight,
  FolderPlus,
  Globe,
  Play,
  SearchCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  EffectiveEntitlements,
  ScanHistoryItem,
  WorkbenchSection,
} from '../../types';
import type { UnifiedDashboardSummary } from '../../workspaceApi';

interface DashboardOverviewViewProps {
  summary: UnifiedDashboardSummary | null;
  codeHistory: ScanHistoryItem[];
  entitlements: EffectiveEntitlements | null;
  loading: boolean;
  desktopRuntime: boolean;
  onNavigate: (section: WorkbenchSection, intelTab?: string) => void;
  onOpenCodeScan: (id: string) => void;
}

function fmtBytes(bytes: number): string {
  if (bytes < 0) return 'Unlimited';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Not set' : d.toLocaleDateString();
}

function QuotaBar({ label, used, limit, format = (v: number) => String(v) }: {
  label: string;
  used: number;
  limit: number | undefined;
  format?: (v: number) => string;
}) {
  const isUnlimited = limit === undefined || limit === -1;
  const pct = isUnlimited || limit <= 0 ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const warn = !isUnlimited && pct >= 85;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">{label}</span>
        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
          {format(used)} / {isUnlimited ? 'Unlimited' : format(limit)}
        </span>
      </div>
      {!isUnlimited && (
        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all ${warn ? 'bg-amber-600 dark:bg-amber-500' : 'bg-blue-700 dark:bg-blue-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function DashboardOverviewView({
  summary,
  codeHistory,
  entitlements,
  loading,
  desktopRuntime,
  onNavigate,
  onOpenCodeScan,
}: DashboardOverviewViewProps) {
  const ent = summary?.entitlements ?? entitlements;
  const sub = ent?.subscription ?? null;
  const remainingDays = sub?.expires_at
    ? Math.max(0, Math.ceil((new Date(sub.expires_at).getTime() - Date.now()) / 86400000))
    : null;

  const counts = summary?.counts ?? {
    total_projects: 0,
    registered_websites: 0,
    files_scanned: codeHistory.filter((s) => s.status === 'COMPLETED').reduce((a, s) => a + s.summary.files_examined, 0),
    websites_scanned: 0,
    code_scans: codeHistory.filter((s) => s.status === 'COMPLETED').length,
    seo_audits: 0,
    security_scans: codeHistory.filter((s) => s.status === 'COMPLETED').length,
    website_security_scans: 0,
    ai_analysis_ops: 0,
  };

  type ActivityRow = {
    id: string;
    title: string;
    kind: string;
    status: string;
    timestamp: string;
    onOpen: () => void;
  };

  const recentActivity: ActivityRow[] = [
    ...codeHistory.slice(0, 8).map((s) => ({
      id: `code-${s.id}`,
      title: s.project_label,
      kind: `Code Scan (${s.scan_mode})`,
      status: s.status,
      timestamp: s.created_at,
      onOpen: () => onOpenCodeScan(s.id),
    })),
    ...(summary?.website_scans ?? []).slice(0, 6).map((w) => ({
      id: `wsec-${w.id}`,
      title: w.hostname || w.target_url,
      kind: `Website Security (${w.scan_mode === 'verified_deep' ? 'Deep' : 'Passive'})`,
      status: w.status,
      timestamp: w.created_at,
      onOpen: () => onNavigate('website-scanner'),
    })),
    ...(summary?.seo_audits ?? []).slice(0, 6).map((a) => ({
      id: `seo-${a.id}`,
      title: a.website_name || a.domain || a.website_id,
      kind: `SEO Audit (${a.scan_mode.replace(/_/g, ' ')})`,
      status: 'COMPLETED',
      timestamp: a.created_at,
      onOpen: () => onNavigate('seo-intel', 'overview'),
    })),
    ...(summary?.ai_visibility_tests ?? []).slice(0, 4).map((t) => ({
      id: `aiv-${t.id}`,
      title: t.website_name || t.domain || t.website_id,
      kind: `AI Visibility (${t.queries_count} queries)`,
      status: 'COMPLETED',
      timestamp: t.created_at,
      onOpen: () => onNavigate('ai-intel', 'ai_visibility'),
    })),
    ...(summary?.projects ?? []).slice(0, 4).map((p) => ({
      id: `prj-${p.id}`,
      title: p.name || p.project_label || p.id,
      kind: `Project (${p.source_type || 'code'})`,
      status: (p.status || 'active').toUpperCase(),
      timestamp: p.updated_at || p.created_at,
      onOpen: () => onNavigate('projects'),
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  const isBrandNew =
    !loading &&
    counts.total_projects === 0 &&
    counts.registered_websites === 0 &&
    counts.code_scans === 0 &&
    counts.website_security_scans === 0 &&
    counts.seo_audits === 0;

  return (
    <div className="space-y-6">
      {/* Header & Quick Start */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard Overview
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Real account metrics, subscription status, usage limits, and recent activity across code, website, security, SEO, and AI workflows.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('new-scan')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" /> New Scan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" /> New Project
          </button>
        </div>
      </div>

      {/* 8 Real Overview Cards */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Projects', value: counts.total_projects, sub: 'Saved workspaces', nav: () => onNavigate('projects') },
            { label: 'Registered Websites', value: counts.registered_websites, sub: 'Managed domains', nav: () => onNavigate('websites') },
            { label: 'Files Scanned', value: counts.files_scanned, sub: 'Completed scans only', nav: () => onNavigate('history') },
            { label: 'Websites Scanned', value: counts.websites_scanned, sub: 'Crawled or security-checked', nav: () => onNavigate('website-scanner') },
            { label: 'Code Scans', value: counts.code_scans, sub: 'Completed runs', nav: () => onNavigate('history') },
            { label: 'SEO Audits', value: counts.seo_audits, sub: 'Technical & On-Page', nav: () => onNavigate('seo-intel') },
            { label: 'Security Scans', value: counts.security_scans, sub: 'Code + website checks', nav: () => onNavigate('security-center') },
            { label: 'AI Operations', value: counts.ai_analysis_ops, sub: 'Visibility & AI assist', nav: () => onNavigate('ai-intel') },
          ].map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={card.nav}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-4 transition-colors cursor-pointer"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">{card.label}</div>
              <div className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {card.value}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{card.sub}</div>
            </button>
          ))}
        </div>
      )}

      {/* Onboarding Empty State */}
      {isBrandNew && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Start Your First Analysis
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Nothing is pre-filled with sample numbers. Choose any real workflow below to inspect a website URL, check website security, scan source files or a ZIP project, or run SEO and AI visibility analysis.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              { icon: FolderPlus, title: 'Create Project', desc: 'Organize websites and code scans.', onClick: () => onNavigate('projects') },
              { icon: Globe, title: 'Check Website URL', desc: 'Security headers, TLS, crawl, SEO.', onClick: () => onNavigate('website-scanner') },
              { icon: SearchCode, title: 'SEO & AI Analysis', desc: 'Technical SEO, AEO, GEO & visibility.', onClick: () => onNavigate('seo-intel') },
              { icon: ShieldCheck, title: 'Scan Files or ZIP', desc: 'PHP, Laravel, JS/TS, Python, HTML.', onClick: () => onNavigate('new-scan') },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={item.onClick}
                  className="text-left p-4 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors space-y-1.5 cursor-pointer"
                >
                  <Icon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <div className="font-semibold text-slate-900 dark:text-white">{item.title}</div>
                  <div className="text-slate-500 dark:text-slate-400">{item.desc}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Subscription & Usage Limits Row */}
      {ent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Current Package</div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {ent.plan.name}
                  </h2>
                </div>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 capitalize">
                  {sub?.status || 'active'}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Started</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-white mt-0.5">
                    {fmtDate(sub?.started_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Expires</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-white mt-0.5">
                    {sub?.expires_at ? fmtDate(sub.expires_at) : ent.plan.is_free ? 'No expiry' : 'Active'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Remaining</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-white mt-0.5">
                    {remainingDays !== null ? `${remainingDays} day(s)` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Auto-Renewal</dt>
                  <dd className="font-medium text-slate-900 dark:text-white mt-0.5">
                    {sub?.auto_renew ? 'Enabled' : 'Manual / Off'}
                  </dd>
                </div>
              </dl>
              <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <div>
                  Deep Website Scan: <strong className="text-slate-900 dark:text-white">{ent.website_deep_scan_allowed ? 'Included' : 'Upgrade required'}</strong>
                </div>
                <div>
                  Report Exports: <strong className="text-slate-900 dark:text-white">{ent.exports_allowed ? 'Enabled' : 'Restricted'}</strong>
                </div>
                <div>
                  AI Analysis: <strong className="text-slate-900 dark:text-white">{ent.ai_allowed ? 'Included' : 'Upgrade required'}</strong>
                </div>
              </div>
            </div>
            {!desktopRuntime && (
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:opacity-90 rounded-lg cursor-pointer"
              >
                Manage Plan &amp; Billing <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </section>

          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Usage &amp; Package Quotas
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Max File: {fmtBytes(ent.max_file_bytes)} · Max ZIP: {fmtBytes(ent.max_zip_bytes)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <QuotaBar label="File Storage" used={ent.usage.storage_bytes_used} limit={ent.max_storage_bytes} format={fmtBytes} />
              <QuotaBar label="Saved Projects" used={ent.usage.projects_count} limit={ent.max_projects} />
              <QuotaBar label="Daily Code Scans" used={ent.usage.scans_today} limit={ent.daily_scans_limit} />
              <QuotaBar label="Monthly Code Scans" used={ent.usage.scans_month} limit={ent.monthly_scans_limit} />
              <QuotaBar label="Website Scans Today" used={ent.usage.website_scans_today} limit={ent.website_scans_daily_limit} />
              <QuotaBar label="AI Requests (Month)" used={ent.ai_used_month} limit={ent.ai_monthly_limit} />
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>
                Report Retention:{' '}
                <strong className="text-slate-900 dark:text-white font-mono tabular-nums">
                  {ent.history_retention_days === -1 ? 'Unlimited' : `${ent.history_retention_days ?? 30} days`}
                </strong>
              </span>
              {summary?.ai_capabilities && (
                <button
                  type="button"
                  onClick={() => onNavigate('ai-intel')}
                  className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  AI Providers: {summary.ai_capabilities.any_ai_enabled ? `${summary.ai_capabilities.ai_providers.length} enabled` : 'None configured'}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Quick Module Shortcuts */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {[
          { label: 'Website Link & Security', desc: 'Inspect URLs, TLS, headers & cookies', action: () => onNavigate('website-scanner') },
          { label: 'SEO Intelligence', desc: 'Technical, On-Page, Keywords & Schema', action: () => onNavigate('seo-intel', 'overview') },
          { label: 'AI Intelligence & Visibility', desc: 'AEO, GEO & observed search citations', action: () => onNavigate('ai-intel', 'ai_visibility') },
          { label: 'Unified Reports Center', desc: 'Code, Security, SEO & AI exports', action: () => onNavigate('reports') },
        ].map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={q.action}
            className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-600 rounded-xl p-4 flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">{q.label}</div>
              <div className="text-slate-500 dark:text-slate-400 mt-0.5">{q.desc}</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        ))}
      </section>

      {/* Unified Recent Activity */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Recent Activity
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            Open Scan History
          </button>
        </div>
        {recentActivity.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No scans, audits, or project updates yet. Start a scan to populate your timeline.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Target</th>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Time</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {recentActivity.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{item.title}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{item.kind}</td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-mono">{item.status}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={item.onOpen}
                        className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
