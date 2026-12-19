/**
 * AJK CodeDoctor AI — Admin Route & Navigation Menu Builder
 * Allows authorized admins to configure the secret admin base route, brand title,
 * module order, group names, labels, and visibility from the database.
 */

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Save } from 'lucide-react';
import { fetchAdminShellConfig, saveAdminShellConfig, type AdminDashboardConfig } from '../../expandedApi';

interface AdminNavigationEditorProps {
  onConfigSaved?: (cfg: AdminDashboardConfig) => void;
}

export function AdminNavigationEditor({ onConfigSaved }: AdminNavigationEditorProps) {
  const [config, setConfig] = useState<AdminDashboardConfig | null>(null);
  const [status, setStatus] = useState<{ msg: string; isError?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchAdminShellConfig()
      .then(setConfig)
      .catch((err) => setStatus({ msg: err instanceof Error ? err.message : 'Unable to load admin config.', isError: true }));
  }, []);

  if (!config) {
    return <div className="text-xs text-slate-500 p-4">Loading admin navigation configuration...</div>;
  }

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.menu_items.length) return;
    const copy = [...config.menu_items];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setConfig({ ...config, menu_items: copy.map((m, i) => ({ ...m, order: (i + 1) * 10 })) });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const updated = await saveAdminShellConfig({
        admin_base_path: config.admin_base_path,
        admin_brand_title: config.admin_brand_title,
        sidebar_default_theme: config.sidebar_default_theme,
        menu_items: config.menu_items,
      });
      setConfig(updated);
      setStatus({
        msg: `Saved. Independent Admin URL is now "${updated.admin_base_path}". Previous routes return 404.`,
      });
      onConfigSaved?.(updated);
      if (typeof window !== 'undefined' && window.location.pathname !== updated.admin_base_path) {
        window.history.pushState({}, '', updated.admin_base_path);
      }
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Failed to save configuration.', isError: true });
    } finally {
      setSaving(false);
    }
  };

  const inputCls = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs';

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Independent Admin Route &amp; Menu Builder</h2>
        <p className="text-xs text-slate-500">
          Customize the standalone admin URL path, console branding, sidebar groups, item labels, order, and visibility. Core Settings &amp; Overview remain locked visible to prevent lockout.
        </p>
      </div>

      {status && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${status.isError ? 'border-red-300 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
          {status.msg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs">
        <div>
          <label className="block font-medium mb-1">Admin Dashboard Base Route</label>
          <input
            className={`${inputCls} font-mono`}
            value={config.admin_base_path}
            onChange={(e) => setConfig({ ...config, admin_base_path: e.target.value })}
            placeholder="/admin-control-center"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Admin Console Title</label>
          <input
            className={inputCls}
            value={config.admin_brand_title}
            onChange={(e) => setConfig({ ...config, admin_brand_title: e.target.value })}
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Default Sidebar Theme</label>
          <select
            className={inputCls}
            value={config.sidebar_default_theme}
            onChange={(e) => setConfig({ ...config, sidebar_default_theme: e.target.value === 'light' ? 'light' : 'dark' })}
          >
            <option value="dark">Dark Console</option>
            <option value="light">Light Console</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] text-slate-500">
              <th className="p-2.5">Module ID</th>
              <th className="p-2.5">Label</th>
              <th className="p-2.5">Group</th>
              <th className="p-2.5">Visible</th>
              <th className="p-2.5 text-right">Order</th>
            </tr>
          </thead>
          <tbody>
            {config.menu_items.map((item, idx) => {
              const locked = item.id === 'overview' || item.id === 'settings' || item.id === 'admin-nav';
              return (
                <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="p-2 font-mono text-[11px] text-slate-500">{item.id}</td>
                  <td className="p-2">
                    <input
                      className="w-full min-w-[140px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                      value={item.label}
                      onChange={(e) => {
                        const next = [...config.menu_items];
                        next[idx] = { ...item, label: e.target.value };
                        setConfig({ ...config, menu_items: next });
                      }}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      className="w-full min-w-[120px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                      value={item.group}
                      onChange={(e) => {
                        const next = [...config.menu_items];
                        next[idx] = { ...item, group: e.target.value };
                        setConfig({ ...config, menu_items: next });
                      }}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={locked ? true : item.enabled}
                      onChange={(e) => {
                        const next = [...config.menu_items];
                        next[idx] = { ...item, enabled: e.target.checked };
                        setConfig({ ...config, menu_items: next });
                      }}
                    />
                  </td>
                  <td className="p-2 text-right space-x-1 whitespace-nowrap">
                    <button type="button" onClick={() => move(idx, -1)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><ArrowUp className="w-3.5 h-3.5 inline" /></button>
                    <button type="button" onClick={() => move(idx, 1)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><ArrowDown className="w-3.5 h-3.5 inline" /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer">
          <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Admin Route & Menu'}
        </button>
      </div>
    </form>
  );
}
