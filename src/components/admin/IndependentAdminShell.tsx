/**
 * AJK CodeDoctor AI — Completely Independent Admin Control Center Shell
 * Standalone layout, sidebar, navigation, theme, independent /api/v1/admin/auth/* authentication,
 * TOTP MFA challenge, and first-admin initialization.
 * Never renders public website menus, user dashboard navigation, or user-facing ads.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sliders,
  Sun,
  X,
} from 'lucide-react';
import {
  AdminLoginError,
  claimAdminConsole,
  fetchAdminAuthStatus,
  fetchAdminMe,
  loginAdminAccount,
  logoutAdminAccount,
} from '../../api';
import { fetchAdminShellConfig, type AdminDashboardConfig } from '../../expandedApi';
import type { SaasUser } from '../../types';
import { AdminDashboard, type AdminTab } from '../AdminDashboard';
import { SeoAdminPanel } from '../SeoAdminPanel';
import { AdminAdsPanel } from './AdminAdsPanel';
import { AdminFinanceRequestsPanel } from './AdminFinanceRequestsPanel';
import { AdminGatewayBuilder } from './AdminGatewayBuilder';
import { AdminNavigationEditor } from './AdminNavigationEditor';
import { AdminSeoAutomationPanel } from './AdminSeoAutomationPanel';

interface IndependentAdminShellProps {
  onPlatformSettingsUpdated: () => void;
  onExitToPublic: () => void;
}

const EXPANDED_MODULE_IDS = new Set([
  'deposit-gateways',
  'deposit-requests',
  'withdrawal-gateways',
  'withdrawal-requests',
  'ads',
  'sitemap-settings',
  'robots-settings',
  'llm-settings',
  'seo-admin',
  'admin-nav',
]);

const ADMIN_DASHBOARD_TABS = new Set<string>([
  'overview',
  'analytics',
  'users',
  'subscriptions',
  'packages',
  'payments',
  'payment-methods',
  'binance-pay',
  'accounting',
  'affiliates',
  'website-scans',
  'code-scanner',
  'website-content',
  'cms',
  'branding',
  'releases',
  'email',
  'ai',
  'research',
  'seo-intel',
  'security-logs',
  'settings',
]);

export function IndependentAdminShell({
  onPlatformSettingsUpdated,
  onExitToPublic,
}: IndependentAdminShellProps) {
  const [adminUser, setAdminUser] = useState<SaasUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [lastReauthAt, setLastReauthAt] = useState<string | null>(null);

  const [config, setConfig] = useState<AdminDashboardConfig | null>(null);
  const [activeId, setActiveId] = useState<string>('overview');
  const [dark, setDark] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Standalone Admin Login / First-Admin Claim form state
  const [fullName, setFullName] = useState('Ehtisham Ali Qadri');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [loginErr, setLoginErr] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const loadAdminSession = useCallback(async () => {
    setCheckingSession(true);
    try {
      const [statusRes, meRes] = await Promise.all([
        fetchAdminAuthStatus().catch(() => ({ has_admin: true })),
        fetchAdminMe().catch(() => null),
      ]);
      setHasAdmin(statusRes.has_admin);
      if (meRes && meRes.user?.role === 'admin') {
        setAdminUser(meRes.user);
        setLastReauthAt(meRes.last_reauth_at ?? null);
      } else {
        setAdminUser(null);
        setLastReauthAt(null);
      }
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminSession();
  }, [loadAdminSession]);

  useEffect(() => {
    if (!adminUser) return;
    void fetchAdminShellConfig()
      .then((cfg) => {
        setConfig(cfg);
        setDark(cfg.sidebar_default_theme !== 'light');
      })
      .catch(() => {});
  }, [adminUser]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = config?.admin_brand_title || 'AJK CodeDoctor AI — Admin Console';
    }
  }, [config?.admin_brand_title]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginErr('');
    try {
      if (!hasAdmin) {
        const res = await claimAdminConsole({
          email: email.trim(),
          full_name: fullName.trim() || 'Ehtisham Ali Qadri',
          password,
        });
        setHasAdmin(true);
        setAdminUser(res.user);
        setPassword('');
      } else {
        const res = await loginAdminAccount({
          email: email.trim(),
          password,
          totp_code: totpCode.trim() || undefined,
        });
        setAdminUser(res.user);
        setMfaRequired(false);
        setTotpCode('');
        setPassword('');
      }
      await loadAdminSession();
    } catch (err) {
      if (err instanceof AdminLoginError && err.mfaRequired) {
        setMfaRequired(true);
      }
      setLoginErr(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleAdminSignOut = async () => {
    await logoutAdminAccount();
    setAdminUser(null);
    setConfig(null);
    setMfaRequired(false);
    setTotpCode('');
    setPassword('');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-6">
        <div className="text-xs font-medium tracking-wide">Verifying Administrator Session…</div>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              {hasAdmin ? <ShieldCheck className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="text-base font-bold">
                {hasAdmin ? 'Independent Admin Console' : 'Initialize Platform Administrator'}
              </h1>
              <p className="text-xs text-slate-400">AJK CodeDoctor AI · Authorized Personnel Only</p>
            </div>
          </div>

          {!hasAdmin && (
            <p className="text-xs text-slate-300 leading-relaxed">
              No administrator exists yet. Create the primary administrator account using a strong password (minimum 12 characters with uppercase, lowercase, digit, and symbol).
            </p>
          )}

          {loginErr && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-300">{loginErr}</div>
          )}

          <form onSubmit={(e) => void handleLogin(e)} className="space-y-3 text-xs">
            {!hasAdmin && (
              <div>
                <label className="block text-slate-300 mb-1">Administrator Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>
            )}
            <div>
              <label className="block text-slate-300 mb-1">Administrator Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={hasAdmin ? 8 : 12}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={hasAdmin ? 'Administrator password' : '12+ chars with upper, lower, digit & symbol'}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
            {hasAdmin && mfaRequired && (
              <div>
                <label className="block text-slate-300 mb-1">Authenticator Code (TOTP)</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={8}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {loggingIn
                ? 'Authenticating...'
                : hasAdmin
                  ? 'Sign In to Admin Console'
                  : 'Create Primary Administrator'}
            </button>
          </form>

          <button
            type="button"
            onClick={onExitToPublic}
            className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Return to Public Website
          </button>
        </div>
      </div>
    );
  }

  const enabledItems = (config?.menu_items || []).filter((m) => m.enabled);
  const grouped = new Map<string, typeof enabledItems>();
  for (const item of enabledItems) {
    const arr = grouped.get(item.group) || [];
    arr.push(item);
    grouped.set(item.group, arr);
  }

  const renderExpandedModule = () => {
    switch (activeId) {
      case 'deposit-gateways':
        return <AdminGatewayBuilder kind="deposit" />;
      case 'deposit-requests':
        return <AdminFinanceRequestsPanel kind="deposit" />;
      case 'withdrawal-gateways':
        return <AdminGatewayBuilder kind="withdrawal" />;
      case 'withdrawal-requests':
        return <AdminFinanceRequestsPanel kind="withdrawal" />;
      case 'ads':
        return <AdminAdsPanel />;
      case 'sitemap-settings':
        return <AdminSeoAutomationPanel mode="sitemap" />;
      case 'robots-settings':
        return <AdminSeoAutomationPanel mode="robots" />;
      case 'llm-settings':
        return <AdminSeoAutomationPanel mode="llm" />;
      case 'seo-admin':
        return <SeoAdminPanel cookieAdminAuthenticated onPublicSeoUpdated={onPlatformSettingsUpdated} />;
      case 'admin-nav':
        return <AdminNavigationEditor onConfigSaved={setConfig} />;
      default:
        return null;
    }
  };

  return (
    <div className={`${dark ? 'dark' : ''} min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex`}>
      {/* Mobile Sidebar Backdrop */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setDrawerOpen(false)} />
      )}

      {/* Independent Admin Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col transition-transform ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sliders className="w-4 h-4 text-blue-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{config?.admin_brand_title || 'Admin Console'}</div>
              <div className="text-[10px] text-slate-500 font-mono truncate">{config?.admin_base_path || '/admin-control-center'}</div>
            </div>
          </div>
          <button type="button" onClick={() => setDrawerOpen(false)} className="lg:hidden p-1 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
          {Array.from(grouped.entries()).map(([group, items]) => (
            <div key={group} className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{group}</div>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveId(item.id);
                    setDrawerOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                    activeId === item.id
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setDark((d) => !d)} className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {dark ? 'Light' : 'Dark'}
            </button>
            <button type="button" onClick={onExitToPublic} className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" /> Public Site
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleAdminSignOut()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out Admin
          </button>
        </div>
      </aside>

      {/* Main Independent Admin Content Area (Zero Public Header/Ads) */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-3 sm:px-5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Open admin navigation"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm font-semibold truncate">
              {enabledItems.find((i) => i.id === activeId)?.label || 'Admin Control Center'}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[35vw] sm:max-w-none">
              <span className="hidden sm:inline">Admin: </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{adminUser.email}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleAdminSignOut()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 min-w-0 max-w-full overflow-x-clip">
          {EXPANDED_MODULE_IDS.has(activeId) ? (
            renderExpandedModule()
          ) : (
            <AdminDashboard
              signedInUser={adminUser}
              onAuthSuccess={(_t, user) => {
                setAdminUser(user);
                void loadAdminSession();
              }}
              onPlatformSettingsUpdated={onPlatformSettingsUpdated}
              controlledTab={(activeId === 'affiliate-withdrawals' ? 'affiliates' : ADMIN_DASHBOARD_TABS.has(activeId) ? activeId : 'overview') as AdminTab}
              onTabChange={(nextTab) => setActiveId(nextTab)}
              hideTabBar
              affiliateSubFocus={activeId === 'affiliate-withdrawals' ? 'withdrawals' : 'all'}
              lastReauthAt={lastReauthAt}
              onAdminSecurityChanged={() => void loadAdminSession()}
            />
          )}
        </main>
      </div>
    </div>
  );
}
