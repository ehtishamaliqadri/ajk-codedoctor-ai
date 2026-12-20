/**
 * AJK CodeDoctor AI — Unified Full Package Editor
 * Dynamically renders every authoritative entitlement from shared/entitlementRegistry.ts
 * across all 7 categories, alongside metadata and duration pricing, in one atomic save.
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Save, X } from 'lucide-react';
import {
  ENTITLEMENT_DEFINITIONS,
  resolveTierBucket,
  type EntitlementCategory,
  type EntitlementDefinition,
} from '../../../shared/entitlementRegistry';
import { formatStorageBytes, mbToBytes } from '../../../shared/productIdentity';
import { updateFullAdminPackage } from '../../api';
import type { BillingDuration, SubscriptionPlan } from '../../types';

interface AdminPackageFullEditorProps {
  plan: SubscriptionPlan;
  durations: BillingDuration[];
  onClose: () => void;
  onSaved: (updated: SubscriptionPlan) => void;
  onStatus?: (msg: string, isError?: boolean) => void;
}

const CATEGORY_ORDER: EntitlementCategory[] = [
  'Website & URL Limits',
  'PHP & Code Scanning',
  'SEO Projects & Limits',
  'AI & Research',
  'Reports & Exports',
  'Monitoring & Features',
  'Advertising & Desktop',
];

function resolveInitialEntitlementValue(plan: SubscriptionPlan, def: EntitlementDefinition): string {
  const direct = plan.features.find((x) => x.feature_key === def.key);
  if (direct && direct.value_text !== undefined) return String(direct.value_text);
  if (def.aliases?.length) {
    for (const alias of def.aliases) {
      const f = plan.features.find((x) => x.feature_key === alias);
      if (f && f.value_text !== undefined) return String(f.value_text);
    }
  }
  const tier = resolveTierBucket(plan);
  return def.defaults[tier];
}

export function AdminPackageFullEditor({
  plan,
  durations,
  onClose,
  onSaved,
  onStatus,
}: AdminPackageFullEditorProps) {
  const [name, setName] = useState(plan.name);
  const [slug, setSlug] = useState(plan.slug);
  const [tagline, setTagline] = useState(plan.tagline);
  const [description, setDescription] = useState(plan.description);
  const [badgeLabel, setBadgeLabel] = useState(plan.badge_label);
  const [sortOrder, setSortOrder] = useState(plan.sort_order);
  const [isFree, setIsFree] = useState(plan.is_free);
  const [isActive, setIsActive] = useState(plan.is_active);
  const [purchaseKind, setPurchaseKind] = useState<'subscription' | 'one_time'>(
    plan.purchase_kind || 'subscription'
  );
  const [allowedPlatforms, setAllowedPlatforms] = useState<string[]>(
    plan.allowed_platforms && plan.allowed_platforms.length > 0 ? plan.allowed_platforms : ['*']
  );
  const [downloadAccessEnabled, setDownloadAccessEnabled] = useState<boolean>(
    plan.download_access_enabled !== false
  );
  const [maxReleaseVersion, setMaxReleaseVersion] = useState<string>(plan.max_release_version || '');
  const [syncSubscribers, setSyncSubscribers] = useState(true);
  const [activeCategory, setActiveCategory] = useState<EntitlementCategory>('Website & URL Limits');

  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const def of ENTITLEMENT_DEFINITIONS) {
      initial[def.key] = resolveInitialEntitlementValue(plan, def);
    }
    return initial;
  });

  const [pricingRows, setPricingRows] = useState<
    {
      duration_id: string;
      label: string;
      months: number;
      base_dollars: string;
      discount_type: 'none' | 'percent' | 'fixed';
      discount_value: number;
      is_available: boolean;
    }[]
  >([]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPricingRows(
      durations.map((d) => {
        const existing = plan.pricing.find((p) => p.duration_id === d.id);
        return {
          duration_id: d.id,
          label: d.label,
          months: d.months,
          base_dollars: ((existing?.base_price_cents ?? 0) / 100).toFixed(2),
          discount_type: existing?.discount_type ?? 'none',
          discount_value: existing?.discount_value ?? 0,
          is_available: existing?.is_available ?? false,
        };
      })
    );
  }, [plan, durations]);

  const defsByCategory = useMemo(() => {
    const map = new Map<EntitlementCategory, EntitlementDefinition[]>();
    for (const cat of CATEGORY_ORDER) {
      map.set(cat, []);
    }
    for (const def of ENTITLEMENT_DEFINITIONS) {
      const list = map.get(def.category) ?? [];
      list.push(def);
      map.set(def.category, list);
    }
    return map;
  }, []);

  const maxStorageMb = values.max_storage_mb ?? '100';
  const storagePreview =
    maxStorageMb.toLowerCase() === 'unlimited' || maxStorageMb === '-1'
      ? 'Unlimited'
      : formatStorageBytes(mbToBytes(Number(maxStorageMb) || 0));

  const setField = (key: string, nextVal: string) => {
    setValues((prev) => {
      const updated = { ...prev, [key]: nextVal };
      if (key === 'ads_enabled') {
        updated.hide_ads = nextVal === 'true' ? 'false' : 'true';
      } else if (key === 'hide_ads') {
        updated.ads_enabled = nextVal === 'true' ? 'false' : 'true';
      }
      return updated;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const featurePayload = ENTITLEMENT_DEFINITIONS.map((def) => {
        const raw = String(values[def.key] ?? def.defaults[resolveTierBucket(plan)]).trim();
        let value_type: 'numeric' | 'boolean' | 'text' | 'unlimited' = def.value_type;
        let value_text = raw;
        if (def.value_type === 'boolean') {
          value_type = 'boolean';
          value_text = raw.toLowerCase() === 'true' || raw === '1' ? 'true' : 'false';
        } else if (def.value_type === 'numeric' || def.value_type === 'unlimited') {
          if (raw.toLowerCase() === 'unlimited' || raw === '-1') {
            value_type = 'unlimited';
            value_text = 'unlimited';
          } else {
            value_type = 'numeric';
            const n = Number(raw);
            value_text = Number.isFinite(n) && n >= 0 ? String(Math.floor(n)) : '0';
          }
        }
        return {
          feature_key: def.key,
          feature_label: def.label,
          category: def.category,
          value_type,
          value_text,
          unit: def.unit,
          sort_order: def.sort_order,
        };
      });

      const pricingPayload = pricingRows.map((row) => ({
        duration_id: row.duration_id,
        base_price_cents: Math.max(0, Math.round(Number(row.base_dollars || 0) * 100)),
        discount_type: row.discount_type,
        discount_value: Number(row.discount_value || 0),
        is_available: row.is_available,
      }));

      const updated = await updateFullAdminPackage(plan.id, {
        slug,
        name,
        tagline,
        description,
        badge_label: badgeLabel,
        sort_order: Number(sortOrder),
        is_free: isFree,
        is_active: isActive,
        purchase_kind: purchaseKind,
        allowed_platforms: allowedPlatforms.length > 0 ? allowedPlatforms : ['*'],
        download_access_enabled: downloadAccessEnabled,
        max_release_version: maxReleaseVersion.trim(),
        features: featurePayload,
        pricing: pricingPayload,
        sync_existing_subscribers: syncSubscribers,
      });
      onStatus?.(
        `Package "${updated.name}" updated atomically (${featurePayload.length} entitlements, ${storagePreview} storage).`
      );
      onSaved(updated);
    } catch (err) {
      onStatus?.(err instanceof Error ? err.message : 'Failed to update package.', true);
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100';

  const activeDefs = defsByCategory.get(activeCategory) ?? [];
  const numericDefs = activeDefs.filter((d) => d.value_type !== 'boolean');
  const booleanDefs = activeDefs.filter((d) => d.value_type === 'boolean');

  return (
    <form
      onSubmit={handleSave}
      className="border-2 border-blue-600/60 dark:border-blue-500/50 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-5 text-xs shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Full Package Editor — {plan.name}
          </h3>
          <p className="text-[11px] text-slate-500">
            All {ENTITLEMENT_DEFINITIONS.length} entitlements load directly from the central registry. Use &quot;unlimited&quot; or -1 for unlimited numeric quotas. Storage preview: <span className="font-mono text-blue-600 dark:text-blue-400">{storagePreview}</span>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Close
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Full Package'}
          </button>
        </div>
      </div>

      {/* Metadata */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Display Name</label>
          <input required className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Slug</label>
          <input required className={`${inputCls} font-mono`} value={slug} onChange={(e) => setSlug(e.target.value)} />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Badge Label</label>
          <input className={inputCls} value={badgeLabel} onChange={(e) => setBadgeLabel(e.target.value)} />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Sort Order</label>
          <input
            type="number"
            className={`${inputCls} tabular-nums`}
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] text-slate-500 mb-1">Tagline</label>
          <input className={inputCls} value={tagline} onChange={(e) => setTagline(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] text-slate-500 mb-1">Description</label>
          <input className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>

      {/* Purchase Model & Software Download Eligibility */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="font-semibold text-slate-800 dark:text-slate-200">Commercial License &amp; Download Eligibility</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Purchase Model</label>
            <select
              className={inputCls}
              value={purchaseKind}
              onChange={(e) => setPurchaseKind(e.target.value as 'subscription' | 'one_time')}
            >
              <option value="subscription">Recurring Subscription</option>
              <option value="one_time">One-Time Purchase / Lifetime</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Max Allowed Release Version (optional)</label>
            <input
              className={`${inputCls} font-mono`}
              value={maxReleaseVersion}
              onChange={(e) => setMaxReleaseVersion(e.target.value)}
              placeholder="e.g. 0.1.0 (blank = unlimited)"
            />
          </div>
          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={downloadAccessEnabled}
              onChange={(e) => setDownloadAccessEnabled(e.target.checked)}
            />
            <span className="font-medium text-slate-800 dark:text-slate-200">Allow Software Release Downloads</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <span className="text-[11px] text-slate-500">Allowed Platforms:</span>
          {([
            ['*', 'All Platforms'],
            ['windows', 'Windows'],
            ['linux', 'Linux'],
            ['macos', 'macOS'],
            ['php_cli', 'PHP CLI'],
            ['source_code', 'Developer Source'],
          ] as [string, string][]).map(([key, label]) => {
            const checked = key === '*' ? allowedPlatforms.includes('*') : allowedPlatforms.includes(key);
            return (
              <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    if (key === '*') {
                      setAllowedPlatforms(e.target.checked ? ['*'] : ['windows']);
                      return;
                    }
                    const withoutWildcard = allowedPlatforms.filter((p) => p !== '*' && p !== key);
                    if (e.target.checked) {
                      setAllowedPlatforms([...withoutWildcard, key]);
                    } else {
                      setAllowedPlatforms(withoutWildcard.length > 0 ? withoutWildcard : ['*']);
                    }
                  }}
                />
                <span>{label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Registry-Driven Entitlement Tabs */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_ORDER.map((cat) => {
            const count = defsByCategory.get(cat)?.length ?? 0;
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat} <span className="opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3.5 space-y-4">
          {numericDefs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {numericDefs.map((def) => (
                <div key={def.key} className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    {def.label}
                    {def.unit ? <span className="text-slate-400 font-normal"> ({def.unit})</span> : null}
                    {def.backend_implemented === false && (
                      <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                        (worker inactive)
                      </span>
                    )}
                  </label>
                  <input
                    className={`${inputCls} ${def.value_type === 'text' ? 'font-mono' : 'tabular-nums'}`}
                    value={values[def.key] ?? ''}
                    onChange={(e) => setField(def.key, e.target.value)}
                    title={def.description}
                    placeholder={def.value_type === 'text' ? 'e.g. * or comma-separated' : '0 or unlimited'}
                  />
                  <p className="text-[10px] text-slate-400 leading-tight">{def.description}</p>
                </div>
              ))}
            </div>
          )}

          {booleanDefs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              {booleanDefs.map((def) => {
                const checked = String(values[def.key] ?? 'false').toLowerCase() === 'true';
                return (
                  <label
                    key={def.key}
                    title={def.description}
                    className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={checked}
                      onChange={(e) => setField(def.key, e.target.checked ? 'true' : 'false')}
                    />
                    <span className="space-y-0.5">
                      <span className="block text-[11px] font-medium text-slate-800 dark:text-slate-200">
                        {def.label}
                        {def.backend_implemented === false && (
                          <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                            (not active in current runtime)
                          </span>
                        )}
                      </span>
                      <span className="block text-[10px] text-slate-400 leading-tight">{def.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Pricing across durations */}
      {pricingRows.length > 0 && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="font-semibold text-slate-800 dark:text-slate-200">Duration Pricing &amp; Discounts</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {pricingRows.map((row, idx) => (
              <div
                key={row.duration_id}
                className="flex flex-wrap items-center gap-2 border border-slate-200 dark:border-slate-800 rounded-lg p-2"
              >
                <label className="inline-flex items-center gap-1.5 min-w-[120px] font-medium">
                  <input
                    type="checkbox"
                    checked={row.is_available}
                    onChange={(e) => {
                      const next = [...pricingRows];
                      next[idx] = { ...row, is_available: e.target.checked };
                      setPricingRows(next);
                    }}
                  />
                  {row.months === 0 ? `${row.label} (Lifetime)` : row.label}
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs tabular-nums"
                  placeholder="USD"
                  value={row.base_dollars}
                  onChange={(e) => {
                    const next = [...pricingRows];
                    next[idx] = { ...row, base_dollars: e.target.value };
                    setPricingRows(next);
                  }}
                />
                <select
                  className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                  value={row.discount_type}
                  onChange={(e) => {
                    const next = [...pricingRows];
                    next[idx] = { ...row, discount_type: e.target.value as 'none' | 'percent' | 'fixed' };
                    setPricingRows(next);
                  }}
                >
                  <option value="none">No disc</option>
                  <option value="percent">% off</option>
                  <option value="fixed">Fixed ¢</option>
                </select>
                <input
                  type="number"
                  className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs tabular-nums"
                  value={row.discount_value}
                  onChange={(e) => {
                    const next = [...pricingRows];
                    next[idx] = { ...row, discount_value: Number(e.target.value) };
                    setPricingRows(next);
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Package Lifecycle Flags */}
      <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-200 dark:border-slate-800">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />
          Free Tier
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Active
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-blue-700 dark:text-blue-400">
          <input
            type="checkbox"
            checked={syncSubscribers}
            onChange={(e) => setSyncSubscribers(e.target.checked)}
          />
          Sync existing active subscriber snapshots now
        </label>
      </div>
    </form>
  );
}
