/**
 * AJK CodeDoctor AI — Admin Advertisement Management Panel (Free Users Only)
 * Manages ad providers (First-Party Banners, Google AdSense) and placement campaigns.
 * Paid subscribers and the admin console never display platform ads.
 */

import { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import {
  deleteAdminAdCampaign,
  fetchAdminAds,
  saveAdminAdCampaign,
  saveAdminAdProvider,
  type AdCampaignRecord,
  type AdProviderRecord,
} from '../../expandedApi';

const PLACEMENTS: { value: AdCampaignRecord['placement']; label: string }[] = [
  { value: 'top', label: 'Top Banner' },
  { value: 'bottom', label: 'Bottom Banner' },
  { value: 'left', label: 'Left Sidebar' },
  { value: 'right', label: 'Right Sidebar' },
  { value: 'dashboard_inline', label: 'Dashboard Inline' },
  { value: 'public_banner', label: 'Public Banner' },
];

export function AdminAdsPanel() {
  const [providers, setProviders] = useState<AdProviderRecord[]>([]);
  const [campaigns, setCampaigns] = useState<AdCampaignRecord[]>([]);
  const [status, setStatus] = useState<{ msg: string; isError?: boolean } | null>(null);
  const [draft, setDraft] = useState<Partial<AdCampaignRecord> & { name: string; provider_id: string; placement: AdCampaignRecord['placement'] }>({
    name: '',
    provider_id: 'adp_house',
    placement: 'dashboard_inline',
    headline: '',
    body_text: '',
    cta_label: 'Upgrade to Pro',
    cta_url: '/pricing',
    image_data_url: '',
    adsense_slot_id: '',
    eligible_plan_scope: 'free_only',
    device_visibility: 'all',
    is_enabled: true,
    display_order: 0,
  });

  const load = async () => {
    try {
      const res = await fetchAdminAds();
      setProviders(res.providers);
      setCampaigns(res.campaigns);
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Unable to load ads.', isError: true });
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSaveProvider = async (p: AdProviderRecord) => {
    try {
      await saveAdminAdProvider(p);
      setStatus({ msg: `Provider "${p.display_name}" saved.` });
      await load();
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Provider save failed.', isError: true });
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveAdminAdCampaign(draft);
      setStatus({ msg: `Ad campaign "${draft.name}" saved.` });
      setDraft({ ...draft, id: undefined, name: '', headline: '', body_text: '', adsense_slot_id: '' });
      await load();
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Campaign save failed.', isError: true });
    }
  };

  const inputCls = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Advertisement Management (Free Users Only)</h2>
        <p className="text-xs text-slate-500">
          Ads are strictly suppressed for active paid subscribers and never appear inside the admin dashboard. Zero fake impressions or earnings are tracked here.
        </p>
      </div>

      {status && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${status.isError ? 'border-red-300 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
          {status.msg}
        </div>
      )}

      {/* Providers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {providers.map((p, idx) => (
          <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold">{p.display_name}</div>
              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                {p.integration_status.replace('_', ' ')}
              </span>
            </div>
            {p.provider_type === 'adsense' && (
              <input
                className={inputCls}
                placeholder="ca-pub-XXXXXXXXXXXXXXXX"
                value={p.client_id}
                onChange={(e) => {
                  const next = [...providers];
                  next[idx] = { ...p, client_id: e.target.value };
                  setProviders(next);
                }}
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={p.is_enabled}
                  onChange={(e) => {
                    const next = [...providers];
                    next[idx] = { ...p, is_enabled: e.target.checked };
                    setProviders(next);
                  }}
                />
                Enabled
              </label>
              <button
                type="button"
                onClick={() => void handleSaveProvider(p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 dark:bg-blue-600 text-white font-semibold cursor-pointer"
              >
                <Save className="w-3 h-3" /> Save Provider
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create Campaign */}
      <form onSubmit={(e) => void handleSaveCampaign(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="font-bold text-sm">{draft.id ? 'Edit Ad Campaign' : 'Add Advertisement Campaign'}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input required className={inputCls} placeholder="Campaign Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <select className={inputCls} value={draft.provider_id} onChange={(e) => setDraft({ ...draft, provider_id: e.target.value })}>
            {providers.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
          </select>
          <select className={inputCls} value={draft.placement} onChange={(e) => setDraft({ ...draft, placement: e.target.value as AdCampaignRecord['placement'] })}>
            {PLACEMENTS.map((pl) => <option key={pl.value} value={pl.value}>{pl.label}</option>)}
          </select>
          <select className={inputCls} value={draft.device_visibility} onChange={(e) => setDraft({ ...draft, device_visibility: e.target.value as 'all' | 'desktop' | 'mobile' })}>
            <option value="all">All Devices</option>
            <option value="desktop">Desktop Only</option>
            <option value="mobile">Mobile Only</option>
          </select>
          <input className={inputCls} placeholder="Headline" value={draft.headline || ''} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} />
          <input className={inputCls} placeholder="CTA Label" value={draft.cta_label || ''} onChange={(e) => setDraft({ ...draft, cta_label: e.target.value })} />
          <input className={inputCls} placeholder="CTA URL (/pricing or https://...)" value={draft.cta_url || ''} onChange={(e) => setDraft({ ...draft, cta_url: e.target.value })} />
          <input className={inputCls} placeholder="AdSense Slot ID (numeric)" value={draft.adsense_slot_id || ''} onChange={(e) => setDraft({ ...draft, adsense_slot_id: e.target.value })} />
          <select className={inputCls} value={draft.eligible_plan_scope || 'free_only'} onChange={(e) => setDraft({ ...draft, eligible_plan_scope: e.target.value as 'free_only' | 'expired_as_free' })}>
            <option value="free_only">Free Plan Users Only</option>
            <option value="expired_as_free">Free + Expired Plans</option>
          </select>
          <input type="date" className={inputCls} title="Start Date (optional)" value={draft.starts_at ? String(draft.starts_at).slice(0, 10) : ''} onChange={(e) => setDraft({ ...draft, starts_at: e.target.value ? `${e.target.value}T00:00:00.000Z` : null })} />
          <input type="date" className={inputCls} title="End Date (optional)" value={draft.ends_at ? String(draft.ends_at).slice(0, 10) : ''} onChange={(e) => setDraft({ ...draft, ends_at: e.target.value ? `${e.target.value}T23:59:59.999Z` : null })} />
          <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] cursor-pointer">
            <span>{draft.image_data_url ? 'Change Banner (≤200 KB)' : 'Upload Banner (≤200 KB)'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 200_000) {
                  setStatus({ msg: 'Banner image must be 200 KB or smaller.', isError: true });
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    setDraft((prev) => ({ ...prev, image_data_url: reader.result as string }));
                  }
                };
                reader.readAsDataURL(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <textarea rows={2} className={inputCls} placeholder="Body text" value={draft.body_text || ''} onChange={(e) => setDraft({ ...draft, body_text: e.target.value })} />
        {(draft.headline || draft.body_text || draft.image_data_url) && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Live Preview (Free Users Only — Never Shown in Admin)</div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {draft.image_data_url && (
                  <img src={draft.image_data_url} alt={draft.headline || draft.name || 'Ad preview'} className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{draft.headline || draft.name || 'Campaign Headline'}</div>
                  {draft.body_text && <div className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">{draft.body_text}</div>}
                </div>
              </div>
              {draft.cta_label && (
                <span className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold shrink-0">{draft.cta_label}</span>
              )}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={draft.is_enabled !== false} onChange={(e) => setDraft({ ...draft, is_enabled: e.target.checked })} /> Active (Free users only)
            </label>
            {draft.image_data_url && (
              <button type="button" onClick={() => setDraft({ ...draft, image_data_url: '' })} className="text-[11px] text-red-600 hover:underline cursor-pointer">
                Remove Banner
              </button>
            )}
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> {draft.id ? 'Update Campaign' : 'Add Campaign'}
          </button>
        </div>
      </form>

      {/* Existing Campaigns */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] text-slate-500">
              <th className="p-2.5">Name</th>
              <th className="p-2.5">Placement</th>
              <th className="p-2.5">Scope</th>
              <th className="p-2.5">Provider</th>
              <th className="p-2.5">Device</th>
              <th className="p-2.5">Status</th>
              <th className="p-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 dark:border-slate-800">
                <td className="p-2.5 font-medium">{c.name}</td>
                <td className="p-2.5">{c.placement}</td>
                <td className="p-2.5">{c.eligible_plan_scope === 'expired_as_free' ? 'Free + Expired' : 'Free Only'}</td>
                <td className="p-2.5">{c.provider_type}</td>
                <td className="p-2.5">{c.device_visibility}</td>
                <td className="p-2.5">{c.is_enabled ? 'Active' : 'Paused'}</td>
                <td className="p-2.5 text-right space-x-2">
                  <button type="button" onClick={() => setDraft(c)} className="text-blue-600 hover:underline cursor-pointer">Edit</button>
                  <button type="button" onClick={() => void deleteAdminAdCampaign(c.id).then(load)} className="text-red-600 hover:underline cursor-pointer"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                </td>
              </tr>
            ))}
            {campaigns.length === 0 && (
              <tr><td colSpan={7} className="p-4 text-center text-slate-400">No ad campaigns configured yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
