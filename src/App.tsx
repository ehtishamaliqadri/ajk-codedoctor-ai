/**
 * @license
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Boxes,
  ChevronDown,
  Clock,
  Code2,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Play,
  Rocket,
  SearchCheck,
  SearchCode,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  clearAllHistory,
  deleteScanById,
  fetchFixtures,
  fetchHealth,
  fetchHistory,
  fetchPublicBootstrap,
  fetchPublicSeoConfig,
  fetchSaasProfile,
  fetchScanById,
  isDesktopRuntime,
  logoutSaasAccount,
  trackAffiliateClick,
} from './api';
import { AdSlotRenderer } from './components/AdSlotRenderer';
import { IndependentAdminShell } from './components/admin/IndependentAdminShell';
import { AffiliatePortal } from './components/AffiliatePortal';
import { DeploymentChecklistView } from './components/DeploymentChecklistView';
import { AboutView, DocumentationView, SettingsView } from './components/DocsAndAbout';
import { FindingsExplorer } from './components/FindingsExplorer';
import { OfficialWebsite } from './components/OfficialWebsite';
import { WebsiteIntelHub } from './components/seo/WebsiteIntelHub';
import { UserDashboard } from './components/UserDashboard';
import { WebsiteScannerPanel } from './components/WebsiteScannerPanel';
import { DashboardOverviewView } from './components/workspace/DashboardOverviewView';
import { NewScanHub, type NewScanCategory } from './components/workspace/NewScanHub';
import { ProjectsManagerView } from './components/workspace/ProjectsManagerView';
import { SecurityCenterView } from './components/workspace/SecurityCenterView';
import { UnifiedReportsView, UnifiedScanHistoryView } from './components/workspace/UnifiedReportsHistory';
import { checkAdminShellRoute } from './expandedApi';
import { PUBLIC_PAGE_BY_PATH, isPrivateWorkbenchPath, normalizePublicPath } from './seo/siteCatalog';
import { workspaceApi, type UnifiedDashboardSummary } from './workspaceApi';
import type {
  EffectiveEntitlements,
  FixtureItem,
  PublicBootstrapConfig,
  SaasUser,
  ScanHistoryItem,
  ScanMode,
  ScanReport,
  SeoPublicConfig,
  WorkbenchSection,
} from './types';

type IntelWorkspaceTab =
  | 'overview'
  | 'setup'
  | 'crawls'
  | 'findings'
  | 'keywords'
  | 'ai_visibility'
  | 'competitors'
  | 'backlinks'
  | 'monitoring'
  | 'recommendations'
  | 'reports'
  | 'compare';

interface NavEntry {
  key: string;
  id: WorkbenchSection;
  label: string;
  icon: typeof LayoutDashboard;
  scanMode?: NewScanCategory;
  intelTab?: IntelWorkspaceTab;
}

interface NavGroup {
  group: string;
  items: NavEntry[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Dashboard',
    items: [
      { key: 'dashboard', id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
      { key: 'account', id: 'account', label: 'Account & Plan', icon: UserCircle2 },
    ],
  },
  {
    group: 'New Scan',
    items: [
      { key: 'new-scan-launcher', id: 'new-scan', label: 'All Scan Types', icon: Play, scanMode: 'launcher' },
      { key: 'new-scan-code', id: 'new-scan', label: 'File & Code', icon: Code2, scanMode: 'code' },
    ],
  },
  {
    group: 'Workspace',
    items: [
      { key: 'projects', id: 'projects', label: 'Projects', icon: FolderKanban },
      { key: 'websites', id: 'websites', label: 'Websites', icon: Globe, intelTab: 'overview' },
      { key: 'seo-intel', id: 'seo-intel', label: 'SEO Intelligence', icon: SearchCode, intelTab: 'overview' },
      { key: 'ai-intel', id: 'ai-intel', label: 'AI Intelligence', icon: Sparkles, intelTab: 'ai_visibility' },
    ],
  },
  {
    group: 'Security',
    items: [
      { key: 'security-center', id: 'security-center', label: 'Security Center', icon: ShieldAlert },
      { key: 'website-scanner', id: 'website-scanner', label: 'Website Scanner', icon: ShieldCheck },
      { key: 'results', id: 'results', label: 'Scan Results', icon: SearchCheck },
      { key: 'php', id: 'php', label: 'PHP Analysis', icon: Code2 },
      { key: 'laravel', id: 'laravel', label: 'Laravel Analysis', icon: Boxes },
      { key: 'deployment', id: 'deployment', label: 'Deployment Check', icon: Rocket },
    ],
  },
  {
    group: 'Reports',
    items: [
      { key: 'reports', id: 'reports', label: 'Reports Center', icon: FileSpreadsheet },
      { key: 'history', id: 'history', label: 'Scan History', icon: Clock },
    ],
  },
  {
    group: 'Account & Info',
    items: [
      { key: 'affiliate', id: 'affiliate', label: 'Refer & Earn', icon: SearchCheck },
      { key: 'settings', id: 'settings', label: 'Settings', icon: Settings },
      { key: 'docs', id: 'docs', label: 'Documentation', icon: BookOpen },
      { key: 'about', id: 'about', label: 'About', icon: Info },
    ],
  },
];

const SECTION_LABELS: Partial<Record<WorkbenchSection, string>> = {
  dashboard: 'Dashboard Overview',
  'new-scan': 'New Scan',
  projects: 'Projects',
  websites: 'Websites',
  'seo-intel': 'SEO Intelligence',
  'ai-intel': 'AI Intelligence',
  'security-center': 'Security Center',
  'website-scanner': 'Website Scanner',
  results: 'Scan Results',
  security: 'Security Analysis',
  php: 'PHP Analysis',
  laravel: 'Laravel Analysis',
  deployment: 'Deployment Check',
  reports: 'Reports Center',
  history: 'Scan History',
  affiliate: 'Refer & Earn',
  account: 'Account & Plan',
  settings: 'Settings',
  docs: 'Documentation',
  about: 'About',
};

const WORKBENCH_SECTION_PATHS: Partial<Record<WorkbenchSection, string>> = {
  dashboard: '/workbench',
  'new-scan': '/workbench/new-scan',
  projects: '/workbench/projects',
  websites: '/workbench/websites',
  'seo-intel': '/workbench/seo-intel',
  'ai-intel': '/workbench/ai-intel',
  'security-center': '/workbench/security-center',
  'website-scanner': '/workbench/website-scanner',
  results: '/workbench/results',
  security: '/workbench/security',
  php: '/workbench/php',
  laravel: '/workbench/laravel',
  deployment: '/workbench/deployment',
  reports: '/workbench/reports',
  history: '/workbench/history',
  affiliate: '/workbench/affiliate',
  account: '/workbench/account',
  settings: '/workbench/settings',
  docs: '/workbench/docs',
  about: '/workbench/about',
};

const WORKBENCH_PATH_TO_SECTION = new Map<string, WorkbenchSection>(
  Object.entries(WORKBENCH_SECTION_PATHS).map(([sec, p]) => [p as string, sec as WorkbenchSection])
);

function sectionToWorkbenchPath(sec: WorkbenchSection): string {
  return WORKBENCH_SECTION_PATHS[sec] || '/workbench';
}

function parseWorkbenchSectionFromPath(rawPath: string): WorkbenchSection {
  const norm = normalizePublicPath(rawPath);
  if (norm === '/workbench' || norm === '/workbench/dashboard') return 'dashboard';
  return WORKBENCH_PATH_TO_SECTION.get(norm) || 'dashboard';
}

export default function App() {
  const desktopRuntime = isDesktopRuntime();
  const [publicPath, setPublicPath] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizePublicPath(window.location.pathname) : '/'
  );
  const [section, setSection] = useState<WorkbenchSection>(() => {
    if (desktopRuntime || typeof window === 'undefined') return 'dashboard';
    const current = normalizePublicPath(window.location.pathname);
    return isPrivateWorkbenchPath(current) ? parseWorkbenchSectionFromPath(current) : 'website';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('ajk_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [defaultMode, setDefaultMode] = useState<ScanMode>('full');
  const [githubRepo, setGithubRepo] = useState('');
  const [publicSeo, setPublicSeo] = useState<SeoPublicConfig | null>(null);
  const [publicBootstrap, setPublicBootstrap] = useState<PublicBootstrapConfig | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [isIndependentAdminRoute, setIsIndependentAdminRoute] = useState(false);
  const [isRetiredAdminRoute, setIsRetiredAdminRoute] = useState(false);
  const initialAdminPathCandidate =
    !desktopRuntime && typeof window !== 'undefined'
      ? (() => {
          const current = normalizePublicPath(window.location.pathname);
          return !PUBLIC_PAGE_BY_PATH.has(current) && !isPrivateWorkbenchPath(current);
        })()
      : false;
  const [adminRouteChecking, setAdminRouteChecking] = useState<boolean>(initialAdminPathCandidate);

  const [signedInUser, setSignedInUser] = useState<SaasUser | null>(null);
  const [sessionRestoring, setSessionRestoring] = useState<boolean>(
    !desktopRuntime && !initialAdminPathCandidate
  );
  const [entitlements, setEntitlements] = useState<EffectiveEntitlements | null>(null);
  const [checkoutPreselect, setCheckoutPreselect] = useState<{ planId: string; durationId: string } | null>(null);
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return sessionStorage.getItem('ajk_pending_ref') || '';
  });

  const [phpCliAvailable, setPhpCliAvailable] = useState(false);
  const [fixtures, setFixtures] = useState<FixtureItem[]>([]);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [activeScan, setActiveScan] = useState<ScanReport | null>(null);
  const [dashboardSummary, setDashboardSummary] = useState<UnifiedDashboardSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [intelTab, setIntelTab] = useState<IntelWorkspaceTab>('overview');
  const [newScanMode, setNewScanMode] = useState<NewScanCategory>('launcher');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('ajk_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!mobileMenuOpen && !accountMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [mobileMenuOpen, accountMenuOpen]);

  useEffect(() => {
    if (desktopRuntime) return;
    const syncAdminRoute = (pathname: string, showSpinner: boolean) => {
      if (showSpinner) setAdminRouteChecking(true);
      void checkAdminShellRoute(pathname)
        .then((res) => {
          setIsIndependentAdminRoute(res.is_admin_route);
          setIsRetiredAdminRoute(res.is_retired_route);
        })
        .catch(() => {
          setIsIndependentAdminRoute(false);
          setIsRetiredAdminRoute(false);
        })
        .finally(() => {
          setAdminRouteChecking(false);
        });
    };
    const initialPath = normalizePublicPath(window.location.pathname);
    syncAdminRoute(window.location.pathname, !PUBLIC_PAGE_BY_PATH.has(initialPath) && !isPrivateWorkbenchPath(initialPath));
    const onPopState = () => {
      const next = normalizePublicPath(window.location.pathname);
      syncAdminRoute(window.location.pathname, !PUBLIC_PAGE_BY_PATH.has(next) && !isPrivateWorkbenchPath(next));
      setPublicPath(next);
      setAccountMenuOpen(false);
      setMobileMenuOpen(false);
      if (isPrivateWorkbenchPath(next)) {
        const nextSection = parseWorkbenchSectionFromPath(next);
        setSection(nextSection);
        if (nextSection === 'ai-intel') setIntelTab('ai_visibility');
        else if (nextSection === 'websites' || nextSection === 'seo-intel') setIntelTab('overview');
      } else {
        setSection('website');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [desktopRuntime]);

  const navigatePublicRoute = (nextPath: string) => {
    const clean = normalizePublicPath(nextPath);
    if (!desktopRuntime && typeof window !== 'undefined' && window.location.pathname !== clean) {
      window.history.pushState({}, '', clean);
    }
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    setPublicPath(clean);
    setSection('website');
  };

  const openWorkbenchSection = (target: WorkbenchSection = 'dashboard') => {
    const targetPath = sectionToWorkbenchPath(target);
    if (!desktopRuntime && typeof window !== 'undefined' && normalizePublicPath(window.location.pathname) !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    setSection(target);
  };

  useEffect(() => {
    if (section !== 'website' && !desktopRuntime) {
      document.title = 'AJK CodeDoctor AI — Local Diagnostic Workbench';
      let robotsEl = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
      if (!robotsEl) {
        robotsEl = document.createElement('meta');
        robotsEl.setAttribute('name', 'robots');
        document.head.appendChild(robotsEl);
      }
      robotsEl.setAttribute('content', 'noindex, nofollow');
    }
  }, [section, desktopRuntime]);

  const refreshPublicSeo = async () => {
    if (desktopRuntime) return;
    try {
      const cfg = await fetchPublicSeoConfig();
      if (cfg) {
        setPublicSeo(cfg);
        if (cfg.settings.github_repo) setGithubRepo(cfg.settings.github_repo);
      }
    } catch {
      // Fallback safely to static siteCatalog values
    }
  };

  const refreshPublicBootstrap = async () => {
    if (desktopRuntime) return;
    try {
      const boot = await fetchPublicBootstrap();
      if (boot) {
        setPublicBootstrap(boot);
        const fav = boot.branding?.slots?.favicon?.data_url;
        if (fav && typeof document !== 'undefined') {
          let linkEl = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
          if (!linkEl) {
            linkEl = document.createElement('link');
            linkEl.rel = 'icon';
            document.head.appendChild(linkEl);
          }
          linkEl.href = fav;
        }
      }
    } catch {
      // Optional bootstrap metadata
    }
  };

  const navigateWorkspace = (
    target: WorkbenchSection,
    nextIntelTab?: string,
    scanMode?: NewScanCategory
  ) => {
    if (nextIntelTab) {
      setIntelTab(nextIntelTab as IntelWorkspaceTab);
    } else if (target === 'ai-intel') {
      setIntelTab('ai_visibility');
    } else if (target === 'websites' || target === 'seo-intel') {
      setIntelTab('overview');
    }
    if (scanMode) {
      setNewScanMode(scanMode);
    } else if (target === 'new-scan') {
      setNewScanMode('launcher');
    }
    setSection(target);
    if (!desktopRuntime && typeof window !== 'undefined') {
      const targetPath = sectionToWorkbenchPath(target);
      if (normalizePublicPath(window.location.pathname) !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
  };

  const refreshDashboardSummary = async (explicitSignedIn?: boolean) => {
    const hasSession = desktopRuntime || Boolean(explicitSignedIn ?? signedInUser);
    if (!hasSession) {
      setDashboardSummary(null);
      return;
    }
    setSummaryLoading(true);
    try {
      const sum = await workspaceApi.fetchDashboardSummary();
      setDashboardSummary(sum);
      if (sum.entitlements) {
        setEntitlements(sum.entitlements);
      }
    } catch {
      // Optional enrichment; main scan history still renders cleanly
    } finally {
      setSummaryLoading(false);
    }
  };

  const refreshInitialData = async (explicitSignedIn?: boolean) => {
    setLoading(true);
    setLoadError(null);
    try {
      const hasSession = desktopRuntime || Boolean(explicitSignedIn ?? signedInUser);
      const [health, fixList, histList] = await Promise.all([
        fetchHealth(),
        fetchFixtures(),
        hasSession ? fetchHistory().catch(() => []) : Promise.resolve([] as ScanHistoryItem[]),
      ]);
      setPhpCliAvailable(health.php_cli_available);
      setRecoveryNotice(health.recovery_notice ?? null);
      setFixtures(fixList);
      setHistory(histList);
      if (histList.length > 0 && !activeScan) {
        const latest = await fetchScanById(histList[0].id);
        setActiveScan(latest);
      }
      if (hasSession) {
        void refreshDashboardSummary(explicitSignedIn);
      } else {
        setDashboardSummary(null);
      }
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load scanner state.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!desktopRuntime && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const refCode = (params.get('ref') || '').trim().toUpperCase();
      if (refCode) {
        sessionStorage.setItem('ajk_pending_ref', refCode);
        setPendingReferralCode(refCode);
        void trackAffiliateClick(refCode, window.location.pathname).catch(() => {});
      }
    }
    void refreshInitialData();
    void refreshPublicSeo();
    void refreshPublicBootstrap();
    if (desktopRuntime || !initialAdminPathCandidate) {
      void fetchSaasProfile()
        .then((prof) => {
          setSignedInUser(prof.user);
          setEntitlements(prof.entitlements);
          if (!desktopRuntime) {
            void refreshInitialData(true);
          }
        })
        .catch(() => {
          if (!desktopRuntime) {
            setSignedInUser(null);
            setEntitlements(null);
          }
        })
        .finally(() => {
          setSessionRestoring(false);
        });
    } else {
      setSessionRestoring(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaasAuthSuccess = (_token: string, user: SaasUser, ent: EffectiveEntitlements) => {
    setSignedInUser(user);
    setEntitlements(ent);
    void refreshInitialData(true);
    if (section === 'website' && (publicPath === '/login' || publicPath === '/register')) {
      openWorkbenchSection('account');
    }
  };

  const handleSaasSignOut = () => {
    void logoutSaasAccount();
    setSignedInUser(null);
    setEntitlements(null);
    setActiveScan(null);
    setDashboardSummary(null);
    void refreshInitialData(false);
  };

  const handleSelectPlanForCheckout = (planId: string, durationId: string) => {
    setCheckoutPreselect({ planId, durationId });
    openWorkbenchSection('account');
  };

  const handleOpenScan = async (id: string) => {
    try {
      const report = await fetchScanById(id);
      setActiveScan(report);
      navigateWorkspace('results');
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load scan report.');
    }
  };

  const handleDeleteScan = async (id: string) => {
    await deleteScanById(id);
    const updated = await fetchHistory();
    setHistory(updated);
    if (activeScan?.id === id) {
      setActiveScan(updated.length > 0 ? await fetchScanById(updated[0].id) : null);
    }
  };

  const handleClearAll = async () => {
    await clearAllHistory();
    setHistory([]);
    setActiveScan(null);
  };

  const handleScanComplete = async (report: ScanReport) => {
    setActiveScan(report);
    const updated = await fetchHistory();
    setHistory(updated);
    void refreshDashboardSummary();
    navigateWorkspace('results');
  };

  // Prevent flashing public pages or 404 while resolving dynamic independent admin URL
  if (!desktopRuntime && adminRouteChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 p-6">
        <div className="text-xs font-medium tracking-wide">Loading route…</div>
      </div>
    );
  }

  // Completely independent Admin Control Center (zero public nav, zero user UI, zero ads)
  if (!desktopRuntime && isIndependentAdminRoute) {
    return (
      <IndependentAdminShell
        onPlatformSettingsUpdated={() => {
          void refreshPublicBootstrap();
          void refreshPublicSeo();
        }}
        onExitToPublic={() => {
          setIsIndependentAdminRoute(false);
          navigatePublicRoute('/');
        }}
      />
    );
  }

  if (!desktopRuntime && isRetiredAdminRoute) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200 p-6">
        <div className="max-w-md text-center space-y-3">
          <h1 className="text-2xl font-bold">404 — Page Not Found</h1>
          <p className="text-xs text-slate-400">The requested route is not available.</p>
          <button
            type="button"
            onClick={() => {
              setIsRetiredAdminRoute(false);
              navigatePublicRoute('/');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  if (section === 'website') {
    return (
      <OfficialWebsite
        currentPath={publicPath}
        githubRepo={githubRepo}
        publicSeo={publicSeo}
        publicBootstrap={publicBootstrap}
        signedInUser={signedInUser}
        initialReferralCode={pendingReferralCode}
        onNavigate={navigatePublicRoute}
        onOpenWorkbench={() => openWorkbenchSection('dashboard')}
        onOpenAccount={() => openWorkbenchSection('account')}
        onAuthSuccess={handleSaasAuthSuccess}
        onSelectPlanForCheckout={handleSelectPlanForCheckout}
      />
    );
  }

  const visibleNavGroups = NAV_GROUPS;

  const PROTECTED_WEB_SECTIONS: ReadonlySet<WorkbenchSection> = new Set([
    'dashboard',
    'new-scan',
    'projects',
    'websites',
    'seo-intel',
    'ai-intel',
    'security-center',
    'results',
    'security',
    'php',
    'laravel',
    'deployment',
    'website-scanner',
    'affiliate',
    'history',
    'reports',
  ]);
  const authGateRequired = !desktopRuntime && !sessionRestoring && !signedInUser && PROTECTED_WEB_SECTIONS.has(section);

  const isNavItemActive = (item: NavEntry) => {
    if (item.id === 'new-scan') {
      return section === 'new-scan' && (item.scanMode || 'launcher') === newScanMode;
    }
    return section === item.id;
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4">
        <div className="px-2 py-2 border-b border-slate-200 dark:border-slate-800 pb-4 flex items-center gap-2.5">
          {publicBootstrap?.branding?.slots?.dashboard_logo?.data_url && (
            <img
              src={publicBootstrap.branding.slots.dashboard_logo.data_url}
              alt={publicBootstrap.branding.brand_name || 'AJK CodeDoctor AI'}
              className="h-7 w-7 object-contain shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white truncate">
              {publicBootstrap?.branding?.brand_name || 'AJK CodeDoctor AI'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {desktopRuntime ? 'Desktop Edition · v0.1.0' : 'Code, Web, SEO & AI'}
            </div>
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 py-3 space-y-4 overflow-y-auto">
          {visibleNavGroups.map((grp) => (
            <div key={grp.group} className="space-y-0.5">
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigateWorkspace(item.id, item.intelTab, item.scanMode)}
                    className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {desktopRuntime && item.id === 'account' ? 'Desktop Sync' : item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <button
            type="button"
            onClick={() => navigatePublicRoute('/')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            Official Website
          </button>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 px-1 leading-relaxed">
            Created &amp; Developed by <strong className="text-slate-700 dark:text-slate-200">Ehtisham Ali Qadri</strong>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full p-4 flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold text-sm">AJK CodeDoctor AI</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav aria-label="Mobile workspace navigation" className="flex-1 py-3 space-y-4 overflow-y-auto">
              {visibleNavGroups.map((grp) => (
                <div key={grp.group} className="space-y-0.5">
                  <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {grp.group}
                  </div>
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = isNavItemActive(item);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => navigateWorkspace(item.id, item.intelTab, item.scanMode)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {desktopRuntime && item.id === 'account' ? 'Desktop Sync' : item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  navigatePublicRoute('/');
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-400 cursor-pointer border-t border-slate-200 dark:border-slate-800 pt-3"
              >
                <Globe className="w-4 h-4 shrink-0" />
                Official Website
              </button>
            </nav>
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate min-w-0">
              <span className="hidden sm:inline">AJK CodeDoctor AI / </span>
              <span className="text-slate-900 dark:text-white font-semibold">{SECTION_LABELS[section] || section}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              aria-label="Toggle light or dark mode"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigateWorkspace('new-scan', undefined, 'launcher')}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Scan
            </button>

            {!desktopRuntime && (
              <div className="relative" ref={accountMenuRef}>
                {signedInUser ? (
                  <>
                    <button
                      type="button"
                      aria-label="Account menu"
                      aria-expanded={accountMenuOpen}
                      onClick={() => setAccountMenuOpen((prev) => !prev)}
                      className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <UserCircle2 className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span className="hidden md:inline max-w-[120px] truncate">{signedInUser.full_name || signedInUser.email}</span>
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </button>
                    {accountMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-50"
                      >
                        <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {signedInUser.full_name || 'Account'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {signedInUser.email}
                          </div>
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigateWorkspace('account')}
                          className="w-full text-left flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <UserCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Account &amp; Plan
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigatePublicRoute('/')}
                          className="w-full text-left flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                          Official Website
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            handleSaasSignOut();
                          }}
                          className="w-full text-left flex items-center gap-2 px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer border-t border-slate-100 dark:border-slate-800 mt-1 pt-2"
                        >
                          <LogOut className="w-3.5 h-3.5 shrink-0" />
                          Sign Out
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateWorkspace('account')}
                    className="px-2.5 sm:px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto min-w-0">
          {recoveryNotice && (
            <div className="mb-6 p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-300">
              {recoveryNotice}
            </div>
          )}
          {loadError && (
            <div className="mb-6 p-4 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {loadError}
            </div>
          )}

          {/* Free-tier only ads (suppressed for paid subscriptions by backend) */}
          <AdSlotRenderer
            surface="dashboard"
            placement="top"
            viewerKey={`${signedInUser?.id || 'anon'}:${entitlements?.plan?.id || 'none'}:${entitlements?.ads_enabled ?? 'pub'}`}
            className="mb-4"
          />
          <AdSlotRenderer
            surface="dashboard"
            placement="dashboard_inline"
            viewerKey={`${signedInUser?.id || 'anon'}:${entitlements?.plan?.id || 'none'}:${entitlements?.ads_enabled ?? 'pub'}`}
            className="mb-5"
          />

          {sessionRestoring && !desktopRuntime && PROTECTED_WEB_SECTIONS.has(section) ? (
            <section className="max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
              <p className="text-xs text-slate-500 dark:text-slate-400">Restoring your session…</p>
            </section>
          ) : authGateRequired ? (
            <section className="max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-4">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Account Sign In Required
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Private code scans, website security scans, scan history, reports, and affiliate portals require a verified account session. Create a free Starter account or sign in to continue.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigateWorkspace('account')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => navigatePublicRoute('/register')}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Create Free Account
                </button>
              </div>
            </section>
          ) : (
            <>
              {section === 'dashboard' && (
                <DashboardOverviewView
                  summary={dashboardSummary}
                  codeHistory={history}
                  entitlements={entitlements}
                  loading={loading || summaryLoading}
                  desktopRuntime={desktopRuntime}
                  onNavigate={navigateWorkspace}
                  onOpenCodeScan={handleOpenScan}
                />
              )}

              {section === 'new-scan' && (
                <NewScanHub
                  mode={newScanMode}
                  onChangeMode={setNewScanMode}
                  fixtures={fixtures}
                  defaultMode={defaultMode}
                  entitlements={entitlements}
                  aiCapabilities={dashboardSummary?.ai_capabilities ?? null}
                  onScanComplete={handleScanComplete}
                  onNavigate={navigateWorkspace}
                />
              )}

              {section === 'projects' && (
                <ProjectsManagerView
                  projects={dashboardSummary?.projects ?? []}
                  entitlements={entitlements}
                  loading={summaryLoading}
                  onRefresh={() => refreshDashboardSummary()}
                  onNavigate={navigateWorkspace}
                />
              )}

              {section === 'websites' && (
                <WebsiteIntelHub
                  initialTab={intelTab}
                  heading="My Websites & Domain Profiles"
                  subtitle="Register domains, configure business/SEO profiles, run crawls, and monitor site health."
                  onOpenSecurityScanner={() => navigateWorkspace('website-scanner')}
                />
              )}

              {section === 'seo-intel' && (
                <WebsiteIntelHub
                  initialTab={intelTab}
                  heading="SEO Intelligence"
                  subtitle="Technical SEO, On-Page checks, Content, Schema, Keywords, Competitors, Backlinks, and 30/60/90-day plans."
                  onOpenSecurityScanner={() => navigateWorkspace('website-scanner')}
                />
              )}

              {section === 'ai-intel' && (
                <div className="space-y-4">
                  {dashboardSummary?.ai_capabilities && (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-900 dark:text-white">AI Provider Status:</span>
                        <span>
                          {dashboardSummary.ai_capabilities.any_ai_verified
                            ? `${dashboardSummary.ai_capabilities.ai_providers.filter((p) => p.verified_connected).length} verified AI provider(s)`
                            : dashboardSummary.ai_capabilities.any_ai_enabled
                              ? 'Configured (verification pending)'
                              : 'No external AI provider configured'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Research:{' '}
                          {dashboardSummary.ai_capabilities.any_research_enabled
                            ? `${dashboardSummary.ai_capabilities.research_providers.filter((r) => r.verified_connected).length} connected`
                            : 'Not configured'}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Observations distinguish actual_observed vs simulated_model_test
                      </span>
                    </div>
                  )}
                  <WebsiteIntelHub
                    initialTab={intelTab === 'overview' ? 'ai_visibility' : intelTab}
                    heading="AI Intelligence (AEO, GEO & AI Visibility)"
                    subtitle="Check answer-engine readiness, structured entity signals, citations, and real vs simulated AI visibility observations."
                    onOpenSecurityScanner={() => navigateWorkspace('website-scanner')}
                  />
                </div>
              )}

              {section === 'security-center' && (
                <SecurityCenterView
                  entitlements={entitlements}
                  activeScan={activeScan}
                  codeHistory={history}
                  summary={dashboardSummary}
                  onStartNewScan={() => navigateWorkspace('new-scan', undefined, 'code')}
                  onOpenAccount={() => navigateWorkspace('account')}
                  onOpenCodeScan={handleOpenScan}
                  onNavigate={navigateWorkspace}
                />
              )}

              {section === 'results' && (
                <FindingsExplorer
                  title="Scan Results"
                  subtitle="All Executed Analyzers"
                  scan={activeScan}
                  onStartNewScan={() => navigateWorkspace('new-scan', undefined, 'code')}
                  onOpenAccount={() => navigateWorkspace('account')}
                />
              )}

              {section === 'security' && (
                <FindingsExplorer
                  title="Security Analysis"
                  subtitle="Static Security Patterns & Permissions"
                  scan={activeScan}
                  categoryFilter={['Security Analysis', 'Permissions & Hardening', 'Environment Configuration']}
                  onStartNewScan={() => navigateWorkspace('new-scan', undefined, 'code')}
                  onOpenAccount={() => navigateWorkspace('account')}
                />
              )}

              {section === 'php' && (
                <FindingsExplorer
                  title="PHP Analysis"
                  subtitle="Syntax, Static Bugs, Version Compatibility & Quality"
                  scan={activeScan}
                  categoryFilter={['PHP Syntax', 'PHP Bug Detection', 'PHP Static Analysis', 'PHP Compatibility', 'PHP Extensions', 'Code Quality', 'Error Handling']}
                  onStartNewScan={() => navigateWorkspace('new-scan', undefined, 'code')}
                  onOpenAccount={() => navigateWorkspace('account')}
                />
              )}

              {section === 'laravel' && (
                <FindingsExplorer
                  title="Laravel Analysis"
                  subtitle="Framework Structure, APP_KEY, Storage & Composer"
                  scan={activeScan}
                  categoryFilter={['Laravel Analysis', 'Composer & Dependencies', 'Environment Configuration', 'Database Configuration']}
                  onStartNewScan={() => navigateWorkspace('new-scan', undefined, 'code')}
                  onOpenAccount={() => navigateWorkspace('account')}
                />
              )}

              {section === 'deployment' && (
                <DeploymentChecklistView
                  scan={activeScan}
                  onStartNewScan={() => navigateWorkspace('new-scan', undefined, 'code')}
                />
              )}

              {section === 'history' && (
                <UnifiedScanHistoryView
                  history={history}
                  summary={dashboardSummary}
                  onOpenScan={handleOpenScan}
                  onDeleteScan={handleDeleteScan}
                  onClearAll={handleClearAll}
                  onHistoryRestored={async () => {
                    const updated = await fetchHistory();
                    setHistory(updated);
                    setActiveScan(updated.length > 0 ? await fetchScanById(updated[0].id) : null);
                    void refreshDashboardSummary();
                  }}
                  onStartNewScan={() => navigateWorkspace('new-scan', undefined, 'launcher')}
                  onNavigate={navigateWorkspace}
                />
              )}

              {section === 'reports' && (
                <UnifiedReportsView
                  summary={dashboardSummary}
                  codeHistory={history}
                  onOpenCodeScan={handleOpenScan}
                  onNavigate={navigateWorkspace}
                />
              )}

          {section === 'website-scanner' && (
            <WebsiteScannerPanel
              entitlements={entitlements}
              onRequireAuth={() => navigateWorkspace('account')}
            />
          )}

          {section === 'affiliate' && (
            <AffiliatePortal
              user={signedInUser}
              onRequireAuth={() => navigateWorkspace('account')}
            />
          )}

          {section === 'account' && (
            <UserDashboard
              signedInUser={signedInUser}
              entitlements={entitlements}
              preselectedPlanId={checkoutPreselect?.planId}
              preselectedDurationId={checkoutPreselect?.durationId}
              invoiceLogoUrl={publicBootstrap?.branding?.slots?.invoice_logo?.data_url}
              brandName={publicBootstrap?.branding?.brand_name}
              onAuthSuccess={handleSaasAuthSuccess}
              onEntitlementsUpdated={setEntitlements}
              onSignedOut={handleSaasSignOut}
              onOpenPublicRoute={navigatePublicRoute}
              onOpenWebsiteScanner={() => navigateWorkspace('website-scanner')}
              onOpenAffiliate={() => navigateWorkspace('affiliate')}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              theme={theme}
              onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              defaultMode={defaultMode}
              onChangeDefaultMode={setDefaultMode}
              githubRepo={githubRepo}
              onChangeGithubRepo={setGithubRepo}
              phpCliAvailable={phpCliAvailable}
            />
          )}

          {section === 'docs' && <DocumentationView />}
          {section === 'about' && <AboutView />}
            </>
          )}
          <AdSlotRenderer
            surface="dashboard"
            placement="bottom"
            viewerKey={`${signedInUser?.id || 'anon'}:${entitlements?.plan?.id || 'none'}:${entitlements?.ads_enabled ?? 'pub'}`}
            className="mt-6"
          />
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{publicBootstrap?.branding?.footer_copyright || `© ${new Date().getFullYear()} AJK CodeDoctor AI. All Rights Reserved.`}</span>
          <span>Developer By: Ehtisham Ali Qadri · {publicBootstrap?.branding?.brand_name || 'AJK CodeDoctor AI'} v0.1.0</span>
        </footer>
      </div>
    </div>
  );
}
