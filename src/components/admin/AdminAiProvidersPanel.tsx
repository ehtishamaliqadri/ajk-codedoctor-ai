/**
 * AJK CodeDoctor AI — Admin AI Providers & Dynamic Model Management Panel
 * Supports 13 providers, 4 API adapters, draft/saved connection testing, archive/delete, and model CRUD.
 */

import React, { useEffect, useState } from 'react';
import { Bot, Play, Plus, Save, Trash2 } from 'lucide-react';
import {
  deleteAdminAiModel,
  deleteAdminAiProvider,
  fetchAdminAiProviders,
  saveAdminAiModel,
  saveAdminAiProvider,
  testAdminAiProvider,
  testAdminAiProviderDraft,
} from '../../api';
import type {
  AiApiFormat,
  AiConnectionTestResult,
  AiModelRecord,
  AiProviderPreset,
  AiProviderPublicView,
} from '../../types';

interface AdminAiProvidersPanelProps {
  onStatus?: (msg: string, isError?: boolean) => void;
}

export function AdminAiProvidersPanel({ onStatus }: AdminAiProvidersPanelProps) {
  const [providers, setProviders] = useState<AiProviderPublicView[]>([]);
  const [presets, setPresets] = useState<AiProviderPreset[]>([]);
  const [models, setModels] = useState<AiModelRecord[]>([]);
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);
  const [budgets, setBudgets] = useState({ daily_used: 0, monthly_used: 0 });
  const [selectedKey, setSelectedKey] = useState('openai');
  const [form, setForm] = useState({
    id: '',
    provider_key: 'openai',
    display_name: 'OpenAI',
    api_format: 'openai_compatible' as AiApiFormat,
    base_url: 'https://api.openai.com/v1',
    api_key: '',
    org_id: '',
    api_version: '',
    temperature: 0.2,
    default_model: 'gpt-4o-mini',
    fallback_model: '',
    timeout_ms: 20000,
    max_input_tokens: 4000,
    max_output_tokens: 1200,
    daily_budget_requests: 500,
    monthly_budget_requests: 10000,
    priority: 50,
    allow_local_endpoint: false,
    is_enabled: false,
    is_primary: false,
  });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestResult | null>(null);

  // Dynamic model form
  const [modelForm, setModelForm] = useState({
    model_id: '',
    display_name: '',
    capabilities: 'code_explain,debug,fix',
    max_input_tokens: 8000,
    max_output_tokens: 2000,
    priority: 50,
    fallback_order: 10,
    is_enabled: true,
  });

  const notify = (msg: string, isError = false) => onStatus?.(msg, isError);

  const selectProvider = (
    key: string,
    list: AiProviderPublicView[],
    presetList: AiProviderPreset[],
    preserveTestResult = false
  ) => {
    setSelectedKey(key);
    if (!preserveTestResult) setTestResult(null);
    const existing = list.find((p) => p.provider_key === key);
    if (existing) {
      setForm({
        id: existing.id,
        provider_key: existing.provider_key,
        display_name: existing.display_name,
        api_format: existing.api_format,
        base_url: existing.base_url,
        api_key: '',
        org_id: existing.org_id || '',
        api_version: existing.api_version || '',
        temperature: existing.temperature ?? 0.2,
        default_model: existing.default_model,
        fallback_model: existing.fallback_model || '',
        timeout_ms: existing.timeout_ms,
        max_input_tokens: existing.max_input_tokens,
        max_output_tokens: existing.max_output_tokens,
        daily_budget_requests: existing.daily_budget_requests,
        monthly_budget_requests: existing.monthly_budget_requests,
        priority: existing.priority ?? 50,
        allow_local_endpoint: existing.allow_local_endpoint,
        is_enabled: existing.is_enabled,
        is_primary: existing.is_primary,
      });
    } else {
      const preset = presetList.find((p) => p.provider_key === key);
      setForm({
        id: '',
        provider_key: preset?.provider_key || key,
        display_name: preset?.display_name || 'Custom Provider',
        api_format: preset?.api_format || 'openai_compatible',
        base_url: preset?.base_url || '',
        api_key: '',
        org_id: '',
        api_version: '',
        temperature: 0.2,
        default_model: preset?.default_model || '',
        fallback_model: '',
        timeout_ms: 20000,
        max_input_tokens: 4000,
        max_output_tokens: 1200,
        daily_budget_requests: 500,
        monthly_budget_requests: 10000,
        priority: 50,
        allow_local_endpoint: false,
        is_enabled: false,
        is_primary: false,
      });
    }
  };

  const loadAll = async (keepKey?: string, preserveTestResult = false) => {
    try {
      const res = await fetchAdminAiProviders();
      setProviders(res.providers);
      const nextPresets = res.presets ?? [];
      setPresets(nextPresets);
      setModels(res.models ?? []);
      setLogs(res.usage_logs);
      setBudgets(res.budget_counts);
      const targetKey = keepKey || selectedKey || res.providers[0]?.provider_key || 'openai';
      selectProvider(targetKey, res.providers, nextPresets, preserveTestResult);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load AI providers.', true);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const currentExisting = providers.find((p) => p.provider_key === selectedKey);
  const currentPreset = presets.find((p) => p.provider_key === selectedKey);
  const providerModels = currentExisting
    ? models.filter((m) => m.provider_id === currentExisting.id)
    : [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await saveAdminAiProvider({
        ...form,
        id: form.id || undefined,
        api_key: form.api_key.trim() || undefined,
      });
      notify(`Saved AI provider "${saved.display_name}" (credentials encrypted server-side).`);
      await loadAll(saved.provider_key);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save AI provider.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const draft: Record<string, unknown> = {
        ...form,
        api_key: form.api_key.trim() || undefined,
      };
      const res = form.id
        ? await testAdminAiProvider(form.id, draft)
        : await testAdminAiProviderDraft(draft);
      setTestResult(res);
      notify(
        res.ok
          ? `${form.display_name} connected (${res.latency_ms} ms)`
          : `${form.display_name} test failed: ${res.message}`,
        !res.ok
      );
      await loadAll(form.provider_key, true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Connection test failed.', true);
    } finally {
      setTesting(false);
    }
  };

  const handleDelete = async () => {
    if (!form.id) return;
    try {
      const res = await deleteAdminAiProvider(form.id);
      notify(res.archived ? 'Provider archived to preserve usage logs.' : 'Provider deleted.');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete provider.', true);
    }
  };

  const handleAddModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExisting) {
      notify('Save the provider first before registering custom models.', true);
      return;
    }
    try {
      await saveAdminAiModel({
        provider_id: currentExisting.id,
        model_id: modelForm.model_id.trim(),
        display_name: modelForm.display_name.trim() || modelForm.model_id.trim(),
        capabilities: modelForm.capabilities
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        max_input_tokens: Number(modelForm.max_input_tokens),
        max_output_tokens: Number(modelForm.max_output_tokens),
        priority: Number(modelForm.priority),
        fallback_order: Number(modelForm.fallback_order),
        is_enabled: modelForm.is_enabled,
      });
      setModelForm({
        model_id: '',
        display_name: '',
        capabilities: 'code_explain,debug,fix',
        max_input_tokens: 8000,
        max_output_tokens: 2000,
        priority: 50,
        fallback_order: 10,
        is_enabled: true,
      });
      notify('Dynamic AI model saved.');
      await loadAll(selectedKey);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save model.', true);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100';

  const displayKeys =
    presets.length > 0
      ? presets.map((p) => p.provider_key)
      : providers.map((p) => p.provider_key);

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Bot className="w-4 h-4 text-blue-600" />
            AI Providers &amp; Dynamic Models ({displayKeys.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Test saved or draft credentials before enabling. Disabled providers receive zero user requests.
          </p>
        </div>
        <div className="text-slate-500 tabular-nums">
          Today: {budgets.daily_used} reqs · Month: {budgets.monthly_used} reqs
        </div>
      </div>

      {/* Provider Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
        {displayKeys.map((key) => {
          const saved = providers.find((p) => p.provider_key === key);
          const preset = presets.find((p) => p.provider_key === key);
          const active = selectedKey === key;
          const healthLabel = !saved
            ? 'unconfigured'
            : !saved.is_enabled
            ? 'disabled'
            : saved.health_status || 'unknown';
          return (
            <button
              key={key}
              type="button"
              onClick={() => selectProvider(key, providers, presets)}
              className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {saved?.display_name || preset?.display_name || key}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {healthLabel}
                {saved?.is_primary ? ' · primary' : ''}
                {saved?.is_archived ? ' · archived' : ''}
              </div>
            </button>
          );
        })}
      </div>

      {/* Provider Config & Test Form */}
      <form
        onSubmit={handleSave}
        className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-slate-500 dark:text-slate-400">
            {currentExisting?.api_key_configured
              ? `Saved key: ${currentExisting.api_key_masked}`
              : 'No API key configured'}
            {currentExisting?.last_test_at
              ? ` · Last test: ${currentExisting.last_test_status} (${currentExisting.last_test_latency_ms ?? '—'} ms)`
              : ''}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="px-3 py-1.5 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            {form.id && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete / Archive
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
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
              required
              className={inputCls}
              value={form.display_name}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">API Adapter Format</label>
            <select
              className={inputCls}
              value={form.api_format}
              onChange={(e) => setForm({ ...form, api_format: e.target.value as AiApiFormat })}
            >
              <option value="openai_compatible">OpenAI-Compatible (/chat/completions)</option>
              <option value="gemini_rest">Google Gemini REST (:generateContent)</option>
              <option value="anthropic_messages">Anthropic Messages (/v1/messages)</option>
              <option value="cohere_v2">Cohere v2 Chat (/v2/chat)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">API Key (AES-256-GCM encrypted)</label>
            <input
              type="password"
              className={inputCls}
              placeholder={currentExisting?.api_key_masked || 'Enter API key (blank keeps saved)'}
              value={form.api_key}
              onChange={(e) => setForm({ ...form, api_key: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-slate-500 mb-1">Base URL</label>
            <input
              type="url"
              required
              className={inputCls}
              value={form.base_url}
              onChange={(e) => setForm({ ...form, base_url: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Default Model</label>
            <input
              required
              list="suggested-ai-models"
              className={inputCls}
              value={form.default_model}
              onChange={(e) => setForm({ ...form, default_model: e.target.value })}
            />
            {currentPreset && currentPreset.suggested_models.length > 0 && (
              <datalist id="suggested-ai-models">
                {currentPreset.suggested_models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            )}
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Fallback Model</label>
            <input
              className={inputCls}
              value={form.fallback_model}
              onChange={(e) => setForm({ ...form, fallback_model: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Organization / Project ID (optional)</label>
            <input
              className={inputCls}
              value={form.org_id}
              onChange={(e) => setForm({ ...form, org_id: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Priority (lower = higher)</label>
            <input
              type="number"
              className={`${inputCls} tabular-nums`}
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Timeout (ms)</label>
            <input
              type="number"
              className={`${inputCls} tabular-nums`}
              value={form.timeout_ms}
              onChange={(e) => setForm({ ...form, timeout_ms: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Daily Request Cap</label>
            <input
              type="number"
              className={`${inputCls} tabular-nums`}
              value={form.daily_budget_requests}
              onChange={(e) => setForm({ ...form, daily_budget_requests: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Monthly Request Cap</label>
            <input
              type="number"
              className={`${inputCls} tabular-nums`}
              value={form.monthly_budget_requests}
              onChange={(e) => setForm({ ...form, monthly_budget_requests: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_enabled}
              onChange={(e) => setForm({ ...form, is_enabled: e.target.checked })}
            />
            Provider Enabled
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_primary}
              onChange={(e) => setForm({ ...form, is_primary: e.target.checked })}
            />
            Primary Provider
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.allow_local_endpoint}
              onChange={(e) => setForm({ ...form, allow_local_endpoint: e.target.checked })}
            />
            Allow Local Endpoint
          </label>
        </div>

        {testResult && (
          <div
            className={`rounded-lg border p-3 space-y-1 ${
              testResult.ok
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                : 'border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="font-semibold">
              {testResult.ok ? 'PASS' : 'FAIL'} · HTTP {testResult.http_status ?? '—'} · {testResult.latency_ms} ms
              {testResult.error_category ? ` · ${testResult.error_category}` : ''}
              {testResult.timestamp ? ` · ${new Date(testResult.timestamp).toLocaleTimeString()}` : ''}
            </div>
            <div>{testResult.message}</div>
          </div>
        )}
      </form>

      {/* Dynamic Model Management */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="font-bold text-sm text-slate-900 dark:text-white">
          Dynamic Model Catalog for {form.display_name} ({providerModels.length})
        </div>
        <form onSubmit={handleAddModel} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input
            required
            className={`${inputCls} sm:col-span-2 font-mono`}
            placeholder="Model ID (e.g. gpt-4.1-mini)"
            value={modelForm.model_id}
            onChange={(e) => setModelForm({ ...modelForm, model_id: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="Display Name"
            value={modelForm.display_name}
            onChange={(e) => setModelForm({ ...modelForm, display_name: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="Capabilities (csv)"
            value={modelForm.capabilities}
            onChange={(e) => setModelForm({ ...modelForm, capabilities: e.target.value })}
          />
          <input
            type="number"
            className={`${inputCls} tabular-nums`}
            placeholder="Priority"
            value={modelForm.priority}
            onChange={(e) => setModelForm({ ...modelForm, priority: Number(e.target.value) })}
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Model
          </button>
        </form>
        {providerModels.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {providerModels.map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold">{m.model_id}</span> · {m.display_name} ·{' '}
                  <span className="text-slate-500">priority {m.priority} · {m.is_enabled ? 'enabled' : 'disabled'}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAdminAiModel(m.id);
                    notify(`Removed model ${m.model_id}.`);
                    await loadAll(selectedKey);
                  }}
                  className="text-rose-600 hover:underline cursor-pointer"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Logs */}
      {logs.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <div className="font-semibold">Recent AI Request Audit Log ({logs.length})</div>
          <div className="space-y-1 text-slate-500 font-mono max-h-48 overflow-y-auto">
            {logs.slice(0, 15).map((l, idx) => (
              <div key={idx}>
                {String(l.created_at)} · {String(l.action)} · {String(l.model)} · {String(l.status)} ({String(l.latency_ms)}ms)
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
