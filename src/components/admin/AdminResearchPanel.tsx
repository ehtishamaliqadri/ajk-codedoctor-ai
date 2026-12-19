/**
 * AJK CodeDoctor AI — Admin Research / Web Search Provider Management Panel
 * Dedicated from chat AI models. Supports Perplexity, Tavily, Brave Search, Exa, SerpAPI & custom endpoints.
 */

import React, { useEffect, useState } from 'react';
import { Globe, Play, Save, Trash2 } from 'lucide-react';
import {
  deleteAdminResearchProvider,
  fetchAdminResearchProviders,
  saveAdminResearchProvider,
  testAdminResearchProvider,
  testAdminResearchProviderDraft,
} from '../../api';
import type {
  ResearchProviderPreset,
  ResearchProviderPublicView,
  ResearchQueryResult,
} from '../../types';

interface AdminResearchPanelProps {
  onStatus?: (msg: string, isError?: boolean) => void;
}

export function AdminResearchPanel({ onStatus }: AdminResearchPanelProps) {
  const [providers, setProviders] = useState<ResearchProviderPublicView[]>([]);
  const [presets, setPresets] = useState<ResearchProviderPreset[]>([]);
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('perplexity');
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<ResearchQueryResult | null>(null);

  const notify = (msg: string, isError = false) => onStatus?.(msg, isError);

  const applySelection = (
    key: string,
    list: ResearchProviderPublicView[],
    presetList: ResearchProviderPreset[]
  ) => {
    setSelectedKey(key);
    setApiKeyInput('');
    setTestResult(null);
    const existing = list.find((p) => p.provider_key === key);
    if (existing) {
      setForm({
        ...existing,
        include_domains_text: existing.include_domains.join(', '),
        exclude_domains_text: existing.exclude_domains.join(', '),
      });
    } else {
      const preset = presetList.find((p) => p.provider_key === key);
      setForm({
        provider_key: preset?.provider_key || key,
        display_name: preset?.display_name || 'Custom Research',
        engine_type: preset?.engine_type || 'custom',
        base_url: preset?.base_url || '',
        default_model: preset?.default_model || '',
        search_depth: 'basic',
        max_results: 5,
        timeout_ms: 15000,
        language: 'en',
        region: '',
        include_domains_text: '',
        exclude_domains_text: '',
        freshness: '',
        daily_limit: 200,
        monthly_limit: 5000,
        priority: 50,
        is_enabled: false,
        is_default: false,
      });
    }
  };

  const loadAll = async (keepKey?: string) => {
    try {
      const res = await fetchAdminResearchProviders();
      setProviders(res.providers);
      setPresets(res.presets);
      setLogs(res.usage_logs);
      const nextKey = keepKey || selectedKey || res.providers[0]?.provider_key || 'perplexity';
      applySelection(nextKey, res.providers, res.presets);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load research providers.', true);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const buildPayload = () => {
    const splitCsv = (v: unknown) =>
      String(v || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    const payload: Record<string, unknown> = {
      id: form.id,
      provider_key: form.provider_key,
      display_name: form.display_name,
      engine_type: form.engine_type,
      base_url: form.base_url,
      default_model: form.default_model,
      search_depth: form.search_depth,
      max_results: Number(form.max_results || 5),
      timeout_ms: Number(form.timeout_ms || 15000),
      language: String(form.language || ''),
      region: String(form.region || ''),
      include_domains: splitCsv(form.include_domains_text),
      exclude_domains: splitCsv(form.exclude_domains_text),
      freshness: String(form.freshness || ''),
      daily_limit: Number(form.daily_limit || 200),
      monthly_limit: Number(form.monthly_limit || 5000),
      priority: Number(form.priority || 50),
      is_enabled: Boolean(form.is_enabled),
      is_default: Boolean(form.is_default),
    };
    if (apiKeyInput.trim()) payload.api_key = apiKeyInput.trim();
    return payload;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await saveAdminResearchProvider(buildPayload());
      await loadAll(saved.provider_key);
      notify(`Saved research provider "${saved.display_name}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save research provider.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const draft = buildPayload();
      const res = form.id
        ? await testAdminResearchProvider(String(form.id), draft)
        : await testAdminResearchProviderDraft(draft);
      setTestResult(res);
      notify(
        res.ok
          ? `${res.provider_name} connection succeeded (${res.latency_ms} ms, ${res.sources.length} sources).`
          : `${res.provider_name} test failed: ${res.error_message || res.error_category || 'error'}`,
        !res.ok
      );
      await loadAll(String(form.provider_key));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Research test failed.', true);
    } finally {
      setTesting(false);
    }
  };

  const handleDelete = async () => {
    if (!form.id) return;
    try {
      const res = await deleteAdminResearchProvider(String(form.id));
      notify(res.archived ? 'Provider archived to preserve usage logs.' : 'Research provider deleted.');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove research provider.', true);
    }
  };

  const currentExisting = providers.find((p) => p.provider_key === selectedKey);
  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100';

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <Globe className="w-4 h-4 text-blue-600" />
          Research &amp; Web Search Providers
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Dedicated live search APIs separate from chat AI models. Disabled providers never receive user requests.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {presets.map((preset) => {
          const saved = providers.find((p) => p.provider_key === preset.provider_key);
          const selected = selectedKey === preset.provider_key;
          const status = saved?.is_enabled ? saved.health_status : 'disabled';
          return (
            <button
              key={preset.provider_key}
              type="button"
              onClick={() => applySelection(preset.provider_key, providers, presets)}
              className={`text-left rounded-xl border p-2.5 transition-colors ${
                selected
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{preset.display_name}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {status} {saved?.is_default ? '· default' : ''}
              </div>
            </button>
          );
        })}
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {currentExisting?.api_key_configured
              ? `Saved key: ${currentExisting.api_key_masked}`
              : 'No API key saved yet'}
            {currentExisting?.last_test_at
              ? ` · Last test: ${currentExisting.last_test_status} (${currentExisting.last_test_latency_ms ?? '—'} ms)`
              : ''}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="px-3 py-1.5 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            {Boolean(form.id) && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete / Archive
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Provider'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Display Name</label>
            <input
              className={inputCls}
              value={String(form.display_name || '')}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Engine Type</label>
            <select
              className={inputCls}
              value={String(form.engine_type || 'custom')}
              onChange={(e) => setForm({ ...form, engine_type: e.target.value })}
            >
              <option value="perplexity">Perplexity</option>
              <option value="tavily">Tavily</option>
              <option value="brave">Brave Search</option>
              <option value="exa">Exa</option>
              <option value="serpapi">SerpAPI</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">API Key (leave blank to keep saved)</label>
            <input
              type="password"
              className={inputCls}
              placeholder={currentExisting?.api_key_masked || 'Enter API key'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-slate-500 mb-1">Base URL</label>
            <input
              className={inputCls}
              value={String(form.base_url || '')}
              onChange={(e) => setForm({ ...form, base_url: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Default Model (if applicable)</label>
            <input
              className={inputCls}
              value={String(form.default_model || '')}
              onChange={(e) => setForm({ ...form, default_model: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Max Results</label>
            <input
              type="number"
              className={inputCls}
              value={Number(form.max_results || 5)}
              onChange={(e) => setForm({ ...form, max_results: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Timeout (ms)</label>
            <input
              type="number"
              className={inputCls}
              value={Number(form.timeout_ms || 15000)}
              onChange={(e) => setForm({ ...form, timeout_ms: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Priority (lower = preferred)</label>
            <input
              type="number"
              className={inputCls}
              value={Number(form.priority || 50)}
              onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Daily Limit</label>
            <input
              type="number"
              className={inputCls}
              value={Number(form.daily_limit || 200)}
              onChange={(e) => setForm({ ...form, daily_limit: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Monthly Limit</label>
            <input
              type="number"
              className={inputCls}
              value={Number(form.monthly_limit || 5000)}
              onChange={(e) => setForm({ ...form, monthly_limit: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Search Depth</label>
            <select
              className={inputCls}
              value={String(form.search_depth || 'basic')}
              onChange={(e) => setForm({ ...form, search_depth: e.target.value })}
            >
              <option value="basic">Basic</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <div className="md:col-span-3 flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(form.is_enabled)}
                onChange={(e) => setForm({ ...form, is_enabled: e.target.checked })}
              />
              Enable this research provider
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(form.is_default)}
                onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
              />
              Set as default research provider
            </label>
          </div>
        </div>

        {testResult && (
          <div
            className={`rounded-lg border p-3 text-xs space-y-1 ${
              testResult.ok
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                : 'border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="font-semibold">
              {testResult.ok ? 'PASS' : 'FAIL'} · HTTP {testResult.http_status ?? '—'} · {testResult.latency_ms} ms
              {testResult.error_category ? ` · ${testResult.error_category}` : ''}
            </div>
            <div>{testResult.error_message || `${testResult.sources.length} normalized source(s) returned.`}</div>
          </div>
        )}
      </div>

      {logs.length > 0 && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-4">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-2">Recent Research Usage Logs</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-1.5 pr-3">Provider</th>
                  <th className="py-1.5 pr-3">Status</th>
                  <th className="py-1.5 pr-3">Latency</th>
                  <th className="py-1.5 pr-3">Sources</th>
                  <th className="py-1.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.slice(0, 15).map((l, i) => (
                  <tr key={String(l.id || i)}>
                    <td className="py-1.5 pr-3 font-medium">{String(l.provider_key || '')}</td>
                    <td className="py-1.5 pr-3">{String(l.status || '')}</td>
                    <td className="py-1.5 pr-3 tabular-nums">{String(l.latency_ms ?? 0)} ms</td>
                    <td className="py-1.5 pr-3 tabular-nums">{String(l.sources_count ?? 0)}</td>
                    <td className="py-1.5 text-slate-500">
                      {l.created_at ? new Date(String(l.created_at)).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
