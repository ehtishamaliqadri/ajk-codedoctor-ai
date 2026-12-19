/**
 * AJK CodeDoctor AI — Expanded Administrator Control Center Sections
 * Covers Analytics, Subscriptions, Pricing Rules, Payment Methods Builder, Binance Pay,
 * Invoices/Refunds/Expenses/Accounting, Affiliates/Payouts, Website Scanner/Domains,
 * Code Analyzers, Website Content, Branding/Logos, Email/SMTP, and Security Logs.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, RotateCcw, Send, Trash2, Upload } from 'lucide-react';
import type {
  AccountingOverview,
  AdminAnalyticsData,
  AffiliateSettingsRecord,
  BinancePayAdminConfig,
  BrandingPublicBundle,
  BrandingSlotKey,
  CouponRecord,
  EmailLogRecord,
  EmailSettingsAdmin,
  ExpenseRecord,
  InvoiceRecord,
  PaymentProviderRecord,
  SaasUser,
  SecurityEventRecord,
  SubscriptionPlan,
  UserSubscriptionRecord,
  WebsiteContentItem,
  WebsiteDomainRecord,
  WebsiteScanJobRecord,
} from '../../types';
import {
  deleteAdminCoupon,
  deleteAdminDomain,
  deleteAdminExpense,
  deleteAdminPaymentProvider,
  deleteAdminWebsiteContent,
  disableAdminMfa,
  enableAdminMfa,
  fetchAdminAccounting,
  fetchAdminAffiliates,
  fetchAdminAnalytics,
  fetchAdminBinancePay,
  fetchAdminBranding,
  fetchAdminEmailSettings,
  fetchAdminInvoices,
  fetchAdminPackages,
  fetchAdminSecurityEvents,
  fetchAdminSubscriptions,
  fetchAdminWebsiteContent,
  fetchAdminWebsiteScans,
  processAdminAffiliatePayout,
  reauthAdminSession,
  resetAdminBrandingSlot,
  saveAdminAffiliateSettings,
  saveAdminBinancePay,
  saveAdminBrandingMeta,
  saveAdminEmailSettings,
  saveAdminExpense,
  saveAdminPaymentProvider,
  saveAdminScannerSettings,
  saveAdminWebsiteContent,
  sendAdminTestEmail,
  setupAdminMfa,
  testAdminBinancePay,
  updateAdminAffiliate,
  updateAdminCommissionStatus,
  uploadAdminBrandingSlot,
} from '../../api';

export type ExtraAdminSectionId =
  | 'analytics'
  | 'subscriptions'
  | 'payment-methods'
  | 'binance-pay'
  | 'accounting'
  | 'affiliates'
  | 'website-scans'
  | 'code-scanner'
  | 'website-content'
  | 'branding'
  | 'email'
  | 'security-logs';

interface AdminSectionsExtraProps {
  section: ExtraAdminSectionId;
  coupons: CouponRecord[];
  providers: PaymentProviderRecord[];
  onRefreshCore: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  affiliateSubFocus?: 'all' | 'withdrawals';
  adminUser?: SaasUser | null;
  lastReauthAt?: string | null;
  onAdminSecurityChanged?: () => void;
}

function usd(cents: number, currency = 'USD'): string {
  return `${currency} $${(cents / 100).toFixed(2)}`;
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function AdminSectionsExtra({
  section,
  coupons,
  providers,
  onRefreshCore,
  onNotice,
  onError,
  affiliateSubFocus = 'all',
  adminUser,
  lastReauthAt,
  onAdminSecurityChanged,
}: AdminSectionsExtraProps) {
  const [loading, setLoading] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [mfaSetupData, setMfaSetupData] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [mfaTotpCode, setMfaTotpCode] = useState('');
  const [mfaDisablePassword, setMfaDisablePassword] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthTotpCode, setReauthTotpCode] = useState('');

  // Analytics
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  // Subscriptions
  const [subscriptions, setSubscriptions] = useState<UserSubscriptionRecord[]>([]);
  // Payment Method Builder
  const [pmForm, setPmForm] = useState<{
    provider_key: string;
    display_name: string;
    provider_type: PaymentProviderRecord['provider_type'];
    is_enabled: boolean;
    instructions_text: string;
    checkout_description: string;
    fee_type: 'none' | 'percent' | 'fixed';
    fee_value: number;
    min_amount_cents: number;
    max_amount_cents: number;
    currencies_csv: string;
    required_fields_csv: string;
  }>({
    provider_key: '',
    display_name: '',
    provider_type: 'custom_manual',
    is_enabled: true,
    instructions_text: '',
    checkout_description: '',
    fee_type: 'none',
    fee_value: 0,
    min_amount_cents: 100,
    max_amount_cents: 0,
    currencies_csv: 'USD',
    required_fields_csv: 'sender_account:Sender Account ID',
  });

  // Binance Pay
  const [bpConfig, setBpConfig] = useState<BinancePayAdminConfig | null>(null);
  const [bpForm, setBpForm] = useState({
    is_enabled: false,
    merchant_id: '',
    api_key: '',
    secret_key: '',
    certificate_sn: '',
    webhook_public_cert_pem: '',
    api_base_url: 'https://bpay.binanceapi.com',
    default_pay_currency: 'USDT',
    instructions_text: '',
  });

  // Accounting, Invoices, Expenses, Refunds
  const [accounting, setAccounting] = useState<AccountingOverview | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [refunds, setRefunds] = useState<Record<string, unknown>[]>([]);
  const [expForm, setExpForm] = useState({ title: '', category: 'Infrastructure', amount_cents: 2500, notes: '' });

  // Affiliates
  const [affData, setAffData] = useState<{
    affiliates: Record<string, unknown>[];
    settings: AffiliateSettingsRecord;
    commissions: Record<string, unknown>[];
    payouts: Record<string, unknown>[];
  } | null>(null);
  const [affPlans, setAffPlans] = useState<SubscriptionPlan[]>([]);
  const [payoutTxRefById, setPayoutTxRefById] = useState<Record<string, string>>({});
  const [payoutNoteById, setPayoutNoteById] = useState<Record<string, string>>({});
  const [affSettingsDraft, setAffSettingsDraft] = useState<{
    commission_type: 'percent' | 'fixed';
    default_first_rate: string;
    default_renewal_rate: string;
    recurring_enabled: boolean;
    allow_self_referral: boolean;
    hold_days: string;
    cookie_days: string;
    min: string;
    max: string;
    fee: string;
    per_plan_rates: Record<string, string>;
  }>({
    commission_type: 'percent',
    default_first_rate: '20',
    default_renewal_rate: '10',
    recurring_enabled: true,
    allow_self_referral: false,
    hold_days: '14',
    cookie_days: '30',
    min: '25.00',
    max: '0.00',
    fee: '0.00',
    per_plan_rates: {},
  });

  // Website Scans & Domains
  const [webScanData, setWebScanData] = useState<{
    jobs: WebsiteScanJobRecord[];
    domains: WebsiteDomainRecord[];
    settings: Record<string, unknown>;
  } | null>(null);

  // Website Content
  const [contentItems, setContentItems] = useState<WebsiteContentItem[]>([]);
  const [contentForm, setContentForm] = useState<{
    content_type: 'slider' | 'banner' | 'announcement' | 'faq';
    title: string;
    subtitle: string;
    cta_label: string;
    cta_url: string;
    placement: string;
    sort_order: number;
    is_active: boolean;
  }>({
    content_type: 'announcement',
    title: '',
    subtitle: '',
    cta_label: '',
    cta_url: '/pricing',
    placement: 'top_banner',
    sort_order: 1,
    is_active: true,
  });

  // Branding
  const [branding, setBranding] = useState<BrandingPublicBundle | null>(null);
  const [brandMeta, setBrandMeta] = useState({
    brand_name: 'AJK CodeDoctor AI',
    tagline: '',
    footer_copyright: '',
    primary_accent_hex: '#2563EB',
  });

  // Email / SMTP
  const [emailSettings, setEmailSettings] = useState<EmailSettingsAdmin | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailLogRecord[]>([]);
  const [emailPassInput, setEmailPassInput] = useState('');
  const [testRecipient, setTestRecipient] = useState('');

  // Security logs
  const [securityEvents, setSecurityEvents] = useState<SecurityEventRecord[]>([]);

  const loadSection = useCallback(async () => {
    setLoading(true);
    try {
      if (section === 'analytics') {
        setAnalytics(await fetchAdminAnalytics());
      } else if (section === 'subscriptions') {
        const res = await fetchAdminSubscriptions();
        setSubscriptions(res.subscriptions);
      } else if (section === 'binance-pay') {
        const res = await fetchAdminBinancePay();
        setBpConfig(res.config);
        setBpForm((prev) => ({
          ...prev,
          is_enabled: res.config.is_enabled,
          certificate_sn: res.config.certificate_sn,
          api_base_url: res.config.api_base_url,
          default_pay_currency: res.config.default_pay_currency,
          instructions_text: res.config.instructions_text,
        }));
      } else if (section === 'accounting') {
        const [acc, inv] = await Promise.all([fetchAdminAccounting(), fetchAdminInvoices()]);
        setAccounting(acc.accounting);
        setExpenses(acc.expenses);
        setRefunds(acc.refunds);
        setInvoices(inv.invoices);
      } else if (section === 'affiliates') {
        const [loadedAff, pkgRes] = await Promise.all([fetchAdminAffiliates(), fetchAdminPackages()]);
        setAffData(loadedAff);
        setAffPlans((pkgRes.plans || []).filter((p) => !p.is_free && !p.is_archived));
        const perPlanStr: Record<string, string> = {};
        for (const [k, v] of Object.entries(loadedAff.settings.per_plan_rates || {})) {
          perPlanStr[k] = String(v);
        }
        setAffSettingsDraft({
          commission_type: loadedAff.settings.commission_type === 'fixed' ? 'fixed' : 'percent',
          default_first_rate: String(loadedAff.settings.default_first_rate ?? 20),
          default_renewal_rate: String(loadedAff.settings.default_renewal_rate ?? 10),
          recurring_enabled: Boolean(loadedAff.settings.recurring_enabled),
          allow_self_referral: Boolean(loadedAff.settings.allow_self_referral),
          hold_days: String(loadedAff.settings.hold_days ?? 14),
          cookie_days: String(loadedAff.settings.cookie_days ?? 30),
          min: (Number(loadedAff.settings.min_payout_cents || 0) / 100).toFixed(2),
          max: (Number(loadedAff.settings.max_payout_cents || 0) / 100).toFixed(2),
          fee: (Number(loadedAff.settings.withdrawal_fee_cents || 0) / 100).toFixed(2),
          per_plan_rates: perPlanStr,
        });
      } else if (section === 'website-scans') {
        const res = await fetchAdminWebsiteScans();
        setWebScanData({ jobs: res.jobs, domains: res.domains, settings: res.settings });
      } else if (section === 'website-content') {
        const res = await fetchAdminWebsiteContent();
        setContentItems(res.items);
      } else if (section === 'branding') {
        const res = await fetchAdminBranding();
        setBranding(res.branding);
        setBrandMeta({
          brand_name: res.branding.brand_name,
          tagline: res.branding.tagline,
          footer_copyright: res.branding.footer_copyright,
          primary_accent_hex: res.branding.primary_accent_hex,
        });
      } else if (section === 'email') {
        const res = await fetchAdminEmailSettings();
        setEmailSettings(res.settings);
        setEmailLogs(res.logs);
      } else if (section === 'security-logs') {
        const res = await fetchAdminSecurityEvents();
        setSecurityEvents(res.events);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load section.');
    } finally {
      setLoading(false);
    }
  }, [section, onError]);

  useEffect(() => {
    void loadSection();
  }, [loadSection]);

  return (
    <div className="space-y-6 text-xs">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void loadSection()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Data
        </button>
      </div>

      {/* ANALYTICS */}
      {section === 'analytics' && analytics && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Verified Revenue', val: usd(analytics.accounting.completed_revenue_cents) },
              { label: 'Net Profit (After Refunds/Fees/Aff)', val: usd(analytics.accounting.net_profit_cents) },
              { label: 'Code Scans / Laravel', val: `${analytics.code_scanner.total_scans} / ${analytics.code_scanner.laravel_scans}` },
              { label: 'Website Scans / Avg Risk', val: `${analytics.website_scanner.total_website_scans} / ${analytics.website_scanner.average_risk_score}` },
              { label: 'Active / Suspended / Deleted Users', val: `${analytics.users_summary.active} / ${analytics.users_summary.suspended} / ${analytics.users_summary.deleted}` },
              { label: 'Verified Domains', val: String(analytics.website_scanner.verified_domains) },
              { label: 'Release Downloads (Failed)', val: `${analytics.downloads.total_downloads} (${analytics.downloads.failed_downloads})` },
              { label: 'AI Budget Today / Month', val: `${analytics.ai_budget.daily_used} / ${analytics.ai_budget.monthly_used}` },
            ].map((c) => (
              <div key={c.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-slate-500">{c.label}</div>
                <div className="font-display text-base font-bold mt-1 tabular-nums">{c.val}</div>
              </div>
            ))}
          </div>
          {coupons.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold">Coupon Performance ({coupons.length})</h3>
              <div className="space-y-2">
                {coupons.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded border border-slate-200 dark:border-slate-800">
                    <div>
                      <strong className="font-mono">{c.code}</strong> · {c.discount_value}
                      {c.discount_type === 'percent' ? '%' : '¢'} · {c.verified_redemptions ?? c.redemptions_count} redemptions ·{' '}
                      Revenue: {usd(c.revenue_generated_cents ?? 0)}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAdminCoupon(c.id);
                        onNotice(`Coupon ${c.code} deleted.`);
                        await onRefreshCore();
                      }}
                      className="text-red-600 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBSCRIPTIONS LEDGER */}
      {section === 'subscriptions' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
            All User Subscriptions ({subscriptions.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                  <th className="py-2.5 px-4">Subscriber</th>
                  <th className="py-2.5 px-4">Plan &amp; Duration</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Paid</th>
                  <th className="py-2.5 px-4">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {subscriptions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4">{s.user_email || s.user_id}</td>
                    <td className="py-2.5 px-4">{s.plan_name} · {s.duration_label}</td>
                    <td className="py-2.5 px-4 font-semibold">{s.status}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{usd(s.price_paid_cents, s.currency)}</td>
                    <td className="py-2.5 px-4 font-mono">{s.expires_at ? s.expires_at.slice(0, 10) : 'No expiry'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PAYMENT METHODS BUILDER */}
      {section === 'payment-methods' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const requiredFields = pmForm.required_fields_csv
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((pair) => {
                    const [key, label] = pair.split(':');
                    return { key: (key || 'reference').trim(), label: (label || key || 'Reference').trim(), required: true };
                  });
                await saveAdminPaymentProvider({
                  provider_key: pmForm.provider_key,
                  display_name: pmForm.display_name,
                  provider_type: pmForm.provider_type,
                  is_enabled: pmForm.is_enabled,
                  instructions_text: pmForm.instructions_text,
                  checkout_description: pmForm.checkout_description,
                  fee_type: pmForm.fee_type,
                  fee_value: Number(pmForm.fee_value),
                  min_amount_cents: Number(pmForm.min_amount_cents),
                  max_amount_cents: Number(pmForm.max_amount_cents),
                  currencies: pmForm.currencies_csv.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean),
                  required_fields: requiredFields,
                });
                onNotice(`Payment method "${pmForm.display_name}" saved.`);
                setPmForm({ ...pmForm, provider_key: '', display_name: '', instructions_text: '' });
                await onRefreshCore();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Unable to save payment method.');
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-bold">Payment Method Builder</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={pmForm.provider_key}
                onChange={(e) => setPmForm({ ...pmForm, provider_key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
                placeholder="Key (e.g. easypaisa_pk)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
              <input
                type="text"
                required
                value={pmForm.display_name}
                onChange={(e) => setPmForm({ ...pmForm, display_name: e.target.value })}
                placeholder="Display Name"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={pmForm.provider_type}
                onChange={(e) => setPmForm({ ...pmForm, provider_type: e.target.value as PaymentProviderRecord['provider_type'] })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="custom_manual">Custom Manual Method</option>
                <option value="manual_bank">Manual Bank Transfer</option>
                <option value="gateway">External Gateway / Webhook</option>
              </select>
              <select
                value={pmForm.fee_type}
                onChange={(e) => setPmForm({ ...pmForm, fee_type: e.target.value as 'none' | 'percent' | 'fixed' })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="none">No Gateway Fee</option>
                <option value="percent">Percent Fee (%)</option>
                <option value="fixed">Fixed Fee (cents)</option>
              </select>
              <input
                type="number"
                step="0.1"
                value={pmForm.fee_value}
                onChange={(e) => setPmForm({ ...pmForm, fee_value: Number(e.target.value) })}
                placeholder="Fee value"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
              <input
                type="text"
                value={pmForm.currencies_csv}
                onChange={(e) => setPmForm({ ...pmForm, currencies_csv: e.target.value })}
                placeholder="Currencies (USD,USDT)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <input
              type="text"
              value={pmForm.required_fields_csv}
              onChange={(e) => setPmForm({ ...pmForm, required_fields_csv: e.target.value })}
              placeholder="Required fields (key:Label,key2:Label 2)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <textarea
              rows={2}
              required
              value={pmForm.instructions_text}
              onChange={(e) => setPmForm({ ...pmForm, instructions_text: e.target.value })}
              placeholder="Checkout payment instructions shown to customer..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
              Save Payment Method
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {providers.map((p) => (
              <div key={p.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <strong className="text-sm">{p.display_name}</strong>
                    <div className="font-mono text-slate-500">
                      {p.provider_key} · {p.provider_type} · Fee: {p.fee_type} ({p.fee_value})
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await saveAdminPaymentProvider({ ...p, is_enabled: !p.is_enabled });
                        await onRefreshCore();
                      }}
                      className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                        p.is_enabled ? 'bg-emerald-700 text-white' : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    >
                      {p.is_enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    {!['manual_bank', 'binance_pay'].includes(p.provider_key) && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAdminPaymentProvider(p.id);
                          await onRefreshCore();
                        }}
                        className="p-1 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-slate-500">{p.instructions_text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BINANCE PAY */}
      {section === 'binance-pay' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await saveAdminBinancePay(bpForm);
              setBpConfig(res.config);
              onNotice('Binance Pay merchant configuration encrypted and saved.');
              await onRefreshCore();
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Unable to save Binance Pay config.');
            }
          }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold">Binance Pay Merchant API v3 Configuration</h3>
              <p className="text-slate-500">
                API keys, secrets, and webhook public certificates are encrypted server-side with AES-256-GCM and never echoed after save.
              </p>
            </div>
            {bpConfig && (
              <span className="font-mono text-slate-500">
                Key: {bpConfig.api_key_configured ? bpConfig.api_key_masked : 'Not Set'} · Cert:{' '}
                {bpConfig.webhook_cert_configured ? 'Configured' : 'Missing'}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={bpForm.merchant_id}
              onChange={(e) => setBpForm({ ...bpForm, merchant_id: e.target.value })}
              placeholder="Merchant ID (write-only update)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="password"
              value={bpForm.api_key}
              onChange={(e) => setBpForm({ ...bpForm, api_key: e.target.value })}
              placeholder="BinancePay-Certificate-API-Key"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="password"
              value={bpForm.secret_key}
              onChange={(e) => setBpForm({ ...bpForm, secret_key: e.target.value })}
              placeholder="Binance Pay Secret Key"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              value={bpForm.default_pay_currency}
              onChange={(e) => setBpForm({ ...bpForm, default_pay_currency: e.target.value.toUpperCase() })}
              placeholder="Default Currency (USDT)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="url"
              value={bpForm.api_base_url}
              onChange={(e) => setBpForm({ ...bpForm, api_base_url: e.target.value })}
              placeholder="https://bpay.binanceapi.com"
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <textarea
            rows={3}
            value={bpForm.webhook_public_cert_pem}
            onChange={(e) => setBpForm({ ...bpForm, webhook_public_cert_pem: e.target.value })}
            placeholder="Optional PEM RSA Public Certificate for /api/v1/webhooks/binance-pay signature verification"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
          />
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={bpForm.is_enabled} onChange={(e) => setBpForm({ ...bpForm, is_enabled: e.target.checked })} />
              Enable Binance Pay Checkout
            </label>
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
              Save Binance Pay Config
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await testAdminBinancePay();
                if (res.ok) onNotice(res.message);
                else onError(res.message);
              }}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Verify Merchant Credentials
            </button>
          </div>
        </form>
      )}

      {/* ACCOUNTING, EXPENSES, INVOICES & REFUNDS */}
      {section === 'accounting' && (
        <div className="space-y-6">
          {accounting && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Gross Revenue', val: usd(accounting.gross_revenue_cents) },
                { label: 'Refunds Total', val: usd(accounting.refunds_total_cents) },
                { label: 'Fees & Affiliate Commissions', val: `${usd(accounting.processing_fees_cents)} + ${usd(accounting.affiliate_commissions_cents)}` },
                { label: 'Operating Expenses', val: usd(accounting.expenses_total_cents) },
                { label: 'Net Platform Profit', val: usd(accounting.net_profit_cents) },
                { label: 'Pending Payments', val: usd(accounting.pending_payments_cents) },
                { label: 'AI Tokens Recorded', val: `${accounting.ai_prompt_tokens + accounting.ai_completion_tokens} (${accounting.ai_calls_success} calls)` },
                { label: 'Invoices / Refunds Count', val: `${invoices.length} / ${refunds.length}` },
              ].map((k) => (
                <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-slate-500">{k.label}</div>
                  <div className="font-display text-base font-bold mt-1 tabular-nums">{k.val}</div>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveAdminExpense(expForm);
              setExpForm({ title: '', category: 'Infrastructure', amount_cents: 2500, notes: '' });
              onNotice('Operating expense recorded.');
              await loadSection();
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap gap-3 items-center"
          >
            <strong className="w-full font-display text-sm">Record Operating / AI Provider Expense</strong>
            <input
              type="text"
              required
              value={expForm.title}
              onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
              placeholder="Expense description"
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="Infrastructure">Infrastructure</option>
              <option value="AI Provider">AI Provider</option>
              <option value="Marketing">Marketing</option>
              <option value="Operations">Operations</option>
            </select>
            <input
              type="number"
              required
              min="0"
              value={expForm.amount_cents}
              onChange={(e) => setExpForm({ ...expForm, amount_cents: Number(e.target.value) })}
              placeholder="Cents"
              className="w-28 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
            />
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
              Add Expense
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <h4 className="font-semibold">Recorded Expenses ({expenses.length})</h4>
              {expenses.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="font-medium">{ex.title}</span> <span className="text-slate-500">({ex.category})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums">{usd(ex.amount_cents, ex.currency)}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAdminExpense(ex.id);
                        await loadSection();
                      }}
                      className="text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <h4 className="font-semibold">Issued Invoices ({invoices.length})</h4>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.map((inv) => (
                  <div key={inv.id} className="py-1.5 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-semibold">{inv.invoice_number}</span> · {inv.user_email || inv.plan_name}
                    </div>
                    <span className="tabular-nums">
                      {usd(inv.total_cents, inv.currency)} · {inv.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AFFILIATES & PAYOUTS */}
      {section === 'affiliates' && affData && (
        <div className="space-y-6">
          {(() => {
            const payoutsBlock = (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-sm">
                      {affiliateSubFocus === 'withdrawals'
                        ? `Affiliate Withdrawal Queue (${affData.payouts.length})`
                        : `Payout Requests (${affData.payouts.length})`}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Separate from customer deposits &amp; subscription billing. Enter a real payment transaction reference before marking paid.
                    </p>
                  </div>
                  <div className="flex gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>Pending: <strong>{affData.payouts.filter((p) => ['requested', 'approved'].includes(String(p.status))).length}</strong></span>
                    <span>Paid: <strong>{affData.payouts.filter((p) => String(p.status) === 'paid').length}</strong></span>
                    <span>Rejected: <strong>{affData.payouts.filter((p) => String(p.status) === 'rejected').length}</strong></span>
                  </div>
                </div>
                {affData.payouts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">No affiliate withdrawal requests submitted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {affData.payouts.map((p) => {
                      const pid = String(p.id);
                      const status = String(p.status);
                      const isOpen = ['requested', 'approved'].includes(status);
                      let parsedDetails = '';
                      try {
                        const obj = JSON.parse(String(p.payout_details_json || '{}')) as Record<string, unknown>;
                        parsedDetails = Object.entries(obj)
                          .filter(([k, v]) => !k.startsWith('_') && String(v || '').trim().length > 0)
                          .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v)}`)
                          .join(' · ');
                      } catch {
                        parsedDetails = '';
                      }
                      const feeCents = Number(p.fee_cents || 0);
                      const netCents = Number(p.net_amount_cents || 0) || Math.max(0, Number(p.amount_cents || 0) - feeCents);
                      return (
                        <div key={pid} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <div>
                                <strong>{String(p.affiliate_email)}</strong> ·{' '}
                                <span className="font-semibold tabular-nums">{usd(Number(p.amount_cents))}</span>
                                {feeCents > 0 && (
                                  <span className="text-slate-500"> (Fee: {usd(feeCents)} · Net: {usd(netCents)})</span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Method: <span className="font-medium text-slate-700 dark:text-slate-300">{String(p.payout_method || 'bank_transfer')}</span>
                                {parsedDetails && ` · ${parsedDetails}`}
                              </div>
                              {(String(p.transaction_reference || '') || String(p.admin_notes || '')) && (
                                <div className="text-[11px] text-slate-500">
                                  {String(p.transaction_reference || '') && (
                                    <span>Tx Ref: <span className="font-mono text-slate-700 dark:text-slate-300">{String(p.transaction_reference)}</span></span>
                                  )}
                                  {String(p.admin_notes || '') && ` · Note: ${String(p.admin_notes)}`}
                                </div>
                              )}
                            </div>
                            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                              status === 'paid' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' :
                              status === 'approved' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' :
                              status === 'rejected' ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' :
                              'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}>
                              {status}
                            </span>
                          </div>
                          {isOpen && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                              <input
                                placeholder="Real transaction reference"
                                value={payoutTxRefById[pid] ?? String(p.transaction_reference || '')}
                                onChange={(e) => setPayoutTxRefById({ ...payoutTxRefById, [pid]: e.target.value })}
                                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                              />
                              <input
                                placeholder="Admin review notes"
                                value={payoutNoteById[pid] ?? String(p.admin_notes || '')}
                                onChange={(e) => setPayoutNoteById({ ...payoutNoteById, [pid]: e.target.value })}
                                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                              />
                              <div className="flex flex-wrap gap-1.5 lg:col-span-2">
                                {status === 'requested' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await processAdminAffiliatePayout(pid, 'approve', payoutTxRefById[pid] || '', payoutNoteById[pid] || 'Approved for payout');
                                        onNotice('Affiliate payout approved.');
                                        await loadSection();
                                      } catch (err) {
                                        onError(err instanceof Error ? err.message : 'Unable to approve payout.');
                                      }
                                    }}
                                    className="px-2.5 py-1 bg-blue-700 text-white rounded cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const txRef = (payoutTxRefById[pid] ?? String(p.transaction_reference || '')).trim();
                                    if (!txRef) {
                                      onError('Enter a real transaction reference before marking this payout as paid.');
                                      return;
                                    }
                                    try {
                                      await processAdminAffiliatePayout(pid, 'mark_paid', txRef, payoutNoteById[pid] || '');
                                      onNotice('Affiliate payout marked paid.');
                                      await loadSection();
                                    } catch (err) {
                                      onError(err instanceof Error ? err.message : 'Unable to mark payout paid.');
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-emerald-700 text-white rounded cursor-pointer"
                                >
                                  Mark Paid
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await processAdminAffiliatePayout(pid, 'reject', '', payoutNoteById[pid] || 'Rejected by admin');
                                      onNotice('Affiliate payout rejected.');
                                      await loadSection();
                                    } catch (err) {
                                      onError(err instanceof Error ? err.message : 'Unable to reject payout.');
                                    }
                                  }}
                                  className="px-2.5 py-1 border border-red-300 text-red-700 dark:text-red-400 rounded cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );

            return (
              <>
                {affiliateSubFocus === 'withdrawals' && payoutsBlock}

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold">Referral Commission &amp; Withdrawal Settings</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Configure per-referral and per-package commission rates, hold periods, and payout limits. Manage user withdrawal methods &amp; required form fields under Finance Gateways → Withdrawal Gateways.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-5 items-center text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={affData.settings.enabled}
                        onChange={async (e) => {
                          await saveAdminAffiliateSettings({ enabled: e.target.checked });
                          await loadSection();
                        }}
                      />
                      Program Enabled
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={affData.settings.auto_approve_affiliates}
                        onChange={async (e) => {
                          await saveAdminAffiliateSettings({ auto_approve_affiliates: e.target.checked });
                          await loadSection();
                        }}
                      />
                      Auto-Approve Partners
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={affSettingsDraft.recurring_enabled}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, recurring_enabled: e.target.checked })}
                      />
                      Recurring Renewal Commissions
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={affSettingsDraft.allow_self_referral}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, allow_self_referral: e.target.checked })}
                      />
                      Allow Self-Referral
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Commission Type</span>
                      <select
                        value={affSettingsDraft.commission_type}
                        onChange={(e) =>
                          setAffSettingsDraft({
                            ...affSettingsDraft,
                            commission_type: e.target.value === 'fixed' ? 'fixed' : 'percent',
                          })
                        }
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      >
                        <option value="percent">Percentage (%)</option>
                        <option value="fixed">Fixed Amount ($)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">
                        First Purchase ({affSettingsDraft.commission_type === 'fixed' ? '$' : '%'})
                      </span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max={affSettingsDraft.commission_type === 'fixed' ? '10000' : '100'}
                        value={affSettingsDraft.default_first_rate}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, default_first_rate: e.target.value })}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">
                        Renewal Rate ({affSettingsDraft.commission_type === 'fixed' ? '$' : '%'})
                      </span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max={affSettingsDraft.commission_type === 'fixed' ? '10000' : '100'}
                        value={affSettingsDraft.default_renewal_rate}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, default_renewal_rate: e.target.value })}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Hold Days</span>
                      <input
                        type="number"
                        min="0"
                        max="90"
                        value={affSettingsDraft.hold_days}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, hold_days: e.target.value })}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Min Withdrawal ($)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={affSettingsDraft.min}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, min: e.target.value })}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Max Withdrawal ($)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={affSettingsDraft.max}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, max: e.target.value })}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Global Fee ($)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={affSettingsDraft.fee}
                        onChange={(e) => setAffSettingsDraft({ ...affSettingsDraft, fee: e.target.value })}
                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      />
                    </label>
                  </div>

                  {affPlans.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Per-Package Commission Overrides (leave blank to use default {affSettingsDraft.default_first_rate}
                        {affSettingsDraft.commission_type === 'fixed' ? ' USD' : '%'})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                        {affPlans.map((plan) => (
                          <label key={plan.id} className="space-y-1 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                            <span className="text-[11px] font-medium block truncate">{plan.name}</span>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max={affSettingsDraft.commission_type === 'fixed' ? '10000' : '100'}
                              value={affSettingsDraft.per_plan_rates[plan.slug] ?? ''}
                              placeholder={`Default (${affSettingsDraft.default_first_rate})`}
                              onChange={(e) =>
                                setAffSettingsDraft({
                                  ...affSettingsDraft,
                                  per_plan_rates: {
                                    ...affSettingsDraft.per_plan_rates,
                                    [plan.slug]: e.target.value,
                                  },
                                })
                              }
                              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-500">
                      Cookie Attribution Window: <strong>{affSettingsDraft.cookie_days} days</strong> · Saving updates global rates &amp; per-package overrides immediately.
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const perPlanPayload: Record<string, number> = {};
                          for (const [slug, val] of Object.entries(affSettingsDraft.per_plan_rates)) {
                            if (String(val).trim() !== '' && Number.isFinite(Number(val))) {
                              perPlanPayload[slug] = Math.max(0, Number(val));
                            }
                          }
                          await saveAdminAffiliateSettings({
                            commission_type: affSettingsDraft.commission_type,
                            default_first_rate: Math.max(0, Number(affSettingsDraft.default_first_rate || 0)),
                            default_renewal_rate: Math.max(0, Number(affSettingsDraft.default_renewal_rate || 0)),
                            recurring_enabled: affSettingsDraft.recurring_enabled,
                            allow_self_referral: affSettingsDraft.allow_self_referral,
                            hold_days: Math.max(0, Math.round(Number(affSettingsDraft.hold_days || 0))),
                            cookie_days: Math.max(1, Math.round(Number(affSettingsDraft.cookie_days || 30))),
                            min_payout_cents: Math.round(Math.max(0, Number(affSettingsDraft.min || 0)) * 100),
                            max_payout_cents: Math.round(Math.max(0, Number(affSettingsDraft.max || 0)) * 100),
                            withdrawal_fee_cents: Math.round(Math.max(0, Number(affSettingsDraft.fee || 0)) * 100),
                            per_plan_rates: perPlanPayload,
                          });
                          onNotice('Referral commission rates, per-package overrides, and payout settings saved.');
                          await loadSection();
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Unable to save referral settings.');
                        }
                      }}
                      className="px-4 py-1.5 rounded bg-slate-900 dark:bg-blue-600 text-white font-semibold cursor-pointer"
                    >
                      Save Referral &amp; Payout Settings
                    </button>
                  </div>
                </div>

                {affiliateSubFocus !== 'withdrawals' && payoutsBlock}

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold">
                    Affiliate Partners ({affData.affiliates.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2 px-4">Partner</th>
                          <th className="py-2 px-4">Code</th>
                          <th className="py-2 px-4">Status</th>
                          <th className="py-2 px-4 text-right">Clicks / Signups</th>
                          <th className="py-2 px-4 text-right">Earned</th>
                          <th className="py-2 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {affData.affiliates.map((a) => (
                          <tr key={String(a.id)}>
                            <td className="py-2.5 px-4">{String(a.email)}</td>
                            <td className="py-2.5 px-4 font-mono">{String(a.referral_code)}</td>
                            <td className="py-2.5 px-4">{String(a.status)}</td>
                            <td className="py-2.5 px-4 text-right tabular-nums">
                              {String(a.clicks_count)} / {String(a.referrals_count)}
                            </td>
                            <td className="py-2.5 px-4 text-right tabular-nums">{usd(Number(a.total_earned_cents || 0))}</td>
                            <td className="py-2.5 px-4 text-right space-x-2">
                              {String(a.status) !== 'approved' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await updateAdminAffiliate(String(a.id), { status: 'approved' });
                                    await loadSection();
                                  }}
                                  className="px-2 py-1 bg-emerald-700 text-white rounded cursor-pointer"
                                >
                                  Approve
                                </button>
                              )}
                              {String(a.status) === 'approved' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await updateAdminAffiliate(String(a.id), { status: 'suspended' });
                                    await loadSection();
                                  }}
                                  className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                >
                                  Suspend
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <h4 className="font-semibold">Affiliate Commissions ({affData.commissions.length})</h4>
                  {affData.commissions.map((c) => (
                    <div key={String(c.id)} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="font-mono">{String(c.referral_code)}</span> · {usd(Number(c.commission_amount_cents))} ·{' '}
                        <strong>{String(c.status)}</strong>
                      </div>
                      {String(c.status) === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateAdminCommissionStatus(String(c.id), 'payable', 'Released early by admin');
                            await loadSection();
                          }}
                          className="px-2 py-1 bg-blue-700 text-white rounded cursor-pointer"
                        >
                          Make Payable
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* WEBSITE SCANS & DOMAINS */}
      {section === 'website-scans' && webScanData && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap gap-5 items-center">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(webScanData.settings.website_scanner_enabled)}
                onChange={async (e) => {
                  await saveAdminScannerSettings({ website_scanner_enabled: e.target.checked });
                  await loadSection();
                }}
              />
              Website Security Scanner Enabled
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(webScanData.settings.require_verification_for_deep)}
                onChange={async (e) => {
                  await saveAdminScannerSettings({ require_verification_for_deep: e.target.checked });
                  await loadSection();
                }}
              />
              Require Domain Verification for Deep Scan
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(webScanData.settings.allow_exposed_path_probe)}
                onChange={async (e) => {
                  await saveAdminScannerSettings({ allow_exposed_path_probe: e.target.checked });
                  await loadSection();
                }}
              />
              Allow Exposed Path Probing in Verified Mode
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <h4 className="font-semibold">Recent Website Scan Jobs ({webScanData.jobs.length})</h4>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {webScanData.jobs.map((j) => (
                  <div key={j.id} className="py-2 flex justify-between gap-2">
                    <div className="truncate">
                      <span className="font-mono font-semibold">{j.hostname}</span> · {j.user_email || j.user_id}
                    </div>
                    <div className="tabular-nums shrink-0">
                      {j.status} · Risk {j.risk_score}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <h4 className="font-semibold">Registered User Domains ({webScanData.domains.length})</h4>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {webScanData.domains.map((d) => (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{d.domain}</span> · {d.user_email || d.user_id} ({d.status})
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAdminDomain(d.id);
                        await loadSection();
                      }}
                      className="text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CODE SCANNER OVERVIEW */}
      {section === 'code-scanner' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-sm font-bold">Source-Code Security &amp; Architecture Analyzers</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { name: 'PHP Syntax & Static Analyzer', ext: '.php, .phtml', scope: 'Fatal syntax checks, dangerous sinks, eval/exec, SQL interpolation' },
              { name: 'Laravel Framework Analyzer', ext: 'composer.json, .env, routes', scope: 'APP_DEBUG exposure, key hygiene, CSRF/mass-assignment checks' },
              { name: 'JavaScript / TypeScript Analyzer', ext: '.js, .ts, .jsx, .tsx', scope: 'innerHTML/eval sinks, hardcoded tokens, unsafe postMessage' },
              { name: 'Python Security Analyzer', ext: '.py', scope: 'pickle/yaml.load, shell=True subprocess, hardcoded AWS/API secrets' },
              { name: 'HTML Security Analyzer', ext: '.html, .htm, .blade.php', scope: 'Inline script sinks, unsafe target=_blank, insecure form actions' },
              { name: 'CSS / Frontend Leak Analyzer', ext: '.css, .scss', scope: 'Insecure http:// asset/import loads, expression/url injection' },
              { name: 'Public Git Repo Scanner', ext: 'HTTPS GitHub/GitLab/Bitbucket', scope: 'SSRF-guarded archive download with per-file breakdown summary' },
            ].map((item) => (
              <div key={item.name} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-semibold">{item.name}</div>
                <div className="font-mono text-[11px] text-blue-700 dark:text-blue-400">{item.ext}</div>
                <div className="text-slate-500">{item.scope}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* WEBSITE CONTENT SLIDERS / BANNERS / ANNOUNCEMENTS */}
      {section === 'website-content' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveAdminWebsiteContent(contentForm);
              setContentForm({ ...contentForm, title: '', subtitle: '', cta_label: '' });
              onNotice('Website content item published.');
              await loadSection();
              await onRefreshCore();
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-bold">Manage Sliders, Banners, Announcements &amp; FAQs</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={contentForm.content_type}
                onChange={(e) => setContentForm({ ...contentForm, content_type: e.target.value as 'slider' | 'banner' | 'announcement' | 'faq' })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="announcement">Top Announcement</option>
                <option value="slider">Hero Slider</option>
                <option value="banner">Promotional Banner</option>
                <option value="faq">FAQ Entry</option>
              </select>
              <input
                type="text"
                required
                value={contentForm.title}
                onChange={(e) => setContentForm({ ...contentForm, title: e.target.value })}
                placeholder="Headline / Title"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={contentForm.cta_label}
                onChange={(e) => setContentForm({ ...contentForm, cta_label: e.target.value })}
                placeholder="Button Label (optional)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={contentForm.subtitle}
                onChange={(e) => setContentForm({ ...contentForm, subtitle: e.target.value })}
                placeholder="Subtitle / Description"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={contentForm.cta_url}
                onChange={(e) => setContentForm({ ...contentForm, cta_url: e.target.value })}
                placeholder="Target Path (e.g. /pricing)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
              Save Website Content
            </button>
          </form>

          <div className="space-y-2">
            {contentItems.map((it) => (
              <div key={it.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">
                    [{it.content_type.toUpperCase()}] {it.title}
                  </div>
                  <div className="text-slate-500">
                    {it.subtitle} {it.cta_label ? `· CTA: ${it.cta_label} -> ${it.cta_url}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await saveAdminWebsiteContent({ ...it, is_active: !it.is_active });
                      await loadSection();
                      await onRefreshCore();
                    }}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      it.is_active ? 'bg-emerald-700 text-white' : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  >
                    {it.is_active ? 'Active' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAdminWebsiteContent(it.id);
                      await loadSection();
                      await onRefreshCore();
                    }}
                    className="p-1 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BRANDING & DYNAMIC LOGOS */}
      {section === 'branding' && branding && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await saveAdminBrandingMeta(brandMeta);
              setBranding(res.branding);
              onNotice('Platform identity metadata updated across website, dashboard, and invoices.');
              await onRefreshCore();
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-bold">Global Brand Identity &amp; Footer Copyright</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={brandMeta.brand_name}
                onChange={(e) => setBrandMeta({ ...brandMeta, brand_name: e.target.value })}
                placeholder="Brand Name"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={brandMeta.tagline}
                onChange={(e) => setBrandMeta({ ...brandMeta, tagline: e.target.value })}
                placeholder="Tagline"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={brandMeta.primary_accent_hex}
                onChange={(e) => setBrandMeta({ ...brandMeta, primary_accent_hex: e.target.value })}
                placeholder="#2563EB"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <input
              type="text"
              value={brandMeta.footer_copyright}
              onChange={(e) => setBrandMeta({ ...brandMeta, footer_copyright: e.target.value })}
              placeholder="Footer Copyright"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
              Save Identity Settings
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(Object.keys(branding.slots) as BrandingSlotKey[]).map((key) => {
              const slot = branding.slots[key];
              return (
                <div key={key} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div>
                    <div className="font-semibold">{slot.label}</div>
                    <div className="text-[11px] text-slate-500">Recommended: {slot.recommended_size}</div>
                  </div>
                  <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center p-2 overflow-hidden">
                    <img src={slot.data_url} alt={slot.label} className="max-h-12 max-w-full object-contain" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                      <Upload className="w-3 h-3" /> Upload
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.svg,.ico"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await fileToDataUrl(file);
                            const res = await uploadAdminBrandingSlot(key, dataUrl);
                            setBranding(res.branding);
                            onNotice(`Updated ${slot.label}.`);
                            await onRefreshCore();
                          } catch (err) {
                            onError(err instanceof Error ? err.message : 'Invalid branding image.');
                          }
                        }}
                      />
                    </label>
                    {slot.is_custom && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await resetAdminBrandingSlot(key);
                          setBranding(res.branding);
                          await onRefreshCore();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* EMAIL & SMTP SETTINGS */}
      {section === 'email' && emailSettings && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await saveAdminEmailSettings({
                  enabled: emailSettings.enabled,
                  smtp_host: emailSettings.smtp_host,
                  smtp_port: emailSettings.smtp_port,
                  smtp_secure: emailSettings.smtp_secure,
                  smtp_user: emailSettings.smtp_user,
                  smtp_pass: emailPassInput || undefined,
                  from_name: emailSettings.from_name,
                  from_email: emailSettings.from_email,
                  reply_to: emailSettings.reply_to,
                });
                setEmailSettings(res.settings);
                setEmailPassInput('');
                onNotice('SMTP configuration saved securely.');
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to save SMTP settings.');
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <h3 className="font-display text-sm font-bold">SMTP &amp; Transactional Email Configuration</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={emailSettings.smtp_host}
                onChange={(e) => setEmailSettings({ ...emailSettings, smtp_host: e.target.value })}
                placeholder="SMTP Host (e.g. smtp.gmail.com)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="number"
                value={emailSettings.smtp_port}
                onChange={(e) => setEmailSettings({ ...emailSettings, smtp_port: Number(e.target.value) })}
                placeholder="Port (587 / 465)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
              <input
                type="text"
                value={emailSettings.smtp_user}
                onChange={(e) => setEmailSettings({ ...emailSettings, smtp_user: e.target.value })}
                placeholder="SMTP Username"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="password"
                value={emailPassInput}
                onChange={(e) => setEmailPassInput(e.target.value)}
                placeholder={emailSettings.smtp_pass_configured ? `Configured (${emailSettings.smtp_pass_masked})` : 'SMTP Password'}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="text"
                value={emailSettings.from_name}
                onChange={(e) => setEmailSettings({ ...emailSettings, from_name: e.target.value })}
                placeholder="Sender Name"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="email"
                value={emailSettings.from_email}
                onChange={(e) => setEmailSettings({ ...emailSettings, from_email: e.target.value })}
                placeholder="From Email"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailSettings.enabled}
                  onChange={(e) => setEmailSettings({ ...emailSettings, enabled: e.target.checked })}
                />
                Enable Outbound SMTP Dispatch
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailSettings.smtp_secure}
                  onChange={(e) => setEmailSettings({ ...emailSettings, smtp_secure: e.target.checked })}
                />
                Implicit TLS (Port 465)
              </label>
              <button type="submit" className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
                <Check className="w-3.5 h-3.5 inline mr-1" /> Save SMTP Config
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap gap-3 items-center">
            <input
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="Recipient email for live SMTP test"
              className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await sendAdminTestEmail(testRecipient);
                if (res.ok) onNotice(`Test email sent (${res.status}).`);
                else onError(res.error || `Test email status: ${res.status}`);
                await loadSection();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-slate-800 rounded-lg cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" /> Send Test Email
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
            <h4 className="font-semibold">Recent Email Dispatch Log ({emailLogs.length})</h4>
            <div className="max-h-60 overflow-y-auto font-mono space-y-1 text-slate-500">
              {emailLogs.map((l) => (
                <div key={l.id}>
                  {l.created_at} · {l.recipient} · {l.template_key} · <strong>{l.status}</strong> {l.error_message}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECURITY EVENTS & ADMIN MFA / REAUTH */}
      {section === 'security-logs' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold">Administrator TOTP 2FA</h3>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    adminUser?.admin_mfa_enabled
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {adminUser?.admin_mfa_enabled ? '2FA Enabled' : '2FA Not Enabled'}
                </span>
              </div>
              {adminUser?.last_login_ip && (
                <p className="text-[11px] text-slate-500">
                  Last Recorded Admin IP: <code className="font-mono">{adminUser.last_login_ip}</code>
                </p>
              )}

              {!adminUser?.admin_mfa_enabled ? (
                <div className="space-y-3">
                  {!mfaSetupData ? (
                    <button
                      type="button"
                      disabled={securityBusy}
                      onClick={async () => {
                        setSecurityBusy(true);
                        try {
                          const data = await setupAdminMfa();
                          setMfaSetupData(data);
                          onNotice('Authenticator secret generated. Scan or enter the secret in your authenticator app and confirm with a 6-digit code.');
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Unable to generate 2FA secret.');
                        } finally {
                          setSecurityBusy(false);
                        }
                      }}
                      className="px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      Generate TOTP 2FA Secret
                    </button>
                  ) : (
                    <div className="space-y-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] space-y-1">
                        <div className="font-semibold">Authenticator Secret (Base32):</div>
                        <div className="font-mono break-all select-all text-slate-900 dark:text-slate-100">{mfaSetupData.secret}</div>
                        <div className="font-semibold pt-1">Provisioning URI:</div>
                        <div className="font-mono break-all text-[10px] text-slate-500">{mfaSetupData.otpauth_uri}</div>
                      </div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setSecurityBusy(true);
                          try {
                            await enableAdminMfa(mfaTotpCode.trim());
                            setMfaSetupData(null);
                            setMfaTotpCode('');
                            onAdminSecurityChanged?.();
                            onNotice('Administrator TOTP 2FA is now enabled.');
                          } catch (err) {
                            onError(err instanceof Error ? err.message : 'Invalid TOTP verification code.');
                          } finally {
                            setSecurityBusy(false);
                          }
                        }}
                        className="flex flex-wrap gap-2"
                      >
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          maxLength={8}
                          value={mfaTotpCode}
                          onChange={(e) => setMfaTotpCode(e.target.value)}
                          placeholder="6-digit code"
                          className="w-36 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                        <button
                          type="submit"
                          disabled={securityBusy}
                          className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                        >
                          Verify &amp; Enable 2FA
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSecurityBusy(true);
                    try {
                      await disableAdminMfa(mfaDisablePassword, mfaDisableCode.trim());
                      setMfaDisablePassword('');
                      setMfaDisableCode('');
                      onAdminSecurityChanged?.();
                      onNotice('Administrator TOTP 2FA disabled.');
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Unable to disable 2FA.');
                    } finally {
                      setSecurityBusy(false);
                    }
                  }}
                  className="space-y-2.5"
                >
                  <p className="text-[11px] text-slate-500">
                    Confirm both your administrator password and a current authenticator code to disable 2FA.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      required
                      value={mfaDisablePassword}
                      onChange={(e) => setMfaDisablePassword(e.target.value)}
                      placeholder="Current password"
                      className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={8}
                      value={mfaDisableCode}
                      onChange={(e) => setMfaDisableCode(e.target.value)}
                      placeholder="6-digit TOTP"
                      className="w-32 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                    <button
                      type="submit"
                      disabled={securityBusy}
                      className="px-4 py-2 font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                    >
                      Disable 2FA
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold">Session Re-authentication</h3>
                <span className="text-[11px] text-slate-500 font-mono">
                  {lastReauthAt ? `Verified: ${new Date(lastReauthAt).toLocaleTimeString()}` : 'Not recently re-verified'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Sensitive archive operations (database restore, bulk history purge) require a password confirmation within the last 60 minutes.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSecurityBusy(true);
                  try {
                    await reauthAdminSession(reauthPassword, reauthTotpCode.trim() || undefined);
                    setReauthPassword('');
                    setReauthTotpCode('');
                    onAdminSecurityChanged?.();
                    onNotice('Administrator session re-authenticated for sensitive operations.');
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Session re-authentication failed.');
                  } finally {
                    setSecurityBusy(false);
                  }
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="password"
                  required
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Confirm admin password"
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                {adminUser?.admin_mfa_enabled && (
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={8}
                    value={reauthTotpCode}
                    onChange={(e) => setReauthTotpCode(e.target.value)}
                    placeholder="TOTP code"
                    className="w-32 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                )}
                <button
                  type="submit"
                  disabled={securityBusy}
                  className="px-4 py-2 font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Re-verify Session
                </button>
              </form>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Platform Security Events ({securityEvents.length})
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 font-mono">
              {securityEvents.map((ev) => (
                <div key={ev.id} className="p-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-bold">[{ev.severity}]</span> {ev.event_type} · {ev.target || 'system'}
                    {ev.user_email ? ` (${ev.user_email})` : ''}
                  </div>
                  <div className="text-slate-500">
                    {ev.ip_address} · {ev.created_at}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
