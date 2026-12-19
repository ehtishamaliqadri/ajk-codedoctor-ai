/**
 * AJK CodeDoctor AI — Unified Security Center
 * Consolidates passive/authorized website security scanning, static code
 * security findings, deployment hardening, and merged security scan history.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { useState } from 'react';
import {
  ArrowRight,
  Boxes,
  Code2,
  Globe,
  Lock,
  Rocket,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  EffectiveEntitlements,
  ScanHistoryItem,
  ScanReport,
  WorkbenchSection,
} from '../../types';
import type { UnifiedDashboardSummary } from '../../workspaceApi';
import { FindingsExplorer } from '../FindingsExplorer';
import { WebsiteScannerPanel } from '../WebsiteScannerPanel';

export type SecurityCenterTab = 'overview' | 'website' | 'code' | 'history';

interface SecurityCenterViewProps {
  initialTab?: SecurityCenterTab;
  entitlements: EffectiveEntitlements | null;
  activeScan: ScanReport | null;
  codeHistory: ScanHistoryItem[];
  summary: UnifiedDashboardSummary | null;
  onStartNewScan: () => void;
  onOpenAccount: () => void;
  onOpenCodeScan: (id: string) => void;
  onNavigate: (section: WorkbenchSection, intelTab?: string) => void;
}

const SECURITY_CATEGORIES = [
  'Security Analysis',
  'Permissions & Hardening',
  'Environment Configuration',
];

function fmtStatus(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
}

export function SecurityCenterView({
  initialTab = 'overview',
  entitlements,
  activeScan,
  codeHistory,
  summary,
  onStartNewScan,
  onOpenAccount,
  onOpenCodeScan,
  onNavigate,
}: SecurityCenterViewProps) {
  const [tab, setTab] = useState<SecurityCenterTab>(initialTab);

  const websiteJobs = summary?.website_scans ?? [];
  const totalWebCritical = websiteJobs.reduce((acc, j) => acc + (j.critical_count || 0), 0);
  const totalWebHigh = websiteJobs.reduce((acc, j) => acc + (j.high_count || 0), 0);
  const totalCodeCritical = codeHistory.reduce((acc, s) => acc + s.summary.critical_count, 0);
  const totalCodeFailed = codeHistory.reduce((acc, s) => acc + s.summary.failed_count, 0);

  const deepAllowed = Boolean(entitlements?.website_deep_scan_allowed);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Security Center
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Passive website security checks, domain-verified deep audits, static code vulnerabilities, and hardening reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'website', label: 'Website Security' },
              { id: 'code', label: 'Code Security' },
              { id: 'history', label: 'History' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Website Security Scans</div>
              <div className="text-3xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                {websiteJobs.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {totalWebCritical} critical · {totalWebHigh} high
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Code Security Scans</div>
              <div className="text-3xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                {codeHistory.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {totalCodeCritical} critical · {totalCodeFailed} failed checks
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Verified Deep Scans</div>
              <div className="text-xl font-display font-bold mt-2 text-slate-900 dark:text-white">
                {deepAllowed ? 'Enabled on Plan' : 'Passive Only'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Requires DNS TXT, meta tag, or HTML file proof
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Critical Findings</div>
              <div
                className={`text-3xl font-display font-bold tabular-nums mt-1 ${
                  totalWebCritical + totalCodeCritical > 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {totalWebCritical + totalCodeCritical}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Across recorded website &amp; code scans
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start gap-3">
            <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-slate-900 dark:text-white">Authorized &amp; Non-Destructive Scope:</strong>{' '}
              Website checks perform SSRF-protected passive inspections (TLS, HTTP headers, cookies, exposed files,
              mixed content, and basic technical SEO). Deeper authorized checks run only after domain ownership verification
              and never execute destructive payloads, brute-force attacks, or unauthorized exploitation.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900 dark:text-white">
                  <Globe className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  Website Security Scanner
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Inspect HTTPS/TLS posture, CSP &amp; security headers, cookie flags, sensitive file exposure,
                  redirect chains, and domain verification status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('website')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline w-fit cursor-pointer whitespace-nowrap shrink-0"
              >
                Open Website Scanner
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900 dark:text-white">
                  <ShieldAlert className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                  Static Code Vulnerabilities
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Review SQL injection patterns, XSS sinks, hardcoded secret alerts, unsafe file uploads,
                  environment misconfigurations, and file permission risks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('code')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline w-fit cursor-pointer whitespace-nowrap shrink-0"
              >
                Open Code Security Findings
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900 dark:text-white">
                  <Rocket className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  Deployment Hardening Check
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Verify production readiness, debug mode exposure, HTTPS config, APP_KEY health,
                  and server deployment checklists before going live.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('deployment')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline w-fit cursor-pointer whitespace-nowrap shrink-0"
              >
                Open Deployment Check
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900 dark:text-white">
                  <Code2 className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
                  PHP &amp; Laravel Diagnostics
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Drill into PHP syntax/compatibility findings or Laravel framework configuration,
                  storage permissions, and Composer dependencies.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('php')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  PHP Analysis
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('laravel')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Boxes className="w-3.5 h-3.5" />
                  Laravel Analysis
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'website' && (
        <WebsiteScannerPanel entitlements={entitlements} onRequireAuth={onOpenAccount} />
      )}

      {tab === 'code' && (
        <FindingsExplorer
          title="File & Code Security"
          subtitle="Static Security Patterns, Permissions & Environment"
          scan={activeScan}
          categoryFilter={SECURITY_CATEGORIES}
          onStartNewScan={onStartNewScan}
          onOpenAccount={onOpenAccount}
        />
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          {websiteJobs.length === 0 && codeHistory.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
              <ShieldCheck className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No security scan records found yet.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('website')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  Scan Website
                </button>
                <button
                  type="button"
                  onClick={onStartNewScan}
                  className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Scan Code Project
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Target / Project</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Mode</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Critical</th>
                      <th className="py-2.5 px-4 text-right">Findings</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {websiteJobs.map((job) => (
                      <tr key={`ws-${job.id}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-[220px] truncate">
                          {job.hostname || job.target_url}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">Website Security</td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono">{job.scan_mode}</td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{fmtStatus(job.status)}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-red-700 dark:text-red-400 font-semibold">
                          {job.critical_count}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{job.findings_count}</td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                          {new Date(job.created_at).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setTab('website')}
                            className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                          >
                            Open Scanner
                          </button>
                        </td>
                      </tr>
                    ))}
                    {codeHistory.map((item) => (
                      <tr key={`cs-${item.id}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-[220px] truncate">
                          {item.project_label}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">Code Security</td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono">{item.scan_mode}</td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">Completed</td>
                        <td className="py-3 px-4 text-right tabular-nums text-red-700 dark:text-red-400 font-semibold">
                          {item.summary.critical_count}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{item.summary.failed_count + item.summary.warning_count}</td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                          {new Date(item.created_at).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenCodeScan(item.id)}
                            className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                          >
                            Open Findings
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
