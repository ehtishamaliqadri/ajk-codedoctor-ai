/**
 * AJK CodeDoctor AI — Referral & Affiliate Marketing Portal + Separate Withdrawals System
 * Displays backend-configured per-referral & per-package commission rates, copyable referral link,
 * complete signup/purchase funnel & package-by-package earnings dashboard, and a dedicated
 * Withdrawals portal driven by Admin-configured withdrawal gateways and dynamic form requirements.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  DollarSign,
  Edit3,
  ExternalLink,
  Layers,
  Link2,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { AffiliateDashboardData, SaasUser } from '../types';
import type { FinanceGatewayRecord, GatewayFieldRecord } from '../expandedApi';
import {
  applyForAffiliateAccount,
  fetchAffiliateDashboard,
  requestAffiliatePayout,
  updateAffiliateReferralCode,
} from '../api';

interface AffiliatePortalProps {
  user: SaasUser | null;
  onRequireAuth?: () => void;
}

type PortalTab = 'overview' | 'withdrawals';
type ReferralStageFilter = 'all' | 'purchased' | 'account_created';

function money(cents: number, currency = 'USD'): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return `${currency} $${(safe / 100).toFixed(2)}`;
}

function formatRate(rate: number, type: 'percent' | 'fixed'): string {
  return type === 'fixed' ? `$${Number(rate || 0).toFixed(2)} flat` : `${Number(rate || 0)}%`;
}

function computePreview(gw: FinanceGatewayRecord, requestedBaseUsd: number, globalFeeUsd: number) {
  const amount = Math.max(0, Number(requestedBaseUsd || 0));
  const rate = gw.exchange_rate > 0 ? gw.exchange_rate : 1;
  const p = Math.min(8, Math.max(0, Math.floor(gw.decimal_precision ?? 2)));
  const factor = 10 ** p;
  const roundP = (v: number) => Math.round((v + Number.EPSILON) * factor) / factor;

  const grossUsd = amount;
  const afterGlobalUsd = Math.max(0, grossUsd - Math.max(0, globalFeeUsd));
  const convertedGw = gw.rate_direction === 'gateway_to_base' ? roundP(afterGlobalUsd / rate) : roundP(afterGlobalUsd * rate);
  const fixedFeeGw = gw.fee_fixed_enabled ? Math.max(0, Number(gw.fee_fixed_amount || 0)) : 0;
  const pctRate = gw.fee_percent_enabled ? Math.max(0, Number(gw.fee_percent_rate || 0)) : 0;
  const pctFeeGw = roundP((convertedGw * pctRate) / 100);
  const totalGwFee = roundP(fixedFeeGw + pctFeeGw);
  const estimatedNetGw = roundP(Math.max(0, convertedGw - totalGwFee));

  return {
    rate,
    convertedGw,
    totalGwFee,
    estimatedNetGw,
  };
}

export function AffiliatePortal({ user, onRequireAuth }: AffiliatePortalProps) {
  const [data, setData] = useState<AffiliateDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [stageFilter, setStageFilter] = useState<ReferralStageFilter>('all');

  // Enrollment form state
  const [preferredCode, setPreferredCode] = useState('');
  const [promoNotes, setPromoNotes] = useState('');

  // Dynamic Referral Code Editor State
  const [editingCustomCode, setEditingCustomCode] = useState(false);
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [customCodeBusy, setCustomCodeBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Auto-derived default username handle from current signed-in user
  const suggestedUsername = useMemo(() => {
    if (!user) return 'PARTNER';
    const cleanName = (user.full_name || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
    if (cleanName.length >= 3) return cleanName.slice(0, 20);
    const emailPrefix = (user.email || '').split('@')[0].replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
    return (emailPrefix || 'PARTNER').slice(0, 20);
  }, [user]);

  // Pre-fill preferred code with username if empty
  useEffect(() => {
    if (suggestedUsername && !preferredCode) {
      setPreferredCode(suggestedUsername);
    }
  }, [suggestedUsername]); // eslint-disable-line react-hooks/exhaustive-deps

  // Withdrawals tab state
  const [selectedGatewayId, setSelectedGatewayId] = useState<string>('');
  const [withdrawAmountUsd, setWithdrawAmountUsd] = useState<string>('');
  const [gatewayFields, setGatewayFields] = useState<Record<string, string>>({});
  const [legacyMethod, setLegacyMethod] = useState('bank_transfer');
  const [legacyAccount, setLegacyAccount] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAffiliateDashboard();
      setData(res);
      if (res.affiliate?.referral_code) {
        setCustomCodeInput(res.affiliate.referral_code);
      }
      const gateways = res.withdrawal_gateways || [];
      if (gateways.length > 0) {
        setSelectedGatewayId((prev) => {
          if (prev && gateways.some((g) => g.id === prev)) return prev;
          return gateways[0].id || '';
        });
      }
      if (res.stats) {
        const availUsd = Math.max(0, Number(res.stats.available_for_payout_cents || 0) / 100);
        setWithdrawAmountUsd((prev) => (prev === '' && availUsd > 0 ? availUsd.toFixed(2) : prev));
      }
      if (res.affiliate) {
        setLegacyMethod(res.affiliate.payout_method || 'bank_transfer');
        const details = res.affiliate.payout_details as Record<string, string>;
        if (details?.account) setLegacyAccount(String(details.account));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load referral portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadData();
  }, [user, loadData]);

  // Sync custom code input when affiliate data is refreshed
  useEffect(() => {
    if (data?.affiliate?.referral_code) {
      setCustomCodeInput(data.affiliate.referral_code);
    }
  }, [data?.affiliate?.referral_code]);

  const gateways = useMemo(() => data?.withdrawal_gateways || [], [data]);
  const selectedGateway = useMemo(
    () => gateways.find((g) => g.id === selectedGatewayId) || gateways[0] || null,
    [gateways, selectedGatewayId]
  );

  // Sync saved field defaults when switching gateway
  useEffect(() => {
    if (!selectedGateway) return;
    const saved = (data?.affiliate?.payout_details || {}) as Record<string, unknown>;
    const next: Record<string, string> = {};
    for (const f of selectedGateway.fields || []) {
      if (!f.is_enabled) continue;
      if (saved[f.field_key] !== undefined && saved[f.field_key] !== null) {
        next[f.field_key] = String(saved[f.field_key]);
      } else if (f.default_value) {
        next[f.field_key] = f.default_value;
      }
    }
    setGatewayFields(next);
  }, [selectedGateway?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
        <Share2 className="w-8 h-8 text-blue-600 mx-auto" />
        <h2 className="font-display text-lg font-bold">Referral &amp; Partner Program</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Sign in or register an account to access your referral link, track referred package sales, and withdraw earned commissions.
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

  // Auto-detect the live website domain/origin dynamically from where the page is currently open
  const detectedOrigin = typeof window !== 'undefined' && window.location.origin ? window.location.origin : (data?.detected_base_url || '');
  const activeReferralCode = data?.affiliate?.referral_code || '';
  const referralUrl = activeReferralCode ? `${detectedOrigin}/?ref=${encodeURIComponent(activeReferralCode)}` : '';
  const settings = data?.settings;
  const packageRates = data?.package_rates || [];
  const packageEarnings = data?.package_earnings || [];
  const stats = data?.stats;

  const activeFirstRate = Number(data?.affiliate?.first_commission_rate ?? settings?.default_first_rate ?? 20);
  const activeRenewalRate = Number(data?.affiliate?.renewal_commission_rate ?? settings?.default_renewal_rate ?? 10);
  const activeCommType = (data?.affiliate?.commission_type || settings?.commission_type || 'percent') === 'fixed' ? 'fixed' : 'percent';

  const handleActivateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await applyForAffiliateAccount({
        preferred_code: (preferredCode.trim() || suggestedUsername).toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
        payout_method: selectedGateway?.name || legacyMethod,
        payout_details: selectedGateway ? gatewayFields : legacyAccount.trim() ? { account: legacyAccount.trim() } : {},
        notes: promoNotes.trim() || undefined,
      });
      setData(res.dashboard);
      setNotice(
        res.dashboard.affiliate?.status === 'approved'
          ? 'Your referral link is ready. Share it to start earning commissions on every referred package sale.'
          : 'Partner request submitted and awaiting administrator approval.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to activate referral profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    const clean = customCodeInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (clean.length < 3) {
      setErrorMsg('Referral code must be at least 3 alphanumeric characters (letters, numbers, hyphens, or underscores).');
      return;
    }
    setCustomCodeBusy(true);
    try {
      const res = await updateAffiliateReferralCode(clean);
      setData(res.dashboard);
      setEditingCustomCode(false);
      setNotice(`Referral code successfully updated to "${res.referral_code}". Your live referral link has been updated!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update referral code.');
    } finally {
      setCustomCodeBusy(false);
    }
  };

  const handleFileForField = (fieldKey: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setGatewayFields((prev) => ({ ...prev, [fieldKey]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.stats || !settings) return;
    setErrorMsg(null);
    setNotice(null);

    const parsedUsd = Number(withdrawAmountUsd);
    if (!Number.isFinite(parsedUsd) || parsedUsd <= 0) {
      setErrorMsg('Please enter a valid withdrawal amount greater than zero.');
      return;
    }
    const requestedCents = Math.round(parsedUsd * 100);
    const minCents = Number(settings.min_payout_cents || 0);
    if (requestedCents < minCents) {
      setErrorMsg(`Minimum withdrawal threshold is ${money(minCents)}.`);
      return;
    }
    if (requestedCents > data.stats.available_for_payout_cents) {
      setErrorMsg(`Requested amount exceeds available balance (${money(data.stats.available_for_payout_cents)}).`);
      return;
    }

    if (selectedGateway) {
      if (selectedGateway.min_amount > 0 && parsedUsd < selectedGateway.min_amount) {
        setErrorMsg(`Minimum amount for ${selectedGateway.name} is $${selectedGateway.min_amount.toFixed(2)}.`);
        return;
      }
      if (selectedGateway.max_amount > 0 && parsedUsd > selectedGateway.max_amount) {
        setErrorMsg(`Maximum amount for ${selectedGateway.name} is $${selectedGateway.max_amount.toFixed(2)}.`);
        return;
      }
      for (const f of selectedGateway.fields || []) {
        if (!f.is_enabled || f.field_type === 'hidden') continue;
        const val = (gatewayFields[f.field_key] ?? '').trim();
        if (f.is_required && !val) {
          setErrorMsg(`Please complete the required withdrawal field: ${f.field_label}.`);
          return;
        }
      }
    } else if (!legacyAccount.trim()) {
      setErrorMsg('Please enter your payout account or wallet identifier.');
      return;
    }

    setBusy(true);
    try {
      const idemKey = `affpay_${selectedGateway?.id || legacyMethod}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await requestAffiliatePayout({
        gateway_id: selectedGateway?.id || undefined,
        payout_method: selectedGateway?.name || legacyMethod,
        payout_details: selectedGateway ? gatewayFields : { account: legacyAccount.trim() },
        amount_cents: requestedCents,
        idempotency_key: idemKey,
      });
      setData(res.dashboard);
      setWithdrawAmountUsd('');
      setNotice('Withdrawal request submitted and queued for administrator verification.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit withdrawal request.');
    } finally {
      setBusy(false);
    }
  };

  const filteredReferrals = (data?.referrals || []).filter((r) => {
    if (stageFilter === 'all') return true;
    const stage = r.stage || ((r.orders_count || 0) > 0 ? 'purchased' : 'account_created');
    return stage === stageFilter;
  });

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100';

  const renderDynamicField = (f: GatewayFieldRecord) => {
    const val = gatewayFields[f.field_key] ?? f.default_value ?? '';
    const acceptAttr = f.accepted_formats
      ? f.accepted_formats
          .split(',')
          .map((ext) => `.${ext.trim().replace(/^\./, '')}`)
          .join(',')
      : f.field_type === 'image' || f.field_type === 'screenshot'
        ? 'image/png,image/jpeg,image/webp,image/gif'
        : undefined;

    return (
      <div key={f.field_key} className={f.field_type === 'textarea' || f.field_type === 'message' ? 'md:col-span-2' : ''}>
        <label className="block font-medium mb-1 text-slate-800 dark:text-slate-200">
          {f.field_label} {f.is_required && <span className="text-red-500">*</span>}
        </label>
        {f.field_type === 'textarea' || f.field_type === 'message' ? (
          <textarea
            required={f.is_required}
            minLength={f.min_length ?? undefined}
            maxLength={f.max_length ?? undefined}
            placeholder={f.placeholder}
            value={val}
            onChange={(e) => setGatewayFields({ ...gatewayFields, [f.field_key]: e.target.value })}
            rows={3}
            className={inputCls}
          />
        ) : f.field_type === 'select' ? (
          <select
            required={f.is_required}
            value={val}
            onChange={(e) => setGatewayFields({ ...gatewayFields, [f.field_key]: e.target.value })}
            className={inputCls}
          >
            <option value="">{f.placeholder || 'Select an option...'}</option>
            {f.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : f.field_type === 'radio' ? (
          <div className="flex flex-wrap gap-3 py-1.5">
            {f.options.map((opt) => (
              <label key={opt} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name={f.field_key}
                  required={f.is_required}
                  checked={val === opt}
                  onChange={() => setGatewayFields({ ...gatewayFields, [f.field_key]: opt })}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        ) : f.field_type === 'checkbox' ? (
          <label className="inline-flex items-center gap-2 py-1.5 cursor-pointer">
            <input
              type="checkbox"
              required={f.is_required}
              checked={val === 'yes' || val === 'true'}
              onChange={(e) => setGatewayFields({ ...gatewayFields, [f.field_key]: e.target.checked ? 'yes' : '' })}
            />
            <span>{f.placeholder || f.field_label}</span>
          </label>
        ) : f.field_type === 'file' || f.field_type === 'image' || f.field_type === 'screenshot' ? (
          <input
            type="file"
            required={f.is_required && !val}
            accept={acceptAttr}
            onChange={(e) => handleFileForField(f.field_key, e)}
            className={inputCls}
          />
        ) : (
          <input
            required={f.is_required}
            type={
              f.field_type === 'number'
                ? 'number'
                : f.field_type === 'email'
                  ? 'email'
                  : f.field_type === 'url'
                    ? 'url'
                    : f.field_type === 'date'
                      ? 'date'
                      : f.field_type === 'datetime'
                        ? 'datetime-local'
                        : f.field_type === 'phone'
                          ? 'tel'
                          : f.field_type === 'password'
                            ? 'password'
                            : 'text'
            }
            minLength={f.min_length ?? undefined}
            maxLength={f.max_length ?? undefined}
            min={f.field_type === 'number' && f.min_value !== null ? f.min_value : undefined}
            max={f.field_type === 'number' && f.max_value !== null ? f.max_value : undefined}
            placeholder={f.placeholder}
            value={val}
            onChange={(e) => setGatewayFields({ ...gatewayFields, [f.field_key]: e.target.value })}
            className={inputCls}
          />
        )}
        {f.help_text && <p className="text-[11px] text-slate-500 mt-1">{f.help_text}</p>}
      </div>
    );
  };

  const globalFeeUsd = Number(settings?.withdrawal_fee_cents || 0) / 100;
  const preview = selectedGateway ? computePreview(selectedGateway, Number(withdrawAmountUsd || 0), globalFeeUsd) : null;

  return (
    <div className="space-y-6 text-xs">
      {/* Page Header + Dedicated Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            Refer &amp; Earn Program
          </h1>
          <p className="text-slate-500 mt-1">
            Share your referral link, monitor signups and package sales, and withdraw earnings through configured payout methods.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data?.enrolled && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                  activeTab === 'overview'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Referral Dashboard
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('withdrawals')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                  activeTab === 'withdrawals'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                Withdrawals
                {stats && stats.available_for_payout_cents > 0 && (
                  <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                    ({money(stats.available_for_payout_cents)})
                  </span>
                )}
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {data && !data.settings.enabled && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200">
          The referral partner program is currently paused by the platform administrator.
        </div>
      )}

      {/* Always-Visible Commission Summary & Referral Link Section */}
      {data && settings && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Active Referral Commission Structure
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Earn {formatRate(activeFirstRate, activeCommType)} on every referred package sale
                {settings.recurring_enabled ? ` · ${formatRate(activeRenewalRate, activeCommType)} on renewals` : ''}
              </h2>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Every time someone signs up using your link and buys a package, your commission is credited automatically.
                Minimum withdrawal threshold: <strong className="text-slate-900 dark:text-white">{money(settings.min_payout_cents)}</strong>
                {settings.hold_days > 0 ? ` · Clearance hold: ${settings.hold_days} days` : ' · Instant clearance'}.
              </p>
            </div>
            <div className="lg:col-span-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-[11px] text-slate-500">Per Sale Rate</div>
                <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {formatRate(activeFirstRate, activeCommType)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-[11px] text-slate-500">Renewal Rate</div>
                <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {settings.recurring_enabled ? formatRate(activeRenewalRate, activeCommType) : 'Off'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-[11px] text-slate-500">Min Payout</div>
                <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {money(settings.min_payout_cents)}
                </div>
              </div>
            </div>
          </div>

          {packageRates.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Package Commission Rates
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {packageRates.map((pr) => (
                  <div
                    key={pr.plan_id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{pr.plan_name}</span>
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-400 shrink-0">
                      {formatRate(pr.first_rate, pr.commission_type)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Shareable Referral Link Box (or 1-Click Activation if not yet enrolled) */}
          {data.enrolled && data.affiliate ? (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link2 className="w-4 h-4 text-blue-600" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Your Personal Referral Link</span>
                  <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
                    Code: {data.affiliate.referral_code}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    (Auto-detected Domain: <code className="font-mono text-slate-700 dark:text-slate-300">{detectedOrigin || 'Current Host'}</code>)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                      data.affiliate.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : data.affiliate.status === 'pending'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    {data.affiliate?.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCustomCode(!editingCustomCode);
                      setCustomCodeInput(activeReferralCode);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-slate-700 dark:text-slate-200"
                  >
                    <Edit3 className="w-3 h-3" />
                    {editingCustomCode ? 'Close Code Editor' : 'Customize Dynamic Code'}
                  </button>
                </div>
              </div>

              {/* Primary Referral Link Input & Copy/Open Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={referralUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="flex-1 min-w-[260px] px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-semibold text-blue-700 dark:text-blue-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(referralUrl);
                    setCopiedLink(true);
                    setNotice('Referral link copied to clipboard.');
                    setTimeout(() => setCopiedLink(false), 2500);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap transition-colors"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Copied Link!' : 'Copy Referral Link'}
                </button>
                <a
                  href={referralUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2.5 font-medium text-xs rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                  title="Test opening your referral link in a new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Test Link
                </a>
              </div>

              {/* Dynamic Referral Code Editor Card */}
              {editingCustomCode && (
                <form
                  onSubmit={handleUpdateReferralCode}
                  className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-blue-600" />
                      Set Your Dynamic Referral Code / Username Handle
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomCodeInput(suggestedUsername)}
                      className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Use My Username ({suggestedUsername})
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-8">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Referral Code / Alias (Letters, numbers, underscores, min 3 chars):
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={32}
                        value={customCodeInput}
                        onChange={(e) => setCustomCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                        placeholder={suggestedUsername}
                        className={`${inputCls} font-mono font-bold`}
                      />
                    </div>
                    <div className="sm:col-span-4 flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={customCodeBusy || customCodeInput.trim().toUpperCase() === activeReferralCode}
                        className="flex-1 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        {customCodeBusy ? 'Updating...' : 'Save Dynamic Code'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCustomCode(false);
                          setCustomCodeInput(activeReferralCode);
                        }}
                        className="px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1 font-mono">
                    <span>Live Link Preview:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {detectedOrigin}/?ref={encodeURIComponent(customCodeInput.trim().toUpperCase() || activeReferralCode)}
                    </span>
                  </div>
                </form>
              )}
            </div>
          ) : (
            data.settings.enabled && (
              <form
                onSubmit={handleActivateReferral}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-blue-600" />
                    Activate Your Referral Link
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Detected Base Domain: <code className="font-mono text-slate-700 dark:text-slate-300">{detectedOrigin || 'Current Site URL'}</code>
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-medium">Custom Code (defaults to username)</label>
                      <button
                        type="button"
                        onClick={() => setPreferredCode(suggestedUsername)}
                        className="text-[11px] text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        Reset ({suggestedUsername})
                      </button>
                    </div>
                    <input
                      type="text"
                      value={preferredCode}
                      onChange={(e) => setPreferredCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                      placeholder={suggestedUsername}
                      className={`${inputCls} font-mono font-bold`}
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">How will you share your link? (optional)</label>
                    <input
                      type="text"
                      value={promoNotes}
                      onChange={(e) => setPromoNotes(e.target.value)}
                      placeholder="YouTube, blog, client agencies, Discord"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      {busy ? 'Creating Referral Link...' : `Generate Link (?ref=${preferredCode || suggestedUsername})`}
                    </button>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  Your link will be: <strong className="text-slate-800 dark:text-slate-200">{detectedOrigin}/?ref={encodeURIComponent(preferredCode || suggestedUsername)}</strong>
                </div>
              </form>
            )
          )}
        </div>
      )}

      {/* TAB 1: REFERRAL DASHBOARD */}
      {data?.enrolled && data.affiliate && stats && activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Funnel Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Link Clicks</div>
              <div className="font-display text-xl font-bold mt-1 tabular-nums">{stats.clicks}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Total Referred</div>
              <div className="font-display text-xl font-bold mt-1 tabular-nums">{stats.signups}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Account Only</div>
              <div className="font-display text-xl font-bold mt-1 tabular-nums text-amber-700 dark:text-amber-400">
                {stats.account_only_count ?? Math.max(0, stats.signups - stats.conversions)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">No purchase yet</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Bought Package</div>
              <div className="font-display text-xl font-bold mt-1 tabular-nums text-emerald-700 dark:text-emerald-400">
                {stats.conversions}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{stats.conversion_rate_pct}% click conversion</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Total Earned</div>
              <div className="font-display text-xl font-bold mt-1 tabular-nums">
                {money(stats.total_earned_cents ?? stats.pending_cents + stats.payable_cents + stats.paid_cents)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Pending hold: {money(stats.pending_cents)}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="text-slate-500">Available Balance</div>
                <div className="font-display text-xl font-bold mt-1 tabular-nums text-blue-700 dark:text-blue-400">
                  {money(stats.available_for_payout_cents)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('withdrawals')}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Go to Withdrawals <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Package-by-Package Earnings Breakdown */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                Earnings by Package ({packageEarnings.length})
              </h3>
              <span className="text-[11px] text-slate-500">Breakdown of which packages your referred users bought</span>
            </div>
            {packageEarnings.length === 0 ? (
              <div className="p-5 text-slate-500">
                No package purchases recorded through your referral link yet. Share your referral link above to start tracking package commissions.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-4">Package</th>
                      <th className="py-2.5 px-4 text-right">Referred Buyers</th>
                      <th className="py-2.5 px-4 text-right">Orders</th>
                      <th className="py-2.5 px-4 text-right">Order Volume</th>
                      <th className="py-2.5 px-4 text-right">Your Commission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {packageEarnings.map((pe) => (
                      <tr key={pe.plan_id}>
                        <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">{pe.plan_name}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{pe.buyers_count}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{pe.sales_count}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{money(pe.gross_sales_cents)}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {money(pe.earned_cents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Referred Users Directory */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                Referred Users ({data.referrals.length})
              </h3>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 text-[11px]">
                {(
                  [
                    { id: 'all', label: `All (${data.referrals.length})` },
                    { id: 'purchased', label: `Bought Package (${stats.conversions})` },
                    { id: 'account_created', label: `Account Only (${stats.account_only_count ?? Math.max(0, data.referrals.length - stats.conversions)})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStageFilter(f.id)}
                    className={`px-2.5 py-1 rounded cursor-pointer font-medium ${
                      stageFilter === f.id
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {filteredReferrals.length === 0 ? (
              <div className="p-5 text-slate-500">No referred users match this filter yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-4">Referred User</th>
                      <th className="py-2.5 px-4">Joined</th>
                      <th className="py-2.5 px-4">Stage</th>
                      <th className="py-2.5 px-4">Packages Bought</th>
                      <th className="py-2.5 px-4 text-right">Your Commission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredReferrals.map((r) => {
                      const bought = r.stage === 'purchased' || (r.orders_count || 0) > 0;
                      return (
                        <tr key={r.id}>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900 dark:text-white">{r.referred_name || 'Member'}</div>
                            <div className="text-[11px] text-slate-500">{r.referred_email}</div>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-500">{r.created_at.slice(0, 10)}</td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                bought
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {bought ? 'Purchased Package' : 'Account Created Only'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                            {r.purchased_packages ? r.purchased_packages : <span className="text-slate-400">None yet</span>}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-semibold">
                            {money(r.total_earned_cents || 0)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Detailed Commission Ledger */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-bold">
              Commission Ledger ({data.commissions.length})
            </div>
            {data.commissions.length === 0 ? (
              <div className="p-5 text-slate-500">No commissions earned yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Referred User</th>
                      <th className="py-2.5 px-4">Package</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4 text-right">Order</th>
                      <th className="py-2.5 px-4 text-right">Rate</th>
                      <th className="py-2.5 px-4 text-right">Earned</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.commissions.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{c.created_at.slice(0, 10)}</td>
                        <td className="py-2.5 px-4">{c.referred_user_name || c.referred_user_email || '—'}</td>
                        <td className="py-2.5 px-4 font-medium">{c.plan_name || 'Subscription'}</td>
                        <td className="py-2.5 px-4 capitalize">{c.commission_kind.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{money(c.order_amount_cents, c.currency)}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums">{c.commission_rate}%</td>
                        <td className="py-2.5 px-4 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {money(c.commission_amount_cents, c.currency)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="capitalize font-semibold">{c.status}</span>
                          {c.status === 'pending' && c.hold_until && (
                            <span className="block text-[10px] text-slate-400">Clears {c.hold_until.slice(0, 10)}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SEPARATE DEDICATED WITHDRAWALS SYSTEM */}
      {data?.enrolled && data.affiliate && stats && settings && activeTab === 'withdrawals' && (
        <div className="space-y-6">
          {/* Payout Limits & Balances Bar */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Available to Withdraw</div>
              <div className="font-display text-lg font-bold mt-1 tabular-nums text-emerald-700 dark:text-emerald-400">
                {money(stats.available_for_payout_cents)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Pending Hold</div>
              <div className="font-display text-lg font-bold mt-1 tabular-nums">{money(stats.pending_cents)}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Minimum Withdrawal</div>
              <div className="font-display text-lg font-bold mt-1 tabular-nums">{money(settings.min_payout_cents)}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Max Single Payout</div>
              <div className="font-display text-lg font-bold mt-1 tabular-nums">
                {settings.max_payout_cents && settings.max_payout_cents > 0 ? money(settings.max_payout_cents) : 'No limit'}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Total Paid Out</div>
              <div className="font-display text-lg font-bold mt-1 tabular-nums">{money(stats.paid_cents)}</div>
            </div>
          </div>

          {/* Dynamic Admin-Configured Withdrawal Request Form */}
          <form
            onSubmit={handleWithdrawSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-base font-bold flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  Request Commission Withdrawal
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Select a withdrawal method below to view administrator requirements, payout limits, and required account fields.
                </p>
              </div>
              {Number(settings.withdrawal_fee_cents || 0) > 0 && (
                <span className="text-[11px] text-slate-500">
                  Global Withdrawal Fee: <strong>{money(Number(settings.withdrawal_fee_cents || 0))}</strong>
                </span>
              )}
            </div>

            {gateways.length > 0 ? (
              <>
                <div className="space-y-2">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">Available Withdrawal Methods</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {gateways.map((gw) => {
                      const active = selectedGateway?.id === gw.id;
                      const feeLabel =
                        gw.fee_fixed_enabled || gw.fee_percent_enabled
                          ? `${gw.fee_fixed_enabled ? `${gw.fee_fixed_amount} ${gw.currency_code}` : ''}${gw.fee_fixed_enabled && gw.fee_percent_enabled ? ' + ' : ''}${gw.fee_percent_enabled ? `${gw.fee_percent_rate}%` : ''}`
                          : 'No gateway fee';
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          onClick={() => setSelectedGatewayId(gw.id || '')}
                          className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 ring-1 ring-blue-600'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-slate-900 dark:text-white">{gw.name}</span>
                            <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400 font-semibold">
                              {gw.currency_code}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Region: {gw.country} · Limit: ${gw.min_amount.toFixed(0)}–${gw.max_amount.toFixed(0)} USD
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Rate: 1 {gw.base_currency} = {gw.exchange_rate} {gw.currency_code} · Fee: {feeLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedGateway && (
                  <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {/* Admin Instructions & Requirements Summary */}
                    <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-blue-600" />
                          Requirements for {selectedGateway.name}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                          Min: <strong>${Math.max(settings.min_payout_cents / 100, selectedGateway.min_amount).toFixed(2)} USD</strong> · Max:{' '}
                          <strong>${selectedGateway.max_amount.toFixed(2)} USD</strong>
                        </div>
                      </div>
                      {selectedGateway.fields.filter((f) => f.is_enabled && f.is_required).length > 0 && (
                        <div className="text-[11px] text-slate-700 dark:text-slate-300">
                          Required details:{' '}
                          <strong>
                            {selectedGateway.fields
                              .filter((f) => f.is_enabled && f.is_required)
                              .map((f) => f.field_label)
                              .join(', ')}
                          </strong>
                        </div>
                      )}
                      {selectedGateway.instructions_html_safe && (
                        <div
                          className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 border-t border-blue-200/70 dark:border-blue-900/60 pt-2 overflow-x-auto [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline"
                          dangerouslySetInnerHTML={{ __html: selectedGateway.instructions_html_safe }}
                        />
                      )}
                    </div>

                    {/* Amount & Live Conversion Preview */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                      <div>
                        <label className="block font-medium mb-1">
                          Withdrawal Amount ({selectedGateway.base_currency})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={Math.max(settings.min_payout_cents / 100, selectedGateway.min_amount)}
                          max={Math.min(stats.available_for_payout_cents / 100 || 999999, selectedGateway.max_amount)}
                          value={withdrawAmountUsd}
                          onChange={(e) => setWithdrawAmountUsd(e.target.value)}
                          placeholder={(stats.available_for_payout_cents / 100).toFixed(2)}
                          className={`${inputCls} tabular-nums font-semibold`}
                        />
                      </div>
                      {preview && (
                        <div className="md:col-span-2 grid grid-cols-3 gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 tabular-nums">
                          <div>
                            <div className="text-[10px] text-slate-500">Converted Amount</div>
                            <div className="font-semibold">
                              {preview.convertedGw} {selectedGateway.currency_code}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500">Gateway Fee</div>
                            <div className="font-semibold">
                              {preview.totalGwFee} {selectedGateway.currency_code}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500">Estimated Payout</div>
                            <div className="font-bold text-emerald-700 dark:text-emerald-400">
                              {preview.estimatedNetGw} {selectedGateway.currency_code}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Dynamic Admin-Configured Form Fields */}
                    {selectedGateway.fields.filter((f) => f.is_enabled && f.field_type !== 'hidden').length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {selectedGateway.fields
                          .filter((f) => f.is_enabled && f.field_type !== 'hidden')
                          .map(renderDynamicField)}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              /* Fallback if Admin hasn't created any Withdrawal Gateways yet */
              <div className="space-y-4">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                  Standard payout request mode is active. An administrator can add custom regional withdrawal methods and required fields under Finance Gateways → Withdrawal Gateways.
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium mb-1">Withdrawal Amount (USD)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={settings.min_payout_cents / 100}
                      max={stats.available_for_payout_cents / 100 || undefined}
                      value={withdrawAmountUsd}
                      onChange={(e) => setWithdrawAmountUsd(e.target.value)}
                      placeholder={(stats.available_for_payout_cents / 100).toFixed(2)}
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Payout Method</label>
                    <select
                      value={legacyMethod}
                      onChange={(e) => setLegacyMethod(e.target.value)}
                      className={inputCls}
                    >
                      <option value="bank_transfer">Bank Transfer (IBAN / Swift)</option>
                      <option value="binance_pay">Binance Pay ID / USDT</option>
                      <option value="usdt_trc20">USDT (TRC20 / ERC20)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Account / Wallet Details *</label>
                    <input
                      type="text"
                      required
                      value={legacyAccount}
                      onChange={(e) => setLegacyAccount(e.target.value)}
                      placeholder="IBAN, Binance Pay ID, or TRC20 Address"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-[11px] text-slate-500">
                {stats.available_for_payout_cents < settings.min_payout_cents
                  ? `You need ${money(settings.min_payout_cents - stats.available_for_payout_cents)} more in cleared commissions to reach the ${money(settings.min_payout_cents)} minimum payout.`
                  : `Ready to withdraw up to ${money(stats.available_for_payout_cents)}.`}
              </div>
              <button
                type="submit"
                disabled={busy || stats.available_for_payout_cents < settings.min_payout_cents || stats.available_for_payout_cents <= 0}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {busy ? 'Submitting Withdrawal...' : 'Submit Withdrawal Request'}
              </button>
            </div>
          </form>

          {/* Withdrawal History Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-bold">
              Withdrawal History ({data.payouts.length})
            </div>
            {data.payouts.length === 0 ? (
              <div className="p-5 text-slate-500">No withdrawal requests submitted yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Method</th>
                      <th className="py-2.5 px-4">Account Details</th>
                      <th className="py-2.5 px-4 text-right">Gross</th>
                      <th className="py-2.5 px-4 text-right">Fee</th>
                      <th className="py-2.5 px-4 text-right">Net Payout</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Reference / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.payouts.map((p) => {
                      const detailsObj = p.payout_details || {};
                      const detailsSummary = Object.entries(detailsObj)
                        .filter(([k, v]) => !k.startsWith('_') && String(v || '').trim().length > 0)
                        .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v).slice(0, 60)}`)
                        .join(' · ');
                      const feeCents = Number(p.fee_cents || 0);
                      const netCents = Number(p.net_amount_cents ?? Math.max(0, p.amount_cents - feeCents));
                      return (
                        <tr key={p.id}>
                          <td className="py-2.5 px-4 font-mono text-slate-500">{p.created_at.slice(0, 10)}</td>
                          <td className="py-2.5 px-4 font-medium">{p.payout_method}</td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 max-w-xs truncate">
                            {detailsSummary || '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{money(p.amount_cents, p.currency)}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-500">
                            {feeCents > 0 ? money(feeCents, p.currency) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-bold">
                            {money(netCents, p.currency)}
                          </td>
                          <td className="py-2.5 px-4 capitalize font-semibold">{p.status}</td>
                          <td className="py-2.5 px-4 text-[11px] text-slate-500">
                            {p.transaction_reference && <span className="font-mono text-slate-700 dark:text-slate-300">{p.transaction_reference}</span>}
                            {p.admin_notes && <span className="block">{p.admin_notes}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
