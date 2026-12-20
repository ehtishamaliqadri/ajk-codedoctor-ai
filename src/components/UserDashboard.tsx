/**
 * AJK CodeDoctor AI — User Account, Quotas, Billing & Desktop Sync Dashboard
 * Works seamlessly in Web SaaS and Windows Electron Desktop runtimes.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  LogOut,
  Printer,
  RefreshCw,
  Share2,
  Trash2,
  UserCog,
} from 'lucide-react';
import { WebsiteIntelHub } from './seo/WebsiteIntelHub';
import { UserFinancePortal } from './UserFinancePortal';
import {
  cancelActiveSubscription,
  checkoutSubscriptionOrder,
  createUserApiKey,
  deleteAccountProject,
  deleteOwnAccount,
  desktopCheckUpdate,
  desktopGetSaasConfig,
  desktopLoginApiKey,
  desktopLoginSaas,
  desktopSetApiBaseUrl,
  downloadOsReleaseBinary,
  fetchAccountDownloads,
  fetchAccountOverview,
  fetchSaasProfile,
  fetchUserApiKeys,
  isDesktopRuntime,
  loginSaasAccount,
  logoutSaasAccount,
  markAllNotificationsRead,
  markNotificationRead,
  previewPlanPrice,
  reconcileBinancePayment,
  revokeUserApiKey,
  updateOwnProfile,
} from '../api';
import type {
  AccountDownloadsResponse,
  AccountOverviewResponse,
  ApiKeyRecord,
  BinanceCheckoutOrder,
  ComputedPriceBreakdown,
  EffectiveEntitlements,
  InvoiceRecord,
  SaasUser,
  SoftwareReleaseRecord,
} from '../types';
import { formatFileSize, formatMoneyCents } from './PublicSaasSections';

interface UserDashboardProps {
  signedInUser: SaasUser | null;
  entitlements: EffectiveEntitlements | null;
  preselectedPlanId?: string;
  preselectedDurationId?: string;
  invoiceLogoUrl?: string;
  brandName?: string;
  onAuthSuccess: (token: string, user: SaasUser, entitlements: EffectiveEntitlements) => void;
  onEntitlementsUpdated: (ent: EffectiveEntitlements) => void;
  onSignedOut: () => void;
  onOpenPublicRoute: (path: string) => void;
  onOpenWebsiteScanner?: () => void;
  onOpenAffiliate?: () => void;
}

type DashboardSubTab = 'overview' | 'downloads' | 'websites' | 'wallet' | 'checkout' | 'billing' | 'profile';

function QuotaMeter({
  label,
  used,
  limit,
  formatter,
}: {
  label: string;
  used: number;
  limit: number;
  formatter?: (val: number) => string;
}) {
  const fmt = formatter || ((v: number) => String(v));
  const unlimited = limit < 0;
  const pct = unlimited ? 12 : limit === 0 ? 100 : Math.min(100, Math.round((used / limit) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600 dark:text-slate-300 font-medium">{label}</span>
        <span className="font-mono tabular-nums text-slate-900 dark:text-white">
          {fmt(used)} / {unlimited ? 'Unlimited' : limit === 0 ? 'Disabled' : fmt(limit)}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            unlimited
              ? 'bg-emerald-600'
              : pct >= 90
                ? 'bg-red-600'
                : pct >= 70
                  ? 'bg-amber-600'
                  : 'bg-blue-700 dark:bg-blue-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function UserDashboard({
  signedInUser,
  entitlements,
  preselectedPlanId,
  preselectedDurationId,
  invoiceLogoUrl,
  brandName,
  onAuthSuccess,
  onEntitlementsUpdated,
  onSignedOut,
  onOpenPublicRoute,
  onOpenWebsiteScanner,
  onOpenAffiliate,
}: UserDashboardProps) {
  const desktopMode = isDesktopRuntime();
  const [subTab, setSubTab] = useState<DashboardSubTab>(preselectedPlanId ? 'checkout' : 'overview');
  const [overview, setOverview] = useState<AccountOverviewResponse | null>(null);
  const [accountDownloads, setAccountDownloads] = useState<AccountDownloadsResponse | null>(null);
  const [downloadingSlotKey, setDownloadingSlotKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Desktop Sync State
  const [desktopApiUrl, setDesktopApiUrl] = useState('');
  const [desktopSignedIn, setDesktopSignedIn] = useState(false);
  const [desktopLoginMode, setDesktopLoginMode] = useState<'apikey' | 'credentials'>('apikey');
  const [personalApiKeyInput, setPersonalApiKeyInput] = useState('');
  const [updateResult, setUpdateResult] = useState<{
    update_available: boolean;
    current_version: string;
    latest_release: SoftwareReleaseRecord | null;
  } | null>(null);

  // Sign-In Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Upgrade / Checkout Form
  const [selectedPlanId, setSelectedPlanId] = useState(preselectedPlanId || '');
  const [selectedDurationId, setSelectedDurationId] = useState(preselectedDurationId || '');
  const [selectedProvider, setSelectedProvider] = useState('manual_bank');
  const [couponCode, setCouponCode] = useState('');
  const [pricePreview, setPricePreview] = useState<ComputedPriceBreakdown | null>(null);
  const [bankRef, setBankRef] = useState('');
  const [payerNote, setPayerNote] = useState('');
  const [customFields, setCustomFields] = useState<Record<string, string>>({});
  const [activeBinanceOrder, setActiveBinanceOrder] = useState<{
    paymentId: string;
    order: BinanceCheckoutOrder;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // Invoice Print Modal
  const [printableInvoice, setPrintableInvoice] = useState<InvoiceRecord | null>(null);

  // Profile, API Keys, Self-Delete
  const [profileName, setProfileName] = useState(signedInUser?.full_name || '');
  const [notifyPrefs, setNotifyPrefs] = useState<Record<string, boolean>>({
    billing: true,
    security: true,
    affiliates: true,
    product: false,
  });
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [newKeyName, setNewKeyName] = useState('CI Pipeline Key');
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');

  const loadWebOverview = async () => {
    if (desktopMode || !signedInUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, keysRes, dlRes] = await Promise.all([
        fetchAccountOverview(),
        fetchUserApiKeys().catch(() => ({ api_keys: [] as ApiKeyRecord[] })),
        fetchAccountDownloads().catch(() => null),
      ]);
      setOverview(data);
      setApiKeys(keysRes.api_keys || []);
      setAccountDownloads(dlRes);
      setProfileName(data.entitlements.user.full_name || signedInUser.full_name);
      onEntitlementsUpdated(data.entitlements);
      if (data.available_plans.length > 0 && !selectedPlanId) {
        const pro = data.available_plans.find((p) => !p.is_free) || data.available_plans[0];
        setSelectedPlanId(pro.id);
      }
      if (data.durations.length > 0 && !selectedDurationId) {
        const annual = data.durations.find((d) => d.months === 12) || data.durations[0];
        setSelectedDurationId(annual.id);
      }
      if (data.payment_providers.length > 0 && !data.payment_providers.some((p) => p.provider_key === selectedProvider)) {
        setSelectedProvider(data.payment_providers[0].provider_key);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load account overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (preselectedPlanId) {
      setSelectedPlanId(preselectedPlanId);
      setSubTab('checkout');
    }
    if (preselectedDurationId) setSelectedDurationId(preselectedDurationId);
  }, [preselectedPlanId, preselectedDurationId]);

  useEffect(() => {
    if (desktopMode) {
      void desktopGetSaasConfig().then((cfg) => {
        if (cfg) {
          setDesktopApiUrl(cfg.apiBaseUrl);
          setDesktopSignedIn(cfg.signedIn);
        }
      });
    } else if (signedInUser) {
      void loadWebOverview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInUser?.id, desktopMode]);

  useEffect(() => {
    if (desktopMode || !selectedPlanId || !selectedDurationId || !overview) {
      setPricePreview(null);
      return;
    }
    const plan = overview.available_plans.find((p) => p.id === selectedPlanId);
    if (!plan || plan.is_free) {
      setPricePreview(null);
      return;
    }
    void previewPlanPrice({
      plan_id: selectedPlanId,
      duration_id: selectedDurationId,
      coupon_code: couponCode || undefined,
    })
      .then((res) => setPricePreview(res.computed))
      .catch(() => setPricePreview(null));
  }, [selectedPlanId, selectedDurationId, couponCode, overview, desktopMode]);

  // --- Desktop Runtime View ---
  if (desktopMode) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Desktop Account &amp; Entitlement Sync
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Connect AJK CodeDoctor AI Desktop to your SaaS account using encrypted OS credential storage (`safeStorage`).
          </p>
        </div>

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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold">Server Endpoint Configuration</h2>
            <div className="flex gap-2">
              <input
                type="url"
                value={desktopApiUrl}
                onChange={(e) => setDesktopApiUrl(e.target.value)}
                placeholder="https://your-codedoctor-server.example"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await desktopSetApiBaseUrl(desktopApiUrl);
                    setDesktopApiUrl(res.apiBaseUrl);
                    setNotice('SaaS API endpoint saved.');
                  } catch (err: unknown) {
                    setErrorMsg(err instanceof Error ? err.message : 'Invalid URL.');
                  }
                }}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                Save URL
              </button>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-600 dark:text-slate-400">Software Update Status</span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await desktopCheckUpdate();
                    setUpdateResult(res);
                  } catch (err: unknown) {
                    setErrorMsg(err instanceof Error ? err.message : 'Update check failed.');
                  }
                }}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Check for Updates
              </button>
            </div>
            {updateResult && (
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Installed: <span className="font-mono">{updateResult.current_version}</span> ·{' '}
                {updateResult.update_available && updateResult.latest_release
                  ? `New version available: v${updateResult.latest_release.version}`
                  : 'Running the latest published release.'}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold">
              {desktopSignedIn && signedInUser ? `Signed In: ${signedInUser.full_name}` : 'Desktop Account Sign In'}
            </h2>
            {desktopSignedIn && signedInUser && entitlements ? (
              <div className="space-y-3 text-xs">
                <div>
                  Plan: <strong>{entitlements.plan.name}</strong> · AI Assist:{' '}
                  <strong>{entitlements.ai_allowed ? 'Enabled' : 'Upgrade Required'}</strong>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const prof = await fetchSaasProfile();
                      onEntitlementsUpdated(prof.entitlements);
                      setNotice('Entitlements refreshed from server.');
                    }}
                    className="px-3 py-2 font-medium border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    Refresh Entitlements
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logoutSaasAccount();
                      setDesktopSignedIn(false);
                      onSignedOut();
                    }}
                    className="px-3 py-2 font-medium text-red-700 border border-red-300 rounded-lg cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setDesktopLoginMode('apikey')}
                    className={`flex-1 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                      desktopLoginMode === 'apikey'
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Personal API Key (Recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopLoginMode('credentials')}
                    className={`flex-1 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                      desktopLoginMode === 'credentials'
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Email &amp; Password
                  </button>
                </div>

                {desktopLoginMode === 'apikey' ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setErrorMsg(null);
                      try {
                        const res = await desktopLoginApiKey(personalApiKeyInput);
                        setDesktopSignedIn(true);
                        onAuthSuccess('desktop-managed', res.user, res.entitlements);
                        setNotice('Personal API Key verified and active plan synced successfully.');
                      } catch (err: unknown) {
                        setErrorMsg(err instanceof Error ? err.message : 'Invalid Personal API Key.');
                      }
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Paste your Personal API Key (`ajk_key_...`) from your account profile dashboard:
                      </label>
                      <input
                        type="password"
                        required
                        value={personalApiKeyInput}
                        onChange={(e) => setPersonalApiKeyInput(e.target.value)}
                        placeholder="ajk_key_..."
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                    <button type="submit" className="w-full px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                      Verify Key &amp; Auto-Sync Entitlements
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setErrorMsg(null);
                      try {
                        const res = await desktopLoginSaas(loginEmail, loginPassword);
                        setDesktopSignedIn(true);
                        onAuthSuccess('desktop-managed', res.user, res.entitlements);
                        setNotice('Desktop session synced securely.');
                      } catch (err: unknown) {
                        setErrorMsg(err instanceof Error ? err.message : 'Desktop login failed.');
                      }
                    }}
                    className="space-y-3"
                  >
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="Account email"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <button type="submit" className="w-full px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                      Sign In &amp; Sync Entitlements
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // --- Web Signed-Out Prompt ---
  if (!signedInUser) {
    return (
      <div className="max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Sign In to Your Account Portal</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Manage subscriptions, file/storage quotas, website security scans, AI code assistance, API keys, and invoices.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErrorMsg(null);
            setBusy(true);
            try {
              const res = await loginSaasAccount({ email: loginEmail, password: loginPassword });
              onAuthSuccess(res.token || '', res.user, res.entitlements);
            } catch (err: unknown) {
              setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3"
        >
          <input
            type="email"
            required
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            placeholder="Email address"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <input
            type="password"
            required
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            placeholder="Password"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              {busy ? 'Signing In...' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => onOpenPublicRoute('/register')}
              className="px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Create New Account
            </button>
          </div>
        </form>
      </div>
    );
  }

  const activeEnt = overview?.entitlements || entitlements;
  const sub = activeEnt?.subscription;
  const selectedPlanObj = overview?.available_plans.find((p) => p.id === selectedPlanId) || null;
  const selectedProviderObj = overview?.payment_providers.find((p) => p.provider_key === selectedProvider) || null;

  const estimatedFeeCents =
    pricePreview && selectedProviderObj?.fee_type === 'percent' && selectedProviderObj.fee_value
      ? Math.round((pricePreview.final_price_cents * Number(selectedProviderObj.fee_value)) / 100)
      : pricePreview && selectedProviderObj?.fee_type === 'fixed' && selectedProviderObj.fee_value
        ? Number(selectedProviderObj.fee_value)
        : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            User Workspace &amp; Account Portal
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span>{signedInUser.full_name}</span>
            <span aria-hidden="true">·</span>
            <span>{signedInUser.email}</span>
            <span aria-hidden="true">·</span>
            <span className={signedInUser.email_verified ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-600'}>
              {signedInUser.email_verified ? 'Verified Account' : 'Verification Pending'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenWebsiteScanner && (
            <button
              type="button"
              onClick={onOpenWebsiteScanner}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              Website Scanner
            </button>
          )}
          {onOpenAffiliate && (
            <button
              type="button"
              onClick={onOpenAffiliate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              Affiliate Portal
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadWebOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={async () => {
              await logoutSaasAccount();
              onSignedOut();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
        {[
          { id: 'overview', label: 'Overview & Quotas' },
          { id: 'downloads', label: 'Packages & Downloads' },
          { id: 'websites', label: 'Websites & SEO Intel' },
          { id: 'wallet', label: 'Wallet & Gateways' },
          { id: 'checkout', label: 'Plans & Checkout' },
          { id: 'billing', label: 'Billing & Invoices' },
          { id: 'profile', label: 'Profile & API Keys' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as DashboardSubTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === t.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* SUBTAB 1: OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          {/* Code + Website KPI Strip */}
          {overview && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Code Scans</div>
                <div className="text-2xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                  {overview.code_scans_summary?.total_code_scans ?? overview.projects.length}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Security Findings</div>
                <div className="text-2xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                  {overview.code_scans_summary?.total_security_findings ?? 0}
                </div>
                {(overview.code_scans_summary?.critical_findings ?? 0) > 0 && (
                  <div className="text-[11px] text-red-600 dark:text-red-400 tabular-nums mt-0.5">
                    {overview.code_scans_summary?.critical_findings} critical
                  </div>
                )}
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Website Scans</div>
                <div className="text-2xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                  {overview.website_scans_summary?.total_website_scans ?? overview.recent_website_scans?.length ?? 0}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Verified Domains</div>
                <div className="text-2xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                  {overview.website_scans_summary?.verified_domains ?? 0}
                </div>
              </div>
            </div>
          )}

          {/* Plan Summary + Usage Quota Meters */}
          {activeEnt && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Plan</div>
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                    {sub ? `${sub.status} · ${sub.duration_label}` : activeEnt.plan.is_free ? 'Free Default' : 'Active'}
                  </span>
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{activeEnt.plan.name}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{activeEnt.plan.tagline}</p>
                </div>
                <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">AI Assist</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {activeEnt.ai_allowed ? 'Included' : 'Paid Plan Only'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Max File Size</dt>
                    <dd className="font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatFileSize(activeEnt.max_file_bytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Max ZIP Archive</dt>
                    <dd className="font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatFileSize(activeEnt.max_zip_bytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Term Expiry</dt>
                    <dd className="font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {sub ? (sub.expires_at ? sub.expires_at.slice(0, 10) : 'Lifetime (No Expiry)') : 'No Expiry'}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSubTab('checkout')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    Upgrade / Change Plan
                  </button>
                  {sub && !activeEnt.plan.is_free && !sub.cancel_at_period_end && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await cancelActiveSubscription();
                          setNotice('Subscription scheduled to cancel at end of paid term.');
                          await loadWebOverview();
                        } catch (err: unknown) {
                          setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel.');
                        }
                      }}
                      className="text-xs text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Cancel renewal at period end
                    </button>
                  )}
                </div>
                {sub?.cancel_at_period_end && (
                  <div className="text-xs text-amber-700 dark:text-amber-400">
                    Cancellation scheduled for end of current billing period.
                  </div>
                )}
              </section>

              <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Plan Usage &amp; Quotas
                </h2>
                <div className="space-y-3.5">
                  <QuotaMeter label="Saved Projects" used={activeEnt.usage.projects_count} limit={activeEnt.max_projects} />
                  <QuotaMeter
                    label="Storage Allocation"
                    used={activeEnt.usage.storage_bytes_used}
                    limit={activeEnt.max_storage_bytes}
                    formatter={formatFileSize}
                  />
                  <QuotaMeter label="Code Scans Today" used={activeEnt.usage.scans_today} limit={activeEnt.daily_scans_limit} />
                  <QuotaMeter
                    label="Website Scans Today"
                    used={activeEnt.usage.website_scans_today ?? 0}
                    limit={activeEnt.website_scans_daily_limit ?? 3}
                  />
                  <QuotaMeter
                    label="AI Assists This Month"
                    used={activeEnt.ai_used_month}
                    limit={activeEnt.ai_monthly_limit}
                  />
                </div>
              </section>
            </div>
          )}

          {/* Saved Projects + Recent Website Scans */}
          {overview && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold">Saved Scanned Projects</h2>
                  <span className="text-xs text-slate-500 tabular-nums">{overview.projects.length} projects</span>
                </div>
                {overview.projects.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
                    No uploaded projects recorded under this account yet. Run a scan while signed in to track project storage usage.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {overview.projects.map((proj) => {
                      const label = proj.name || proj.project_label || 'Untitled Project';
                      const fileCnt = proj.total_files ?? proj.file_count ?? 0;
                      return (
                        <div key={proj.id} className="px-5 py-3 flex items-center justify-between gap-4">
                          <div>
                            <div className="font-medium text-slate-900 dark:text-white">{label}</div>
                            <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {fileCnt} files · {formatFileSize(proj.total_bytes)} · {proj.created_at.slice(0, 10)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await deleteAccountProject(proj.id);
                              onEntitlementsUpdated(res.entitlements);
                              await loadWebOverview();
                            }}
                            aria-label={`Delete project ${label}`}
                            className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold">Recent Website Security Scans</h2>
                  {onOpenWebsiteScanner && (
                    <button
                      type="button"
                      onClick={onOpenWebsiteScanner}
                      className="text-xs text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Open Scanner
                    </button>
                  )}
                </div>
                {(!overview.recent_website_scans || overview.recent_website_scans.length === 0) ? (
                  <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
                    No website URL security scans recorded yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {overview.recent_website_scans.slice(0, 6).map((ws) => (
                      <div key={ws.id} className="px-5 py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white truncate">{ws.target_url}</div>
                          <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {ws.scan_mode} · {ws.status} · {ws.created_at.slice(0, 10)}
                          </div>
                        </div>
                        <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                          {ws.status === 'completed' || ws.status === 'completed_with_warnings'
                            ? `${ws.risk_score}/100`
                            : ws.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Notifications */}
          {overview && overview.notifications.length > 0 && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-sm font-semibold flex items-center gap-2">
                  <Bell className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  Account Notifications
                </h2>
                {overview.notifications.some((n) => !n.is_read) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markAllNotificationsRead();
                      await loadWebOverview();
                    }}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Mark All Read
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {overview.notifications.map((n) => (
                  <div key={n.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <div className={`font-medium ${n.is_read ? 'text-slate-500' : 'text-slate-900 dark:text-white'}`}>
                        {n.title}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{n.message || n.body}</div>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={async () => {
                          await markNotificationRead(n.id);
                          await loadWebOverview();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded cursor-pointer shrink-0"
                      >
                        <Check className="w-3 h-3" />
                        Mark Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUBTAB: PACKAGES & AUTHORIZED DOWNLOADS */}
      {subTab === 'downloads' && (
        <div className="space-y-6 text-xs">
          {!accountDownloads ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-slate-500">
              Loading your software package entitlements...
            </div>
          ) : (
            <>
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Software Entitlement &amp; Download Eligibility
                    </h2>
                    <div className="text-slate-500 dark:text-slate-400 mt-1">
                      <span>Plan: <strong className="text-slate-900 dark:text-white">{accountDownloads.plan.name}</strong></span>
                      <span aria-hidden="true"> · </span>
                      <span>{accountDownloads.plan.purchase_kind === 'one_time' ? 'One-Time License' : 'Subscription'}</span>
                      <span aria-hidden="true"> · </span>
                      <span>Payment: {accountDownloads.payment_verified ? 'Verified' : 'Free / Unverified'}</span>
                      {accountDownloads.download_access_override !== 'default' && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className={accountDownloads.download_access_override === 'granted' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-red-700 dark:text-red-400 font-semibold'}>
                            Admin Override: {accountDownloads.download_access_override}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPublicRoute('/download')}
                    className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Open Public Download Center
                  </button>
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Package Access</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {accountDownloads.plan.download_access_enabled ? 'Enabled' : 'Disabled'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Eligible Platforms</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {accountDownloads.plan.allowed_platforms.includes('*')
                        ? 'All Platforms'
                        : accountDownloads.plan.allowed_platforms.join(', ') || 'None'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Version Cap</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                      {accountDownloads.plan.max_release_version ? `v${accountDownloads.plan.max_release_version}` : 'All versions'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Expiry</dt>
                    <dd className="font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {accountDownloads.expires_at ? accountDownloads.expires_at.slice(0, 10) : 'Lifetime / No Expiry'}
                    </dd>
                  </div>
                </dl>
              </section>

              {accountDownloads.releases.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-slate-500">
                  No published desktop software releases are currently hosted on this server.
                </div>
              ) : (
                accountDownloads.releases.map((rel) => (
                  <section
                    key={rel.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                  >
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          {rel.title}
                        </span>
                        <span className="font-mono text-blue-700 dark:text-blue-400 ml-2">v{rel.version}</span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {rel.release_date?.slice(0, 10)} · {rel.channel} · Access: {rel.access_level}
                      </div>
                    </div>

                    {rel.slots.length === 0 ? (
                      <div className="p-5 text-slate-500">
                        No compiled binary artifacts attached to v{rel.version} yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                              <th className="py-2.5 px-4">Package</th>
                              <th className="py-2.5 px-4">OS / Arch</th>
                              <th className="py-2.5 px-4 text-right">Size</th>
                              <th className="py-2.5 px-4">Eligibility</th>
                              <th className="py-2.5 px-4 text-right">Download</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {rel.slots.map((s) => {
                              const dlKey = `${rel.id}-${s.slot}`;
                              return (
                                <tr key={s.slot}>
                                  <td className="py-2.5 px-4">
                                    <div className="font-medium text-slate-900 dark:text-white">{s.label}</div>
                                    <div className="font-mono text-[11px] text-slate-500">{s.file_name}</div>
                                  </td>
                                  <td className="py-2.5 px-4">
                                    {s.os} · {s.arch.toUpperCase()}
                                  </td>
                                  <td className="py-2.5 px-4 text-right tabular-nums">
                                    {formatFileSize(s.size_bytes)}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    {s.allowed ? (
                                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">Unlocked</span>
                                    ) : (
                                      <span className="text-red-700 dark:text-red-400">
                                        {s.reason || 'Upgrade or verification required'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4 text-right">
                                    {s.allowed && s.available ? (
                                      <button
                                        type="button"
                                        disabled={downloadingSlotKey === dlKey}
                                        onClick={async () => {
                                          setDownloadingSlotKey(dlKey);
                                          setErrorMsg(null);
                                          try {
                                            await downloadOsReleaseBinary(rel.id, s.slot, s.file_name);
                                          } catch (err: unknown) {
                                            setErrorMsg(err instanceof Error ? err.message : 'Download denied.');
                                          } finally {
                                            setDownloadingSlotKey(null);
                                          }
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        {downloadingSlotKey === dlKey ? 'Downloading...' : 'Download'}
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setSubTab('checkout')}
                                        className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                      >
                                        Upgrade Plan
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                ))
              )}
            </>
          )}
        </div>
      )}

      {/* SUBTAB 2: PLANS & CHECKOUT */}
      {subTab === 'checkout' && overview && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold flex items-center gap-2 text-slate-900 dark:text-white">
                <CreditCard className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                Change or Upgrade Subscription Plan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All final prices, multi-year discounts, gateway fees, and coupons are calculated authoritatively on the server.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPublicRoute('/pricing')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
            >
              Compare Full Feature Matrix
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErrorMsg(null);
              setNotice(null);
              setActiveBinanceOrder(null);
              try {
                const res = await checkoutSubscriptionOrder({
                  plan_id: selectedPlanId,
                  duration_id: selectedDurationId,
                  provider_key: selectedProvider,
                  coupon_code: couponCode || undefined,
                  bank_reference: bankRef || undefined,
                  payer_note: payerNote || undefined,
                  custom_fields: Object.keys(customFields).length > 0 ? customFields : undefined,
                });
                onEntitlementsUpdated(res.entitlements);
                if (res.binance_order && res.payment) {
                  setActiveBinanceOrder({
                    paymentId: res.payment.id,
                    order: res.binance_order,
                  });
                }
                setNotice(
                  res.activated_immediately || res.mode === 'free_activated'
                    ? 'Subscription activated immediately.'
                    : `Order created (${res.payment?.id}) and Invoice generated. Status: ${res.payment?.status}.`
                );
                setBankRef('');
                setPayerNote('');
                setCustomFields({});
                await loadWebOverview();
              } catch (err: unknown) {
                setErrorMsg(err instanceof Error ? err.message : 'Checkout failed.');
              } finally {
                setBusy(false);
              }
            }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Package</label>
              <select
                value={selectedPlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {overview.available_plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.is_free ? '(Free)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Duration</label>
              <select
                value={selectedDurationId}
                onChange={(e) => setSelectedDurationId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {overview.durations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.months === 0 ? `${d.label} (Lifetime)` : `${d.label} (${d.months} mo)`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Payment Method</label>
              <select
                value={selectedProvider}
                onChange={(e) => {
                  setSelectedProvider(e.target.value);
                  setCustomFields({});
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {overview.payment_providers.map((p) => (
                  <option key={p.provider_key} value={p.provider_key}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Coupon Code</label>
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Optional coupon"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            {/* Dynamic Gateway Instructions & Custom Required Fields */}
            {selectedPlanObj && !selectedPlanObj.is_free && selectedProviderObj && (
              <div className="md:col-span-2 lg:col-span-4 space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                {selectedProviderObj.instructions_text && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                    <strong className="block text-slate-900 dark:text-white mb-1">
                      {selectedProviderObj.display_name} Instructions
                    </strong>
                    {selectedProviderObj.instructions_text}
                  </div>
                )}

                {selectedProviderObj.provider_type === 'manual_bank' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Transfer Reference ID
                      </label>
                      <input
                        type="text"
                        value={bankRef}
                        onChange={(e) => setBankRef(e.target.value)}
                        placeholder="e.g. TXN-98421"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Payer Note
                      </label>
                      <input
                        type="text"
                        value={payerNote}
                        onChange={(e) => setPayerNote(e.target.value)}
                        placeholder="Sender bank / account"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                )}

                {selectedProviderObj.required_fields && selectedProviderObj.required_fields.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedProviderObj.required_fields.map((fld) => (
                      <div key={fld.key}>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          {fld.label} {fld.required ? '*' : ''}
                        </label>
                        <input
                          type={fld.type === 'number' ? 'number' : fld.type === 'email' ? 'email' : 'text'}
                          required={fld.required}
                          value={customFields[fld.key] || ''}
                          onChange={(e) => setCustomFields((prev) => ({ ...prev, [fld.key]: e.target.value }))}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="md:col-span-2 lg:col-span-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <div className="text-xs text-slate-700 dark:text-slate-300 tabular-nums space-y-0.5">
                {selectedPlanObj?.is_free ? (
                  <div>Total due: $0.00 (Free Tier)</div>
                ) : pricePreview ? (
                  <>
                    <div>
                      Plan Subtotal: <strong>{formatMoneyCents(pricePreview.final_price_cents)}</strong> (Base{' '}
                      {formatMoneyCents(pricePreview.base_price_cents)} − Discount {formatMoneyCents(pricePreview.total_discount_cents)})
                    </div>
                    {estimatedFeeCents > 0 && (
                      <div className="text-slate-500 dark:text-slate-400">
                        Gateway Fee: {formatMoneyCents(estimatedFeeCents)} · Estimated Total:{' '}
                        <strong>{formatMoneyCents(pricePreview.final_price_cents + estimatedFeeCents)}</strong>
                      </div>
                    )}
                  </>
                ) : (
                  <div>Select a priced duration to preview final billing amount.</div>
                )}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
              >
                {busy
                  ? 'Processing...'
                  : selectedPlanObj?.is_free
                    ? 'Switch to Free Starter'
                    : 'Submit Subscription Order'}
              </button>
            </div>
          </form>

          {activeBinanceOrder && (
            <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-3 text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                Binance Pay Order Ready · Trade #{activeBinanceOrder.order.merchant_trade_no}
              </div>
              <div className="font-mono text-[11px] break-all text-slate-600 dark:text-slate-300">
                Prepay ID: {activeBinanceOrder.order.prepay_id} · Currency: {activeBinanceOrder.order.currency}
                {activeBinanceOrder.order.qr_content ? ` · QR Payload: ${activeBinanceOrder.order.qr_content}` : ''}
              </div>
              <div className="flex flex-wrap gap-2">
                {activeBinanceOrder.order.checkout_url && (
                  <a
                    href={activeBinanceOrder.order.checkout_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Binance Pay Checkout
                  </a>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const rec = await reconcileBinancePayment(activeBinanceOrder.paymentId);
                    setNotice(`Binance Pay order status: ${rec.status}`);
                    await loadWebOverview();
                  }}
                  className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg font-medium bg-white dark:bg-slate-900 cursor-pointer"
                >
                  Reconcile Order Status
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SUBTAB 3: BILLING & INVOICES */}
      {subTab === 'websites' && (
        <WebsiteIntelHub onOpenSecurityScanner={onOpenWebsiteScanner} />
      )}

      {subTab === 'wallet' && (
        <UserFinancePortal />
      )}

      {subTab === 'billing' && overview && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold">Invoices &amp; Receipts</h2>
              <span className="text-xs text-slate-500 tabular-nums">{overview.invoices.length} invoices</span>
            </div>
            {overview.invoices.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
                No invoices generated yet. Paid plan orders create printable invoices here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                      <th className="py-2.5 px-4">Invoice #</th>
                      <th className="py-2.5 px-4">Plan</th>
                      <th className="py-2.5 px-4 text-right">Subtotal</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Print</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {overview.invoices.map((inv) => {
                      const subtotal = inv.subtotal_cents ?? inv.amount_cents ?? inv.total_cents;
                      return (
                        <tr key={inv.id}>
                          <td className="py-2.5 px-4 font-mono">{inv.invoice_number}</td>
                          <td className="py-2.5 px-4">
                            {inv.plan_name} · {inv.duration_label}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{formatMoneyCents(subtotal, inv.currency)}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatMoneyCents(inv.total_cents, inv.currency)}</td>
                          <td className="py-2.5 px-4">{inv.status}</td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setPrintableInvoice(inv)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Printer className="w-3 h-3" />
                              Print
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold">Payment Transactions</h2>
              <span className="text-xs text-slate-500 tabular-nums">{overview.payments.length} transactions</span>
            </div>
            {overview.payments.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 dark:text-slate-400">No payment transactions recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                      <th className="py-2.5 px-4">Order</th>
                      <th className="py-2.5 px-4">Gateway</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {overview.payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="py-2.5 px-4 font-mono">{pay.id.slice(0, 12)}</td>
                        <td className="py-2.5 px-4">{pay.provider_key}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {formatMoneyCents(pay.final_amount_cents, pay.currency)}
                        </td>
                        <td className="py-2.5 px-4 font-medium">{pay.status}</td>
                        <td className="py-2.5 px-4 text-right">
                          {pay.provider_key === 'binance_pay' && pay.status === 'pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const rec = await reconcileBinancePayment(pay.id);
                                setNotice(`Binance Pay status: ${rec.status}`);
                                await loadWebOverview();
                              }}
                              className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                            >
                              Reconcile Binance
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUBTAB 4: PROFILE, NOTIFICATION PREFS, API KEYS & ACCOUNT SOFT-DELETE */}
      {subTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <UserCog className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Profile &amp; Notification Preferences
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateOwnProfile({ full_name: profileName, notification_prefs: notifyPrefs });
                setNotice('Account profile and notification preferences updated.');
                await loadWebOverview();
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="space-y-2 pt-1">
                {(
                  [
                    ['billing', 'Billing, Invoice & Payment Alerts'],
                    ['security', 'Security Scan & Domain Verification Alerts'],
                    ['affiliates', 'Affiliate Commission & Payout Updates'],
                  ] as [string, string][]
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(notifyPrefs[key])}
                      onChange={(e) => setNotifyPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                      className="accent-blue-700"
                    />
                  </label>
                ))}
              </div>
              <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                Save Profile
              </button>
            </form>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Personal API Keys
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await createUserApiKey(newKeyName || 'API Key');
                setCreatedRawKey(res.raw_key);
                setCopiedKey(false);
                const list = await fetchUserApiKeys();
                setApiKeys(list.api_keys);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="API key label"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap">
                Generate Key
              </button>
            </form>

            {createdRawKey && (
              <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 space-y-1.5">
                <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                  Copy API Key Now (Shown Only Once):
                </div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] break-all">
                  <span>{createdRawKey}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(createdRawKey);
                      setCopiedKey(true);
                    }}
                    className="p-1.5 rounded border border-emerald-300 dark:border-emerald-700 shrink-0 cursor-pointer"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {apiKeys.length === 0 ? (
                <div className="py-3 text-slate-500">No personal API keys created yet.</div>
              ) : (
                apiKeys.map((k) => (
                  <div key={k.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{k.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {k.key_prefix}*** · {k.revoked_at ? 'Revoked' : 'Active'}
                      </div>
                    </div>
                    {!k.revoked_at && (
                      <button
                        type="button"
                        onClick={async () => {
                          await revokeUserApiKey(k.id);
                          setApiKeys((await fetchUserApiKeys()).api_keys);
                        }}
                        className="px-2.5 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {signedInUser.role !== 'admin' && (
            <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-sm font-bold text-red-700 dark:text-red-400">
                Close &amp; Soft-Delete Account
              </h2>
              <p className="text-slate-600 dark:text-slate-400">
                Deactivates login, revokes active sessions and API keys across Web &amp; Desktop, and preserves financial audit logs securely. Type your email <strong>{signedInUser.email}</strong> to confirm.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await deleteOwnAccount(deleteConfirmEmail);
                  onSignedOut();
                }}
                className="flex flex-wrap gap-3 items-center"
              >
                <input
                  type="email"
                  required
                  value={deleteConfirmEmail}
                  onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                  placeholder={signedInUser.email}
                  className="px-3 py-2 rounded-lg border border-red-300 dark:border-red-800 bg-slate-50 dark:bg-slate-950 w-64"
                />
                <button
                  type="submit"
                  disabled={deleteConfirmEmail.trim().toLowerCase() !== signedInUser.email.toLowerCase()}
                  className="px-4 py-2 font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-40 rounded-lg cursor-pointer"
                >
                  Delete My Account
                </button>
              </form>
            </section>
          )}
        </div>
      )}

      {/* Printable Invoice Modal */}
      {printableInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white text-slate-900 max-w-lg w-full rounded-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                {invoiceLogoUrl && (
                  <img src={invoiceLogoUrl} alt={brandName || 'Invoice Logo'} className="h-8 w-auto object-contain" />
                )}
                <div>
                  <div className="font-display font-bold text-base">{brandName || 'AJK CodeDoctor AI'}</div>
                  <div className="text-xs text-slate-500">Tax / SaaS Billing Invoice</div>
                </div>
              </div>
              <div className="text-right font-mono text-xs">
                <div className="font-bold">{printableInvoice.invoice_number}</div>
                <div className="text-slate-500">{printableInvoice.issued_at.slice(0, 10)}</div>
              </div>
            </div>

            <div className="text-xs space-y-1">
              <div>Billed To: <strong>{signedInUser.full_name}</strong> ({signedInUser.email})</div>
              <div>Status: <strong className="uppercase">{printableInvoice.status}</strong></div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-y border-slate-200 text-slate-500">
                  <th className="py-2 text-left">Description</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="py-2.5">{printableInvoice.plan_name} · {printableInvoice.duration_label}</td>
                  <td className="py-2.5 text-right tabular-nums">
                    {formatMoneyCents(printableInvoice.subtotal_cents ?? printableInvoice.total_cents, printableInvoice.currency)}
                  </td>
                </tr>
                {printableInvoice.discount_cents > 0 && (
                  <tr className="border-b border-slate-200 text-emerald-700">
                    <td className="py-2">Discounts Applied</td>
                    <td className="py-2 text-right tabular-nums">
                      -{formatMoneyCents(printableInvoice.discount_cents, printableInvoice.currency)}
                    </td>
                  </tr>
                )}
                <tr>
                  <td className="py-2.5 font-bold">Total</td>
                  <td className="py-2.5 text-right font-bold tabular-nums">
                    {formatMoneyCents(printableInvoice.total_cents, printableInvoice.currency)}
                  </td>
                </tr>
              </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => setPrintableInvoice(null)}
                className="px-3.5 py-2 text-xs border border-slate-300 rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

