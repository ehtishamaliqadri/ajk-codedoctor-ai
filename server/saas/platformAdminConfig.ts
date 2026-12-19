/**
 * AJK CodeDoctor AI — Independent Admin Dashboard Configuration Store
 * Stores customizable admin base route, navigation layout/order/visibility, and overview widgets.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

export interface AdminDbAdapter {
  execRaw(sql: string): void;
  runStmt(sql: string, params?: unknown[]): number;
  queryAll(sql: string, params?: unknown[]): Record<string, unknown>[];
  queryOne(sql: string, params?: unknown[]): Record<string, unknown> | null;
  insertAuditStmt(adminUserId: string, action: string, entityType: string, entityId: string, details?: unknown): void;
  createNotificationInternal?(userId: string, title: string, message: string, category: string): void;
  persistSqlJs(): void;
}

export interface AdminMenuItemConfig {
  id: string;
  label: string;
  group: string;
  order: number;
  enabled: boolean;
}

export interface AdminDashboardConfig {
  admin_base_path: string;
  previous_paths: string[];
  admin_brand_title: string;
  sidebar_default_theme: 'dark' | 'light';
  menu_items: AdminMenuItemConfig[];
  dashboard_widgets: string[];
  updated_at: string;
}

export const DEFAULT_ADMIN_BASE_PATH = '/admin-control-center';

const RESERVED_PATH_PREFIXES = [
  '/api',
  '/storage',
  '/assets',
  '/workbench',
  '/login',
  '/register',
  '/pricing',
  '/features',
  '/download',
  '/downloads',
  '/docs',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
  '/faq',
  '/security',
  '/robots.txt',
  '/sitemap.xml',
  '/llm.xml',
  '/llms.txt',
];

export const DEFAULT_ADMIN_MENU_ITEMS: AdminMenuItemConfig[] = [
  { id: 'overview', label: 'Overview', group: 'Core', order: 1, enabled: true },
  { id: 'analytics', label: 'Analytics', group: 'Core', order: 2, enabled: true },
  { id: 'users', label: 'Users', group: 'Core', order: 3, enabled: true },
  { id: 'packages', label: 'Packages', group: 'Billing & Plans', order: 10, enabled: true },
  { id: 'subscriptions', label: 'Subscriptions', group: 'Billing & Plans', order: 11, enabled: true },
  { id: 'payments', label: 'Payments', group: 'Billing & Plans', order: 12, enabled: true },
  { id: 'payment-methods', label: 'Legacy Checkout Methods', group: 'Billing & Plans', order: 13, enabled: true },
  { id: 'binance-pay', label: 'Binance Pay', group: 'Billing & Plans', order: 14, enabled: true },
  { id: 'accounting', label: 'Accounting & Ledger', group: 'Billing & Plans', order: 15, enabled: true },
  { id: 'deposit-gateways', label: 'Deposit Gateways', group: 'Finance Builders', order: 20, enabled: true },
  { id: 'deposit-requests', label: 'Deposit Requests', group: 'Finance Builders', order: 21, enabled: true },
  { id: 'withdrawal-gateways', label: 'Withdrawal Gateways', group: 'Finance Builders', order: 22, enabled: true },
  { id: 'withdrawal-requests', label: 'Withdrawal Requests', group: 'Finance Builders', order: 23, enabled: true },
  { id: 'affiliates', label: 'Affiliate Earnings', group: 'Affiliates', order: 30, enabled: true },
  { id: 'affiliate-withdrawals', label: 'Affiliate Withdrawals', group: 'Affiliates', order: 31, enabled: true },
  { id: 'ads', label: 'Advertisement Management', group: 'Growth & Content', order: 40, enabled: true },
  { id: 'website-content', label: 'Website Banners', group: 'Growth & Content', order: 41, enabled: true },
  { id: 'cms', label: 'CMS Pages', group: 'Growth & Content', order: 42, enabled: true },
  { id: 'branding', label: 'Branding & Logos', group: 'Growth & Content', order: 43, enabled: true },
  { id: 'website-scans', label: 'Website Scanner Admin', group: 'Intelligence & SEO', order: 50, enabled: true },
  { id: 'code-scanner', label: 'Code Scanner Admin', group: 'Intelligence & SEO', order: 51, enabled: true },
  { id: 'seo-intel', label: 'SEO / AEO / GEO / AI Visibility', group: 'Intelligence & SEO', order: 52, enabled: true },
  { id: 'research', label: 'Research Providers', group: 'Intelligence & SEO', order: 53, enabled: true },
  { id: 'sitemap-settings', label: 'Sitemap Settings', group: 'SEO Automation', order: 60, enabled: true },
  { id: 'robots-settings', label: 'Robots.txt Settings', group: 'SEO Automation', order: 61, enabled: true },
  { id: 'llm-settings', label: 'AI Crawler Guidance', group: 'SEO Automation', order: 62, enabled: true },
  { id: 'seo-admin', label: 'SEO Overrides & Redirects', group: 'SEO Automation', order: 63, enabled: true },
  { id: 'ai', label: 'AI Providers', group: 'Platform & Ops', order: 70, enabled: true },
  { id: 'email', label: 'Email & SMTP', group: 'Platform & Ops', order: 71, enabled: true },
  { id: 'releases', label: 'Release Management', group: 'Platform & Ops', order: 72, enabled: true },
  { id: 'security-logs', label: 'Security & Logs', group: 'Platform & Ops', order: 73, enabled: true },
  { id: 'admin-nav', label: 'Admin Route & Menu Builder', group: 'Platform & Ops', order: 74, enabled: true },
  { id: 'settings', label: 'System Settings', group: 'Platform & Ops', order: 75, enabled: true },
];

export const DEFAULT_DASHBOARD_WIDGETS = [
  'revenue_summary',
  'users_summary',
  'subscriptions_summary',
  'pending_finance_requests',
  'affiliate_payouts_queue',
  'system_health',
];

const VALID_MENU_IDS = new Set(DEFAULT_ADMIN_MENU_ITEMS.map((m) => m.id));

export function normalizeAdminBasePath(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return DEFAULT_ADMIN_BASE_PATH;
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const cleaned = withSlash.replace(/\/+$/, '').toLowerCase().replace(/[^a-z0-9/_-]/g, '');
  if (!cleaned || cleaned === '/' || cleaned.length < 4 || cleaned.length > 64) {
    throw new Error('Admin route must be 4–64 characters using lowercase letters, numbers, hyphens, or underscores (e.g. /admin-control-center).');
  }
  if (cleaned.includes('..') || cleaned.includes('//')) {
    throw new Error('Admin route cannot contain consecutive slashes or parent-directory segments.');
  }
  for (const prefix of RESERVED_PATH_PREFIXES) {
    if (cleaned === prefix || cleaned.startsWith(`${prefix}/`)) {
      throw new Error(`Admin route cannot conflict with reserved path "${prefix}".`);
    }
  }
  return cleaned;
}

export class PlatformAdminConfigStore {
  private readonly db: AdminDbAdapter;

  constructor(db: AdminDbAdapter) {
    this.db = db;
  }

  initSchema(): void {
    this.db.execRaw(`
      CREATE TABLE IF NOT EXISTS admin_config (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  getConfig(): AdminDashboardConfig {
    const row = this.db.queryOne('SELECT value_json, updated_at FROM admin_config WHERE key = ?', ['shell_config']);
    const fallback: AdminDashboardConfig = {
      admin_base_path: DEFAULT_ADMIN_BASE_PATH,
      previous_paths: [],
      admin_brand_title: 'AJK CodeDoctor AI — Admin Console',
      sidebar_default_theme: 'dark',
      menu_items: DEFAULT_ADMIN_MENU_ITEMS.map((m) => ({ ...m })),
      dashboard_widgets: [...DEFAULT_DASHBOARD_WIDGETS],
      updated_at: new Date().toISOString(),
    };
    if (!row) return fallback;
    try {
      const parsed = JSON.parse(String(row.value_json || '{}')) as Partial<AdminDashboardConfig>;
      const savedById = new Map<string, AdminMenuItemConfig>();
      if (Array.isArray(parsed.menu_items)) {
        for (const item of parsed.menu_items) {
          if (item && typeof item.id === 'string' && VALID_MENU_IDS.has(item.id)) {
            savedById.set(item.id, {
              id: item.id,
              label: String(item.label || '').trim().slice(0, 60) || item.id,
              group: String(item.group || 'General').trim().slice(0, 40) || 'General',
              order: Number.isFinite(Number(item.order)) ? Number(item.order) : 99,
              enabled: item.enabled !== false,
            });
          }
        }
      }
      // Merge defaults so newly added admin modules always appear safely
      const mergedItems = DEFAULT_ADMIN_MENU_ITEMS.map((def) => {
        const saved = savedById.get(def.id);
        return saved ? { ...def, ...saved } : { ...def };
      }).sort((a, b) => a.order - b.order);

      return {
        admin_base_path:
          typeof parsed.admin_base_path === 'string' && parsed.admin_base_path.startsWith('/')
            ? parsed.admin_base_path
            : DEFAULT_ADMIN_BASE_PATH,
        previous_paths: Array.isArray(parsed.previous_paths)
          ? parsed.previous_paths.filter((x): x is string => typeof x === 'string').slice(-10)
          : [],
        admin_brand_title:
          typeof parsed.admin_brand_title === 'string' && parsed.admin_brand_title.trim()
            ? parsed.admin_brand_title.trim().slice(0, 80)
            : fallback.admin_brand_title,
        sidebar_default_theme: parsed.sidebar_default_theme === 'light' ? 'light' : 'dark',
        menu_items: mergedItems,
        dashboard_widgets: Array.isArray(parsed.dashboard_widgets)
          ? parsed.dashboard_widgets.filter((w): w is string => DEFAULT_DASHBOARD_WIDGETS.includes(w))
          : [...DEFAULT_DASHBOARD_WIDGETS],
        updated_at: String(row.updated_at || fallback.updated_at),
      };
    } catch {
      return fallback;
    }
  }

  updateConfig(
    patch: {
      admin_base_path?: string;
      admin_brand_title?: string;
      sidebar_default_theme?: 'dark' | 'light';
      menu_items?: AdminMenuItemConfig[];
      dashboard_widgets?: string[];
    },
    adminUserId: string
  ): AdminDashboardConfig {
    const current = this.getConfig();
    const nextPath =
      patch.admin_base_path !== undefined
        ? normalizeAdminBasePath(patch.admin_base_path)
        : current.admin_base_path;

    const previousPaths = [...current.previous_paths];
    if (nextPath !== current.admin_base_path && !previousPaths.includes(current.admin_base_path)) {
      previousPaths.push(current.admin_base_path);
    }

    let nextMenu = current.menu_items;
    if (Array.isArray(patch.menu_items)) {
      const valid = new Map<string, AdminMenuItemConfig>();
      for (const item of patch.menu_items) {
        if (item && typeof item.id === 'string' && VALID_MENU_IDS.has(item.id)) {
          // Never allow hiding admin-nav or settings completely to prevent admin lockout
          const lockVisible = item.id === 'admin-nav' || item.id === 'settings' || item.id === 'overview';
          valid.set(item.id, {
            id: item.id,
            label: String(item.label || item.id).trim().slice(0, 60) || item.id,
            group: String(item.group || 'General').trim().slice(0, 40) || 'General',
            order: Number.isFinite(Number(item.order)) ? Number(item.order) : 99,
            enabled: lockVisible ? true : item.enabled !== false,
          });
        }
      }
      nextMenu = DEFAULT_ADMIN_MENU_ITEMS.map((def) => valid.get(def.id) ?? def).sort((a, b) => a.order - b.order);
    }

    const next: AdminDashboardConfig = {
      admin_base_path: nextPath,
      previous_paths: previousPaths.filter((p) => p !== nextPath).slice(-10),
      admin_brand_title:
        patch.admin_brand_title !== undefined
          ? patch.admin_brand_title.trim().slice(0, 80) || current.admin_brand_title
          : current.admin_brand_title,
      sidebar_default_theme:
        patch.sidebar_default_theme === 'light'
          ? 'light'
          : patch.sidebar_default_theme === 'dark'
          ? 'dark'
          : current.sidebar_default_theme,
      menu_items: nextMenu,
      dashboard_widgets: Array.isArray(patch.dashboard_widgets)
        ? patch.dashboard_widgets.filter((w) => DEFAULT_DASHBOARD_WIDGETS.includes(w))
        : current.dashboard_widgets,
      updated_at: new Date().toISOString(),
    };

    this.db.runStmt(
      'INSERT OR REPLACE INTO admin_config (key, value_json, updated_at) VALUES (?, ?, ?)',
      ['shell_config', JSON.stringify(next), next.updated_at]
    );
    this.db.insertAuditStmt(adminUserId, 'update_admin_shell_config', 'admin_config', 'shell_config', {
      admin_base_path: next.admin_base_path,
      changed_path: nextPath !== current.admin_base_path,
      enabled_modules: next.menu_items.filter((m) => m.enabled).length,
    });
    this.db.persistSqlJs();
    return next;
  }

  matchesAdminPath(pathname: string): boolean {
    const clean = String(pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
    const base = this.getConfig().admin_base_path.toLowerCase();
    return clean === base || clean.startsWith(`${base}/`);
  }

  isRetiredAdminPath(pathname: string): boolean {
    const clean = String(pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
    const cfg = this.getConfig();
    if (clean === cfg.admin_base_path.toLowerCase()) return false;
    return cfg.previous_paths.some((p) => clean === p.toLowerCase() || clean.startsWith(`${p.toLowerCase()}/`));
  }
}
