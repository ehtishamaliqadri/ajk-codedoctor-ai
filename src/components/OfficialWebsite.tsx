/**
 * AJK CodeDoctor AI — Multi-Page Official Public Website (22 Crawl-Ready Routes)
 * Shares a single catalog source of truth with Express SSR HTML & Sitemap/Schema generators.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Menu,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import {
  DEVELOPER_ATTRIBUTION,
  getCopyrightLine,
  PLATFORM_FEATURES_CATALOG,
  PRODUCT_NAME,
  SUPPORTED_LANGUAGES_CATALOG,
} from '../../shared/productIdentity';
import {
  fetchPublicAiCapabilities,
  fetchPublicCmsPage,
  fetchPublicDeveloperProfile,
  submitContactInquiry,
} from '../api';
import { buildJsonLdDocument, resolveCanonicalUrl, type SeoGlobalSettings } from '../seo/schemaBuilder';
import {
  normalizePublicPath,
  PRODUCT_FACTS,
  PUBLIC_PAGE_BY_PATH,
  PUBLIC_PAGES,
  type PublicPageCategory,
} from '../seo/siteCatalog';
import type {
  CmsPageRecord,
  DeveloperProfileRecord,
  EffectiveEntitlements,
  PublicAiCapabilities,
  PublicBootstrapConfig,
  SaasUser,
  SeoPublicConfig,
} from '../types';
import {
  PublicAuthSection,
  PublicDownloadsSection,
  PublicPricingSection,
} from './PublicSaasSections';
import { AdSlotRenderer } from './AdSlotRenderer';

interface OfficialWebsiteProps {
  currentPath: string;
  githubRepo: string;
  publicSeo: SeoPublicConfig | null;
  publicBootstrap: PublicBootstrapConfig | null;
  signedInUser: SaasUser | null;
  initialReferralCode?: string;
  onNavigate: (path: string) => void;
  onOpenWorkbench: () => void;
  onOpenAccount: () => void;
  onAuthSuccess: (token: string, user: SaasUser, entitlements: EffectiveEntitlements) => void;
  onSelectPlanForCheckout: (planId: string, durationId: string) => void;
}

const FOOTER_CATEGORIES: PublicPageCategory[] = [
  'Product',
  'Capabilities',
  'Downloads',
  'Documentation',
  'Company',
];

export function OfficialWebsite({
  currentPath,
  githubRepo,
  publicSeo,
  publicBootstrap,
  signedInUser,
  initialReferralCode,
  onNavigate,
  onOpenWorkbench,
  onOpenAccount,
  onAuthSuccess,
  onSelectPlanForCheckout,
}: OfficialWebsiteProps) {
  const rawCleanPath = normalizePublicPath(currentPath);
  const cleanPath = rawCleanPath === '/downloads' ? '/download' : rawCleanPath;
  const pageSpec = PUBLIC_PAGE_BY_PATH.get(cleanPath) ?? null;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<'idle' | 'submitting' | 'error' | 'submitted'>('idle');
  const [contactErrorMsg, setContactErrorMsg] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [archImgFailed, setArchImgFailed] = useState(false);
  const [cmsHome, setCmsHome] = useState<CmsPageRecord | null>(null);
  const [devProfile, setDevProfile] = useState<DeveloperProfileRecord | null>(
    publicBootstrap?.developer_profile ?? null
  );
  const [aiCaps, setAiCaps] = useState<PublicAiCapabilities | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicCmsPage('home').then((page) => {
      if (active && page) setCmsHome(page);
    });
    void fetchPublicDeveloperProfile().then((profile) => {
      if (active && profile) setDevProfile(profile);
    });
    void fetchPublicAiCapabilities().then((caps) => {
      if (active && caps) setAiCaps(caps);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const topNavLinks: { label: string; path: string; action?: () => void }[] = [
    { label: 'Home', path: '/' },
    { label: 'Features', path: '/features' },
    { label: 'Pricing', path: '/pricing' },
    { label: 'Download', path: '/download' },
    { label: 'AI Features', path: '/ai-features' },
    signedInUser
      ? {
          label: 'Dashboard',
          path: '/workbench',
          action: onOpenAccount,
        }
      : { label: 'Sign In', path: '/login' },
  ];

  const effectiveRepo = (publicSeo?.settings.github_repo || githubRepo || PRODUCT_FACTS.defaultGithubRepo).trim();
  const cloneSnippet = `git clone https://github.com/${effectiveRepo}.git\ncd ajk-codedoctor-ai\ncomposer install\nphp -S 127.0.0.1:8080 router.php`;

  const override = useMemo(
    () => publicSeo?.overrides.find((o) => o.path === cleanPath),
    [publicSeo, cleanPath]
  );

  // Keep client-side <head> synchronized during SPA navigation
  useEffect(() => {
    if (!pageSpec) {
      document.title = 'Page Not Found | AJK CodeDoctor AI';
      return;
    }

    const origin = (publicSeo?.settings.canonical_base_url || window.location.origin).replace(/\/+$/, '');
    const resolvedTitle = (override?.custom_title || pageSpec.title).trim();
    const resolvedDescription = (override?.custom_description || pageSpec.description).trim();
    const resolvedCanonical = resolveCanonicalUrl(origin, pageSpec.path, override?.canonical_override);

    document.title = resolvedTitle;

    const ensureMeta = (attr: 'name' | 'property', key: string, value: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };

    ensureMeta('name', 'description', resolvedDescription);
    ensureMeta(
      'name',
      'robots',
      override
        ? !override.published
          ? 'noindex, nofollow'
          : override.robots_directive
        : pageSpec.excludeFromSitemap
          ? 'noindex, follow'
          : 'index, follow'
    );
    ensureMeta('property', 'og:title', override?.og_title || resolvedTitle);
    ensureMeta('property', 'og:description', override?.og_description || resolvedDescription);
    ensureMeta('property', 'og:url', resolvedCanonical);

    let canonEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonEl) {
      canonEl = document.createElement('link');
      canonEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonEl);
    }
    canonEl.setAttribute('href', resolvedCanonical);

    const effectiveSettings: SeoGlobalSettings = {
      site_name: publicSeo?.settings.site_name || PRODUCT_FACTS.productName,
      title_suffix: publicSeo?.settings.title_suffix || PRODUCT_FACTS.productName,
      default_description: publicSeo?.settings.default_description || pageSpec.description,
      canonical_base_url: publicSeo?.settings.canonical_base_url || origin,
      organization_name: publicSeo?.settings.organization_name || PRODUCT_FACTS.productName,
      founder_name: publicSeo?.settings.founder_name || PRODUCT_FACTS.founderName,
      founder_role: publicSeo?.settings.founder_role || PRODUCT_FACTS.founderRole,
      founder_bio:
        publicSeo?.settings.founder_bio ||
        'Ehtisham Ali Qadri is the founder and original developer of AJK CodeDoctor AI.',
      social_profiles: publicSeo?.settings.social_profiles ?? [],
      github_repo: effectiveRepo,
      google_site_verification: '',
      bing_site_verification: '',
      ga4_measurement_id: '',
      indexnow_key: '',
      sitemap_enabled: true,
      sitemap_changefreq: 'weekly',
      robots_disallow_paths: ['/workbench', '/workbench/', '/api/', '/storage/'],
      og_default_image:
        publicSeo?.settings.og_default_image || '/src/assets/images/codedoctor_hero_workstation_1797598576201.jpg',
      updated_at: new Date().toISOString(),
    };

    const ldScript = document.querySelector('script[type="application/ld+json"]');
    if (ldScript) {
      ldScript.textContent = JSON.stringify(buildJsonLdDocument(pageSpec, origin, effectiveSettings));
    }
  }, [pageSpec, override, publicSeo, effectiveRepo]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(path);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim());
    if (!emailValid || contactMessage.trim().length < 8) {
      setContactStatus('error');
      setContactErrorMsg('Please enter a valid email address and a message of at least 8 characters.');
      return;
    }
    setContactStatus('submitting');
    setContactErrorMsg('');
    try {
      await submitContactInquiry({
        email: contactEmail.trim(),
        subject: 'Website Inquiry',
        message: contactMessage.trim(),
      });
      setContactStatus('submitted');
      setContactEmail('');
      setContactMessage('');
    } catch (err: unknown) {
      setContactStatus('error');
      setContactErrorMsg(err instanceof Error ? err.message : 'Unable to send inquiry.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        {publicBootstrap?.maintenance_mode && (
          <div className="bg-amber-600 text-white text-xs text-center py-1.5 px-4">
            {publicBootstrap.maintenance_message}
          </div>
        )}
        {(publicBootstrap?.website_content || [])
          .filter((item) => item.is_active && (item.content_type === 'announcement' || item.content_type === 'banner'))
          .slice(0, 1)
          .map((item) => (
            <div key={item.id} className="bg-blue-700 text-white text-xs text-center py-1.5 px-3 sm:px-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <span>
                <strong>{item.title}</strong>
                {item.subtitle ? ` — ${item.subtitle}` : ''}
              </span>
              {item.cta_label && item.cta_url && (
                <a
                  href={item.cta_url}
                  onClick={(e) => item.cta_url.startsWith('/') ? handleLinkClick(e, item.cta_url) : undefined}
                  className="underline font-semibold whitespace-nowrap"
                >
                  {item.cta_label}
                </a>
              )}
            </div>
          ))}
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6 py-3 sm:py-3.5 min-w-0">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            aria-label={publicBootstrap?.branding?.brand_name || 'AJK CodeDoctor AI'}
            className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap min-w-0 shrink"
          >
            {publicBootstrap?.branding?.slots?.website_logo_light?.data_url ||
            publicBootstrap?.branding?.slots?.website_logo_dark?.data_url ? (
              <>
                {publicBootstrap?.branding?.slots?.website_logo_light?.data_url && (
                  <img
                    src={publicBootstrap.branding.slots.website_logo_light.data_url}
                    alt={publicBootstrap.branding.brand_name || 'AJK CodeDoctor AI'}
                    className="h-7 sm:h-8 w-auto max-w-[150px] sm:max-w-[200px] object-contain dark:hidden shrink-0"
                  />
                )}
                {publicBootstrap?.branding?.slots?.website_logo_dark?.data_url && (
                  <img
                    src={publicBootstrap.branding.slots.website_logo_dark.data_url}
                    alt={publicBootstrap.branding.brand_name || 'AJK CodeDoctor AI'}
                    className="h-7 sm:h-8 w-auto max-w-[150px] sm:max-w-[200px] object-contain hidden dark:block shrink-0"
                  />
                )}
              </>
            ) : (
              <span className="truncate">{publicBootstrap?.branding?.brand_name || 'AJK CodeDoctor AI'}</span>
            )}
          </a>

          <nav aria-label="Primary" className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300 shrink-0">
            {topNavLinks.map((link) => {
              const active = cleanPath === link.path;
              return (
                <a
                  key={link.label}
                  href={link.path}
                  onClick={(e) => {
                    if (link.action) {
                      e.preventDefault();
                      setMobileMenuOpen(false);
                      link.action();
                    } else {
                      handleLinkClick(e, link.path);
                    }
                  }}
                  className={`transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-blue-700 dark:text-blue-400 font-semibold'
                      : 'hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWorkbench}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Scanner
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close public navigation menu' : 'Open public navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <>
            <div
              className="lg:hidden fixed inset-0 top-[57px] z-20 bg-slate-950/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <nav
              aria-label="Mobile Navigation"
              className="lg:hidden relative z-30 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 sm:px-6 py-4 max-h-[75vh] overflow-y-auto shadow-lg"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                {[
                  '/',
                  '/features',
                  '/how-it-works',
                  '/pricing',
                  '/download',
                  '/ai-features',
                  '/php-code-analysis',
                  '/laravel-code-analysis',
                  '/security-vulnerability-detection',
                  '/documentation',
                  '/faq',
                  '/founder-ehtisham-ali-qadri',
                  '/contact',
                ]
                  .map((path) => PUBLIC_PAGE_BY_PATH.get(path))
                  .filter((p): p is NonNullable<typeof p> => Boolean(p))
                  .map((p) => (
                    <a
                      key={p.path}
                      href={p.path}
                      onClick={(e) => handleLinkClick(e, p.path)}
                      className={`py-2 border-b border-slate-100 dark:border-slate-900 ${
                        cleanPath === p.path
                          ? 'text-blue-700 dark:text-blue-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {p.navLabel}
                    </a>
                  ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-4 mt-2 border-t border-slate-200 dark:border-slate-800">
                {signedInUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAccount();
                    }}
                    className="flex-1 min-w-[140px] px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Open Dashboard
                  </button>
                ) : (
                  <>
                    <a
                      href="/login"
                      onClick={(e) => handleLinkClick(e, '/login')}
                      className="flex-1 min-w-[120px] text-center px-4 py-2.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      Sign In
                    </a>
                    <a
                      href="/register"
                      onClick={(e) => handleLinkClick(e, '/register')}
                      className="flex-1 min-w-[120px] text-center px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                    >
                      Create Account
                    </a>
                  </>
                )}
              </div>
            </nav>
          </>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12 sm:space-y-16 min-w-0">
        {!pageSpec ? (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold tracking-tight">Page Not Found (404)</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              The requested path <code className="font-mono text-xs">{cleanPath}</code> does not match any official AJK CodeDoctor AI documentation or product page.
            </p>
            <div className="pt-2">
              <a
                href="/"
                onClick={(e) => handleLinkClick(e, '/')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                Return to Home Page
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </section>
        ) : cleanPath === '/' ? (
          <>
            {/* HOME PAGE: Full High-Impact Hero + Direct Answer + Architecture Showcase */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {pageSpec.eyebrow}
                </div>

                <h1
                  className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12]"
                  style={{ fontSize: 'clamp(2.1rem, 3.5vw, 3.15rem)', textWrap: 'balance' }}
                >
                  {pageSpec.h1}
                </h1>

                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  {pageSpec.lead}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="/pricing"
                    onClick={(e) => handleLinkClick(e, '/pricing')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    View Plans &amp; Pricing
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href="/download"
                    onClick={(e) => handleLinkClick(e, '/download')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    Download Desktop &amp; CLI
                  </a>
                </div>

                <div className="flex items-start gap-2.5 pt-2 text-xs text-slate-500 dark:text-slate-400">
                  <ShieldAlert className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    Includes multi-language source scanning (PHP, Laravel, Python, JS/TS, HTML, CSS), SSRF-guarded Website URL &amp; TLS auditing, Affiliate Partner Portal, and cross-platform desktop releases.
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
                  {!heroImgFailed ? (
                    <img
                      src="/src/assets/images/codedoctor_hero_workstation_1797598576201.jpg"
                      alt="AJK CodeDoctor AI local engineering workstation displaying code diagnostics"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-slate-300 bg-slate-900">
                      <Terminal className="w-10 h-10 mb-3 text-blue-400" />
                      <p className="font-display font-semibold text-white">AJK CodeDoctor AI Workbench</p>
                      <p className="text-xs text-slate-400 mt-1">Deterministic Local Static Analysis</p>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Dynamic Promotional / Feature Slider Cards from Admin CMS */}
            {(publicBootstrap?.website_content || []).some((c) => c.is_active && c.content_type === 'slider') && (
              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(publicBootstrap?.website_content || [])
                  .filter((c) => c.is_active && c.content_type === 'slider')
                  .map((slide) => (
                    <div key={slide.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2 flex flex-col justify-between">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">{slide.title}</h3>
                        {slide.subtitle && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{slide.subtitle}</p>}
                      </div>
                      {slide.cta_label && slide.cta_url && (
                        <a
                          href={slide.cta_url}
                          onClick={(e) => slide.cta_url.startsWith('/') ? handleLinkClick(e, slide.cta_url) : undefined}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline pt-2"
                        >
                          {slide.cta_label} <ArrowRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
              </section>
            )}

            {/* AEO Direct Answer Box */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                What Is AJK CodeDoctor AI?
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {pageSpec.directAnswer}
              </p>
            </section>

            {/* Core Capability Grid Linking Directly to Pillar Pages */}
            <section className="space-y-6 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-2xl space-y-1.5">
                  <h2 className="font-display text-2xl font-bold tracking-tight">01. Core Static Analysis Capabilities</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Thirteen specialized diagnostic modules inspect syntax, security, framework readiness, and deployment configuration without executing project files.
                  </p>
                </div>
                <a
                  href="/features"
                  onClick={(e) => handleLinkClick(e, '/features')}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  View all 13 analyzers
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <a
                  href="/php-code-analysis"
                  onClick={(e) => handleLinkClick(e, '/php-code-analysis')}
                  className="block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700 rounded-xl p-6 space-y-2.5 transition-colors"
                >
                  <h3 className="font-display text-base font-semibold">PHP Bug &amp; Syntax Analysis</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Lexical syntax analysis, native <code className="font-mono">php -l</code> verification, PHP 8.2+ deprecation rules, and inferred extension checks.
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                    Read PHP Guide <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>

                <a
                  href="/laravel-code-analysis"
                  onClick={(e) => handleLinkClick(e, '/laravel-code-analysis')}
                  className="block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700 rounded-xl p-6 space-y-2.5 transition-colors"
                >
                  <h3 className="font-display text-base font-semibold">Laravel &amp; Hosting Readiness</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Checks <code className="font-mono">public/index.php</code>, <code className="font-mono">APP_KEY</code>, <code className="font-mono">APP_DEBUG=false</code>, writable storage dirs, and Composer locks.
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                    Read Laravel Guide <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>

                <a
                  href="/security-vulnerability-detection"
                  onClick={(e) => handleLinkClick(e, '/security-vulnerability-detection')}
                  className="block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700 rounded-xl p-6 space-y-2.5 transition-colors"
                >
                  <h3 className="font-display text-base font-semibold">SQLi, XSS &amp; Secret Detection</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Context-aware static checks for SQL injection, XSS sinks, command execution, CSRF forms, weak hashes, and redacted secrets.
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                    Read Security Guide <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>
              </div>
            </section>

            {/* Architecture + Founder Attribution */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="lg:col-span-6">
                <div className="h-full min-h-[260px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
                  {!archImgFailed ? (
                    <img
                      src="/src/assets/images/codedoctor_architecture_visual_1797598575675.jpg"
                      alt="Modular pipeline architecture visual for AJK CodeDoctor AI"
                      referrerPolicy="no-referrer"
                      onError={() => setArchImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-8 text-slate-400 text-sm">
                      Modular 13-Analyzer Deterministic Static Analysis Pipeline
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <h2 className="font-display text-xl font-bold tracking-tight">02. Architecture &amp; Founder Authorship</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Founded and originally developed by <strong className="text-slate-900 dark:text-white">Ehtisham Ali Qadri</strong>, AJK CodeDoctor AI combines a standalone Windows x64 Electron Desktop bundle with an open-source PHP 8.2+ CLI &amp; local dashboard package.
                  </p>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li>Zero-execution ingestion blocks ZIP Slip traversal, symlinks, and DOS-reserved names.</li>
                    <li>SQLite history stores findings and redacted summaries locally without raw code or .env values.</li>
                    <li>Honest reporting marks unrunnable runtime checks as SKIPPED rather than falsely passed.</li>
                  </ul>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <a
                    href="/founder-ehtisham-ali-qadri"
                    onClick={(e) => handleLinkClick(e, '/founder-ehtisham-ali-qadri')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    {DEVELOPER_ATTRIBUTION}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="/windows-desktop-application"
                    onClick={(e) => handleLinkClick(e, '/windows-desktop-application')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Windows x64 Desktop Edition
                  </a>
                </div>
              </div>
            </section>

            {/* 03. About the Developer (Admin-Editable Factual Biography) */}
            {(devProfile?.is_visible ?? true) && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row items-start gap-5">
                {devProfile?.image_data_url ? (
                  <img
                    src={devProfile.image_data_url}
                    alt={devProfile.name}
                    className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : null}
                <div className="space-y-1.5">
                  <div className="text-xs font-mono text-blue-700 dark:text-blue-400">
                    {PRODUCT_NAME} · {DEVELOPER_ATTRIBUTION}
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    About the Developer — {devProfile?.name || 'Ehtisham Ali Qadri'}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                    {devProfile?.short_bio ||
                      'Ehtisham Ali Qadri is the developer of AJK CodeDoctor AI, building practical static code analysis, security auditing, and deployment readiness tools for PHP, Laravel, and web development teams.'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-3xl">
                    {devProfile?.detailed_bio || ''}
                  </p>
                </div>
              </section>
            )}

            {/* 04. Complete Feature Matrix (Honest Available / Beta / Planned Status) */}
            <section className="space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight">03. Complete Platform Capabilities</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    Every feature below is labeled strictly according to its real implementation status.
                  </p>
                </div>
                <div className="text-xs text-slate-500 font-mono">
                  available · beta · planned
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {PLATFORM_FEATURES_CATALOG.map((feat) => (
                  <div
                    key={feat.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{feat.name}</h3>
                      <span
                        className={`text-[11px] font-mono shrink-0 ${
                          feat.status === 'available'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : feat.status === 'beta'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {feat.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">{feat.category}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{feat.description}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 05. Supported Languages Actually Implemented */}
            <section className="space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-2xl font-bold tracking-tight">04. Supported Languages &amp; File Types</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {SUPPORTED_LANGUAGES_CATALOG.map((lang) => (
                  <div
                    key={lang.name}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang.name}</h3>
                      <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">{lang.status}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">{lang.extensions}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{lang.analyzers}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 06. Live AI & Research Provider Availability (Honest Runtime Status) */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold tracking-tight">
                  05. Live AI &amp; Web Research Availability
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  {aiCaps?.any_ai_verified
                    ? `${aiCaps.ai_providers.filter((p) => p.verified_connected).length} verified AI provider(s)`
                    : aiCaps?.any_ai_enabled
                    ? 'Enabled (untested)'
                    : 'Not configured (static scanner active)'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Core source-code scanning, ZIP security auditing, and website URL security checks run deterministically without any AI key. Optional AI explanations, debugging assistance, fix drafts, and cited web research activate strictly when an administrator configures and enables live provider credentials.
              </p>
              {cmsHome?.sections
                ?.filter((s) => s.is_visible && s.section_type === 'faq')
                .map((sec) => (
                  <div key={sec.id} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{sec.title}</div>
                    {sec.body && <p className="text-xs text-slate-600 dark:text-slate-400">{sec.body}</p>}
                  </div>
                ))}
            </section>

            {/* 07. Live Database-Driven Pricing Preview */}
            <section className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-2xl font-bold tracking-tight">06. Subscription Plans &amp; Pricing</h2>
              <PublicPricingSection
                signedInUser={signedInUser}
                onSelectPlan={onSelectPlanForCheckout}
                onNavigate={onNavigate}
              />
            </section>

            {/* 08. Real Published Desktop & CLI Downloads */}
            <section className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-2xl font-bold tracking-tight">07. Desktop Software &amp; Releases</h2>
              <PublicDownloadsSection
                effectiveRepo={effectiveRepo}
                cloneSnippet={cloneSnippet}
                signedInUser={signedInUser}
                onNavigate={onNavigate}
              />
            </section>
          </>
        ) : (
          /* ALL OTHER 21 DEDICATED PUBLIC PAGES */
          <article className="space-y-10">
            {/* Breadcrumb Navigation */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <a href="/" onClick={(e) => handleLinkClick(e, '/')} className="hover:text-slate-900 dark:hover:text-white">
                Home
              </a>
              <span aria-hidden="true">/</span>
              <span>{pageSpec.category}</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-900 dark:text-white font-medium">{pageSpec.navLabel}</span>
            </nav>

            {/* Page Hero Header */}
            <header className="space-y-4 max-w-4xl">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">{pageSpec.eyebrow}</p>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.15]"
                style={{ fontSize: 'clamp(1.9rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
              >
                {pageSpec.h1}
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">{pageSpec.lead}</p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {cleanPath !== '/pricing' && cleanPath !== '/login' && cleanPath !== '/register' && (
                  <a
                    href={pageSpec.ctaPath}
                    onClick={(e) => handleLinkClick(e, pageSpec.ctaPath)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    {pageSpec.ctaLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onOpenWorkbench}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Open Interactive Workbench
                </button>
              </div>
            </header>

            {/* AEO Quick Answer Block */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2 max-w-4xl">
              <h2 className="font-display text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                Direct Summary
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {pageSpec.directAnswer}
              </p>
            </section>

            {/* Page-Specific Interactive SaaS Modules */}
            {cleanPath === '/pricing' && (
              <PublicPricingSection
                signedInUser={signedInUser}
                onSelectPlan={onSelectPlanForCheckout}
                onNavigate={onNavigate}
              />
            )}

            {(cleanPath === '/download' || rawCleanPath === '/downloads') && (
              <PublicDownloadsSection
                effectiveRepo={effectiveRepo}
                cloneSnippet={cloneSnippet}
                signedInUser={signedInUser}
                onNavigate={onNavigate}
              />
            )}

            {(cleanPath === '/login' || cleanPath === '/register') && (
              <PublicAuthSection
                mode={cleanPath === '/register' ? 'register' : 'login'}
                bootstrap={publicBootstrap}
                signedInUser={signedInUser}
                initialReferralCode={initialReferralCode}
                onAuthSuccess={onAuthSuccess}
                onOpenAccount={onOpenAccount}
                onNavigate={onNavigate}
              />
            )}

            {/* Structured Documentation Sections */}
            <div className="space-y-6 max-w-4xl">
              {pageSpec.sections.map((sec) => (
                <section
                  key={sec.heading}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
                >
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">{sec.heading}</h2>
                  {sec.paragraphs.map((para, i) => (
                    <p key={i} className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {para}
                    </p>
                  ))}
                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                      {sec.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {sec.codeBlock && (
                    <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
                      {sec.codeBlock}
                    </pre>
                  )}
                </section>
              ))}
            </div>

            {/* Interactive FAQ Accordion on /faq */}
            {pageSpec.faqs && pageSpec.faqs.length > 0 && (
              <section className="space-y-3 max-w-4xl">
                <h2 className="font-display text-xl font-bold tracking-tight">Verified Questions &amp; Answers</h2>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {pageSpec.faqs.map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div key={item.question} className="p-5">
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                        >
                          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {item.question}
                          </h3>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 shrink-0 text-slate-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 shrink-0 text-slate-500" />
                          )}
                        </button>
                        <p className={`text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-2.5 ${isOpen ? 'block' : 'hidden'}`}>
                          {item.answer}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Contact Form on /contact */}
            {cleanPath === '/contact' && (
              <section className="max-w-xl">
                <form
                  onSubmit={handleContactSubmit}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
                >
                  <h2 className="font-display text-base font-semibold">Project Inquiry Validation Form</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    For security disclosures or support inquiries, verify your message details locally before submitting{effectiveRepo ? ` (${effectiveRepo})` : ''}.
                  </p>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Email Address
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="developer@example.com"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-msg" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Message
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={4}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Share integration questions, bug reproduction details, or documentation feedback..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  {contactStatus === 'error' && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      {contactErrorMsg || 'Please enter a valid email address and a message of at least 8 characters.'}
                    </p>
                  )}
                  {contactStatus === 'submitted' && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Your inquiry has been recorded in the platform database. Thank you for contacting AJK CodeDoctor AI.
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={contactStatus === 'submitting'}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {contactStatus === 'submitting' ? 'Sending...' : 'Send Inquiry'}
                  </button>
                </form>
              </section>
            )}

            {/* Internal Related Links Graph */}
            {pageSpec.relatedLinks.length > 0 && (
              <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <h2 className="font-display text-lg font-semibold">Related Documentation &amp; Guides</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {pageSpec.relatedLinks.map((link) => (
                    <a
                      key={link.path}
                      href={link.path}
                      onClick={(e) => handleLinkClick(e, link.path)}
                      className="block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700 rounded-xl p-4 space-y-1.5 transition-colors"
                    >
                      <div className="text-xs font-semibold text-blue-700 dark:text-blue-400 flex items-center justify-between gap-2">
                        <span>{link.label}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </div>
                      {link.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">{link.description}</p>
                      )}
                    </a>
                  ))}
                </div>
              </section>
            )}
          </article>
        )}
      </main>

      <div className="max-w-6xl mx-auto px-6 pt-4">
        <AdSlotRenderer
          surface="public"
          placement="public_banner"
          viewerKey={signedInUser ? `${signedInUser.id}:${signedInUser.role}` : 'anon'}
        />
      </div>

      {/* Complete Crawlable Multi-Column Footer Linking All 22 Public Pages */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-8">
        <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 text-xs">
            {FOOTER_CATEGORIES.map((category) => (
              <div key={category} className="space-y-2.5">
                <div className="font-display font-semibold text-slate-900 dark:text-white">{category}</div>
                <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                  {PUBLIC_PAGES.filter((p) => p.category === category).map((p) => (
                    <li key={p.path}>
                      <a
                        href={p.path}
                        onClick={(e) => handleLinkClick(e, p.path)}
                        className="hover:text-slate-900 dark:hover:text-white hover:underline"
                      >
                        {p.navLabel}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>{publicBootstrap?.branding?.footer_copyright || getCopyrightLine()}</span>
            <span>
              {publicBootstrap?.branding?.brand_name || PRODUCT_NAME} v0.1.0 · MIT License ·{' '}
              <a
                href="/founder-ehtisham-ali-qadri"
                onClick={(e) => handleLinkClick(e, '/founder-ehtisham-ali-qadri')}
                className="font-medium text-slate-700 dark:text-slate-200 hover:underline"
              >
                {DEVELOPER_ATTRIBUTION}
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
