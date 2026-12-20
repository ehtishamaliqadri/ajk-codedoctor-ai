/**
 * AJK CodeDoctor AI — Complete SaaS Administrative Control Center
 * Unified RBAC admin portal for Settings, Packages, Durations, Pricing, Coupons,
 * Users, Payments, Software Releases, Binary Uploads, AI Providers & Audit Logs.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bot,
  Boxes,
  Check,
  Code2,
  Coins,
  CreditCard,
  Download,
  FileText,
  Globe,
  Image,
  KeyRound,
  LayoutDashboard,
  Mail,
  RefreshCw,
  Save,
  ShieldAlert,
  Sliders,
  Trash2,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AdminLoginError,
  approveAdminPayment,
  assignAdminUserSubscription,
  claimAdminConsole,
  deleteAdminCoupon,
  deleteAdminDuration,
  deleteAdminPackageFeature,
  deleteAdminRelease,
  duplicateAdminPackage,
  fetchAdminBootstrapStatus,
  fetchAdminOverview,
  fetchAdminPackages,
  fetchAdminPayments,
  fetchAdminReleases,
  fetchAdminUsers,
  loginAdminAccount,
  reconcileAdminBinancePayment,
  refundAdminPayment,
  rejectAdminPayment,
  restoreAdminUser,
  revokeAdminUserSessions,
  saveAdminCoupon,
  saveAdminDuration,
  saveAdminPackage,
  saveAdminPackageFeature,
  saveAdminPackagePricing,
  toggleAdminReleaseArtifact,
  saveAdminPaymentProvider,
  saveAdminRelease,
  setAdminPackageLifecycle,
  softDeleteAdminUser,
  updateAdminUser,
  updateAdminUserDownloadAccess,
  updateCentralizedSettings,
  uploadAdminMultiOsBinary,
  uploadAdminReleaseBinary,
} from '../api';
import type {
  AdminAuditLogRecord,
  AdminOverviewMetrics,
  BillingDuration,
  CentralizedSettings,
  CouponRecord,
  EffectiveEntitlements,
  PaymentProviderRecord,
  PaymentRecord,
  PlanFeature,
  ReleaseDownloadAnalytics,
  SaasUser,
  SoftwareReleaseRecord,
  SubscriptionPlan,
} from '../types';
import { AdminAiProvidersPanel } from './admin/AdminAiProvidersPanel';
import { AdminCmsEditor } from './admin/AdminCmsEditor';
import { AdminNotificationsBell } from './admin/AdminNotificationsBell';
import { AdminPackageFullEditor } from './admin/AdminPackageFullEditor';
import { AdminResearchPanel } from './admin/AdminResearchPanel';
import { AdminSeoIntelPanel } from './admin/AdminSeoIntelPanel';
import { AdminSectionsExtra, type ExtraAdminSectionId } from './admin/AdminSectionsExtra';
import { formatFileSize, formatMoneyCents } from './PublicSaasSections';
import { RELEASE_SLOT_SPECS, type ReleaseSlotSpec } from '../../shared/releaseSlots';

export type AdminTab =
  | 'overview'
  | 'analytics'
  | 'users'
  | 'subscriptions'
  | 'packages'
  | 'payments'
  | 'payment-methods'
  | 'binance-pay'
  | 'accounting'
  | 'affiliates'
  | 'website-scans'
  | 'code-scanner'
  | 'website-content'
  | 'cms'
  | 'branding'
  | 'releases'
  | 'email'
  | 'ai'
  | 'research'
  | 'seo-intel'
  | 'security-logs'
  | 'settings';

const EXTRA_ADMIN_TABS: ReadonlySet<AdminTab> = new Set<ExtraAdminSectionId>([
  'analytics',
  'subscriptions',
  'payment-methods',
  'binance-pay',
  'accounting',
  'affiliates',
  'website-scans',
  'code-scanner',
  'website-content',
  'branding',
  'email',
  'security-logs',
]);

interface AdminDashboardProps {
  signedInUser: SaasUser | null;
  onAuthSuccess: (token: string, user: SaasUser, entitlements: EffectiveEntitlements) => void;
  onPlatformSettingsUpdated: () => void;
  controlledTab?: AdminTab;
  onTabChange?: (tab: AdminTab) => void;
  hideTabBar?: boolean;
  affiliateSubFocus?: 'all' | 'withdrawals';
  lastReauthAt?: string | null;
  onAdminSecurityChanged?: () => void;
}

export function AdminDashboard({
  signedInUser,
  onAuthSuccess,
  onPlatformSettingsUpdated,
  controlledTab,
  onTabChange,
  hideTabBar = false,
  affiliateSubFocus = 'all',
  lastReauthAt,
  onAdminSecurityChanged,
}: AdminDashboardProps) {
  const [internalTab, setInternalTab] = useState<AdminTab>(controlledTab || 'overview');
  const tab: AdminTab = controlledTab ?? internalTab;
  const setTab = (next: AdminTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [hasAdmin, setHasAdmin] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginName, setLoginName] = useState('Ehtisham Ali Qadri');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginTotp, setLoginTotp] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Overview & Settings
  const [metrics, setMetrics] = useState<AdminOverviewMetrics | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<CentralizedSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);

  // Packages, Durations & Coupons
  const [durations, setDurations] = useState<BillingDuration[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [editingFullPlanId, setEditingFullPlanId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState({
    id: '',
    slug: '',
    name: '',
    tagline: '',
    description: '',
    badge_label: '',
    is_free: false,
    purchase_kind: 'subscription' as 'subscription' | 'one_time',
    allowed_platforms: ['*'] as string[],
    download_access_enabled: true,
    max_release_version: '',
    sort_order: 50,
    is_active: true,
  });
  const [durForm, setDurForm] = useState({ slug: '', label: '', months: 36, sort_order: 55 });
  const [featForm, setFeatForm] = useState<{
    feature_key: string;
    feature_label: string;
    category: string;
    value_type: PlanFeature['value_type'];
    value_text: string;
    unit: string;
    sort_order: number;
  }>({
    feature_key: '',
    feature_label: '',
    category: 'Quotas',
    value_type: 'numeric',
    value_text: '10',
    unit: '',
    sort_order: 99,
  });
  const [pricingDraft, setPricingDraft] = useState({
    duration_id: '',
    base_dollars: '29.00',
    discount_type: 'percent' as 'none' | 'percent' | 'fixed',
    discount_value: 0,
    promo_label: '',
    is_available: true,
  });
  const [couponForm, setCouponForm] = useState({
    code: '',
    discount_type: 'percent' as 'percent' | 'fixed',
    discount_value: 15,
    min_plan_slug: '',
    is_active: true,
  });

  // Users
  const [users, setUsers] = useState<(SaasUser & { plan_name?: string; sub_status?: string; sub_expires_at?: string | null })[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [assignSubUser, setAssignSubUser] = useState<string>('');
  const [assignPlanId, setAssignPlanId] = useState<string>('');
  const [assignDurId, setAssignDurId] = useState<string>('');
  const [assignStatus, setAssignStatus] = useState<string>('active');

  // Payments
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [providers, setProviders] = useState<PaymentProviderRecord[]>([]);

  // Releases
  const [releases, setReleases] = useState<SoftwareReleaseRecord[]>([]);
  const [downloadLogs, setDownloadLogs] = useState<Record<string, unknown>[]>([]);
  const [releaseAnalytics, setReleaseAnalytics] = useState<ReleaseDownloadAnalytics | null>(null);
  const defaultReleaseForm = {
    id: '',
    version: '0.1.0',
    title: 'AJK CodeDoctor AI Desktop Release',
    notes: '',
    channel: 'stable' as 'stable' | 'beta' | 'preview',
    architecture: 'x64',
    min_os: 'Windows 10 / 11, Linux x64, macOS 12+',
    os_platform: 'cross-platform',
    access_level: 'public' as 'public' | 'login' | 'subscription',
    min_plan_slug: '',
    is_latest: true,
    published: true,
  };
  const [releaseForm, setReleaseForm] = useState(defaultReleaseForm);

  const isAdmin = signedInUser?.role === 'admin';

  useEffect(() => {
    void fetchAdminBootstrapStatus()
      .then((res) => setHasAdmin(res.has_admin))
      .catch(() => {});
  }, []);

  const loadAllAdminTab = async (targetTab: AdminTab) => {
    if (!isAdmin) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (targetTab === 'overview' || targetTab === 'settings') {
        const ov = await fetchAdminOverview();
        setMetrics(ov.metrics);
        setSettingsDraft(ov.settings);
        setAuditLogs(ov.audit_logs);
      }
      if (targetTab === 'packages' || targetTab === 'users' || targetTab === 'accounting') {
        const pkg = await fetchAdminPackages();
        setDurations(pkg.durations);
        setPlans(pkg.plans);
        setCoupons(pkg.coupons);
        if (pkg.plans.length > 0 && !selectedPlanId) {
          setSelectedPlanId(pkg.plans[0].id);
        }
        if (pkg.plans.length > 0 && !assignPlanId) {
          setAssignPlanId(pkg.plans[0].id);
        }
        if (pkg.durations.length > 0 && !pricingDraft.duration_id) {
          setPricingDraft((p) => ({ ...p, duration_id: pkg.durations[0].id }));
        }
        if (pkg.durations.length > 0 && !assignDurId) {
          setAssignDurId(pkg.durations[0].id);
        }
      }
      if (targetTab === 'users') {
        const uList = await fetchAdminUsers(userSearch);
        setUsers(uList);
        if (uList.length > 0 && !assignSubUser) setAssignSubUser(uList[0].id);
      }
      if (targetTab === 'payments' || targetTab === 'payment-methods') {
        const pay = await fetchAdminPayments();
        setPayments(pay.payments);
        setProviders(pay.providers);
      }
      if (targetTab === 'releases') {
        const rel = await fetchAdminReleases();
        setReleases(rel.releases);
        setDownloadLogs(rel.download_logs);
        setReleaseAnalytics(rel.analytics ?? null);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin state.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAllAdminTab(tab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, isAdmin]);

  if (!signedInUser) {
    return (
      <div className="max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h1 className="font-display text-lg font-bold">
            {hasAdmin ? 'SaaS Administrator Sign In' : 'Initialize First SaaS Administrator'}
          </h1>
        </div>
        {errorMsg && (
          <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setAuthBusy(true);
            setErrorMsg(null);
            try {
              const res = hasAdmin
                ? await loginAdminAccount({
                    email: loginEmail,
                    password: loginPassword,
                    totp_code: loginTotp.trim() || undefined,
                  })
                : await claimAdminConsole({ email: loginEmail, full_name: loginName, password: loginPassword });
              setHasAdmin(true);
              setMfaRequired(false);
              setLoginTotp('');
              onAuthSuccess('token' in res && res.token ? res.token : '', res.user, res.entitlements);
            } catch (err: unknown) {
              if (err instanceof AdminLoginError && err.mfaRequired) {
                setMfaRequired(true);
              }
              setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
            } finally {
              setAuthBusy(false);
            }
          }}
          className="space-y-3"
        >
          {!hasAdmin && (
            <input
              type="text"
              required
              value={loginName}
              onChange={(e) => setLoginName(e.target.value)}
              placeholder="Administrator Full Name"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          )}
          <input
            type="email"
            required
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            placeholder="Administrator email"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <input
            type="password"
            required
            minLength={12}
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            placeholder={hasAdmin ? 'Administrator password' : 'Strong password (12+ chars, upper/lower/digit/symbol)'}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          {hasAdmin && mfaRequired && (
            <input
              type="text"
              required
              inputMode="numeric"
              maxLength={8}
              value={loginTotp}
              onChange={(e) => setLoginTotp(e.target.value)}
              placeholder="6-digit authenticator code"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          )}
          <button
            type="submit"
            disabled={authBusy}
            className="w-full py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            {authBusy ? 'Authenticating...' : hasAdmin ? 'Sign In to Admin Console' : 'Create Admin Account'}
          </button>
        </form>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 max-w-lg space-y-2">
        <h1 className="font-display text-lg font-bold text-red-700 dark:text-red-400">Administrator Role Required</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Signed in as {signedInUser.email} (role: {signedInUser.role}). Only verified platform administrators can manage packages, billing, releases, and AI configuration.
        </p>
      </div>
    );
  }

  const activePlanObj = plans.find((p) => p.id === selectedPlanId) || plans[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            SaaS Platform Admin Console
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Signed in as {signedInUser.full_name} ({signedInUser.email})
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <AdminNotificationsBell />
          <button
            type="button"
            onClick={() => void loadAllAdminTab(tab)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Reload Data
          </button>
        </div>
      </div>

      {/* Tab Bar (hidden when driven by IndependentAdminShell sidebar) */}
      {!hideTabBar && (
        <div className="flex flex-wrap items-center gap-1 p-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          {[
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            { id: 'users', label: 'Users', icon: Users },
            { id: 'subscriptions', label: 'Subscriptions', icon: Activity },
            { id: 'packages', label: 'Packages & Coupons', icon: Boxes },
            { id: 'payments', label: 'Payments', icon: CreditCard },
            { id: 'payment-methods', label: 'Gateways', icon: Wallet },
            { id: 'binance-pay', label: 'Binance Pay', icon: Coins },
            { id: 'accounting', label: 'Accounting & Invoices', icon: BarChart3 },
            { id: 'affiliates', label: 'Affiliates', icon: Award },
            { id: 'website-scans', label: 'Website Scanner', icon: Globe },
            { id: 'code-scanner', label: 'Code Analyzers', icon: Code2 },
            { id: 'cms', label: 'Website Pages / CMS', icon: FileText },
            { id: 'website-content', label: 'Website Content', icon: LayoutDashboard },
            { id: 'branding', label: 'Logos & Branding', icon: Image },
            { id: 'releases', label: 'Releases', icon: Download },
            { id: 'email', label: 'Email / SMTP', icon: Mail },
            { id: 'ai', label: 'AI Providers', icon: Bot },
            { id: 'research', label: 'Research Providers', icon: Globe },
            { id: 'seo-intel', label: 'SEO Intelligence', icon: Globe },
            { id: 'security-logs', label: 'Security Logs', icon: ShieldAlert },
            { id: 'settings', label: 'System Settings', icon: Sliders },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as AdminTab);
                  setErrorMsg(null);
                  setNotice(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && metrics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Users', value: metrics.total_users },
              { label: 'Active Subs', value: metrics.active_subscriptions },
              { label: 'Paid Subs', value: metrics.paid_subscriptions },
              { label: 'Pending Orders', value: metrics.pending_payments },
              { label: 'Verified Revenue', value: formatMoneyCents(metrics.verified_revenue_cents, settingsDraft?.billing_currency || 'USD') },
              { label: 'Scans Recorded', value: metrics.total_scans_recorded },
              { label: 'Projects Stored', value: metrics.total_projects },
              { label: 'Storage Used', value: formatFileSize(metrics.total_storage_bytes) },
              { label: 'AI Assists', value: metrics.total_ai_calls },
              { label: 'App Downloads', value: metrics.total_downloads },
              { label: 'Active Plans', value: metrics.active_plans },
              { label: 'Published Builds', value: metrics.published_releases },
            ].map((card) => (
              <div key={card.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{card.label}</div>
                <div className="text-xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">{card.value}</div>
              </div>
            ))}
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold">Recent Admin Audit Logs</h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs max-h-80 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <div className="p-6 text-slate-500">No audit entries recorded yet.</div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="px-5 py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">{log.action}</span>
                      <span className="text-slate-500 ml-2">
                        {log.target_type}:{log.target_id}
                      </span>
                    </div>
                    <div className="text-slate-500 tabular-nums shrink-0">
                      {log.admin_email || log.admin_user_id} · {log.created_at.slice(0, 19)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CENTRALIZED SETTINGS SWITCHBOARD */}
      {tab === 'settings' && settingsDraft && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrorMsg(null);
            setNotice(null);
            try {
              const saved = await updateCentralizedSettings(settingsDraft);
              setSettingsDraft(saved);
              setNotice('Centralized platform settings saved cleanly.');
              onPlatformSettingsUpdated();
            } catch (err: unknown) {
              setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
            }
          }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold">Centralized Platform Feature Switchboard</h2>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
              <Save className="w-3.5 h-3.5" />
              Save All Settings
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {(
              [
                ['maintenance_mode', 'Maintenance Mode (Public Notice)'],
                ['registration_enabled', 'User Registration Enabled'],
                ['login_enabled', 'User Sign In Enabled'],
                ['email_verification_required', 'Require Email Verification'],
                ['password_reset_enabled', 'Password Reset Enabled'],
                ['user_dashboard_enabled', 'User Dashboard Enabled'],
                ['desktop_auth_enabled', 'Desktop App Auth Sync Enabled'],
                ['subscriptions_enabled', 'Subscriptions Checkout Enabled'],
                ['payments_enabled', 'Payments Subsystem Enabled'],
                ['manual_bank_transfer_enabled', 'Manual Bank Transfer Enabled'],
                ['ai_system_enabled', 'Global AI Assistance Enabled'],
                ['downloads_enabled', 'Software Downloads Enabled'],
              ] as [keyof CentralizedSettings, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 cursor-pointer">
                <span className="font-medium text-slate-800 dark:text-slate-200">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settingsDraft[key])}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, [key]: e.target.checked })}
                  className="w-4 h-4 accent-blue-700"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div>
              <label className="block font-medium mb-1">Billing Currency</label>
              <input
                type="text"
                value={settingsDraft.billing_currency}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, billing_currency: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Support Email</label>
              <input
                type="email"
                value={settingsDraft.support_email}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, support_email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Session TTL (Hours)</label>
              <input
                type="number"
                value={settingsDraft.session_ttl_hours}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, session_ttl_hours: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Failed Login Lockout Cap</label>
              <input
                type="number"
                value={settingsDraft.max_failed_logins}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, max_failed_logins: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Default Allowed Extensions (comma-separated)</label>
              <input
                type="text"
                value={settingsDraft.default_allowed_extensions}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, default_allowed_extensions: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Default Blocked Extensions</label>
              <input
                type="text"
                value={settingsDraft.default_blocked_extensions}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, default_blocked_extensions: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Package Change Policy (Existing Subscribers)</label>
              <select
                value={settingsDraft.package_change_policy || 'new_only'}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    package_change_policy: e.target.value as 'new_only' | 'all_active' | 'at_renewal',
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="new_only">New Purchases Only (preserve active snapshots)</option>
                <option value="all_active">Apply Immediately to All Active Subscribers</option>
                <option value="at_renewal">Apply at Next Renewal</option>
              </select>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: PACKAGES, DURATIONS, PRICING & COUPONS */}
      {tab === 'packages' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Create / Edit Package Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMsg(null);
                try {
                  const saved = await saveAdminPackage({
                    id: planForm.id || undefined,
                    slug: planForm.slug,
                    name: planForm.name,
                    tagline: planForm.tagline,
                    description: planForm.description,
                    badge_label: planForm.badge_label,
                    is_free: planForm.is_free,
                    purchase_kind: planForm.purchase_kind,
                    allowed_platforms: planForm.allowed_platforms.length > 0 ? planForm.allowed_platforms : ['*'],
                    download_access_enabled: planForm.download_access_enabled,
                    max_release_version: planForm.max_release_version.trim(),
                    sort_order: Number(planForm.sort_order),
                    is_active: planForm.is_active,
                  });
                  setNotice(`Package "${saved.name}" saved.`);
                  setSelectedPlanId(saved.id);
                  setPlanForm({
                    id: '',
                    slug: '',
                    name: '',
                    tagline: '',
                    description: '',
                    badge_label: '',
                    is_free: false,
                    purchase_kind: 'subscription',
                    allowed_platforms: ['*'],
                    download_access_enabled: true,
                    max_release_version: '',
                    sort_order: 50,
                    is_active: true,
                  });
                  await loadAllAdminTab('packages');
                } catch (err: unknown) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to save package.');
                }
              }}
              className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
            >
              <h2 className="font-display text-sm font-bold">{planForm.id ? 'Edit Package' : 'Create Unlimited New Package'}</h2>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={planForm.slug}
                  onChange={(e) => setPlanForm({ ...planForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, '') })}
                  placeholder="slug (e.g. agency-plus)"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  value={planForm.name}
                  onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  placeholder="Display Name"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <input
                type="text"
                value={planForm.tagline}
                onChange={(e) => setPlanForm({ ...planForm, tagline: e.target.value })}
                placeholder="Tagline / Target Audience"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <textarea
                rows={2}
                value={planForm.description}
                onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                placeholder="Package description..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <div className="grid grid-cols-3 gap-3 items-center">
                <input
                  type="text"
                  value={planForm.badge_label}
                  onChange={(e) => setPlanForm({ ...planForm, badge_label: e.target.value })}
                  placeholder="Badge label"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <input
                  type="number"
                  value={planForm.sort_order}
                  onChange={(e) => setPlanForm({ ...planForm, sort_order: Number(e.target.value) })}
                  placeholder="Sort"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={planForm.is_free} onChange={(e) => setPlanForm({ ...planForm, is_free: e.target.checked })} />
                  Free Tier
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3 items-center">
                <select
                  value={planForm.purchase_kind}
                  onChange={(e) => setPlanForm({ ...planForm, purchase_kind: e.target.value as 'subscription' | 'one_time' })}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="subscription">Subscription</option>
                  <option value="one_time">One-Time / Lifetime</option>
                </select>
                <input
                  type="text"
                  value={planForm.max_release_version}
                  onChange={(e) => setPlanForm({ ...planForm, max_release_version: e.target.value })}
                  placeholder="Max version (e.g. 0.1.0)"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={planForm.download_access_enabled}
                    onChange={(e) => setPlanForm({ ...planForm, download_access_enabled: e.target.checked })}
                  />
                  Downloads Enabled
                </label>
                <span aria-hidden="true">·</span>
                {([
                  ['*', 'All'],
                  ['windows', 'Win'],
                  ['linux', 'Linux'],
                  ['macos', 'macOS'],
                  ['php_cli', 'CLI'],
                  ['source_code', 'Source'],
                ] as [string, string][]).map(([key, label]) => {
                  const checked = key === '*' ? planForm.allowed_platforms.includes('*') : planForm.allowed_platforms.includes(key);
                  return (
                    <label key={key} className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (key === '*') {
                            setPlanForm({ ...planForm, allowed_platforms: e.target.checked ? ['*'] : ['windows'] });
                            return;
                          }
                          const rest = planForm.allowed_platforms.filter((x) => x !== '*' && x !== key);
                          const next = e.target.checked ? [...rest, key] : rest.length > 0 ? rest : ['*'];
                          setPlanForm({ ...planForm, allowed_platforms: next });
                        }}
                      />
                      {label}
                    </label>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                  {planForm.id ? 'Update Package' : 'Create Package'}
                </button>
                {planForm.id && (
                  <button
                    type="button"
                    onClick={() =>
                      setPlanForm({
                        id: '',
                        slug: '',
                        name: '',
                        tagline: '',
                        description: '',
                        badge_label: '',
                        is_free: false,
                        purchase_kind: 'subscription',
                        allowed_platforms: ['*'],
                        download_access_enabled: true,
                        max_release_version: '',
                        sort_order: 50,
                        is_active: true,
                      })
                    }
                    className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    New
                  </button>
                )}
              </div>
            </form>

            {/* Existing Packages List with Lifecycle Controls */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
                All Packages ({plans.length})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      activePlanObj?.id === p.id ? 'bg-blue-50/60 dark:bg-blue-950/20' : ''
                    }`}
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedPlanId(p.id)}
                        className="font-semibold text-slate-900 dark:text-white hover:text-blue-700 cursor-pointer text-left"
                      >
                        {p.name} <span className="font-mono text-slate-500">({p.slug})</span>
                      </button>
                      <div className="text-slate-500 dark:text-slate-400">
                        {p.is_archived ? 'Archived' : p.is_active ? 'Active' : 'Inactive'} · {p.features.length} features · {p.pricing.length} durations
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlanId(p.id);
                          setEditingFullPlanId(p.id);
                          setPlanForm({
                            id: p.id,
                            slug: p.slug,
                            name: p.name,
                            tagline: p.tagline,
                            description: p.description,
                            badge_label: p.badge_label,
                            is_free: p.is_free,
                            purchase_kind: p.purchase_kind || 'subscription',
                            allowed_platforms: p.allowed_platforms && p.allowed_platforms.length > 0 ? p.allowed_platforms : ['*'],
                            download_access_enabled: p.download_access_enabled !== false,
                            max_release_version: p.max_release_version || '',
                            sort_order: p.sort_order,
                            is_active: p.is_active,
                          });
                        }}
                        className="px-2 py-1 border border-blue-500 text-blue-700 dark:text-blue-400 rounded font-medium cursor-pointer"
                      >
                        Edit Full
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await duplicateAdminPackage(p.id);
                          await loadAllAdminTab('packages');
                        }}
                        className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await setAdminPackageLifecycle(p.id, p.is_active ? 'deactivate' : 'activate');
                          await loadAllAdminTab('packages');
                        }}
                        className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                      >
                        {p.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await setAdminPackageLifecycle(p.id, p.is_archived ? 'unarchive' : 'archive');
                          await loadAllAdminTab('packages');
                        }}
                        className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                      >
                        {p.is_archived ? 'Unarchive' : 'Archive'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await setAdminPackageLifecycle(p.id, 'delete');
                            await loadAllAdminTab('packages');
                          } catch (err: unknown) {
                            setErrorMsg(err instanceof Error ? err.message : 'Cannot delete package in use.');
                          }
                        }}
                        className="px-2 py-1 text-red-600 border border-red-200 dark:border-red-900 rounded cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Unified Full Package Editor */}
          {editingFullPlanId && plans.find((x) => x.id === editingFullPlanId) && (
            <AdminPackageFullEditor
              plan={plans.find((x) => x.id === editingFullPlanId)!}
              durations={durations}
              onClose={() => setEditingFullPlanId(null)}
              onSaved={async () => {
                setEditingFullPlanId(null);
                await loadAllAdminTab('packages');
                onPlatformSettingsUpdated();
              }}
              onStatus={(msg, isErr) => {
                if (isErr) {
                  setNotice(null);
                  setErrorMsg(msg);
                } else {
                  setErrorMsg(null);
                  setNotice(msg);
                }
              }}
            />
          )}

          {/* Selected Package Features + Custom Multi-Year Durations & Discounts */}
          {activePlanObj && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              {/* Features Editor */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="font-display text-sm font-bold">Features &amp; Quotas for {activePlanObj.name}</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await saveAdminPackageFeature(activePlanObj.id, featForm);
                    setFeatForm({ feature_key: '', feature_label: '', category: 'Quotas', value_type: 'numeric', value_text: '', unit: '', sort_order: 99 });
                    await loadAllAdminTab('packages');
                  }}
                  className="grid grid-cols-2 gap-2"
                >
                  <input
                    type="text"
                    required
                    value={featForm.feature_key}
                    onChange={(e) => setFeatForm({ ...featForm, feature_key: e.target.value })}
                    placeholder="feature_key (e.g. max_projects)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={featForm.feature_label}
                    onChange={(e) => setFeatForm({ ...featForm, feature_label: e.target.value })}
                    placeholder="Human Label"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <select
                    value={featForm.value_type}
                    onChange={(e) => setFeatForm({ ...featForm, value_type: e.target.value as PlanFeature['value_type'] })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="numeric">numeric</option>
                    <option value="unlimited">unlimited</option>
                    <option value="boolean">boolean</option>
                    <option value="text">text</option>
                    <option value="configurable">configurable</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={featForm.value_text}
                    onChange={(e) => setFeatForm({ ...featForm, value_text: e.target.value })}
                    placeholder="Value (e.g. 500, true, unlimited)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <button type="submit" className="col-span-2 py-1.5 font-semibold text-white bg-blue-700 rounded cursor-pointer">
                    Save / Update Feature
                  </button>
                </form>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
                  {activePlanObj.features.map((f) => (
                    <div key={f.feature_key} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-white">{f.feature_label}</span>
                        <span className="font-mono text-slate-500 ml-1.5">({f.feature_key})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums">{f.value_type === 'unlimited' ? 'Unlimited' : f.value_text}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAdminPackageFeature(activePlanObj.id, f.feature_key);
                            await loadAllAdminTab('packages');
                          }}
                          className="text-red-600 cursor-pointer"
                          aria-label={`Remove ${f.feature_key}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Duration Pricing + Custom Multi-Year Builder */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="font-display text-sm font-bold">Pricing &amp; Discounts for {activePlanObj.name}</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setErrorMsg(null);
                    try {
                      const baseCents = Math.round(Number(pricingDraft.base_dollars) * 100);
                      await saveAdminPackagePricing(activePlanObj.id, {
                        duration_id: pricingDraft.duration_id,
                        base_price_cents: baseCents,
                        discount_type: pricingDraft.discount_type,
                        discount_value: Number(pricingDraft.discount_value),
                        promo_label: pricingDraft.promo_label,
                        is_available: pricingDraft.is_available,
                      });
                      setNotice('Duration pricing updated.');
                      await loadAllAdminTab('packages');
                    } catch (err: unknown) {
                      setErrorMsg(err instanceof Error ? err.message : 'Invalid pricing rule.');
                    }
                  }}
                  className="grid grid-cols-2 gap-2"
                >
                  <select
                    value={pricingDraft.duration_id}
                    onChange={(e) => setPricingDraft({ ...pricingDraft, duration_id: e.target.value })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {durations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.months === 0 ? `${d.label} (Lifetime)` : `${d.label} (${d.months} mo)`}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={pricingDraft.base_dollars}
                    onChange={(e) => setPricingDraft({ ...pricingDraft, base_dollars: e.target.value })}
                    placeholder="Base Price ($)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                  />
                  <select
                    value={pricingDraft.discount_type}
                    onChange={(e) => setPricingDraft({ ...pricingDraft, discount_type: e.target.value as 'none' | 'percent' | 'fixed' })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="none">No Discount</option>
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Fixed (cents)</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    value={pricingDraft.discount_value}
                    onChange={(e) => setPricingDraft({ ...pricingDraft, discount_value: Number(e.target.value) })}
                    placeholder="Discount Value"
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                  />
                  <input
                    type="text"
                    value={pricingDraft.promo_label}
                    onChange={(e) => setPricingDraft({ ...pricingDraft, promo_label: e.target.value })}
                    placeholder="Promo label (e.g. Save 25%)"
                    className="col-span-2 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <button type="submit" className="col-span-2 py-1.5 font-semibold text-white bg-blue-700 rounded cursor-pointer">
                    Save Duration Price
                  </button>
                </form>

                {/* Add Custom Billing Duration */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await saveAdminDuration({ ...durForm, is_active: true });
                    setDurForm({ slug: '', label: '', months: 48, sort_order: 55 });
                    await loadAllAdminTab('packages');
                  }}
                  className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 items-center"
                >
                  <input
                    type="text"
                    required
                    value={durForm.slug}
                    onChange={(e) => setDurForm({ ...durForm, slug: e.target.value.toLowerCase() })}
                    placeholder="custom slug (e.g. 4y)"
                    className="w-28 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    required
                    value={durForm.label}
                    onChange={(e) => setDurForm({ ...durForm, label: e.target.value })}
                    placeholder="Label (e.g. 4 Years)"
                    className="w-28 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    min="0"
                    max="240"
                    value={durForm.months}
                    onChange={(e) => setDurForm({ ...durForm, months: Number(e.target.value) })}
                    className="w-20 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                  />
                  <button type="submit" className="px-3 py-1.5 bg-slate-800 text-white rounded cursor-pointer">
                    Add Duration
                  </button>
                </form>

                <div className="flex flex-wrap gap-2">
                  {durations.map((d) => (
                    <span key={d.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                      {d.months === 0 ? `${d.label} (Lifetime)` : `${d.label} (${d.months}m)`}
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAdminDuration(d.id);
                          await loadAllAdminTab('packages');
                        }}
                        className="text-red-600 cursor-pointer"
                        aria-label={`Delete duration ${d.label}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Coupons */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="font-display text-sm font-bold">Discount Coupons</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await saveAdminCoupon({
                  code: couponForm.code,
                  discount_type: couponForm.discount_type,
                  discount_value: Number(couponForm.discount_value),
                  min_plan_slug: couponForm.min_plan_slug || null,
                  is_active: couponForm.is_active,
                });
                setCouponForm({ code: '', discount_type: 'percent', discount_value: 15, min_plan_slug: '', is_active: true });
                await loadAllAdminTab('packages');
              }}
              className="flex flex-wrap gap-2 items-center"
            >
              <input
                type="text"
                required
                value={couponForm.code}
                onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                placeholder="CODE (e.g. LAUNCH25)"
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={couponForm.discount_type}
                onChange={(e) => setCouponForm({ ...couponForm, discount_type: e.target.value as 'percent' | 'fixed' })}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="percent">Percent (%)</option>
                <option value="fixed">Fixed (cents)</option>
              </select>
              <input
                type="number"
                value={couponForm.discount_value}
                onChange={(e) => setCouponForm({ ...couponForm, discount_value: Number(e.target.value) })}
                className="w-24 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
              <button type="submit" className="px-3 py-1.5 font-semibold text-white bg-blue-700 rounded cursor-pointer">
                Save Coupon
              </button>
            </form>
            <div className="flex flex-wrap gap-3">
              {coupons.map((c) => (
                <div key={c.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800">
                  <strong className="font-mono">{c.code}</strong> · {c.discount_value}
                  {c.discount_type === 'percent' ? '%' : '¢'} · {c.is_active ? 'Active' : 'Disabled'}
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAdminCoupon(c.id);
                      await loadAllAdminTab('packages');
                    }}
                    aria-label={`Delete coupon ${c.code}`}
                    className="text-red-600 hover:underline ml-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: USERS & SUBSCRIPTIONS */}
      {tab === 'users' && (
        <div className="space-y-6 text-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold">Manually Assign or Override User Subscription</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await assignAdminUserSubscription(assignSubUser, {
                  plan_id: assignPlanId,
                  duration_id: assignDurId,
                  status: assignStatus,
                });
                setNotice('User subscription assigned cleanly.');
                await loadAllAdminTab('users');
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center"
            >
              <select
                value={assignSubUser}
                onChange={(e) => setAssignSubUser(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.email}
                  </option>
                ))}
              </select>
              <select
                value={assignPlanId}
                onChange={(e) => setAssignPlanId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={assignDurId}
                onChange={(e) => setAssignDurId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {durations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
              <select
                value={assignStatus}
                onChange={(e) => setAssignStatus(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="active">active</option>
                <option value="trial">trial</option>
                <option value="suspended">suspended</option>
                <option value="expired">expired</option>
              </select>
              <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
                Assign Subscription
              </button>
            </form>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <span className="font-display text-sm font-semibold">Registered Users ({users.length})</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search email or name"
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <button type="button" onClick={() => void loadAllAdminTab('users')} className="px-3 py-1.5 bg-slate-800 text-white rounded cursor-pointer">
                  Search
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">Plan</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Download Access</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{u.full_name}</div>
                        <div className="text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4">{u.role}</td>
                      <td className="py-3 px-4">{u.plan_name || 'Starter'}</td>
                      <td className="py-3 px-4">{u.status}{u.deleted_at ? ' (Soft-Deleted)' : ''}</td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Download access override for ${u.email}`}
                          value={u.download_access_override || 'default'}
                          onChange={async (e) => {
                            const nextVal = e.target.value as 'default' | 'granted' | 'revoked';
                            try {
                              await updateAdminUserDownloadAccess(u.id, nextVal);
                              setNotice(`Updated download access for ${u.email} (${nextVal}).`);
                              await loadAllAdminTab('users');
                            } catch (err: unknown) {
                              setErrorMsg(err instanceof Error ? err.message : 'Unable to update download access.');
                            }
                          }}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                        >
                          <option value="default">Plan Default</option>
                          <option value="granted">Granted (Override)</option>
                          <option value="revoked">Revoked (Override)</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {u.role !== 'admin' && !u.deleted_at && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateAdminUser(u.id, { status: u.status === 'active' ? 'suspended' : 'active' });
                              await loadAllAdminTab('users');
                            }}
                            className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                          >
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                        {u.role !== 'admin' && (
                          u.deleted_at ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await restoreAdminUser(u.id);
                                setNotice(`Restored user ${u.email}.`);
                                await loadAllAdminTab('users');
                              }}
                              className="px-2 py-1 border border-emerald-300 text-emerald-700 rounded cursor-pointer"
                            >
                              Restore
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await softDeleteAdminUser(u.id, 'Soft-deleted by administrator');
                                setNotice(`Soft-deleted user ${u.email}.`);
                                await loadAllAdminTab('users');
                              }}
                              className="px-2 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                            >
                              Soft Delete
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await revokeAdminUserSessions(u.id);
                            setNotice(`Revoked ${r.revoked_count} active session(s) for ${u.email}.`);
                          }}
                          className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                        >
                          Revoke Sessions
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PAYMENTS & PROVIDERS */}
      {tab === 'payments' && (
        <div className="space-y-6 text-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Payment Orders &amp; Manual Bank Verification ({payments.length})
            </div>
            {payments.length === 0 ? (
              <div className="p-6 text-slate-500">No subscription payment orders recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                      <th className="py-2.5 px-4">Order</th>
                      <th className="py-2.5 px-4">Customer</th>
                      <th className="py-2.5 px-4">Plan / Ref</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="py-3 px-4 font-mono">{pay.id.slice(0, 12)}</td>
                        <td className="py-3 px-4">{pay.user_email || pay.user_id}</td>
                        <td className="py-3 px-4">
                          {pay.plan_name} · {pay.duration_label}
                          {pay.bank_reference ? ` (Ref: ${pay.bank_reference})` : ''}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{formatMoneyCents(pay.final_amount_cents, pay.currency)}</td>
                        <td className="py-3 px-4 font-medium">{pay.status}</td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {pay.status === 'pending' && (
                            <>
                              {pay.provider_key === 'binance_pay' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const rec = await reconcileAdminBinancePayment(pay.id);
                                    setNotice(`Binance Pay reconciliation: ${rec.status} (${rec.detail})`);
                                    await loadAllAdminTab('payments');
                                  }}
                                  className="px-2.5 py-1 border border-amber-400 text-amber-800 dark:text-amber-300 rounded cursor-pointer"
                                >
                                  Reconcile Binance
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  await approveAdminPayment(pay.id);
                                  setNotice(`Payment ${pay.id} approved and subscription activated.`);
                                  await loadAllAdminTab('payments');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await rejectAdminPayment(pay.id, 'Bank reference not verified');
                                  await loadAllAdminTab('payments');
                                }}
                                className="px-2.5 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {pay.status === 'succeeded' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await refundAdminPayment(pay.id, 'Refunded by administrator');
                                await loadAllAdminTab('payments');
                              }}
                              className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                            >
                              Issue Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {providers.map((prov) => (
              <div key={prov.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <strong className="text-sm">{prov.display_name}</strong>
                  <button
                    type="button"
                    onClick={async () => {
                      await saveAdminPaymentProvider({
                        provider_key: prov.provider_key,
                        display_name: prov.display_name,
                        provider_type: prov.provider_type,
                        is_enabled: !prov.is_enabled,
                        instructions_text: prov.instructions_text,
                      });
                      await loadAllAdminTab('payments');
                    }}
                    className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                      prov.is_enabled ? 'bg-emerald-700 text-white' : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  >
                    {prov.is_enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
                <p className="text-slate-500">{prov.instructions_text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: SOFTWARE RELEASES & BINARY UPLOADS */}
      {tab === 'releases' && (
        <div className="space-y-6 text-xs">
          {releaseAnalytics && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-slate-500 dark:text-slate-400">Total Downloads</div>
                <div className="text-xl font-bold mt-1 tabular-nums">{releaseAnalytics.total_downloads}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-slate-500 dark:text-slate-400">Failed / Blocked Attempts</div>
                <div className="text-xl font-bold mt-1 tabular-nums">{releaseAnalytics.failed_downloads}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:col-span-2">
                <div className="text-slate-500 dark:text-slate-400 mb-1">Downloads by OS / Format</div>
                <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                  {releaseAnalytics.by_os.length === 0 ? (
                    <span className="text-slate-400">No download events recorded yet.</span>
                  ) : (
                    releaseAnalytics.by_os.slice(0, 6).map((b, idx) => (
                      <span key={idx} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        {b.os_platform || 'unknown'}/{b.artifact_type}: {b.download_count}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErrorMsg(null);
              try {
                await saveAdminRelease({
                  ...releaseForm,
                  id: releaseForm.id || undefined,
                  min_plan_slug: releaseForm.min_plan_slug.trim() || null,
                });
                setNotice(
                  releaseForm.id
                    ? `Updated release v${releaseForm.version} (uploaded installers preserved).`
                    : `Created release v${releaseForm.version}.`
                );
                setReleaseForm(defaultReleaseForm);
                await loadAllAdminTab('releases');
              } catch (err: unknown) {
                setErrorMsg(err instanceof Error ? err.message : 'Failed to save release.');
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-sm font-bold">
                {releaseForm.id ? `Edit Release Metadata (${releaseForm.version})` : 'Publish or Update Software Release'}
              </h2>
              {releaseForm.id && (
                <button
                  type="button"
                  onClick={() => setReleaseForm(defaultReleaseForm)}
                  className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={releaseForm.version}
                onChange={(e) => setReleaseForm({ ...releaseForm, version: e.target.value })}
                placeholder="Version (e.g. 0.2.0)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
              <input
                type="text"
                required
                value={releaseForm.title}
                onChange={(e) => setReleaseForm({ ...releaseForm, title: e.target.value })}
                placeholder="Release Title"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={releaseForm.access_level}
                onChange={(e) => setReleaseForm({ ...releaseForm, access_level: e.target.value as 'public' | 'login' | 'subscription' })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="public">Public Download</option>
                <option value="login">Login Required</option>
                <option value="subscription">Paid Plan Required</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={releaseForm.channel}
                onChange={(e) => setReleaseForm({ ...releaseForm, channel: e.target.value as 'stable' | 'beta' | 'preview' })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="stable">stable</option>
                <option value="beta">beta</option>
                <option value="preview">preview</option>
              </select>
              <input
                type="text"
                value={releaseForm.architecture}
                onChange={(e) => setReleaseForm({ ...releaseForm, architecture: e.target.value })}
                placeholder="Architecture (e.g. x64)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={releaseForm.os_platform}
                onChange={(e) => setReleaseForm({ ...releaseForm, os_platform: e.target.value })}
                placeholder="OS Platform (cross-platform)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={releaseForm.min_os}
                onChange={(e) => setReleaseForm({ ...releaseForm, min_os: e.target.value })}
                placeholder="System Requirements"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <textarea
              rows={2}
              value={releaseForm.notes}
              onChange={(e) => setReleaseForm({ ...releaseForm, notes: e.target.value })}
              placeholder="Release notes..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={releaseForm.published} onChange={(e) => setReleaseForm({ ...releaseForm, published: e.target.checked })} />
                Published
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={releaseForm.is_latest} onChange={(e) => setReleaseForm({ ...releaseForm, is_latest: e.target.checked })} />
                Mark as Latest
              </label>
              {releaseForm.access_level === 'subscription' && (
                <input
                  type="text"
                  value={releaseForm.min_plan_slug}
                  onChange={(e) => setReleaseForm({ ...releaseForm, min_plan_slug: e.target.value })}
                  placeholder="Min plan slug (e.g. pro)"
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              )}
              <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
                {releaseForm.id ? 'Update Release Record' : 'Save Release Record'}
              </button>
            </div>
          </form>

          <div className="space-y-4">
            {releases.map((rel) => (
              <div key={rel.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div>
                      <strong className="text-sm">{rel.title}</strong> · <span className="font-mono">v{rel.version}</span> · {rel.channel} · {rel.access_level} ·{' '}
                      <span className={rel.published && !rel.archived ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                        {rel.archived ? 'Archived' : rel.published ? 'Published' : 'Draft'}
                      </span>
                      {rel.is_latest && <span className="ml-2 text-blue-700 dark:text-blue-400 font-semibold">[Latest]</span>}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {rel.architecture} · {rel.min_os}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setReleaseForm({
                          id: rel.id,
                          version: rel.version,
                          title: rel.title,
                          notes: rel.notes || '',
                          channel: rel.channel,
                          architecture: rel.architecture || 'x64',
                          min_os: rel.min_os || '',
                          os_platform: rel.os_platform || 'cross-platform',
                          access_level: rel.access_level,
                          min_plan_slug: rel.min_plan_slug || '',
                          is_latest: rel.is_latest,
                          published: rel.published,
                        })
                      }
                      className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrorMsg(null);
                        try {
                          await saveAdminRelease({ id: rel.id, version: rel.version, title: rel.title, published: !rel.published });
                          setNotice(`Release v${rel.version} ${!rel.published ? 'published' : 'unpublished'}.`);
                          await loadAllAdminTab('releases');
                        } catch (err: unknown) {
                          setErrorMsg(err instanceof Error ? err.message : 'Failed to update publish state.');
                        }
                      }}
                      className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {rel.published ? 'Unpublish' : 'Publish'}
                    </button>
                    {!rel.is_latest && (
                      <button
                        type="button"
                        onClick={async () => {
                          await saveAdminRelease({ id: rel.id, version: rel.version, title: rel.title, is_latest: true });
                          setNotice(`Marked v${rel.version} as latest.`);
                          await loadAllAdminTab('releases');
                        }}
                        className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Set Latest
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await saveAdminRelease({ id: rel.id, version: rel.version, title: rel.title, archived: !rel.archived });
                        setNotice(`Release v${rel.version} ${!rel.archived ? 'archived' : 'restored'}.`);
                        await loadAllAdminTab('releases');
                      }}
                      className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {rel.archived ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAdminRelease(rel.id);
                        setNotice(`Removed release v${rel.version}.`);
                        await loadAllAdminTab('releases');
                      }}
                      className="px-2.5 py-1.5 border border-red-300 dark:border-red-800 text-red-600 rounded-lg cursor-pointer hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Legacy Setup (.exe/.msi)
                    <input
                      type="file"
                      accept=".exe,.msi,.zip"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setErrorMsg(null);
                        try {
                          await uploadAdminReleaseBinary(rel.id, 'setup', file);
                          setNotice(`Uploaded ${file.name} and generated SHA-256.`);
                          await loadAllAdminTab('releases');
                        } catch (err: unknown) {
                          setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
                        }
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Legacy Portable (.zip)
                    <input
                      type="file"
                      accept=".zip,.exe"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setErrorMsg(null);
                        try {
                          await uploadAdminReleaseBinary(rel.id, 'portable', file);
                          setNotice(`Uploaded portable ${file.name} and generated SHA-256.`);
                          await loadAllAdminTab('releases');
                        } catch (err: unknown) {
                          setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                  <div>Setup: {rel.setup_available ? `${rel.setup_file_name} (${rel.setup_sha256.slice(0, 16)}...)` : 'Not uploaded'}</div>
                  <div>Portable: {rel.portable_available ? `${rel.portable_file_name} (${rel.portable_sha256.slice(0, 16)}...)` : 'Not uploaded'}</div>
                </div>

                {/* Cross-Platform OS & Architecture Binary Uploaders */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Multi-Platform Distribution Slots ({RELEASE_SLOT_SPECS.length} verified formats across Windows, Linux, macOS, CLI &amp; Source)
                  </div>
                  {(['Windows (x64 & ARM64)', 'Linux (x64 & ARM64)', 'macOS (Intel & Apple Silicon)', 'CLI & Source Archives'] as const).map((groupName) => {
                    const groupSpecs = RELEASE_SLOT_SPECS.filter((s: ReleaseSlotSpec) => s.adminGroup === groupName);
                    return (
                      <div key={groupName} className="space-y-2">
                        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          {groupName}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          {groupSpecs.map((spec) => {
                            const art = rel.artifacts?.[spec.slot];
                            const acceptAttr = spec.extensions.join(',');
                            return (
                              <div
                                key={spec.slot}
                                className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-2"
                              >
                                <label className="cursor-pointer flex flex-col gap-1">
                                  <span className="font-medium text-slate-800 dark:text-slate-200">{spec.label}</span>
                                  <span className="text-[10px] font-mono truncate text-slate-500 tabular-nums">
                                    {art
                                      ? `${art.file_name} (${formatFileSize(art.size_bytes)} · ${art.sha256.slice(0, 8)}…)`
                                      : `${spec.format} (${spec.arch.toUpperCase()})`}
                                  </span>
                                  <span className="text-[10px] text-blue-700 dark:text-blue-400 underline">
                                    {art ? 'Replace file' : 'Select file'}
                                  </span>
                                  <input
                                    type="file"
                                    accept={acceptAttr}
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      setErrorMsg(null);
                                      try {
                                        await uploadAdminMultiOsBinary(rel.id, spec.slot, file);
                                        setNotice(`Uploaded ${spec.slot} binary (${file.name}) and computed SHA-256.`);
                                        await loadAllAdminTab('releases');
                                      } catch (err: unknown) {
                                        setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
                                      }
                                    }}
                                  />
                                </label>
                                {art && (
                                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200 dark:border-slate-800 text-[10px]">
                                    <span className={art.enabled === false ? 'text-amber-600 font-semibold' : art.available ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                                      {art.enabled === false ? 'Disabled' : art.available ? 'Active' : 'Missing'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        setErrorMsg(null);
                                        try {
                                          const nextEnabled = art.enabled === false;
                                          await toggleAdminReleaseArtifact(rel.id, spec.slot, nextEnabled);
                                          setNotice(`${spec.slot} ${nextEnabled ? 'enabled' : 'disabled'} for public downloads.`);
                                          await loadAllAdminTab('releases');
                                        } catch (err: unknown) {
                                          setErrorMsg(err instanceof Error ? err.message : 'Failed to toggle installer.');
                                        }
                                      }}
                                      className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                      {art.enabled === false ? 'Enable' : 'Disable'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {downloadLogs.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="font-semibold mb-2">Recent Release Download Events ({downloadLogs.length})</div>
              <div className="space-y-1 text-slate-500 font-mono">
                {downloadLogs.slice(0, 12).map((d, i) => (
                  <div key={i}>
                    {String(d.created_at)} · v{String(d.version || '?')} · {String(d.artifact_type)} · {String(d.os_platform || '')} · {String(d.status || 'ok')} · {String(d.client_type || 'web')}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: AI PROVIDERS & DYNAMIC MODELS */}
      {tab === 'ai' && (
        <AdminAiProvidersPanel
          onStatus={(msg, isErr) => {
            if (isErr) {
              setNotice(null);
              setErrorMsg(msg);
            } else {
              setErrorMsg(null);
              setNotice(msg);
            }
          }}
        />
      )}

      {/* TAB: WEBSITE PAGES / CMS & DEVELOPER PROFILE */}
      {tab === 'cms' && (
        <AdminCmsEditor
          onPreviewPath={(p) => window.open(p, '_blank', 'noopener,noreferrer')}
          onStatus={(msg, isErr) => {
            if (isErr) {
              setNotice(null);
              setErrorMsg(msg);
            } else {
              setErrorMsg(null);
              setNotice(msg);
            }
          }}
        />
      )}

      {/* TAB: RESEARCH & WEB SEARCH PROVIDERS */}
      {tab === 'research' && (
        <AdminResearchPanel
          onStatus={(msg, isErr) => {
            if (isErr) {
              setNotice(null);
              setErrorMsg(msg);
            } else {
              setErrorMsg(null);
              setNotice(msg);
            }
          }}
        />
      )}

      {/* TAB: SEO, AEO, GEO & AI VISIBILITY CONTROL CENTER */}
      {tab === 'seo-intel' && <AdminSeoIntelPanel />}

      {/* EXPANDED ADMIN CONTROL CENTER SECTIONS */}
      {EXTRA_ADMIN_TABS.has(tab) && (
        <AdminSectionsExtra
          section={tab as ExtraAdminSectionId}
          coupons={coupons}
          providers={providers}
          affiliateSubFocus={affiliateSubFocus}
          adminUser={signedInUser}
          lastReauthAt={lastReauthAt}
          onAdminSecurityChanged={onAdminSecurityChanged}
          onRefreshCore={() => loadAllAdminTab(tab)}
          onNotice={(msg) => {
            setErrorMsg(null);
            setNotice(msg);
          }}
          onError={(msg) => {
            setNotice(null);
            setErrorMsg(msg);
          }}
        />
      )}
    </div>
  );
}
