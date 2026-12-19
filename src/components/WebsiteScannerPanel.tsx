/**
 * AJK CodeDoctor AI — Authorized Website Security Scanner & Domain Verification UI
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Globe,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  EffectiveEntitlements,
  WebsiteDomainRecord,
  WebsiteScanJobRecord,
} from '../types';
import {
  addScannerDomain,
  cancelWebsiteScanJob,
  deleteScannerDomain,
  exportWebsiteScanReport,
  fetchScannerDomains,
  fetchWebsiteScanJobDetail,
  fetchWebsiteScanJobs,
  startWebsiteScanJob,
  verifyScannerDomain,
} from '../api';

interface WebsiteScannerPanelProps {
  entitlements: EffectiveEntitlements | null;
  onRequireAuth?: () => void;
}

const SEV_COLOR: Record<string, string> = {
  CRITICAL: 'bg-red-700 text-white',
  HIGH: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200',
  MEDIUM: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  LOW: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  INFO: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function WebsiteScannerPanel({ entitlements, onRequireAuth }: WebsiteScannerPanelProps) {
  const [jobs, setJobs] = useState<WebsiteScanJobRecord[]>([]);
  const [domains, setDomains] = useState<WebsiteDomainRecord[]>([]);
  const [selectedJob, setSelectedJob] = useState<WebsiteScanJobRecord | null>(null);
  const [reportTab, setReportTab] = useState<'overview' | 'findings' | 'seo' | 'headers' | 'pages'>('overview');
  const [findingSeverity, setFindingSeverity] = useState<string>('ALL');

  const [targetUrl, setTargetUrl] = useState('');
  const [scanMode, setScanMode] = useState<'passive' | 'verified_deep'>('passive');

  const [domainInput, setDomainInput] = useState('');
  const [verifyMethod, setVerifyMethod] = useState<'dns_txt' | 'html_file' | 'meta_tag'>('dns_txt');

  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [subView, setSubView] = useState<'scanner' | 'domains'>('scanner');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [jobsRes, domRes] = await Promise.all([fetchWebsiteScanJobs(40), fetchScannerDomains()]);
      setJobs(jobsRes.jobs);
      setDomains(domRes.domains);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load website scanner state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (entitlements) {
      void loadAll();
    }
  }, [entitlements, loadAll]);

  // Poll active running/pending selected job every 1.5s
  useEffect(() => {
    const activeJobs = jobs.filter((j) => j.status === 'pending' || j.status === 'running');
    const selectedNeedsPoll = selectedJob && (selectedJob.status === 'pending' || selectedJob.status === 'running');
    if (activeJobs.length === 0 && !selectedNeedsPoll) return;

    const timer = window.setInterval(async () => {
      try {
        const res = await fetchWebsiteScanJobs(40);
        setJobs(res.jobs);
        if (selectedJob) {
          const detail = await fetchWebsiteScanJobDetail(selectedJob.id);
          setSelectedJob(detail.job);
        }
      } catch {
        // Ignore transient poll hiccup
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [jobs, selectedJob]);

  if (!entitlements) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
        <Globe className="w-8 h-8 text-blue-600 mx-auto" />
        <h2 className="font-display text-lg font-bold">Account Required for Website Security Scanning</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Sign in or register a free account to inspect website TLS certificates, security headers, cookies, and verified domains.
        </p>
        {onRequireAuth && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg cursor-pointer"
          >
            Sign In / Register
          </button>
        )}
      </div>
    );
  }

  const handleLaunchScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    setBusyAction(true);
    try {
      const res = await startWebsiteScanJob(targetUrl.trim(), scanMode);
      setJobs((prev) => [res.job, ...prev]);
      const detail = await fetchWebsiteScanJobDetail(res.job.id);
      setSelectedJob(detail.job);
      setReportTab('overview');
      setNotice(`Website security scan job queued (${res.job.scan_mode === 'verified_deep' ? 'Verified Deep' : 'Passive'} mode).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start website security scan.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSelectJob = async (jobId: string) => {
    setErrorMsg(null);
    try {
      const detail = await fetchWebsiteScanJobDetail(jobId);
      setSelectedJob(detail.job);
      setReportTab('overview');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load scan report.');
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    setBusyAction(true);
    try {
      await addScannerDomain(domainInput.trim(), verifyMethod);
      setDomainInput('');
      await loadAll();
      setNotice('Domain registered. Follow the ownership instructions below and click Verify.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to register domain.');
    } finally {
      setBusyAction(false);
    }
  };

  const payload = selectedJob?.result ?? null;
  const filteredFindings = (payload?.security_findings ?? []).filter(
    (f) => findingSeverity === 'ALL' || f.severity === findingSeverity
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            Authorized Website Security Scanner
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Inspect public websites for TLS health, HSTS/CSP/frame headers, cookie flags, technology exposure, and separated technical SEO posture.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSubView('scanner')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer ${
              subView === 'scanner'
                ? 'bg-blue-700 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            Scanner &amp; Reports ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('domains')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer ${
              subView === 'domains'
                ? 'bg-blue-700 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            Verified Domains ({domains.filter((d) => d.status === 'verified').length}/{domains.length})
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Quota strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-slate-500">Daily Website Scans</span>
          <span className="font-mono font-bold tabular-nums">
            {entitlements.usage.website_scans_today} /{' '}
            {entitlements.website_scans_daily_limit === -1 ? 'Unlimited' : entitlements.website_scans_daily_limit}
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-slate-500">Deep Authorized Scan</span>
          <span className="font-semibold">
            {entitlements.website_deep_scan_allowed ? 'Enabled on Plan' : 'Upgrade Required'}
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-slate-500">Verified Domains Quota</span>
          <span className="font-mono font-bold tabular-nums">
            {domains.length} / {entitlements.verified_domains_limit === -1 ? 'Unlimited' : entitlements.verified_domains_limit}
          </span>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {subView === 'domains' && (
        <div className="space-y-5 text-xs">
          <form
            onSubmit={handleAddDomain}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold">Register Domain for Deep Authorized Security Scans</h2>
            <p className="text-slate-500">
              Deep scanning probes sensitive paths (like <code className="font-mono">.env</code>,{' '}
              <code className="font-mono">.git/HEAD</code>, backups, and crawled internal routes) only after you prove domain ownership.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="example.com"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={verifyMethod}
                onChange={(e) => setVerifyMethod(e.target.value as 'dns_txt' | 'html_file' | 'meta_tag')}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="dns_txt">DNS TXT Record</option>
                <option value="html_file">Well-Known Verification File</option>
                <option value="meta_tag">HTML Meta Tag</option>
              </select>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Generate Token
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {domains.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-slate-500">
                No domains added yet. Passive HTTP/TLS scans work without domain verification.
              </div>
            ) : (
              domains.map((dom) => (
                <div key={dom.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm">{dom.domain}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          dom.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : dom.status === 'failed'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                        }`}
                      >
                        {dom.status.toUpperCase()}
                      </span>
                      <span className="text-slate-500">Method: {dom.verification_method}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMsg(null);
                          setNotice(null);
                          const res = await verifyScannerDomain(dom.id, dom.verification_method);
                          if (res.verified) setNotice(res.detail);
                          else setErrorMsg(res.detail);
                          await loadAll();
                        }}
                        className="px-3 py-1.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Verify Ownership
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteScannerDomain(dom.id);
                          await loadAll();
                        }}
                        className="p-1.5 text-red-600 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer"
                        title="Remove domain"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1">
                    {dom.verification_method === 'dns_txt' && (
                      <div>
                        Add DNS TXT record on <span className="text-blue-700 dark:text-blue-400">_ajk-verify.{dom.domain}</span> (or root{' '}
                        {dom.domain}) with value: <strong>{dom.verification_token}</strong>
                      </div>
                    )}
                    {dom.verification_method === 'html_file' && (
                      <div>
                        Host plain text file at{' '}
                        <span className="text-blue-700 dark:text-blue-400">https://{dom.domain}/.well-known/ajk-codedoctor-verify.txt</span>{' '}
                        containing: <strong>{dom.verification_token}</strong>
                      </div>
                    )}
                    {dom.verification_method === 'meta_tag' && (
                      <div>
                        Add inside homepage &lt;head&gt;:{' '}
                        <code>{`<meta name="ajk-codedoctor-verification" content="${dom.verification_token}" />`}</code>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(dom.verification_token)}
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline cursor-pointer pt-1"
                    >
                      <Copy className="w-3 h-3" /> Copy verification token
                    </button>
                    {dom.last_error && <div className="text-red-600 dark:text-red-400 pt-1">Last check: {dom.last_error}</div>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subView === 'scanner' && (
        <div className="space-y-6">
          {/* Launcher */}
          <form
            onSubmit={handleLaunchScan}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold">Start Website Security Inspection</h2>
              <span className="text-slate-500 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> SSRF-protected public HTTPS/HTTP targets only
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                type="url"
                required
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://example.com"
                className="md:col-span-7 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <select
                value={scanMode}
                onChange={(e) => setScanMode(e.target.value as 'passive' | 'verified_deep')}
                className="md:col-span-3 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="passive">Passive Public Audit</option>
                <option value="verified_deep" disabled={!entitlements.website_deep_scan_allowed}>
                  Verified Deep Audit {entitlements.website_deep_scan_allowed ? '' : '(Pro/Business)'}
                </option>
              </select>
              <button
                type="submit"
                disabled={busyAction}
                className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                Run Scan
              </button>
            </div>
          </form>

          {/* Job List + Report Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-display font-semibold">
                Recent Website Scans ({jobs.length})
              </div>
              {jobs.length === 0 ? (
                <div className="p-5 text-slate-500">No website security scans started yet.</div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      onClick={() => void handleSelectJob(job.id)}
                      className={`p-3.5 cursor-pointer transition-colors ${
                        selectedJob?.id === job.id
                          ? 'bg-blue-50 dark:bg-blue-950/30 border-l-2 border-blue-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold truncate">{job.hostname}</span>
                        <span className="font-mono tabular-nums font-bold text-slate-600 dark:text-slate-300">
                          Risk {job.risk_score}/100
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                        <span>
                          {job.status} · {job.scan_mode === 'verified_deep' ? 'Deep' : 'Passive'}
                        </span>
                        <span className="tabular-nums">{job.findings_count} issues</span>
                      </div>
                      {(job.status === 'pending' || job.status === 'running') && (
                        <div className="mt-2 space-y-1">
                          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600 transition-all" style={{ width: `${job.progress_pct}%` }} />
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-blue-700 dark:text-blue-400 truncate">{job.current_stage}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void cancelWebsiteScanJob(job.id).then(loadAll);
                              }}
                              className="text-red-600 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-xs space-y-4">
              {!selectedJob ? (
                <div className="py-16 text-center text-slate-500 space-y-2">
                  <ShieldCheck className="w-8 h-8 mx-auto text-slate-400" />
                  <div>Select a website scan job on the left or run a new scan above.</div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div>
                      <h3 className="font-display text-base font-bold">{selectedJob.target_url}</h3>
                      <div className="text-slate-500">
                        Status: <strong className="text-slate-900 dark:text-slate-100">{selectedJob.status}</strong> · Stage:{' '}
                        {selectedJob.current_stage} · Mode:{' '}
                        {selectedJob.scan_mode === 'verified_deep' ? 'Verified Deep' : 'Passive'}
                      </div>
                    </div>
                    {payload && (
                      <div className="flex items-center gap-1.5">
                        {(['html', 'json', 'csv'] as const).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => void exportWebsiteScanReport(selectedJob.id, fmt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg font-medium uppercase hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Download className="w-3 h-3" /> {fmt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {selectedJob.error_message && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                      {selectedJob.error_message}
                    </div>
                  )}

                  {payload && (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-slate-500">Risk Score</div>
                          <div className="font-display text-xl font-bold tabular-nums">{payload.risk_score}/100</div>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-slate-500">Security Findings</div>
                          <div className="font-display text-xl font-bold tabular-nums">{payload.security_findings.length}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-slate-500">TLS Status</div>
                          <div className="font-semibold mt-1">
                            {payload.tls.https ? (payload.tls.authorized ? `Valid (${payload.tls.days_remaining ?? '?'}d)` : 'Cert Warning') : 'No HTTPS'}
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="text-slate-500">HTTP Response</div>
                          <div className="font-mono font-bold mt-1 tabular-nums">
                            {payload.http_status} · {payload.response_ms}ms
                          </div>
                        </div>
                      </div>

                      {/* Subtabs */}
                      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                        {[
                          { id: 'overview', label: 'TLS & Stack' },
                          { id: 'findings', label: `Security Findings (${payload.security_findings.length})` },
                          { id: 'seo', label: `Technical SEO (${payload.seo_checks.length})` },
                          { id: 'headers', label: `Headers & Cookies (${payload.cookies_audited.length})` },
                          { id: 'pages', label: `Crawled Pages (${payload.crawled_pages.length})` },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setReportTab(t.id as typeof reportTab)}
                            className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                              reportTab === t.id
                                ? 'bg-blue-700 text-white'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      {reportTab === 'overview' && (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                              <div className="font-semibold">TLS Certificate Details</div>
                              <div>Protocol: {payload.tls.protocol || 'N/A'}</div>
                              <div>Cipher: {payload.tls.cipher || 'N/A'}</div>
                              <div>Issuer: {payload.tls.issuer || 'N/A'}</div>
                              <div>Expires: {payload.tls.valid_to || 'N/A'}</div>
                              {payload.tls.authorization_error && (
                                <div className="text-red-600">Error: {payload.tls.authorization_error}</div>
                              )}
                            </div>
                            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                              <div className="font-semibold">Detected Technology &amp; Redirects</div>
                              <div>Stack: {payload.tech_stack.length ? payload.tech_stack.join(', ') : 'Not fingerprinted'}</div>
                              <div>Final URL: {payload.final_url}</div>
                              <div>Redirects: {payload.redirect_chain.length}</div>
                            </div>
                          </div>
                          {payload.limitations.length > 0 && (
                            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                              <div className="font-semibold text-slate-600 dark:text-slate-300">Scope &amp; Scan Limitations</div>
                              {payload.limitations.map((lim, i) => (
                                <div key={i} className="text-slate-500">
                                  • {lim}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {reportTab === 'findings' && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">Filter by Severity</span>
                            <select
                              value={findingSeverity}
                              onChange={(e) => setFindingSeverity(e.target.value)}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                            >
                              <option value="ALL">All Severities</option>
                              <option value="CRITICAL">Critical</option>
                              <option value="HIGH">High</option>
                              <option value="MEDIUM">Medium</option>
                              <option value="LOW">Low</option>
                              <option value="INFO">Info</option>
                            </select>
                          </div>
                          {filteredFindings.length === 0 ? (
                            <div className="p-6 text-center text-slate-500">No findings match the current filter.</div>
                          ) : (
                            <div className="space-y-2.5">
                              {filteredFindings.map((f) => (
                                <div key={f.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 font-semibold">
                                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                                      <span>{f.title}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <span className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${SEV_COLOR[f.severity] || ''}`}>
                                        {f.severity}
                                      </span>
                                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">{f.confidence}</span>
                                    </div>
                                  </div>
                                  <div className="text-slate-500 font-mono text-[11px]">
                                    {f.category} · {f.url}
                                  </div>
                                  {f.evidence && <div className="text-slate-700 dark:text-slate-300">Evidence: {f.evidence}</div>}
                                  <div className="text-emerald-700 dark:text-emerald-400">Fix: {f.recommendation}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {reportTab === 'seo' && (
                        <div className="space-y-2">
                          <p className="text-slate-500">
                            Technical SEO posture checks are reported separately and never mixed with security risk scoring.
                          </p>
                          {payload.seo_checks.map((chk) => (
                            <div key={chk.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between gap-2">
                              <div>
                                <div className="font-semibold">{chk.check_name}</div>
                                <div className="text-slate-500">{chk.details}</div>
                                <div className="text-blue-700 dark:text-blue-400">{chk.recommendation}</div>
                              </div>
                              <span
                                className={`self-start px-2 py-0.5 rounded font-semibold ${
                                  chk.status === 'PASS'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : chk.status === 'WARNING'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {chk.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {reportTab === 'headers' && (
                        <div className="space-y-4">
                          <div>
                            <div className="font-semibold mb-2">Security Response Headers</div>
                            <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px]">
                              {Object.entries(payload.headers_summary).map(([k, v]) => (
                                <div key={k} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex justify-between gap-3">
                                  <span className="font-semibold">{k}</span>
                                  <span className={v ? 'text-emerald-700 dark:text-emerald-400 break-all' : 'text-amber-700 dark:text-amber-400'}>
                                    {v ?? 'Missing'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className="font-semibold mb-2">Cookies Audited ({payload.cookies_audited.length})</div>
                            {payload.cookies_audited.length === 0 ? (
                              <div className="text-slate-500">No Set-Cookie headers returned on initial GET response.</div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                                    <th className="py-1.5">Cookie</th>
                                    <th className="py-1.5">Secure</th>
                                    <th className="py-1.5">HttpOnly</th>
                                    <th className="py-1.5">SameSite</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                  {payload.cookies_audited.map((c, idx) => (
                                    <tr key={idx}>
                                      <td className="py-1.5 font-mono">{c.name}</td>
                                      <td className="py-1.5">{c.secure ? 'Yes' : 'No'}</td>
                                      <td className="py-1.5">{c.httpOnly ? 'Yes' : 'No'}</td>
                                      <td className="py-1.5">{c.sameSite || 'Unset'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {reportTab === 'pages' && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                                <th className="py-2 pr-3">URL</th>
                                <th className="py-2 pr-3">HTTP</th>
                                <th className="py-2 pr-3">Title</th>
                                <th className="py-2 text-right">Time</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                              {payload.crawled_pages.map((p, i) => (
                                <tr key={i}>
                                  <td className="py-2 pr-3 font-mono break-all">{p.url}</td>
                                  <td className="py-2 pr-3 tabular-nums">{p.status}</td>
                                  <td className="py-2 pr-3">{p.title || 'Untitled'}</td>
                                  <td className="py-2 text-right tabular-nums">{p.response_ms}ms</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
