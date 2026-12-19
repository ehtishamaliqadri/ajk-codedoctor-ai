/**
 * AJK CodeDoctor AI — Admin SEO Automation Panel
 * Controls automated 1-minute sitemap refresh, robots.txt preview, and llm.xml / llms.txt manifests.
 */

import { useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import {
  fetchAdminSeoAutomationStatus,
  saveAdminRobotsSettings,
  saveAdminSeoAutomationConfig,
  triggerAdminSitemapRefresh,
  type SitemapAutomationStatus,
  type SitemapHistoryEntry,
} from '../../expandedApi';

export function AdminSeoAutomationPanel({ mode }: { mode: 'sitemap' | 'robots' | 'llm' }) {
  const [status, setStatus] = useState<SitemapAutomationStatus | null>(null);
  const [history, setHistory] = useState<SitemapHistoryEntry[]>([]);
  const [canonicalBase, setCanonicalBase] = useState('');
  const [disallowText, setDisallowText] = useState('');
  const [robotsPreview, setRobotsPreview] = useState('');
  const [llmXmlPreview, setLlmXmlPreview] = useState('');
  const [llmsTxtPreview, setLlmsTxtPreview] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await fetchAdminSeoAutomationStatus();
    setStatus(res.status);
    setHistory(res.history || []);
    setCanonicalBase(res.robots_settings?.canonical_base_url || '');
    setDisallowText((res.robots_settings?.robots_disallow_paths || []).join('\n'));
    setRobotsPreview(res.robots_preview);
    setLlmXmlPreview(res.llm_xml_preview);
    setLlmsTxtPreview(res.llms_txt_preview);
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [mode]);

  const refreshNow = async () => {
    setErr('');
    const res = await triggerAdminSitemapRefresh();
    setStatus(res.status);
    setHistory(res.history || []);
    setMsg(res.changed ? 'Sitemap regenerated (content hash changed).' : 'Sitemap checked (no changes detected).');
  };

  const saveConfig = async () => {
    if (!status) return;
    setErr('');
    const updated = await saveAdminSeoAutomationConfig({
      auto_refresh_enabled: status.auto_refresh_enabled,
      llm_xml_enabled: status.llm_xml_enabled,
      llms_txt_enabled: status.llms_txt_enabled,
      llm_xml_note: status.llm_xml_note,
    });
    setStatus(updated);
    setMsg('SEO automation configuration saved.');
  };

  const saveRobots = async () => {
    setErr('');
    setMsg('');
    try {
      const paths = disallowText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await saveAdminRobotsSettings({
        canonical_base_url: canonicalBase.trim(),
        robots_disallow_paths: paths,
      });
      setCanonicalBase(res.robots_settings.canonical_base_url);
      setDisallowText(res.robots_settings.robots_disallow_paths.join('\n'));
      setRobotsPreview(res.robots_preview);
      setMsg('robots.txt settings saved.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to save robots.txt settings.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {mode === 'sitemap' ? 'Automated Sitemap (1-Minute Refresh)' : mode === 'robots' ? 'Robots.txt Settings' : 'AI Crawler Guidance (llm.xml & llms.txt)'}
          </h2>
          <p className="text-xs text-slate-500">
            {mode === 'llm'
              ? 'Note: llm.xml and llms.txt are site-specific discovery manifests generated from real public pages — not universal search ranking standards.'
              : 'Live output is served directly from canonical public catalog routes and excludes private/admin paths.'}
          </p>
        </div>
        <button type="button" onClick={() => void refreshNow()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Sitemap Now
        </button>
      </div>

      {err && <div className="rounded-lg border border-red-300 bg-red-50 text-red-700 px-3 py-2 text-xs">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 px-3 py-2 text-xs">{msg}</div>}

      {status && mode === 'sitemap' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div><div className="text-slate-500 text-[11px]">URL Count</div><div className="font-bold text-base tabular-nums">{status.url_count}</div></div>
              <div><div className="text-slate-500 text-[11px]">Refresh Interval</div><div className="font-bold text-base tabular-nums">{Math.round(status.refresh_interval_ms / 1000)}s</div></div>
              <div><div className="text-slate-500 text-[11px]">Regenerations</div><div className="font-bold text-base tabular-nums">{status.refresh_count}</div></div>
              <div><div className="text-slate-500 text-[11px]">Last Trigger</div><div className="font-bold text-sm">{status.last_trigger}</div></div>
            </div>
            <div className="text-[11px] text-slate-500 space-y-1">
              <div>Last Checked: {status.last_checked_at || 'Pending'}</div>
              <div>Last Generated: {status.last_generated_at || 'Pending'}</div>
              <div className="font-mono break-all">SHA-256: {status.content_hash || '—'}</div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={status.auto_refresh_enabled} onChange={(e) => setStatus({ ...status, auto_refresh_enabled: e.target.checked })} />
                Enable automatic 60-second change-detection refresh
              </label>
              <button type="button" onClick={() => void saveConfig()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-900 text-white font-semibold cursor-pointer">
                <Save className="w-3 h-3" /> Save
              </button>
            </div>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline inline-block">Open live /sitemap.xml</a>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden text-xs">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 font-semibold">
              Recent Regeneration History ({history.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                    <th className="py-2 px-4">Timestamp</th>
                    <th className="py-2 px-4">Trigger</th>
                    <th className="py-2 px-4 text-right">URLs</th>
                    <th className="py-2 px-4">SHA-256</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 px-4 whitespace-nowrap">{new Date(h.generated_at).toLocaleString()}</td>
                      <td className="py-2 px-4 font-mono">{h.trigger}</td>
                      <td className="py-2 px-4 text-right tabular-nums">{h.url_count}</td>
                      <td className="py-2 px-4 font-mono text-[11px] truncate max-w-[200px]">{h.content_hash}</td>
                    </tr>
                  ))}
                  {history.length === 0 && (
                    <tr><td colSpan={4} className="py-4 px-4 text-center text-slate-400">No sitemap history recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {mode === 'robots' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3">
            <label className="space-y-1">
              <span className="font-semibold block">Canonical Base Domain (optional)</span>
              <input
                type="url"
                value={canonicalBase}
                onChange={(e) => setCanonicalBase(e.target.value)}
                placeholder="https://example.com"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold block">Disallowed Paths (one per line — admin &amp; private routes)</span>
              <textarea
                rows={5}
                value={disallowText}
                onChange={(e) => setDisallowText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 font-mono text-[11px]"
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">Open live /robots.txt</a>
            <button type="button" onClick={() => void saveRobots()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-900 dark:bg-blue-600 text-white font-semibold cursor-pointer">
              <Save className="w-3 h-3" /> Save robots.txt
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto">{robotsPreview}</pre>
        </div>
      )}

      {status && mode === 'llm' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={status.llm_xml_enabled} onChange={(e) => setStatus({ ...status, llm_xml_enabled: e.target.checked })} /> Enable /llm.xml
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={status.llms_txt_enabled} onChange={(e) => setStatus({ ...status, llms_txt_enabled: e.target.checked })} /> Enable /llms.txt
            </label>
            <button type="button" onClick={() => void saveConfig()} className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-900 text-white font-semibold cursor-pointer">
              <Save className="w-3 h-3" /> Save
            </button>
          </div>
          <textarea
            rows={2}
            value={status.llm_xml_note}
            onChange={(e) => setStatus({ ...status, llm_xml_note: e.target.value })}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 text-xs"
          />
          <div>
            <div className="font-semibold mb-1">Live Preview: <a href="/llm.xml" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">/llm.xml</a></div>
            <pre className="max-h-56 overflow-auto p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px]">{llmXmlPreview}</pre>
          </div>
          <div>
            <div className="font-semibold mb-1">Live Preview: <a href="/llms.txt" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">/llms.txt</a></div>
            <pre className="max-h-48 overflow-auto p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px]">{llmsTxtPreview}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
