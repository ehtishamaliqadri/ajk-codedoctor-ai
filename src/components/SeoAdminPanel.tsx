/**
 * AJK CodeDoctor AI — Protected SEO, Entity & Visibility Admin Panel
 * Uses server-side scrypt passcode verification with strictly in-memory Bearer session tokens.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { useEffect, useState } from 'react';
import {
  Download,
  FileSearch,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  addSeoRedirect,
  claimSeoAdminPasscode,
  deleteSeoRedirect,
  exportSeoAuditReport,
  fetchSeoAdminState,
  fetchSeoAuthStatus,
  loginSeoAdmin,
  logoutSeoAdmin,
  runSeoAudit,
  saveSeoPageOverride,
  saveSeoSettings,
} from '../api';
import type { SeoGlobalSettings, SeoPageOverride } from '../seo/schemaBuilder';
import { PUBLIC_PAGES } from '../seo/siteCatalog';
import type { SeoAdminState } from '../types';

type AdminTab = 'audit' | 'pages' | 'global' | 'redirects' | 'integrations';

export function SeoAdminPanel({
  onPublicSeoUpdated,
  saasAdminToken,
  cookieAdminAuthenticated = false,
}: {
  onPublicSeoUpdated?: () => void;
  saasAdminToken?: string | null;
  cookieAdminAuthenticated?: boolean;
}) {
  const [token, setToken] = useState<string | null>(saasAdminToken || null);
  const [authStatus, setAuthStatus] = useState<{ configured_via_env: boolean; passcode_claimed: boolean } | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('audit');
  const [state, setState] = useState<SeoAdminState | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Selected page editor state
  const [selectedPath, setSelectedPath] = useState<string>('/');
  const [pageDraft, setPageDraft] = useState<Partial<SeoPageOverride> & { confirm_noindex_home?: boolean }>({});

  // Global settings draft state
  const [settingsDraft, setSettingsDraft] = useState<Partial<SeoGlobalSettings>>({});
  const [socialProfilesText, setSocialProfilesText] = useState('');
  const [disallowsText, setDisallowsText] = useState('');

  // Redirect draft
  const [redirSource, setRedirSource] = useState('');
  const [redirTarget, setRedirTarget] = useState('/');
  const [redirCode, setRedirCode] = useState<301 | 302>(301);

  useEffect(() => {
    if (cookieAdminAuthenticated) {
      void loadAdminState(null).catch(() => {});
      return;
    }
    void fetchSeoAuthStatus()
      .then(setAuthStatus)
      .catch(() => setAuthStatus({ configured_via_env: false, passcode_claimed: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cookieAdminAuthenticated]);

  useEffect(() => {
    if ((saasAdminToken || cookieAdminAuthenticated) && !state) {
      if (saasAdminToken) setToken(saasAdminToken);
      void loadAdminState(saasAdminToken || null).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saasAdminToken, cookieAdminAuthenticated]);

  const loadAdminState = async (activeToken?: string | null) => {
    const data = await fetchSeoAdminState(activeToken || undefined);
    setState(data);
    setSettingsDraft(data.settings);
    setSocialProfilesText(data.settings.social_profiles.join('\n'));
    setDisallowsText(data.settings.robots_disallow_paths.join('\n'));
    const ov = data.overrides.find((o) => o.path === selectedPath);
    setPageDraft(
      ov ?? {
        path: selectedPath,
        custom_title: '',
        custom_description: '',
        canonical_override: '',
        og_title: '',
        og_description: '',
        robots_directive: 'index, follow',
        published: true,
        confirm_noindex_home: false,
      }
    );
  };

  useEffect(() => {
    if (!state) return;
    const ov = state.overrides.find((o) => o.path === selectedPath);
    setPageDraft(
      ov ?? {
        path: selectedPath,
        custom_title: '',
        custom_description: '',
        canonical_override: '',
        og_title: '',
        og_description: '',
        robots_directive: 'index, follow',
        published: true,
        confirm_noindex_home: false,
      }
    );
  }, [selectedPath, state]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const issued = authStatus && !authStatus.passcode_claimed
        ? await claimSeoAdminPasscode(passcodeInput)
        : await loginSeoAdmin(passcodeInput);
      setToken(issued);
      setPasscodeInput('');
      await loadAdminState(issued);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await logoutSeoAdmin(token).catch(() => {});
    }
    setToken(null);
    setState(null);
  };

  const handleRunAudit = async () => {
    if (!token && !cookieAdminAuthenticated) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await runSeoAudit(token);
      await loadAdminState(token);
      setNotice('Native SEO self-audit completed across all public routes.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run SEO audit.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token && !cookieAdminAuthenticated) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await saveSeoSettings(token, {
        ...settingsDraft,
        social_profiles: socialProfilesText.split('\n').map((s) => s.trim()).filter(Boolean),
        robots_disallow_paths: disallowsText.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      await loadAdminState(token);
      onPublicSeoUpdated?.();
      setNotice('Global brand, canonical, and search verification settings saved.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save global settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token && !cookieAdminAuthenticated) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await saveSeoPageOverride(token, {
        ...pageDraft,
        path: selectedPath,
      });
      await loadAdminState(token);
      onPublicSeoUpdated?.();
      setNotice(`Saved page metadata override for ${selectedPath}.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update page override.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token && !cookieAdminAuthenticated) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await addSeoRedirect(token, redirSource, redirTarget, redirCode);
      setRedirSource('');
      await loadAdminState(token);
      onPublicSeoUpdated?.();
      setNotice('Redirect rule saved.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add redirect.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRedirect = async (id: string) => {
    if (!token && !cookieAdminAuthenticated) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteSeoRedirect(token, id);
      await loadAdminState(token);
      onPublicSeoUpdated?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove redirect.');
    } finally {
      setBusy(false);
    }
  };

  if (!token && !cookieAdminAuthenticated) {
    const isClaimMode = authStatus && !authStatus.passcode_claimed;
    return (
      <div className="max-w-lg mx-auto py-8">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight">SEO &amp; Visibility Admin</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isClaimMode
                  ? 'First-run setup: claim an admin passcode (8+ characters) stored as a salted scrypt hash.'
                  : 'Sign in with your SEO Admin passcode to manage metadata, schema, redirects, and crawls.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label htmlFor="seo-admin-passcode" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isClaimMode ? 'New Admin Passcode' : 'Admin Passcode'}
              </label>
              <input
                id="seo-admin-passcode"
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder={isClaimMode ? 'Minimum 8 characters' : 'Enter passcode'}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            {authError && <p className="text-xs text-red-600 dark:text-red-400">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              {isClaimMode ? 'Claim Passcode & Unlock Admin' : 'Sign In'}
            </button>
          </form>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Security Notice: Session tokens remain in memory only and clear on reload or sign-out. Optionally set{' '}
            <code className="font-mono">AJK_ADMIN_PASSCODE</code> on the server to enforce an environment passcode.
          </p>
        </section>
      </div>
    );
  }

  const latest = state?.latest_audit ?? null;
  const pageSpec = PUBLIC_PAGES.find((p) => p.path === selectedPath);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">SEO, GEO, AEO &amp; Visibility Admin</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage 22 public pages, Schema.org entities, 301/302 redirects, search verification tags, and run native SEO self-audits.
          </p>
        </div>
        {!cookieAdminAuthenticated && (
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        )}
      </div>

      {/* Tab Strip */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {(
          [
            ['audit', 'Native SEO Audit'],
            ['pages', 'Pages & Metadata (22)'],
            ['global', 'Global & Brand Schema'],
            ['redirects', 'Redirects (301/302)'],
            ['integrations', 'Search Integrations'],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
              tab === id
                ? 'bg-blue-700 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: Native SEO Self-Audit */}
      {tab === 'audit' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-sm font-semibold">BeyondSEO-Inspired Native Local Crawler</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspects live SSR HTML on <code className="font-mono">/robots.txt</code>, <code className="font-mono">/sitemap.xml</code>, <code className="font-mono">/workbench</code> privacy headers, all 22 public routes, canonicals, JSON-LD, and internal links.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunAudit()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                {busy ? 'Auditing...' : 'Run SEO Self-Audit'}
              </button>
              {latest && (token || cookieAdminAuthenticated) && (
                <>
                  <button
                    type="button"
                    onClick={() => void exportSeoAuditReport(token, 'html')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export HTML
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportSeoAuditReport(token, 'json')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                </>
              )}
            </div>
          </div>

          {!latest ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <FileSearch className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-medium">No SEO audits run yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click &ldquo;Run SEO Self-Audit&rdquo; to crawl all 22 routes and inspect real rendered headers and structured data.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Pages Crawled</div>
                  <div className="text-2xl font-display font-bold tabular-nums mt-1">
                    {latest.pages_ok}/{latest.pages_crawled}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">robots.txt</div>
                  <div className={`text-2xl font-display font-bold mt-1 ${latest.robots_txt_ok ? 'text-emerald-600' : 'text-red-600'}`}>
                    {latest.robots_txt_ok ? 'PASS' : 'CHECK'}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">sitemap.xml URLs</div>
                  <div className="text-2xl font-display font-bold tabular-nums mt-1">{latest.sitemap_url_count}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Audit Findings</div>
                  <div className="text-2xl font-display font-bold tabular-nums mt-1">{latest.findings.length}</div>
                </div>
              </div>

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
                  Findings &amp; Privacy Boundaries ({latest.findings.length})
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {latest.findings.map((f, i) => (
                    <div key={`${f.id}-${i}`} className="p-4 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-medium">
                        <span className={f.severity === 'HIGH' ? 'text-red-600' : f.severity === 'INFO' ? 'text-emerald-600' : 'text-amber-600'}>
                          [{f.severity}]
                        </span>
                        <span>{f.category}</span>
                        <span className="text-slate-400 font-mono">{f.url}</span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200">{f.message}</p>
                      <p className="text-slate-500 dark:text-slate-400">{f.recommendation}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
                  Crawled Public Routes ({latest.pages.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                        <th className="py-2.5 px-3">Path</th>
                        <th className="py-2.5 px-3">HTTP</th>
                        <th className="py-2.5 px-3">Title Len</th>
                        <th className="py-2.5 px-3">H1</th>
                        <th className="py-2.5 px-3">Canon</th>
                        <th className="py-2.5 px-3">JSON-LD Types</th>
                        <th className="py-2.5 px-3">Entity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {latest.pages.map((p) => (
                        <tr key={p.path}>
                          <td className="py-2.5 px-3 font-mono">{p.path}</td>
                          <td className="py-2.5 px-3 tabular-nums">{p.status}</td>
                          <td className="py-2.5 px-3 tabular-nums">{p.title_length}</td>
                          <td className="py-2.5 px-3 tabular-nums">{p.h1_count}</td>
                          <td className="py-2.5 px-3">{p.canonical_matches ? 'OK' : 'Check'}</td>
                          <td className="py-2.5 px-3">{p.jsonld_types.join(', ') || 'None'}</td>
                          <td className="py-2.5 px-3">{p.founder_attributed && p.product_attributed ? 'Verified' : 'Partial'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Measurement Boundaries (BeyondSEO Standard)
                </h3>
                <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  {latest.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Page Metadata Editor */}
      {tab === 'pages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 max-h-[540px] overflow-y-auto space-y-1">
            {PUBLIC_PAGES.map((p) => (
              <button
                key={p.path}
                type="button"
                onClick={() => setSelectedPath(p.path)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs cursor-pointer ${
                  selectedPath === p.path
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                }`}
              >
                <div>{p.navLabel}</div>
                <div className="font-mono text-[10px] text-slate-400">{p.path}</div>
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSavePage}
            className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold">Edit Page Metadata: {selectedPath}</h2>
              {pageSpec && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Default Title: {pageSpec.title} ({pageSpec.title.length} chars)
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Custom &lt;title&gt; (Leave blank for default)</label>
              <input
                type="text"
                value={pageDraft.custom_title || ''}
                onChange={(e) => setPageDraft({ ...pageDraft, custom_title: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Custom Meta Description</label>
              <textarea
                rows={3}
                value={pageDraft.custom_description || ''}
                onChange={(e) => setPageDraft({ ...pageDraft, custom_description: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Robots Directive</label>
                <select
                  value={pageDraft.robots_directive || 'index, follow'}
                  onChange={(e) =>
                    setPageDraft({
                      ...pageDraft,
                      robots_directive: e.target.value as SeoPageOverride['robots_directive'],
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="index, follow">index, follow</option>
                  <option value="noindex, follow">noindex, follow</option>
                  <option value="noindex, nofollow">noindex, nofollow</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Canonical Override URL (Optional)</label>
                <input
                  type="text"
                  value={pageDraft.canonical_override || ''}
                  onChange={(e) => setPageDraft({ ...pageDraft, canonical_override: e.target.value })}
                  placeholder="/about or https://..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            {selectedPath === '/' && (pageDraft.robots_directive || '').includes('noindex') && (
              <label className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                <input
                  type="checkbox"
                  checked={Boolean(pageDraft.confirm_noindex_home)}
                  onChange={(e) => setPageDraft({ ...pageDraft, confirm_noindex_home: e.target.checked })}
                />
                Confirm intentional noindex on homepage (/).
              </label>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Page Override
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: Global Brand & Schema Settings */}
      {tab === 'global' && (
        <form
          onSubmit={handleSaveGlobal}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-w-3xl"
        >
          <h2 className="font-display text-base font-semibold">Global Brand, Canonical &amp; Founder Entity Settings</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Canonical Base Origin URL</label>
              <input
                type="text"
                value={settingsDraft.canonical_base_url || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, canonical_base_url: e.target.value })}
                placeholder="https://ajkcodedoctor.example"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">GitHub Repository Slug</label>
              <input
                type="text"
                value={settingsDraft.github_repo || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, github_repo: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Founder Name</label>
              <input
                type="text"
                value={settingsDraft.founder_name || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, founder_name: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Founder Title / Role</label>
              <input
                type="text"
                value={settingsDraft.founder_role || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, founder_role: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Verified Social / Developer Profile URLs (`sameAs`, one per line)</label>
            <textarea
              rows={3}
              value={socialProfilesText}
              onChange={(e) => setSocialProfilesText(e.target.value)}
              placeholder="https://github.com/your-verified-handle"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">robots.txt Disallow Paths (one per line)</label>
            <textarea
              rows={3}
              value={disallowsText}
              onChange={(e) => setDisallowsText(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Global Settings
          </button>
        </form>
      )}

      {/* TAB 4: Redirects */}
      {tab === 'redirects' && (
        <div className="space-y-6 max-w-3xl">
          <form
            onSubmit={handleAddRedirect}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium mb-1">Source Path</label>
              <input
                type="text"
                value={redirSource}
                onChange={(e) => setRedirSource(e.target.value)}
                placeholder="/legacy-path"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Path</label>
              <input
                type="text"
                value={redirTarget}
                onChange={(e) => setRedirTarget(e.target.value)}
                placeholder="/features"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">HTTP Code</label>
              <select
                value={redirCode}
                onChange={(e) => setRedirCode(Number(e.target.value) === 302 ? 302 : 301)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value={301}>301 Permanent</option>
                <option value={302}>302 Temporary</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Rule
            </button>
          </form>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4">Target</th>
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(state?.redirects ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono">{r.source_path}</td>
                    <td className="py-2.5 px-4 font-mono">{r.target_path}</td>
                    <td className="py-2.5 px-4 tabular-nums">{r.status_code}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteRedirect(r.id)}
                        className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* TAB 5: Search Integrations */}
      {tab === 'integrations' && (
        <form
          onSubmit={handleSaveGlobal}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div className="flex items-start gap-3">
            <Globe className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold">Search Console, Analytics &amp; Bing Verification</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Metrics are never fabricated locally. Configure real verification tokens below when deploying to your verified public domain.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between font-medium">
                <span>Google Search Console</span>
                <span className={settingsDraft.google_site_verification ? 'text-emerald-600' : 'text-amber-600'}>
                  {settingsDraft.google_site_verification ? 'Token Configured' : 'Pending Verification'}
                </span>
              </div>
              <input
                type="text"
                value={settingsDraft.google_site_verification || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, google_site_verification: e.target.value })}
                placeholder="google-site-verification content token"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between font-medium">
                <span>Google Analytics 4 (Public Docs Only)</span>
                <span className={settingsDraft.ga4_measurement_id ? 'text-emerald-600' : 'text-amber-600'}>
                  {settingsDraft.ga4_measurement_id ? 'Configured' : 'Pending Measurement ID'}
                </span>
              </div>
              <input
                type="text"
                value={settingsDraft.ga4_measurement_id || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, ga4_measurement_id: e.target.value })}
                placeholder="G-XXXXXXXXXX"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between font-medium">
                <span>Bing Webmaster Tools</span>
                <span className={settingsDraft.bing_site_verification ? 'text-emerald-600' : 'text-amber-600'}>
                  {settingsDraft.bing_site_verification ? 'Token Configured' : 'Pending Verification'}
                </span>
              </div>
              <input
                type="text"
                value={settingsDraft.bing_site_verification || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, bing_site_verification: e.target.value })}
                placeholder="msvalidate.01 token"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between font-medium">
                <span>IndexNow Key File</span>
                <span className={settingsDraft.indexnow_key ? 'text-emerald-600' : 'text-amber-600'}>
                  {settingsDraft.indexnow_key ? 'Active (/<key>.txt)' : 'Not Configured'}
                </span>
              </div>
              <input
                type="text"
                value={settingsDraft.indexnow_key || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, indexnow_key: e.target.value })}
                placeholder="32-char alphanumeric key"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Integration Tokens
          </button>
        </form>
      )}
    </div>
  );
}
