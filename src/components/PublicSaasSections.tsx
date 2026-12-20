/**
 * AJK CodeDoctor AI — Dynamic Public SaaS Sections (/pricing, /download, /login, /register)
 * Driven directly by /api/v1/* backend state without hardcoded pricing or fake release claims.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Laptop,
  Lock,
  Monitor,
  ShieldAlert,
  Tag,
  Terminal,
  UserPlus,
} from 'lucide-react';
import {
  confirmSaasPasswordReset,
  downloadDedicatedCliPackage,
  downloadDeveloperSourcePackage,
  downloadOsReleaseBinary,
  downloadReleaseBinary,
  fetchPublicPlans,
  fetchPublicReleases,
  loginSaasAccount,
  registerSaasAccount,
  requestSaasPasswordReset,
  verifySaasEmailToken,
} from '../api';
import type {
  BillingDuration,
  EffectiveEntitlements,
  PublicBootstrapConfig,
  SaasUser,
  SoftwareReleaseRecord,
  SubscriptionPlan,
} from '../types';

import { formatStorageBytes } from '../../shared/productIdentity';
import { ENTITLEMENT_DEFINITIONS } from '../../shared/entitlementRegistry';
import {
  RELEASE_SLOT_SPECS,
  type ReleaseArch,
  type ReleaseCategory,
} from '../../shared/releaseSlots';

function formatAllowedPlatformsLabel(platforms?: string[]): string {
  if (!platforms || platforms.length === 0 || platforms.includes('*')) return 'All Platforms';
  const labels: Record<string, string> = {
    windows: 'Windows',
    linux: 'Linux',
    macos: 'macOS',
    php_cli: 'PHP CLI',
    source_code: 'Source',
  };
  return platforms.map((p) => labels[p] || p).join(', ');
}

export function formatMoneyCents(cents: number, currency = 'USD'): string {
  const symbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency === 'PKR' ? 'PKR ' : '$';
  const amount = (cents / 100).toFixed(2);
  return `${symbol}${amount}`;
}

export function formatFileSize(bytes: number): string {
  return formatStorageBytes(bytes);
}

// --- Dynamic Public Pricing & Package Comparison Section ---

interface PublicPricingSectionProps {
  signedInUser: SaasUser | null;
  onSelectPlan: (planId: string, durationId: string) => void;
  onNavigate: (path: string) => void;
}

export function PublicPricingSection({ signedInUser, onSelectPlan, onNavigate }: PublicPricingSectionProps) {
  const [durations, setDurations] = useState<BillingDuration[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [currency, setCurrency] = useState('USD');
  const [subscriptionsEnabled, setSubscriptionsEnabled] = useState(true);
  const [selectedDurationId, setSelectedDurationId] = useState<string>('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [infraCeilings, setInfraCeilings] = useState<{
    server_max_upload_bytes: number;
    global_max_pages_per_audit: number;
    global_max_depth: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPlans = async (coupon?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchPublicPlans(coupon);
      setDurations(data.durations);
      setPlans(data.plans);
      setCurrency(data.currency);
      setSubscriptionsEnabled(data.subscriptions_enabled);
      setInfraCeilings(data.infrastructure_ceilings ?? null);
      if (data.durations.length > 0 && (!selectedDurationId || !data.durations.some((d) => d.id === selectedDurationId))) {
        const annual = data.durations.find((d) => d.months === 12) || data.durations[0];
        setSelectedDurationId(annual.id);
      }
      setAppliedCoupon(coupon?.trim().toUpperCase() || '');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load pricing plans.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const featureMatrix = useMemo(() => {
    const keys = new Map<string, { label: string; category: string; sort_order: number }>();
    const defMap = new Map(ENTITLEMENT_DEFINITIONS.map((d) => [d.key, d]));
    for (const plan of plans) {
      for (const f of plan.features) {
        if (!keys.has(f.feature_key)) {
          const def = defMap.get(f.feature_key);
          keys.set(f.feature_key, {
            label: def?.label || f.feature_label,
            category: def?.category || f.category,
            sort_order: def?.sort_order ?? f.sort_order ?? 999,
          });
        }
      }
    }
    return Array.from(keys.entries())
      .map(([key, meta]) => ({ key, ...meta }))
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [plans]);

  const ceilingDisclosures = useMemo(() => {
    if (!infraCeilings || plans.length === 0) return [];
    const notes: string[] = [];
    const serverMb = Math.round(infraCeilings.server_max_upload_bytes / (1024 * 1024));
    const hasHigherZip = plans.some((p) => {
      const f = p.features.find((x) => x.feature_key === 'max_zip_size_mb');
      if (!f) return false;
      return f.value_type === 'unlimited' || f.value_text === '-1' || Number(f.value_text) > serverMb;
    });
    if (hasHigherZip) {
      notes.push(
        `Current server upload ceiling is ${serverMb} MB per archive; higher package ZIP allowances are capped at ${serverMb} MB until the host operator raises AJK_SERVER_MAX_UPLOAD_MB.`
      );
    }
    const hasHigherPages = plans.some((p) => {
      const f = p.features.find((x) => x.feature_key === 'max_pages_per_audit');
      if (!f) return false;
      return f.value_type === 'unlimited' || f.value_text === '-1' || Number(f.value_text) > infraCeilings.global_max_pages_per_audit;
    });
    if (hasHigherPages) {
      notes.push(
        `Current SEO crawler safety ceiling is ${infraCeilings.global_max_pages_per_audit} pages/audit and depth ${infraCeilings.global_max_depth}.`
      );
    }
    return notes;
  }, [infraCeilings, plans]);

  const activeDuration = durations.find((d) => d.id === selectedDurationId) || durations[0] || null;

  return (
    <section className="space-y-8">
      {!subscriptionsEnabled && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-300">
          New subscription checkouts are temporarily paused by the administrator. Existing active plans remain active.
        </div>
      )}

      {/* Duration Segmented Bar & Optional Coupon Preview */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Billing Duration</div>
          <div className="grid grid-cols-3 sm:inline-flex sm:flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg w-full sm:w-auto">
            {durations.map((dur) => {
              const active = dur.id === (activeDuration?.id || '');
              return (
                <button
                  key={dur.id}
                  type="button"
                  onClick={() => setSelectedDurationId(dur.id)}
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 text-center cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {dur.label}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPlans(couponInput);
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0"
        >
          <div className="relative flex-1 sm:flex-initial">
            <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Coupon code (optional)"
              aria-label="Coupon code"
              className="pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 w-full sm:w-44"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            Preview Savings
          </button>
          {appliedCoupon && (
            <button
              type="button"
              onClick={() => {
                setCouponInput('');
                void loadPlans('');
              }}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {ceilingDisclosures.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-300 space-y-1">
          <div className="font-semibold">Hosting Infrastructure Notice</div>
          {ceilingDisclosures.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No public subscription packages are currently active. Sign in as administrator to publish packages.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {plans.map((plan) => {
            const pricingRow =
              plan.pricing.find((p) => p.duration_id === activeDuration?.id) || plan.pricing[0] || null;
            const computed = pricingRow?.computed;
            const hasDiscount = Boolean(computed && computed.total_discount_cents > 0);
            const highlightPlan = plan.slug === 'professional' || /popular/i.test(plan.badge_label || '');

            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-xl p-6 bg-white dark:bg-slate-900 border ${
                  highlightPlan
                    ? 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-4">
                  <div>
                    <div className="min-h-[1rem] text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                      {plan.badge_label || (plan.is_free ? 'Free Starter Tier' : 'Subscription Tier')}
                    </div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1.5">
                      {plan.name}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed min-h-[3rem]">
                      {plan.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                    {plan.is_free ? (
                      <div className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoneyCents(0, currency)}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400"> / always free</span>
                      </div>
                    ) : computed ? (
                      <>
                        {hasDiscount && (
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span className="line-through">{formatMoneyCents(computed.base_price_cents, currency)}</span>
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Save {formatMoneyCents(computed.total_discount_cents, currency)}
                            </span>
                          </div>
                        )}
                        <div className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatMoneyCents(computed.final_price_cents, currency)}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            {' '}
                            / {activeDuration?.months === 0 || plan.purchase_kind === 'one_time' ? 'One-Time' : activeDuration?.label || 'term'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {activeDuration?.months === 0 || plan.purchase_kind === 'one_time'
                            ? 'Lifetime access · No recurring renewal'
                            : `Effective ${formatMoneyCents(computed.effective_monthly_cents, currency)} / month`}
                          {pricingRow?.promo_label ? ` · ${pricingRow.promo_label}` : ''}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Not priced for {activeDuration?.label || 'this duration'}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{plan.purchase_kind === 'one_time' ? 'One-Time License' : 'Subscription'}</span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {plan.download_access_enabled === false
                          ? 'Web SaaS Only'
                          : `Platforms: ${formatAllowedPlatformsLabel(plan.allowed_platforms)}`}
                      </span>
                      {plan.max_release_version && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono">Up to v{plan.max_release_version}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <ul className="space-y-2 pt-2 text-xs text-slate-700 dark:text-slate-300">
                    {(() => {
                      const highlightKeys = [
                        'max_registered_websites',
                        'max_url_analyses_daily',
                        'max_php_projects',
                        'daily_scans_limit',
                        'max_seo_projects',
                        'max_pages_per_audit',
                        'max_crawl_depth',
                        'max_tracked_keywords',
                        'max_competitor_websites',
                        'ai_monthly_requests',
                        'max_report_history',
                      ];
                      const chosen = highlightKeys
                        .map((k) => plan.features.find((f) => f.feature_key === k))
                        .filter((x): x is NonNullable<typeof x> => Boolean(x));
                      const rows = chosen.length >= 6 ? chosen : plan.features.slice(0, 9);
                      return rows.map((f) => {
                        const val =
                          f.value_type === 'unlimited' || f.value_text === '-1'
                            ? 'Unlimited'
                            : f.value_type === 'boolean'
                              ? f.value_text === 'true'
                                ? 'Included'
                                : 'Not included'
                              : f.unit
                                ? `${f.value_text} ${f.unit}`
                                : f.value_text;
                        return (
                          <li key={f.feature_key} className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">{f.feature_label}</span>
                            <span className="font-medium tabular-nums text-slate-900 dark:text-white shrink-0">
                              {val}
                            </span>
                          </li>
                        );
                      });
                    })()}
                  </ul>
                </div>

                <div className="pt-5 mt-5 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={!plan.is_free && !computed}
                    onClick={() => {
                      if (signedInUser) {
                        onSelectPlan(plan.id, activeDuration?.id || '');
                      } else {
                        onNavigate('/register');
                      }
                    }}
                    className={`w-full py-2.5 px-4 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                      highlightPlan
                        ? 'bg-blue-700 hover:bg-blue-800 text-white'
                        : 'border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white'
                    }`}
                  >
                    {plan.is_free
                      ? signedInUser
                        ? 'Use Starter Plan'
                        : 'Create Free Account'
                      : signedInUser
                        ? 'Select Plan in Dashboard'
                        : 'Register & Choose Plan'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Feature Comparison Matrix */}
      {plans.length > 0 && featureMatrix.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Plan Limits &amp; Capabilities Comparison
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Displayed tiers reflect live administrator-configured packages, quotas, and AI allowances.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Capability / Quota</th>
                  {plans.map((p) => (
                    <th key={p.id} className="py-3 px-4 font-semibold text-slate-900 dark:text-white text-right">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {featureMatrix.map((row, idx) => {
                  const prevCat = idx > 0 ? featureMatrix[idx - 1].category : null;
                  const showCatHeader = row.category !== prevCat;
                  return (
                    <Fragment key={row.key}>
                      {showCatHeader && (
                        <tr className="bg-slate-100/70 dark:bg-slate-950/90">
                          <td
                            colSpan={plans.length + 1}
                            className="py-2 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                          >
                            {row.category}
                          </td>
                        </tr>
                      )}
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium">{row.label}</td>
                        {plans.map((p) => {
                          const feat = p.features.find((f) => f.feature_key === row.key);
                          let display = '—';
                          if (feat) {
                            if (feat.value_type === 'unlimited' || feat.value_text === '-1') display = 'Unlimited';
                            else if (feat.value_type === 'boolean') display = feat.value_text === 'true' ? 'Included' : 'No';
                            else display = feat.unit ? `${feat.value_text} ${feat.unit}` : feat.value_text;
                          }
                          return (
                            <td key={p.id} className="py-2.5 px-4 text-right tabular-nums text-slate-800 dark:text-slate-200">
                              {display}
                            </td>
                          );
                        })}
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

// --- Dynamic Public Software Release & Download Center ---

interface PublicDownloadsSectionProps {
  effectiveRepo: string;
  cloneSnippet: string;
  signedInUser: SaasUser | null;
  onNavigate: (path: string) => void;
}

type DesktopOsFilter = 'all' | 'windows' | 'linux' | 'macos';
type DesktopArchFilter = 'all' | 'x64' | 'arm64' | 'universal';

const DESKTOP_BINARY_SLOT_SPECS = RELEASE_SLOT_SPECS.filter(
  (spec) => spec.category === 'installer' || spec.category === 'portable_zip'
);

function detectVisitorOs(): 'windows' | 'macos' | 'linux' | null {
  if (typeof navigator === 'undefined') return null;
  const ua = `${navigator.platform || ''} ${navigator.userAgent || ''}`.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac') || ua.includes('darwin')) return 'macos';
  if (ua.includes('linux') || ua.includes('x11')) return 'linux';
  return null;
}

function formatReleaseDate(iso?: string): string {
  if (!iso) return 'Current';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

interface VerifiedArtifactCardItem {
  releaseId: string;
  version: string;
  releaseDate: string;
  slot: string;
  category: ReleaseCategory;
  os: 'windows' | 'macos' | 'linux';
  arch: ReleaseArch;
  label: string;
  formatBadge: string;
  installGuide: string;
  fileName: string;
  sha256: string;
  sizeBytes: number;
  kind: 'os-slot' | 'legacy-setup' | 'legacy-portable';
}

function collectVerifiedReleaseArtifacts(rel: SoftwareReleaseRecord): VerifiedArtifactCardItem[] {
  const items: VerifiedArtifactCardItem[] = [];
  const seenSlots = new Set<string>();
  const rDate = formatReleaseDate(rel.release_date || rel.updated_at || rel.created_at);

  for (const spec of DESKTOP_BINARY_SLOT_SPECS) {
    const art = rel.artifacts?.[spec.slot];
    if (art && art.available && art.enabled !== false && art.file_name && art.size_bytes > 0) {
      seenSlots.add(spec.slot);
      items.push({
        releaseId: rel.id,
        version: rel.version,
        releaseDate: rDate,
        slot: spec.slot,
        category: spec.category,
        os: spec.os as 'windows' | 'macos' | 'linux',
        arch: spec.arch,
        label: spec.label,
        formatBadge: spec.format,
        installGuide: spec.installGuide,
        fileName: art.file_name,
        sha256: art.sha256,
        sizeBytes: art.size_bytes,
        kind: 'os-slot',
      });
    }
  }

  if (rel.setup_available && rel.setup_file_name && rel.setup_size_bytes > 0 && !seenSlots.has('windows_setup')) {
    items.push({
      releaseId: rel.id,
      version: rel.version,
      releaseDate: rDate,
      slot: 'setup',
      category: 'installer',
      os: 'windows',
      arch: 'x64',
      label: 'Windows Installer (x64)',
      formatBadge: rel.setup_file_name.toLowerCase().endsWith('.msi') ? '.msi' : 'NSIS .exe',
      installGuide: 'Double-click the .exe installer, follow the setup wizard, and launch AJK CodeDoctor AI.',
      fileName: rel.setup_file_name,
      sha256: rel.setup_sha256,
      sizeBytes: rel.setup_size_bytes,
      kind: 'legacy-setup',
    });
  }

  if (rel.portable_available && rel.portable_file_name && rel.portable_size_bytes > 0 && !seenSlots.has('windows_portable')) {
    items.push({
      releaseId: rel.id,
      version: rel.version,
      releaseDate: rDate,
      slot: 'portable',
      category: 'portable_zip',
      os: 'windows',
      arch: 'x64',
      label: 'Windows Portable Package (x64)',
      formatBadge: rel.portable_file_name.toLowerCase().endsWith('.exe') ? 'Portable .exe' : 'Portable .zip',
      installGuide: 'Extract the ZIP folder (keeping resources/ intact) and run AJK CodeDoctor AI.exe.',
      fileName: rel.portable_file_name,
      sha256: rel.portable_sha256,
      sizeBytes: rel.portable_size_bytes,
      kind: 'legacy-portable',
    });
  }

  return items;
}

export function PublicDownloadsSection({
  effectiveRepo,
  cloneSnippet,
  signedInUser,
  onNavigate,
}: PublicDownloadsSectionProps) {
  const [downloadsEnabled, setDownloadsEnabled] = useState(true);
  const [releases, setReleases] = useState<SoftwareReleaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [activeDownloadKey, setActiveDownloadKey] = useState<string | null>(null);
  const [selectedOs, setSelectedOs] = useState<DesktopOsFilter>('all');
  const [selectedArch, setSelectedArch] = useState<DesktopArchFilter>('all');
  const visitorOs = useMemo(() => detectVisitorOs(), []);

  useEffect(() => {
    void fetchPublicReleases()
      .then((res) => {
        setDownloadsEnabled(res.downloads_enabled);
        setReleases(res.releases);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleArtifactDownload = async (rel: SoftwareReleaseRecord, item: VerifiedArtifactCardItem) => {
    const key = `${rel.id}-${item.slot}`;
    setDownloadError(null);
    setActiveDownloadKey(key);
    try {
      if (item.kind === 'legacy-setup') {
        await downloadReleaseBinary(rel.id, 'setup', item.fileName);
      } else if (item.kind === 'legacy-portable') {
        await downloadReleaseBinary(rel.id, 'portable', item.fileName);
      } else {
        await downloadOsReleaseBinary(rel.id, item.slot, item.fileName);
      }
    } catch (err: unknown) {
      setDownloadError(err instanceof Error ? err.message : 'Download denied.');
    } finally {
      setActiveDownloadKey((prev) => (prev === key ? null : prev));
    }
  };

  const handleStaticArchiveDownload = async (kind: 'php-cli' | 'source-code') => {
    setDownloadError(null);
    setActiveDownloadKey(kind);
    try {
      if (kind === 'php-cli') {
        await downloadDedicatedCliPackage();
      } else {
        await downloadDeveloperSourcePackage();
      }
    } catch (err: unknown) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setActiveDownloadKey((prev) => (prev === kind ? null : prev));
    }
  };

  const allVerifiedItems = useMemo(
    () => releases.flatMap((rel) => collectVerifiedReleaseArtifacts(rel)),
    [releases]
  );

  const filterArtifact = (item: VerifiedArtifactCardItem) => {
    if (selectedOs !== 'all' && item.os !== selectedOs) return false;
    if (selectedArch !== 'all' && item.arch !== selectedArch && item.arch !== 'universal') return false;
    return true;
  };

  const osCounts = useMemo(
    () => ({
      all: allVerifiedItems.length,
      windows: allVerifiedItems.filter((i) => i.os === 'windows').length,
      linux: allVerifiedItems.filter((i) => i.os === 'linux').length,
      macos: allVerifiedItems.filter((i) => i.os === 'macos').length,
    }),
    [allVerifiedItems]
  );

  if (!downloadsEnabled) {
    return (
      <section className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-6 text-sm text-amber-900 dark:text-amber-300">
        Software downloads are currently disabled by the platform administrator.
      </section>
    );
  }

  const renderArtifactCard = (rel: SoftwareReleaseRecord, item: VerifiedArtifactCardItem) => {
    const dlKey = `${rel.id}-${item.slot}`;
    const isBusy = activeDownloadKey === dlKey;
    return (
      <div
        key={dlKey}
        className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 flex flex-col justify-between"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Laptop className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
              {item.label}
            </span>
            <span className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400 shrink-0">
              {item.formatBadge}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Size: {formatFileSize(item.sizeBytes)}</span>
            <span>{item.arch.toUpperCase()} · {item.releaseDate}</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {item.installGuide}
          </p>
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-400">
            <span className="truncate" title={item.sha256}>
              SHA-256: {item.sha256}
            </span>
            <button
              type="button"
              onClick={() => void copyText(dlKey, item.sha256)}
              aria-label={`Copy ${item.fileName} SHA-256`}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            >
              {copiedKey === dlKey ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleArtifactDownload(rel, item)}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer w-full justify-center"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isBusy ? 'Preparing download...' : `Download ${item.fileName}`}</span>
        </button>
      </div>
    );
  };

  return (
    <section className="space-y-6">
      {downloadError && (
        <div className="p-4 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
          <span>{downloadError}</span>
          {!signedInUser && (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-lg shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      )}

      {/* OS & Architecture Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Monitor className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>Software Distribution Center</span>
              {visitorOs && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Detected OS: {visitorOs === 'macos' ? 'macOS' : visitorOs === 'windows' ? 'Windows' : 'Linux'}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{releases.length} published desktop release{releases.length === 1 ? '' : 's'}</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Verified Desktop Releases, Portable Archives, CLI Engine &amp; Source
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Every package category is separated below. Desktop installers and portable ZIPs only appear once their compiled binary artifact has been uploaded and SHA-256 verified on this server.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <a
              href="/release-notes"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/release-notes');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              Release Notes
            </a>
            <a
              href="/changelog"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/changelog');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              Changelog
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            {([
              ['all', `All OS (${osCounts.all})`],
              ['windows', `Windows (${osCounts.windows})`],
              ['linux', `Linux (${osCounts.linux})`],
              ['macos', `macOS (${osCounts.macos})`],
            ] as [DesktopOsFilter, string][]).map(([osKey, label]) => (
              <button
                key={osKey}
                type="button"
                onClick={() => setSelectedOs(osKey)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  selectedOs === osKey
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            {([
              ['all', 'All Arch'],
              ['x64', 'x64'],
              ['arm64', 'ARM64'],
              ['universal', 'Universal'],
            ] as [DesktopArchFilter, string][]).map(([archKey, label]) => (
              <button
                key={archKey}
                type="button"
                onClick={() => setSelectedArch(archKey)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  selectedArch === archKey
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category 1: Desktop Installers */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            1. Desktop Installers
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Native installation packages: Windows NSIS <code className="font-mono">.exe</code> &amp; <code className="font-mono">.msi</code>, Linux <code className="font-mono">.AppImage</code>, <code className="font-mono">.deb</code>, <code className="font-mono">.rpm</code>, and macOS <code className="font-mono">.dmg</code> &amp; <code className="font-mono">.pkg</code> (Intel &amp; Apple Silicon).
          </p>
        </div>

        {loading ? (
          <div className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 animate-pulse" />
        ) : releases.length === 0 ? (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-400">
            No desktop releases are currently published on this server. Administrators can publish installers in Admin &rarr; Releases or via the automated GitHub Actions build workflow.
          </div>
        ) : (
          <div className="space-y-4">
            {releases.map((rel) => {
              const allRelItems = collectVerifiedReleaseArtifacts(rel);
              const installers = allRelItems.filter((i) => i.category === 'installer' && filterArtifact(i));
              const unbuiltOsList = (['windows', 'linux', 'macos'] as const).filter(
                (osKey) =>
                  (selectedOs === 'all' || selectedOs === osKey) &&
                  !allRelItems.some((i) => i.category === 'installer' && i.os === osKey)
              );

              return (
                <div key={`inst-${rel.id}`} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">v{rel.version}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-900 dark:text-white">{rel.title}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatReleaseDate(rel.release_date || rel.updated_at || rel.created_at)}</span>
                      {rel.is_latest && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">Latest</span>
                        </>
                      )}
                    </div>
                    <span className="text-slate-500 dark:text-slate-400">
                      {rel.access_level === 'public'
                        ? 'Public Download'
                        : rel.access_level === 'login'
                          ? 'Signed-in Account Required'
                          : `Paid Plan Required${rel.min_plan_slug ? ` (${rel.min_plan_slug})` : ''}`}
                    </span>
                  </div>

                  {installers.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {installers.map((item) => renderArtifactCard(rel, item))}
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-400">
                      No native installer binary is currently built or enabled on this server for the selected OS/architecture filter.
                    </div>
                  )}

                  {unbuiltOsList.length > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Unbuilt / unavailable on this host:{' '}
                      {unbuiltOsList.map((osKey, idx) => (
                        <span key={osKey}>
                          {idx > 0 ? ' · ' : ''}
                          {osKey === 'windows' ? 'Windows (.exe/.msi)' : osKey === 'linux' ? 'Linux (.AppImage/.deb/.rpm)' : 'macOS (.dmg/.pkg)'}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Category 2: Desktop Portable ZIP Packages */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            2. Desktop Portable ZIP &amp; Archive Packages
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Self-contained runnable desktop application distributions containing the compiled Electron runtime (<code className="font-mono">resources/app.asar</code>, binary executable, and OS README). Completely separate from PHP CLI and developer source archives.
          </p>
        </div>

        {loading ? (
          <div className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 animate-pulse" />
        ) : (
          <div className="space-y-4">
            {releases.length === 0 ? (
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-400">
                No portable desktop ZIP packages are currently published on this server.
              </div>
            ) : (
              releases.map((rel) => {
                const portables = collectVerifiedReleaseArtifacts(rel).filter(
                  (i) => i.category === 'portable_zip' && filterArtifact(i)
                );
                return (
                  <div key={`port-${rel.id}`} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">v{rel.version}</span>
                      <span aria-hidden="true"> · </span>
                      <span>Portable Electron Packages</span>
                    </div>
                    {portables.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {portables.map((item) => renderArtifactCard(rel, item))}
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-400">
                        No portable desktop ZIP is currently published for the selected OS/architecture filter on v{rel.version}.
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Categories 3 & 4: PHP 8.2+ CLI Engine Package & Developer Source Code Package */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-2.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              3. PHP 8.2+ CLI Engine Package
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Dedicated server-side &amp; command-line PHP diagnostic bundle containing <code className="font-mono">cli.php</code>, scanners, <code className="font-mono">composer.json</code>, <code className="font-mono">composer.lock</code>, <code className="font-mono">INSTALL_PHP_CLI.md</code>, and the standalone PHP web dashboard. Requires PHP 8.2+ (not a Windows desktop <code className="font-mono">.exe</code>).
            </p>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              cd AJK-CodeDoctor-AI &amp;&amp; composer install &amp;&amp; php cli.php scan /path/to/project
            </div>
          </div>
          <button
            type="button"
            disabled={activeDownloadKey === 'php-cli'}
            onClick={() => void handleStaticArchiveDownload('php-cli')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            {activeDownloadKey === 'php-cli'
              ? 'Packaging PHP CLI...'
              : 'Download AJK-CodeDoctor-AI-PHP-CLI-0.1.0.zip'}
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-2.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              4. Developer Source Code Package
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Full reproducible platform source archive (Express API, React/TypeScript frontend, Electron desktop source, PHP CLI, and shared-hosting deployment kit). Automatically strips <code className="font-mono">.env*</code> secrets, <code className="font-mono">node_modules/</code>, compiled artifacts, and local databases.
            </p>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              npm ci &amp;&amp; npm run build &amp;&amp; npm start
            </div>
          </div>
          <button
            type="button"
            disabled={activeDownloadKey === 'source-code'}
            onClick={() => void handleStaticArchiveDownload('source-code')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            {activeDownloadKey === 'source-code'
              ? 'Packaging Source Archive...'
              : 'Download AJK-CodeDoctor-AI-Developer-Source-0.1.0.zip'}
          </button>
        </div>
      </div>

      {/* Verified Desktop SHA-256 Checksums */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="font-display text-lg font-semibold">Verified Desktop SHA-256 Checksums</h2>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Verify downloaded desktop installers and portable archives using{' '}
          <code className="font-mono">Get-FileHash</code> (Windows PowerShell),{' '}
          <code className="font-mono">sha256sum</code> (Linux), or <code className="font-mono">shasum -a 256</code> (macOS):
        </p>
        {allVerifiedItems.length === 0 ? (
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            No desktop binaries are currently active on this server. Checksums appear automatically once verified installers or portable ZIPs are registered.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs font-mono">
            {allVerifiedItems.slice(0, 12).map((item) => {
              const cKey = `sum-${item.releaseId}-${item.slot}`;
              return (
                <div
                  key={cKey}
                  className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="truncate">
                    <span className="text-slate-500 block font-sans text-[11px] tabular-nums">
                      {item.fileName} · v{item.version} · {formatFileSize(item.sizeBytes)}
                    </span>
                    {item.sha256}
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(cKey, item.sha256)}
                    className="shrink-0 p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Copy ${item.fileName} SHA-256`}
                  >
                    {copiedKey === cKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {effectiveRepo && cloneSnippet && (
        <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5" />
              GitHub Clone &amp; Local Startup ({effectiveRepo})
            </span>
            <button
              type="button"
              onClick={() => void copyText('clone-cmd', cloneSnippet)}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white cursor-pointer"
            >
              {copiedKey === 'clone-cmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'clone-cmd' ? 'Copied' : 'Copy Commands'}
            </button>
          </div>
          <pre className="font-mono text-xs sm:text-sm overflow-x-auto leading-relaxed text-slate-100">{cloneSnippet}</pre>
        </div>
      )}
    </section>
  );
}

// --- Public Authentication Section (/login & /register) ---

interface PublicAuthSectionProps {
  mode: 'login' | 'register';
  bootstrap: PublicBootstrapConfig | null;
  signedInUser: SaasUser | null;
  initialReferralCode?: string;
  onAuthSuccess: (token: string, user: SaasUser, entitlements: EffectiveEntitlements) => void;
  onOpenAccount: () => void;
  onNavigate: (path: string) => void;
}

export function PublicAuthSection({
  mode,
  bootstrap,
  signedInUser,
  initialReferralCode,
  onAuthSuccess,
  onOpenAccount,
  onNavigate,
}: PublicAuthSectionProps) {
  const [subMode, setSubMode] = useState<'signin' | 'register' | 'reset'>(mode === 'register' ? 'register' : 'signin');

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode || '');
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [pendingVerifyToken, setPendingVerifyToken] = useState<string | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setSubMode(mode === 'register' ? 'register' : 'signin');
    setErrorMsg(null);
    setNotice(null);
  }, [mode]);

  if (signedInUser) {
    return (
      <section className="max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Signed In as {signedInUser.full_name}</h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {signedInUser.email}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenAccount}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Open User Dashboard
          </button>
        </div>
      </section>
    );
  }

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await loginSaasAccount({ email, password });
      onAuthSuccess(res.token || '', res.user, res.entitlements);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await registerSaasAccount({
        email,
        full_name: fullName,
        phone,
        password,
        referral_code: referralCode.trim() || undefined,
      });
      if (res.email_verification_required) {
        setPendingVerifyToken('pending');
        setNotice(
          res.verification_email_sent
            ? 'Account created. Check your email inbox and paste your verification token below.'
            : 'Account created. Enter your verification token once email delivery is configured.'
        );
      }
      onAuthSuccess(res.token || '', res.user, res.entitlements);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-lg space-y-4">
      {bootstrap?.maintenance_mode && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-300 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{bootstrap.maintenance_message}</span>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => {
              setSubMode('signin');
              setErrorMsg(null);
              setNotice(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              subMode === 'signin' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setSubMode('register');
              setErrorMsg(null);
              setNotice(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              subMode === 'register' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Register
          </button>
          {bootstrap?.password_reset_enabled !== false && (
            <button
              type="button"
              onClick={() => {
                setSubMode('reset');
                setErrorMsg(null);
                setNotice(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                subMode === 'reset' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Reset Password
            </button>
          )}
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

        {subMode === 'signin' && (
          <form onSubmit={handleSignIn} className="space-y-4">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Account Sign In
            </h2>
            <div>
              <label htmlFor="auth-login-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                id="auth-login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="developer@company.com"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="auth-login-password" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Password
              </label>
              <input
                id="auth-login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={busy || bootstrap?.login_enabled === false}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Signing in...' : bootstrap?.login_enabled === false ? 'Login Disabled by Admin' : 'Sign In'}
            </button>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Need an account?{' '}
              <button type="button" onClick={() => onNavigate('/register')} className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
                Create free account
              </button>
            </p>
          </form>
        )}

        {subMode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Create Your Account
            </h2>
            <div>
              <label htmlFor="auth-reg-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                id="auth-reg-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="auth-reg-phone" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                id="auth-reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 019-2834"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="auth-reg-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                id="auth-reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="developer@company.com"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="auth-reg-pass" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Password (min 8 characters)
              </label>
              <input
                id="auth-reg-pass"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="auth-reg-ref" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Affiliate / Referral Code (Optional)
              </label>
              <input
                id="auth-reg-ref"
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="Optional partner code"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={busy || bootstrap?.registration_enabled === false}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Creating Account...' : bootstrap?.registration_enabled === false ? 'Registration Paused' : 'Register Free Starter Account'}
            </button>
          </form>
        )}

        {subMode === 'reset' && (
          <div className="space-y-4">
            <h2 className="font-display text-base font-bold">Request or Confirm Password Reset</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMsg(null);
                setBusy(true);
                try {
                  const res = await requestSaasPasswordReset(resetEmail);
                  setNotice(res.message);
                } catch (err: unknown) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to request reset.');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-3"
            >
              <label htmlFor="reset-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Account Email
              </label>
              <div className="flex gap-2">
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <button type="submit" disabled={busy} className="px-3 py-2 text-xs font-semibold bg-slate-800 text-white rounded-lg cursor-pointer">
                  Request Token
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMsg(null);
                setBusy(true);
                try {
                  await confirmSaasPasswordReset(resetToken, newPassword);
                  setNotice('Password updated. Sign in with your new credentials.');
                  setSubMode('signin');
                } catch (err: unknown) {
                  setErrorMsg(err instanceof Error ? err.message : 'Reset failed.');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800"
            >
              <div>
                <label htmlFor="reset-token-input" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Reset Token
                </label>
                <input
                  id="reset-token-input"
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="reset-new-password" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  New Password
                </label>
                <input
                  id="reset-new-password"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <button type="submit" disabled={busy} className="w-full py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg cursor-pointer">
                Update Password
              </button>
            </form>
          </div>
        )}


        {pendingVerifyToken && (
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-medium">Complete Email Verification</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={verifyTokenInput}
                onChange={(e) => setVerifyTokenInput(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={async () => {
                  await verifySaasEmailToken(verifyTokenInput);
                  setPendingVerifyToken(null);
                  setNotice('Email verified successfully.');
                }}
                className="px-3 py-1.5 bg-emerald-700 text-white rounded cursor-pointer"
              >
                Verify
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
