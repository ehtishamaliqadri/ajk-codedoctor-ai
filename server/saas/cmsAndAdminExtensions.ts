/**
 * AJK CodeDoctor AI — CMS Pages, Developer Profile, Admin Notifications, Dynamic AI Models & Research Providers
 * Additive, migration-safe SQLite domain store attached to PlatformSqliteStore.
 */

import {
  DEFAULT_DEVELOPER_PROFILE,
  getCopyrightLine,
  PLATFORM_FEATURES_CATALOG,
  PRODUCT_NAME,
  SUPPORTED_LANGUAGES_CATALOG,
} from '../../shared/productIdentity.ts';
import { decryptSecret, encryptSecret, generateToken, maskSecret } from './cryptoUtils.ts';
import type { DbAdapter } from './platformExtensions.ts';

function makeId(prefix: string): string {
  return `${prefix}_${generateToken(8)}`;
}

export interface CmsSectionBlock {
  id: string;
  section_type:
    | 'hero'
    | 'about'
    | 'developer'
    | 'features'
    | 'languages'
    | 'website_scanner'
    | 'ai_features'
    | 'desktop_software'
    | 'pricing'
    | 'how_it_works'
    | 'faq'
    | 'content'
    | 'cta';
  title: string;
  subtitle?: string;
  body?: string;
  image_url?: string;
  cta_label?: string;
  cta_url?: string;
  items?: { title: string; description: string; status?: string }[];
  is_visible: boolean;
  sort_order: number;
}

export interface CmsPageRecord {
  id: string;
  slug: string;
  route_path: string;
  title: string;
  description: string;
  status: 'draft' | 'published';
  seo_title: string;
  seo_description: string;
  canonical_url: string;
  og_image: string;
  banner_image: string;
  is_system: boolean;
  sections: CmsSectionBlock[];
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CmsPageVersionRecord {
  id: string;
  page_id: string;
  version_number: number;
  title: string;
  description: string;
  status: string;
  sections: CmsSectionBlock[];
  saved_by: string | null;
  created_at: string;
}

export interface DeveloperProfileRecord {
  name: string;
  role_title: string;
  image_data_url: string;
  short_bio: string;
  detailed_bio: string;
  website_url: string;
  social_links: { label: string; url: string }[];
  is_visible: boolean;
  updated_at: string;
}

export interface AdminNotificationRecord {
  id: string;
  event_key: string | null;
  category: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface AdminNotificationPrefs {
  new_user: boolean;
  payment: boolean;
  subscription: boolean;
  coupon: boolean;
  affiliate: boolean;
  security_scan: boolean;
  ai_failure: boolean;
  api_error: boolean;
  release: boolean;
  system_error: boolean;
  contact: boolean;
  updated_at: string;
}

export interface AiModelRecord {
  id: string;
  provider_id: string;
  model_id: string;
  display_name: string;
  capabilities: string[];
  max_input_tokens: number;
  max_output_tokens: number;
  priority: number;
  fallback_order: number;
  input_price_per_1m: number | null;
  output_price_per_1m: number | null;
  is_enabled: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResearchProviderPublicView {
  id: string;
  provider_key: string;
  display_name: string;
  engine_type: 'perplexity' | 'tavily' | 'brave' | 'exa' | 'serpapi' | 'custom';
  base_url: string;
  api_key_configured: boolean;
  api_key_masked: string;
  default_model: string;
  search_depth: 'basic' | 'advanced';
  max_results: number;
  timeout_ms: number;
  language: string;
  region: string;
  include_domains: string[];
  exclude_domains: string[];
  freshness: string;
  daily_limit: number;
  monthly_limit: number;
  priority: number;
  is_enabled: boolean;
  is_default: boolean;
  is_archived: boolean;
  health_status: 'unknown' | 'connected' | 'error' | 'disabled';
  last_test_status: string;
  last_test_http_status: number | null;
  last_test_latency_ms: number | null;
  last_test_at: string | null;
  last_error_message: string;
  updated_at: string;
}

export const AI_PROVIDER_PRESETS: {
  provider_key: string;
  display_name: string;
  api_format: 'openai_compatible' | 'gemini_rest' | 'anthropic_messages' | 'cohere_v2';
  base_url: string;
  default_model: string;
  fallback_model: string;
  priority: number;
}[] = [
  { provider_key: 'openai', display_name: 'OpenAI', api_format: 'openai_compatible', base_url: 'https://api.openai.com/v1/chat/completions', default_model: 'gpt-4o-mini', fallback_model: 'gpt-4.1-mini', priority: 10 },
  { provider_key: 'gemini', display_name: 'Google Gemini', api_format: 'gemini_rest', base_url: 'https://generativelanguage.googleapis.com/v1beta', default_model: 'gemini-2.0-flash', fallback_model: 'gemini-1.5-flash', priority: 20 },
  { provider_key: 'anthropic', display_name: 'Anthropic Claude', api_format: 'anthropic_messages', base_url: 'https://api.anthropic.com/v1/messages', default_model: 'claude-3-5-sonnet-latest', fallback_model: 'claude-3-5-haiku-latest', priority: 30 },
  { provider_key: 'openrouter', display_name: 'OpenRouter', api_format: 'openai_compatible', base_url: 'https://openrouter.ai/api/v1/chat/completions', default_model: 'openai/gpt-4o-mini', fallback_model: 'anthropic/claude-3.5-haiku', priority: 40 },
  { provider_key: 'deepseek', display_name: 'DeepSeek', api_format: 'openai_compatible', base_url: 'https://api.deepseek.com/v1/chat/completions', default_model: 'deepseek-chat', fallback_model: 'deepseek-reasoner', priority: 50 },
  { provider_key: 'xai', display_name: 'xAI Grok', api_format: 'openai_compatible', base_url: 'https://api.x.ai/v1/chat/completions', default_model: 'grok-2-latest', fallback_model: '', priority: 60 },
  { provider_key: 'mistral', display_name: 'Mistral AI', api_format: 'openai_compatible', base_url: 'https://api.mistral.ai/v1/chat/completions', default_model: 'mistral-small-latest', fallback_model: 'codestral-latest', priority: 70 },
  { provider_key: 'cohere', display_name: 'Cohere', api_format: 'cohere_v2', base_url: 'https://api.cohere.com/v2/chat', default_model: 'command-a-03-2025', fallback_model: 'command-r-plus-08-2024', priority: 80 },
  { provider_key: 'together', display_name: 'Together AI', api_format: 'openai_compatible', base_url: 'https://api.together.xyz/v1/chat/completions', default_model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', fallback_model: '', priority: 90 },
  { provider_key: 'fireworks', display_name: 'Fireworks AI', api_format: 'openai_compatible', base_url: 'https://api.fireworks.ai/inference/v1/chat/completions', default_model: 'accounts/fireworks/models/llama-v3p3-70b-instruct', fallback_model: '', priority: 100 },
  { provider_key: 'groq', display_name: 'Groq', api_format: 'openai_compatible', base_url: 'https://api.groq.com/openai/v1/chat/completions', default_model: 'llama-3.3-70b-versatile', fallback_model: 'llama-3.1-8b-instant', priority: 110 },
  { provider_key: 'perplexity', display_name: 'Perplexity', api_format: 'openai_compatible', base_url: 'https://api.perplexity.ai/chat/completions', default_model: 'sonar', fallback_model: 'sonar-pro', priority: 120 },
  { provider_key: 'custom', display_name: 'Custom OpenAI-Compatible', api_format: 'openai_compatible', base_url: 'https://api.example.com/v1/chat/completions', default_model: 'custom-model', fallback_model: '', priority: 130 },
];

export const RESEARCH_PROVIDER_PRESETS: {
  provider_key: string;
  display_name: string;
  engine_type: ResearchProviderPublicView['engine_type'];
  base_url: string;
  default_model: string;
  priority: number;
}[] = [
  { provider_key: 'perplexity_research', display_name: 'Perplexity Search API', engine_type: 'perplexity', base_url: 'https://api.perplexity.ai/chat/completions', default_model: 'sonar', priority: 10 },
  { provider_key: 'tavily', display_name: 'Tavily Search', engine_type: 'tavily', base_url: 'https://api.tavily.com/search', default_model: '', priority: 20 },
  { provider_key: 'brave_search', display_name: 'Brave Search API', engine_type: 'brave', base_url: 'https://api.search.brave.com/res/v1/web/search', default_model: '', priority: 30 },
  { provider_key: 'exa', display_name: 'Exa Neural Search', engine_type: 'exa', base_url: 'https://api.exa.ai/search', default_model: '', priority: 40 },
  { provider_key: 'serpapi', display_name: 'SerpAPI', engine_type: 'serpapi', base_url: 'https://serpapi.com/search.json', default_model: '', priority: 50 },
];

export const CMS_AND_ADMIN_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS cms_pages (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    route_path TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published',
    seo_title TEXT NOT NULL DEFAULT '',
    seo_description TEXT NOT NULL DEFAULT '',
    canonical_url TEXT NOT NULL DEFAULT '',
    og_image TEXT NOT NULL DEFAULT '',
    banner_image TEXT NOT NULL DEFAULT '',
    is_system INTEGER NOT NULL DEFAULT 1,
    sections_json TEXT NOT NULL DEFAULT '[]',
    updated_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS cms_page_versions (
    id TEXT PRIMARY KEY,
    page_id TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published',
    sections_json TEXT NOT NULL DEFAULT '[]',
    saved_by TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (page_id) REFERENCES cms_pages(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_cms_versions_page ON cms_page_versions(page_id, version_number DESC);

  CREATE TABLE IF NOT EXISTS developer_profile (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role_title TEXT NOT NULL DEFAULT '',
    image_data_url TEXT NOT NULL DEFAULT '',
    short_bio TEXT NOT NULL DEFAULT '',
    detailed_bio TEXT NOT NULL DEFAULT '',
    website_url TEXT NOT NULL DEFAULT '',
    social_links_json TEXT NOT NULL DEFAULT '[]',
    is_visible INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_notifications (
    id TEXT PRIMARY KEY,
    event_key TEXT UNIQUE,
    category TEXT NOT NULL DEFAULT 'system',
    severity TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_admin_notif_read ON admin_notifications(is_read, created_at DESC);

  CREATE TABLE IF NOT EXISTS admin_notification_prefs (
    id TEXT PRIMARY KEY,
    prefs_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_models (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    capabilities_json TEXT NOT NULL DEFAULT '["code_explain","debug","fix"]',
    max_input_tokens INTEGER NOT NULL DEFAULT 4000,
    max_output_tokens INTEGER NOT NULL DEFAULT 1200,
    priority INTEGER NOT NULL DEFAULT 10,
    fallback_order INTEGER NOT NULL DEFAULT 10,
    input_price_per_1m REAL,
    output_price_per_1m REAL,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(provider_id, model_id),
    FOREIGN KEY (provider_id) REFERENCES ai_providers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS research_providers (
    id TEXT PRIMARY KEY,
    provider_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    engine_type TEXT NOT NULL DEFAULT 'tavily',
    base_url TEXT NOT NULL,
    encrypted_api_key TEXT NOT NULL DEFAULT '',
    default_model TEXT NOT NULL DEFAULT '',
    search_depth TEXT NOT NULL DEFAULT 'basic',
    max_results INTEGER NOT NULL DEFAULT 5,
    timeout_ms INTEGER NOT NULL DEFAULT 12000,
    language TEXT NOT NULL DEFAULT 'en',
    region TEXT NOT NULL DEFAULT '',
    include_domains_json TEXT NOT NULL DEFAULT '[]',
    exclude_domains_json TEXT NOT NULL DEFAULT '[]',
    freshness TEXT NOT NULL DEFAULT '',
    daily_limit INTEGER NOT NULL DEFAULT 200,
    monthly_limit INTEGER NOT NULL DEFAULT 5000,
    priority INTEGER NOT NULL DEFAULT 50,
    is_enabled INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0,
    health_status TEXT NOT NULL DEFAULT 'disabled',
    last_test_status TEXT NOT NULL DEFAULT '',
    last_test_http_status INTEGER,
    last_test_latency_ms INTEGER,
    last_test_at TEXT,
    last_error_message TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS research_usage_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    provider_id TEXT NOT NULL,
    query_text TEXT NOT NULL,
    status TEXT NOT NULL,
    result_count INTEGER NOT NULL DEFAULT 0,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_research_logs_created ON research_usage_logs(created_at DESC);
`;

const DEFAULT_HOME_SECTIONS: CmsSectionBlock[] = [
  {
    id: 'home_hero',
    section_type: 'hero',
    title: 'Intelligent Code Analysis, Bug Detection & Website Security Auditing.',
    subtitle: 'AJK CodeDoctor AI — Source Code, ZIP, Website & Deployment Readiness Platform',
    body: 'Inspect Core PHP, Laravel, Python, JavaScript/TypeScript, HTML, and CSS projects with deterministic static analyzers, SSRF-guarded website URL security scanning, optional live AI assistance, and cross-platform desktop tooling.',
    cta_label: 'Get Started',
    cta_url: '/register',
    is_visible: true,
    sort_order: 1,
  },
  {
    id: 'home_about',
    section_type: 'about',
    title: 'About AJK CodeDoctor AI',
    subtitle: 'Built for practical debugging, static security review, and production readiness',
    body: 'AJK CodeDoctor AI solves a common engineering gap: finding syntax issues, security vulnerabilities, misconfigured .env files, and risky HTTP headers before deployment—without executing untrusted code or forcing developers into unverified cloud uploads.',
    items: [
      { title: 'Who It Helps', description: 'Core PHP & Laravel developers, full-stack web engineers, agencies, and teams auditing client repositories and live websites.' },
      { title: 'How It Works', description: 'Upload a ZIP, pick a local folder, paste code, or submit an authorized URL. Deterministic modules produce structured findings with redacted evidence.' },
      { title: 'Supported Platforms', description: 'Web SaaS platform, cross-platform PHP 8.2+ CLI, and hardened Electron desktop builds (Windows, Linux, macOS installers when uploaded by Admin).' },
    ],
    is_visible: true,
    sort_order: 2,
  },
  {
    id: 'home_features',
    section_type: 'features',
    title: 'Complete Product Features',
    subtitle: 'Honest status labels distinguish available modules, beta integrations, and planned roadmap items',
    body: 'Every capability below reflects the actual implementation status inside AJK CodeDoctor AI.',
    items: PLATFORM_FEATURES_CATALOG.map((f) => ({
      title: f.name,
      description: f.description,
      status: f.status,
    })),
    is_visible: true,
    sort_order: 3,
  },
  {
    id: 'home_languages',
    section_type: 'languages',
    title: 'Supported Programming Languages',
    subtitle: 'Only languages actively parsed by the current analyzer engine are listed',
    items: SUPPORTED_LANGUAGES_CATALOG.map((l) => ({
      title: `${l.name} (${l.extensions})`,
      description: l.analyzers,
      status: l.status,
    })),
    is_visible: true,
    sort_order: 4,
  },
  {
    id: 'home_web_scanner',
    section_type: 'website_scanner',
    title: 'Website URL Security Scanner',
    subtitle: 'SSRF-guarded passive checks and verified domain deep auditing',
    body: 'Submit public HTTP/HTTPS URLs to inspect TLS readiness, security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy), cookie flags, and exposed configuration paths. Private IP ranges and loopback addresses are strictly blocked.',
    cta_label: 'Open Security Scanner',
    cta_url: '/workbench',
    is_visible: true,
    sort_order: 5,
  },
  {
    id: 'home_ai',
    section_type: 'ai_features',
    title: 'Modular AI Assistance & Research Intelligence',
    subtitle: 'Live provider status is dynamically read from server configuration',
    body: 'Administrators can connect and test OpenAI, Google Gemini, Anthropic Claude, OpenRouter, DeepSeek, xAI Grok, Mistral AI, Cohere, Together AI, Fireworks AI, Groq, Perplexity, or custom compatible endpoints. Disabled or untested providers are never presented as active.',
    cta_label: 'Explore AI Features',
    cta_url: '/ai-features',
    is_visible: true,
    sort_order: 6,
  },
  {
    id: 'home_desktop',
    section_type: 'desktop_software',
    title: 'Cross-Platform Desktop Application',
    subtitle: 'Real verified releases & SHA-256 checksums only',
    body: 'Download official desktop installers when published and uploaded by the administrator, or use the MIT-licensed PHP 8.2+ CLI package. No placeholder or fabricated binaries are ever advertised.',
    cta_label: 'Go to Downloads',
    cta_url: '/download',
    is_visible: true,
    sort_order: 7,
  },
  {
    id: 'home_pricing',
    section_type: 'pricing',
    title: 'Subscription Plans & Pricing',
    subtitle: 'Live packages, storage quotas, and billing durations from the authoritative database',
    body: 'All prices, discounts, coupons, and storage entitlements are fetched directly from the platform database and enforced identically across the website, dashboard, and upload checks.',
    cta_label: 'Compare All Plans',
    cta_url: '/pricing',
    is_visible: true,
    sort_order: 8,
  },
  {
    id: 'home_how_it_works',
    section_type: 'how_it_works',
    title: 'How It Works',
    items: [
      { title: '1. Create an Account', description: 'Register on AJK CodeDoctor AI to receive plan entitlements, history tracking, and API key access.' },
      { title: '2. Submit Code or URL', description: 'Scan a local project folder, ZIP archive, code snippet, or public website URL safely.' },
      { title: '3. Review Verified Findings', description: 'Filter issues by severity, category, and exact file path with redacted secret previews.' },
      { title: '4. Export & Remediate', description: 'Download HTML, JSON, or CSV reports and optionally request live AI guidance if enabled.' },
    ],
    is_visible: true,
    sort_order: 9,
  },
  {
    id: 'home_developer',
    section_type: 'developer',
    title: 'About the Developer',
    subtitle: `Developer By: ${DEFAULT_DEVELOPER_PROFILE.name}`,
    body: DEFAULT_DEVELOPER_PROFILE.short_bio,
    cta_label: 'View Developer Profile',
    cta_url: '/founder-ehtisham-ali-qadri',
    is_visible: true,
    sort_order: 10,
  },
  {
    id: 'home_faq',
    section_type: 'faq',
    title: 'Frequently Asked Questions',
    items: [
      { title: 'Does AJK CodeDoctor AI execute my uploaded PHP or JavaScript files?', description: 'No. Source files and ZIP archives are inspected passively as text and tokens. Scripts inside composer.json are never executed.' },
      { title: 'Why might a php -l check show as SKIPPED?', description: 'If the native PHP CLI binary is not installed in the current runtime environment, the scanner honestly marks php -l as SKIPPED instead of claiming it passed.' },
      { title: 'How are storage quotas calculated?', description: 'All package storage allowances use consistent binary units (1 MB = 1,024 KiB = 1,048,576 bytes; 1 GB = 1,024 MB) across admin, API, and user dashboards.' },
      { title: 'Are AI features required to use the scanner?', description: 'No. The core deterministic code analyzer and website security scanner work without any external AI API key.' },
    ],
    is_visible: true,
    sort_order: 11,
  },
];

const DEFAULT_CMS_PAGES: {
  slug: string;
  route_path: string;
  title: string;
  description: string;
  sections: CmsSectionBlock[];
}[] = [
  {
    slug: 'home',
    route_path: '/',
    title: 'AJK CodeDoctor AI — Source Code & Website Security Platform',
    description: 'Intelligent code analysis, bug detection, ZIP security scanning, website URL auditing, and deployment readiness.',
    sections: DEFAULT_HOME_SECTIONS,
  },
  { slug: 'about', route_path: '/about', title: 'About Us | AJK CodeDoctor AI', description: 'Learn about AJK CodeDoctor AI, its mission, supported platforms, and developer attribution.', sections: [] },
  { slug: 'contact', route_path: '/contact', title: 'Contact Us | AJK CodeDoctor AI', description: 'Contact the AJK CodeDoctor AI team for support, integration questions, or bug reports.', sections: [] },
  { slug: 'features', route_path: '/features', title: 'Features | AJK CodeDoctor AI', description: 'Explore available, beta, and planned features of AJK CodeDoctor AI.', sections: [] },
  { slug: 'how-it-works', route_path: '/how-it-works', title: 'How It Works | AJK CodeDoctor AI', description: 'Step-by-step overview of deterministic scanning and website security auditing.', sections: [] },
  { slug: 'pricing', route_path: '/pricing', title: 'Pricing | AJK CodeDoctor AI', description: 'Compare dynamic subscription plans, storage limits, and billing durations.', sections: [] },
  { slug: 'ai-features', route_path: '/ai-features', title: 'AI Features | AJK CodeDoctor AI', description: 'Optional multi-provider AI explanations, debugging assistance, and research intelligence.', sections: [] },
  { slug: 'website-security-scanner', route_path: '/security-vulnerability-detection', title: 'Website Security Scanner | AJK CodeDoctor AI', description: 'SSRF-guarded website security scanning and domain verification.', sections: [] },
  { slug: 'download', route_path: '/download', title: 'Software Download | AJK CodeDoctor AI', description: 'Download real published desktop builds and PHP CLI releases with SHA-256 verification.', sections: [] },
  { slug: 'documentation', route_path: '/documentation', title: 'Documentation | AJK CodeDoctor AI', description: 'Installation guides, CLI usage, and security boundaries.', sections: [] },
  { slug: 'faq', route_path: '/faq', title: 'FAQ | AJK CodeDoctor AI', description: 'Frequently asked questions about AJK CodeDoctor AI.', sections: [] },
  { slug: 'privacy', route_path: '/privacy', title: 'Privacy Policy | AJK CodeDoctor AI', description: 'Privacy policy covering scan data, secret redaction, accounts, and optional AI providers.', sections: [] },
  { slug: 'terms', route_path: '/terms', title: 'Terms & Conditions | AJK CodeDoctor AI', description: 'Terms governing accounts, authorized scanning, and subscriptions.', sections: [] },
  { slug: 'refund-policy', route_path: '/refund-policy', title: 'Refund Policy | AJK CodeDoctor AI', description: 'Subscription billing, cancellation, and refund handling terms.', sections: [] },
  { slug: 'developer-profile', route_path: '/founder-ehtisham-ali-qadri', title: 'Developer Profile — Ehtisham Ali Qadri | AJK CodeDoctor AI', description: 'Official developer attribution and biography for Ehtisham Ali Qadri.', sections: [] },
];

export const DEFAULT_ADMIN_NOTIFICATION_PREFS: Omit<AdminNotificationPrefs, 'updated_at'> = {
  new_user: true,
  payment: true,
  subscription: true,
  coupon: true,
  affiliate: true,
  security_scan: true,
  ai_failure: true,
  api_error: true,
  release: true,
  system_error: true,
  contact: true,
};

export function ensureCmsAndAdminMigrations(db: DbAdapter): void {
  const existingCols = (table: string): Set<string> => {
    const rows = db.queryAll(`PRAGMA table_info(${table})`);
    return new Set(rows.map((r) => String(r.name)));
  };
  const addColIfMissing = (table: string, col: string, definition: string) => {
    if (!existingCols(table).has(col)) {
      db.execRaw(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition}`);
    }
  };

  // Additive columns on ai_providers for health checks, priority, archive & extra config
  addColIfMissing('ai_providers', 'org_id', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('ai_providers', 'api_version', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('ai_providers', 'temperature', 'REAL NOT NULL DEFAULT 0.2');
  addColIfMissing('ai_providers', 'extra_params_json', "TEXT NOT NULL DEFAULT '{}'");
  addColIfMissing('ai_providers', 'priority', 'INTEGER NOT NULL DEFAULT 50');
  addColIfMissing('ai_providers', 'is_archived', 'INTEGER NOT NULL DEFAULT 0');
  addColIfMissing('ai_providers', 'health_status', "TEXT NOT NULL DEFAULT 'disabled'");
  addColIfMissing('ai_providers', 'last_test_status', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('ai_providers', 'last_test_http_status', 'INTEGER');
  addColIfMissing('ai_providers', 'last_test_latency_ms', 'INTEGER');
  addColIfMissing('ai_providers', 'last_test_at', 'TEXT');
  addColIfMissing('ai_providers', 'last_error_message', "TEXT NOT NULL DEFAULT ''");

  // Additive columns on subscriptions for authoritative entitlement snapshot
  addColIfMissing('subscriptions', 'entitlements_snapshot_json', "TEXT NOT NULL DEFAULT '{}'");

  // Execute new tables
  db.execRaw(CMS_AND_ADMIN_SCHEMA_SQL);

  const now = new Date().toISOString();

  // Fix legacy default copyright if still matching old unbranded default
  const brandRow = db.queryOne("SELECT footer_copyright FROM branding_meta WHERE id = 'default' LIMIT 1");
  const currentCopyright = String(brandRow?.footer_copyright || '');
  if (!currentCopyright || currentCopyright.includes('Copyright (c) 2026 Ehtisham Ali Qadri')) {
    db.runStmt(
      "UPDATE branding_meta SET footer_copyright = ?, updated_at = ? WHERE id = 'default'",
      [getCopyrightLine(), now]
    );
  }

  // Seed Developer Profile singleton
  db.runStmt(
    `INSERT OR IGNORE INTO developer_profile (
      id, name, role_title, image_data_url, short_bio, detailed_bio, website_url, social_links_json, is_visible, updated_at
    ) VALUES ('default', ?, ?, '', ?, ?, '', '[]', 1, ?)`,
    [
      DEFAULT_DEVELOPER_PROFILE.name,
      DEFAULT_DEVELOPER_PROFILE.role_title,
      DEFAULT_DEVELOPER_PROFILE.short_bio,
      DEFAULT_DEVELOPER_PROFILE.detailed_bio,
      now,
    ]
  );

  // Seed Admin Notification Preferences singleton
  db.runStmt(
    "INSERT OR IGNORE INTO admin_notification_prefs (id, prefs_json, updated_at) VALUES ('default', ?, ?)",
    [JSON.stringify(DEFAULT_ADMIN_NOTIFICATION_PREFS), now]
  );

  // Seed CMS pages safely
  for (const page of DEFAULT_CMS_PAGES) {
    db.runStmt(
      `INSERT OR IGNORE INTO cms_pages (
        id, slug, route_path, title, description, status, seo_title, seo_description,
        canonical_url, og_image, banner_image, is_system, sections_json, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'published', ?, ?, '', '', '', 1, ?, NULL, ?, ?)`,
      [
        `page_${page.slug}`,
        page.slug,
        page.route_path,
        page.title,
        page.description,
        page.title,
        page.description,
        JSON.stringify(page.sections),
        now,
        now,
      ]
    );
  }

  // Seed all 13 AI provider presets (disabled until configured with real keys & tested)
  for (const preset of AI_PROVIDER_PRESETS) {
    const exists = db.queryOne('SELECT id FROM ai_providers WHERE provider_key = ? LIMIT 1', [preset.provider_key]);
    if (!exists) {
      db.runStmt(
        `INSERT INTO ai_providers (
          id, provider_key, display_name, api_format, base_url, encrypted_api_key,
          default_model, fallback_model, timeout_ms, max_input_tokens, max_output_tokens,
          daily_budget_requests, monthly_budget_requests, allow_local_endpoint, is_enabled, is_primary,
          priority, is_archived, health_status, updated_at
        ) VALUES (?, ?, ?, ?, ?, '', ?, ?, 25000, 4000, 1200, 500, 10000, 0, 0, 0, ?, 0, 'disabled', ?)`,
        [
          `aip_${preset.provider_key}`,
          preset.provider_key,
          preset.display_name,
          preset.api_format,
          preset.base_url,
          preset.default_model,
          preset.fallback_model,
          preset.priority,
          now,
        ]
      );
    }
  }

  // Seed Research Providers (disabled until admin configures keys)
  for (const rp of RESEARCH_PROVIDER_PRESETS) {
    const exists = db.queryOne('SELECT id FROM research_providers WHERE provider_key = ? LIMIT 1', [rp.provider_key]);
    if (!exists) {
      db.runStmt(
        `INSERT INTO research_providers (
          id, provider_key, display_name, engine_type, base_url, encrypted_api_key,
          default_model, search_depth, max_results, timeout_ms, language, region,
          include_domains_json, exclude_domains_json, freshness, daily_limit, monthly_limit,
          priority, is_enabled, is_default, is_archived, health_status, updated_at
        ) VALUES (?, ?, ?, ?, ?, '', ?, 'basic', 5, 12000, 'en', '', '[]', '[]', '', 200, 5000, ?, 0, 0, 0, 'disabled', ?)`,
        [
          `rprov_${rp.provider_key}`,
          rp.provider_key,
          rp.display_name,
          rp.engine_type,
          rp.base_url,
          rp.default_model,
          rp.priority,
          now,
        ]
      );
    }
  }
}

export class CmsAndAdminExtensions {
  private readonly db: DbAdapter;

  constructor(db: DbAdapter) {
    this.db = db;
  }

  // --- CMS Pages & Version History ---

  private mapCmsPage(r: Record<string, unknown>): CmsPageRecord {
    let sections: CmsSectionBlock[] = [];
    try {
      const parsed = JSON.parse(String(r.sections_json || '[]'));
      if (Array.isArray(parsed)) sections = parsed as CmsSectionBlock[];
    } catch {
      sections = [];
    }
    return {
      id: String(r.id),
      slug: String(r.slug),
      route_path: String(r.route_path),
      title: String(r.title),
      description: String(r.description || ''),
      status: String(r.status) === 'draft' ? 'draft' : 'published',
      seo_title: String(r.seo_title || ''),
      seo_description: String(r.seo_description || ''),
      canonical_url: String(r.canonical_url || ''),
      og_image: String(r.og_image || ''),
      banner_image: String(r.banner_image || ''),
      is_system: Boolean(r.is_system),
      sections: sections.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
      updated_by: r.updated_by ? String(r.updated_by) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }

  listCmsPages(publishedOnly = false): CmsPageRecord[] {
    const sql = publishedOnly
      ? "SELECT * FROM cms_pages WHERE status = 'published' ORDER BY is_system DESC, slug ASC"
      : 'SELECT * FROM cms_pages ORDER BY is_system DESC, slug ASC';
    return this.db.queryAll(sql).map((r) => this.mapCmsPage(r));
  }

  getCmsPageBySlug(slug: string, publishedOnly = false): CmsPageRecord | null {
    const clean = slug.trim().toLowerCase();
    const sql = publishedOnly
      ? "SELECT * FROM cms_pages WHERE slug = ? AND status = 'published' LIMIT 1"
      : 'SELECT * FROM cms_pages WHERE slug = ? LIMIT 1';
    const row = this.db.queryOne(sql, [clean]);
    return row ? this.mapCmsPage(row) : null;
  }

  upsertCmsPage(
    input: {
      id?: string;
      slug: string;
      route_path?: string;
      title: string;
      description?: string;
      status?: 'draft' | 'published';
      seo_title?: string;
      seo_description?: string;
      canonical_url?: string;
      og_image?: string;
      banner_image?: string;
      sections?: CmsSectionBlock[];
    },
    adminUserId: string
  ): CmsPageRecord {
    const cleanSlug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    if (!cleanSlug || !input.title.trim()) {
      throw new Error('Page slug and title are required.');
    }
    const existing =
      (input.id ? this.db.queryOne('SELECT * FROM cms_pages WHERE id = ? LIMIT 1', [input.id]) : null) ||
      this.db.queryOne('SELECT * FROM cms_pages WHERE slug = ? LIMIT 1', [cleanSlug]);

    const now = new Date().toISOString();
    const id = existing ? String(existing.id) : makeId('page');
    const routePath =
      (input.route_path?.trim() || (existing ? String(existing.route_path) : `/${cleanSlug}`)).startsWith('/')
        ? input.route_path?.trim() || (existing ? String(existing.route_path) : `/${cleanSlug}`)
        : `/${input.route_path!.trim()}`;
    const nextStatus = input.status === 'draft' || input.status === 'published'
      ? input.status
      : existing
        ? (String(existing.status) as 'draft' | 'published')
        : 'published';
    const nextSections = input.sections !== undefined
      ? input.sections.map((s, idx) => ({ ...s, sort_order: Number.isFinite(Number(s.sort_order)) ? Number(s.sort_order) : idx + 1 }))
      : existing
        ? JSON.parse(String(existing.sections_json || '[]'))
        : [];
    const createdAt = existing ? String(existing.created_at) : now;
    const isSystem = existing ? Number(existing.is_system) : 0;

    this.db.execRaw('BEGIN');
    try {
      // Save previous snapshot before modifying
      if (existing) {
        const verRow = this.db.queryOne(
          'SELECT COALESCE(MAX(version_number), 0) AS max_v FROM cms_page_versions WHERE page_id = ?',
          [id]
        );
        const nextVer = Number(verRow?.max_v ?? 0) + 1;
        this.db.runStmt(
          `INSERT INTO cms_page_versions (id, page_id, version_number, title, description, status, sections_json, saved_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            makeId('cver'),
            id,
            nextVer,
            String(existing.title),
            String(existing.description || ''),
            String(existing.status || 'published'),
            String(existing.sections_json || '[]'),
            adminUserId,
            now,
          ]
        );
      }

      if (existing) {
        this.db.runStmt(
          `UPDATE cms_pages
           SET slug = ?, route_path = ?, title = ?, description = ?, status = ?, seo_title = ?, seo_description = ?,
               canonical_url = ?, og_image = ?, banner_image = ?, is_system = ?, sections_json = ?, updated_by = ?, updated_at = ?
           WHERE id = ?`,
          [
            cleanSlug,
            routePath,
            input.title.trim().slice(0, 180),
            String(input.description ?? existing.description ?? '').trim().slice(0, 600),
            nextStatus,
            String(input.seo_title ?? existing.seo_title ?? input.title).trim().slice(0, 180),
            String(input.seo_description ?? existing.seo_description ?? input.description ?? '').trim().slice(0, 320),
            String(input.canonical_url ?? existing.canonical_url ?? '').trim().slice(0, 300),
            String(input.og_image ?? existing.og_image ?? '').trim().slice(0, 500),
            String(input.banner_image ?? existing.banner_image ?? '').trim().slice(0, 500),
            isSystem,
            JSON.stringify(nextSections),
            adminUserId,
            now,
            id,
          ]
        );
      } else {
        this.db.runStmt(
          `INSERT INTO cms_pages (
            id, slug, route_path, title, description, status, seo_title, seo_description,
            canonical_url, og_image, banner_image, is_system, sections_json, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            cleanSlug,
            routePath,
            input.title.trim().slice(0, 180),
            String(input.description ?? '').trim().slice(0, 600),
            nextStatus,
            String(input.seo_title ?? input.title).trim().slice(0, 180),
            String(input.seo_description ?? input.description ?? '').trim().slice(0, 320),
            String(input.canonical_url ?? '').trim().slice(0, 300),
            String(input.og_image ?? '').trim().slice(0, 500),
            String(input.banner_image ?? '').trim().slice(0, 500),
            isSystem,
            JSON.stringify(nextSections),
            adminUserId,
            createdAt,
            now,
          ]
        );
      }

      this.db.insertAuditStmt(adminUserId, existing ? 'update_cms_page' : 'create_cms_page', 'cms_page', id, {
        slug: cleanSlug,
        status: nextStatus,
      });
      this.db.execRaw('COMMIT');
      this.db.persistSqlJs();
      return this.getCmsPageBySlug(cleanSlug)!;
    } catch (err) {
      this.db.execRaw('ROLLBACK');
      throw err;
    }
  }

  deleteCmsPage(pageId: string, adminUserId: string): boolean {
    const existing = this.db.queryOne('SELECT id, is_system, slug FROM cms_pages WHERE id = ? LIMIT 1', [pageId]);
    if (!existing) return false;
    if (Boolean(existing.is_system)) {
      throw new Error('System pages cannot be deleted; unpublish them as draft instead.');
    }
    this.db.runStmt('DELETE FROM cms_pages WHERE id = ?', [pageId]);
    this.db.insertAuditStmt(adminUserId, 'delete_cms_page', 'cms_page', pageId, { slug: existing.slug });
    this.db.persistSqlJs();
    return true;
  }

  listCmsPageVersions(pageId: string): CmsPageVersionRecord[] {
    return this.db
      .queryAll('SELECT * FROM cms_page_versions WHERE page_id = ? ORDER BY version_number DESC LIMIT 30', [pageId])
      .map((r) => {
        let sections: CmsSectionBlock[] = [];
        try {
          const parsed = JSON.parse(String(r.sections_json || '[]'));
          if (Array.isArray(parsed)) sections = parsed as CmsSectionBlock[];
        } catch {
          sections = [];
        }
        return {
          id: String(r.id),
          page_id: String(r.page_id),
          version_number: Number(r.version_number),
          title: String(r.title),
          description: String(r.description || ''),
          status: String(r.status || 'published'),
          sections,
          saved_by: r.saved_by ? String(r.saved_by) : null,
          created_at: String(r.created_at),
        };
      });
  }

  restoreCmsPageVersion(pageId: string, versionId: string, adminUserId: string): CmsPageRecord {
    const ver = this.db.queryOne('SELECT * FROM cms_page_versions WHERE id = ? AND page_id = ? LIMIT 1', [versionId, pageId]);
    const page = this.db.queryOne('SELECT * FROM cms_pages WHERE id = ? LIMIT 1', [pageId]);
    if (!ver || !page) throw new Error('CMS page or version not found.');
    let sections: CmsSectionBlock[] = [];
    try {
      sections = JSON.parse(String(ver.sections_json || '[]')) as CmsSectionBlock[];
    } catch {
      sections = [];
    }
    return this.upsertCmsPage(
      {
        id: pageId,
        slug: String(page.slug),
        title: String(ver.title),
        description: String(ver.description || ''),
        status: String(ver.status) === 'draft' ? 'draft' : 'published',
        sections,
      },
      adminUserId
    );
  }

  // --- Developer Profile ---

  getDeveloperProfile(): DeveloperProfileRecord {
    const row = this.db.queryOne("SELECT * FROM developer_profile WHERE id = 'default' LIMIT 1");
    if (!row) {
      return { ...DEFAULT_DEVELOPER_PROFILE, updated_at: new Date().toISOString() };
    }
    let social: { label: string; url: string }[] = [];
    try {
      const parsed = JSON.parse(String(row.social_links_json || '[]'));
      if (Array.isArray(parsed)) social = parsed as { label: string; url: string }[];
    } catch {
      social = [];
    }
    return {
      name: String(row.name || DEFAULT_DEVELOPER_PROFILE.name),
      role_title: String(row.role_title || DEFAULT_DEVELOPER_PROFILE.role_title),
      image_data_url: String(row.image_data_url || ''),
      short_bio: String(row.short_bio || DEFAULT_DEVELOPER_PROFILE.short_bio),
      detailed_bio: String(row.detailed_bio || DEFAULT_DEVELOPER_PROFILE.detailed_bio),
      website_url: String(row.website_url || ''),
      social_links: social,
      is_visible: Boolean(row.is_visible),
      updated_at: String(row.updated_at),
    };
  }

  updateDeveloperProfile(patch: Partial<DeveloperProfileRecord>, adminUserId: string): DeveloperProfileRecord {
    const cur = this.getDeveloperProfile();
    const now = new Date().toISOString();
    const nextSocial = Array.isArray(patch.social_links)
      ? patch.social_links
          .filter((l) => l && typeof l.label === 'string' && typeof l.url === 'string' && /^https?:\/\//i.test(l.url.trim()))
          .map((l) => ({ label: l.label.trim().slice(0, 60), url: l.url.trim().slice(0, 300) }))
      : cur.social_links;
    const nextImg = typeof patch.image_data_url === 'string'
      ? patch.image_data_url.trim().slice(0, 1_500_000)
      : cur.image_data_url;
    const nextWebsite = typeof patch.website_url === 'string'
      ? (patch.website_url.trim() === '' || /^https?:\/\//i.test(patch.website_url.trim()) ? patch.website_url.trim().slice(0, 300) : cur.website_url)
      : cur.website_url;

    this.db.runStmt(
      `INSERT OR REPLACE INTO developer_profile (
        id, name, role_title, image_data_url, short_bio, detailed_bio, website_url, social_links_json, is_visible, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(patch.name ?? cur.name).trim().slice(0, 100) || PRODUCT_NAME,
        String(patch.role_title ?? cur.role_title).trim().slice(0, 100),
        nextImg,
        String(patch.short_bio ?? cur.short_bio).trim().slice(0, 600),
        String(patch.detailed_bio ?? cur.detailed_bio).trim().slice(0, 3000),
        nextWebsite,
        JSON.stringify(nextSocial),
        patch.is_visible === undefined ? (cur.is_visible ? 1 : 0) : patch.is_visible ? 1 : 0,
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'update_developer_profile', 'developer_profile', 'default', {
      name: patch.name ?? cur.name,
      is_visible: patch.is_visible ?? cur.is_visible,
    });
    this.db.persistSqlJs();
    return this.getDeveloperProfile();
  }

  // --- Centralized Admin Notifications (with Event Deduplication) ---

  getAdminNotificationPrefs(): AdminNotificationPrefs {
    const row = this.db.queryOne("SELECT prefs_json, updated_at FROM admin_notification_prefs WHERE id = 'default' LIMIT 1");
    let parsed: Partial<AdminNotificationPrefs> = {};
    try {
      parsed = JSON.parse(String(row?.prefs_json || '{}'));
    } catch {
      parsed = {};
    }
    return {
      ...DEFAULT_ADMIN_NOTIFICATION_PREFS,
      ...parsed,
      updated_at: String(row?.updated_at || new Date().toISOString()),
    };
  }

  updateAdminNotificationPrefs(patch: Partial<AdminNotificationPrefs>, adminUserId: string): AdminNotificationPrefs {
    const cur = this.getAdminNotificationPrefs();
    const next: Record<string, boolean> = {};
    for (const k of Object.keys(DEFAULT_ADMIN_NOTIFICATION_PREFS) as (keyof typeof DEFAULT_ADMIN_NOTIFICATION_PREFS)[]) {
      next[k] = typeof patch[k] === 'boolean' ? Boolean(patch[k]) : Boolean(cur[k]);
    }
    const now = new Date().toISOString();
    this.db.runStmt(
      "INSERT OR REPLACE INTO admin_notification_prefs (id, prefs_json, updated_at) VALUES ('default', ?, ?)",
      [JSON.stringify(next), now]
    );
    this.db.insertAuditStmt(adminUserId, 'update_admin_notification_prefs', 'admin_notification_prefs', 'default', next);
    this.db.persistSqlJs();
    return this.getAdminNotificationPrefs();
  }

  notifyAdmins(input: {
    event_key?: string;
    category: keyof typeof DEFAULT_ADMIN_NOTIFICATION_PREFS | 'system';
    severity?: 'info' | 'warning' | 'critical' | 'success';
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
  }): { created: boolean; id?: string } {
    const prefs = this.getAdminNotificationPrefs();
    if (input.category !== 'system' && prefs[input.category] === false) {
      return { created: false };
    }
    if (input.event_key) {
      const exists = this.db.queryOne('SELECT id FROM admin_notifications WHERE event_key = ? LIMIT 1', [input.event_key]);
      if (exists) return { created: false, id: String(exists.id) };
    }
    const id = makeId('anotif');
    this.db.runStmt(
      `INSERT OR IGNORE INTO admin_notifications (
        id, event_key, category, severity, title, message, metadata_json, is_read, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        id,
        input.event_key || null,
        input.category,
        input.severity || 'info',
        input.title.trim().slice(0, 160),
        input.message.trim().slice(0, 800),
        JSON.stringify(input.metadata || {}),
        new Date().toISOString(),
      ]
    );
    this.db.persistSqlJs();
    return { created: true, id };
  }

  listAdminNotifications(opts?: { unreadOnly?: boolean; limit?: number }): {
    notifications: AdminNotificationRecord[];
    unread_count: number;
  } {
    const limit = Math.max(1, Math.min(200, opts?.limit ?? 50));
    const where = opts?.unreadOnly ? 'WHERE is_read = 0' : '';
    const rows = this.db.queryAll(`SELECT * FROM admin_notifications ${where} ORDER BY created_at DESC LIMIT ?`, [limit]);
    const unreadRow = this.db.queryOne('SELECT COUNT(*) AS c FROM admin_notifications WHERE is_read = 0');
    return {
      unread_count: Number(unreadRow?.c ?? 0),
      notifications: rows.map((r) => {
        let metadata: Record<string, unknown> = {};
        try {
          metadata = JSON.parse(String(r.metadata_json || '{}'));
        } catch {
          metadata = {};
        }
        return {
          id: String(r.id),
          event_key: r.event_key ? String(r.event_key) : null,
          category: String(r.category || 'system'),
          severity: (['info', 'warning', 'critical', 'success'].includes(String(r.severity)) ? String(r.severity) : 'info') as AdminNotificationRecord['severity'],
          title: String(r.title),
          message: String(r.message),
          metadata,
          is_read: Boolean(r.is_read),
          created_at: String(r.created_at),
        };
      }),
    };
  }

  markAdminNotificationRead(id: string): void {
    this.db.runStmt('UPDATE admin_notifications SET is_read = 1 WHERE id = ?', [id]);
    this.db.persistSqlJs();
  }

  markAllAdminNotificationsRead(): void {
    this.db.runStmt('UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0');
    this.db.persistSqlJs();
  }

  // --- Dynamic AI Models CRUD ---

  listAiModels(providerId?: string, includeArchived = false): AiModelRecord[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (providerId) {
      clauses.push('provider_id = ?');
      params.push(providerId);
    }
    if (!includeArchived) clauses.push('is_archived = 0');
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.db
      .queryAll(`SELECT * FROM ai_models ${where} ORDER BY priority ASC, fallback_order ASC, model_id ASC`, params)
      .map((r) => {
        let caps: string[] = [];
        try {
          const p = JSON.parse(String(r.capabilities_json || '[]'));
          if (Array.isArray(p)) caps = p.map(String);
        } catch {
          caps = [];
        }
        return {
          id: String(r.id),
          provider_id: String(r.provider_id),
          model_id: String(r.model_id),
          display_name: String(r.display_name),
          capabilities: caps,
          max_input_tokens: Number(r.max_input_tokens || 4000),
          max_output_tokens: Number(r.max_output_tokens || 1200),
          priority: Number(r.priority || 10),
          fallback_order: Number(r.fallback_order || 10),
          input_price_per_1m: r.input_price_per_1m === null || r.input_price_per_1m === undefined ? null : Number(r.input_price_per_1m),
          output_price_per_1m: r.output_price_per_1m === null || r.output_price_per_1m === undefined ? null : Number(r.output_price_per_1m),
          is_enabled: Boolean(r.is_enabled),
          is_archived: Boolean(r.is_archived),
          created_at: String(r.created_at),
          updated_at: String(r.updated_at),
        };
      });
  }

  upsertAiModel(
    input: {
      id?: string;
      provider_id: string;
      model_id: string;
      display_name: string;
      capabilities?: string[];
      max_input_tokens?: number;
      max_output_tokens?: number;
      priority?: number;
      fallback_order?: number;
      input_price_per_1m?: number | null;
      output_price_per_1m?: number | null;
      is_enabled?: boolean;
      is_archived?: boolean;
    },
    adminUserId: string
  ): AiModelRecord {
    const provider = this.db.queryOne('SELECT id FROM ai_providers WHERE id = ? LIMIT 1', [input.provider_id]);
    if (!provider) throw new Error('Target AI provider not found.');
    const modelId = input.model_id.trim();
    const displayName = input.display_name.trim() || modelId;
    if (!modelId) throw new Error('Model ID is required.');

    const existing =
      (input.id ? this.db.queryOne('SELECT * FROM ai_models WHERE id = ? LIMIT 1', [input.id]) : null) ||
      this.db.queryOne('SELECT * FROM ai_models WHERE provider_id = ? AND model_id = ? LIMIT 1', [input.provider_id, modelId]);

    const id = existing ? String(existing.id) : makeId('aim');
    const now = new Date().toISOString();
    const createdAt = existing ? String(existing.created_at) : now;
    const caps = Array.isArray(input.capabilities)
      ? input.capabilities.map((c) => String(c).trim()).filter(Boolean)
      : existing
        ? JSON.parse(String(existing.capabilities_json || '[]'))
        : ['code_explain', 'debug', 'fix'];

    this.db.runStmt(
      `INSERT OR REPLACE INTO ai_models (
        id, provider_id, model_id, display_name, capabilities_json, max_input_tokens, max_output_tokens,
        priority, fallback_order, input_price_per_1m, output_price_per_1m, is_enabled, is_archived, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.provider_id,
        modelId,
        displayName.slice(0, 120),
        JSON.stringify(caps),
        Math.max(256, Math.min(2000000, Number(input.max_input_tokens ?? existing?.max_input_tokens ?? 4000))),
        Math.max(64, Math.min(128000, Number(input.max_output_tokens ?? existing?.max_output_tokens ?? 1200))),
        Number(input.priority ?? existing?.priority ?? 10),
        Number(input.fallback_order ?? existing?.fallback_order ?? 10),
        input.input_price_per_1m === undefined ? (existing?.input_price_per_1m ?? null) : input.input_price_per_1m,
        input.output_price_per_1m === undefined ? (existing?.output_price_per_1m ?? null) : input.output_price_per_1m,
        input.is_enabled === undefined ? (existing ? Number(existing.is_enabled) : 1) : input.is_enabled ? 1 : 0,
        input.is_archived === undefined ? (existing ? Number(existing.is_archived) : 0) : input.is_archived ? 1 : 0,
        createdAt,
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, existing ? 'update_ai_model' : 'create_ai_model', 'ai_model', id, {
      provider_id: input.provider_id,
      model_id: modelId,
    });
    this.db.persistSqlJs();
    return this.listAiModels(input.provider_id, true).find((m) => m.id === id)!;
  }

  deleteAiModel(modelId: string, adminUserId: string): boolean {
    const changes = this.db.runStmt('DELETE FROM ai_models WHERE id = ?', [modelId]);
    if (changes > 0) {
      this.db.insertAuditStmt(adminUserId, 'delete_ai_model', 'ai_model', modelId, {});
      this.db.persistSqlJs();
    }
    return changes > 0;
  }

  // --- Research Providers CRUD & Health ---

  private mapResearchProviderPublic(r: Record<string, unknown>): ResearchProviderPublicView {
    const dec = decryptSecret(String(r.encrypted_api_key || ''), this.db.storageDir);
    const parseArr = (v: unknown): string[] => {
      try {
        const p = JSON.parse(String(v || '[]'));
        return Array.isArray(p) ? p.map(String) : [];
      } catch {
        return [];
      }
    };
    const eng = String(r.engine_type || 'tavily');
    const engineType = (['perplexity', 'tavily', 'brave', 'exa', 'serpapi', 'custom'].includes(eng)
      ? eng
      : 'custom') as ResearchProviderPublicView['engine_type'];
    return {
      id: String(r.id),
      provider_key: String(r.provider_key),
      display_name: String(r.display_name),
      engine_type: engineType,
      base_url: String(r.base_url),
      api_key_configured: Boolean(dec),
      api_key_masked: dec ? maskSecret(dec) : '',
      default_model: String(r.default_model || ''),
      search_depth: String(r.search_depth) === 'advanced' ? 'advanced' : 'basic',
      max_results: Number(r.max_results || 5),
      timeout_ms: Number(r.timeout_ms || 12000),
      language: String(r.language || 'en'),
      region: String(r.region || ''),
      include_domains: parseArr(r.include_domains_json),
      exclude_domains: parseArr(r.exclude_domains_json),
      freshness: String(r.freshness || ''),
      daily_limit: Number(r.daily_limit || 200),
      monthly_limit: Number(r.monthly_limit || 5000),
      priority: Number(r.priority || 50),
      is_enabled: Boolean(r.is_enabled),
      is_default: Boolean(r.is_default),
      is_archived: Boolean(r.is_archived),
      health_status: (['unknown', 'connected', 'error', 'disabled'].includes(String(r.health_status))
        ? String(r.health_status)
        : 'unknown') as ResearchProviderPublicView['health_status'],
      last_test_status: String(r.last_test_status || ''),
      last_test_http_status: r.last_test_http_status === null || r.last_test_http_status === undefined ? null : Number(r.last_test_http_status),
      last_test_latency_ms: r.last_test_latency_ms === null || r.last_test_latency_ms === undefined ? null : Number(r.last_test_latency_ms),
      last_test_at: r.last_test_at ? String(r.last_test_at) : null,
      last_error_message: String(r.last_error_message || ''),
      updated_at: String(r.updated_at),
    };
  }

  listResearchProvidersAdmin(includeArchived = true): ResearchProviderPublicView[] {
    const where = includeArchived ? '' : 'WHERE is_archived = 0';
    return this.db
      .queryAll(`SELECT * FROM research_providers ${where} ORDER BY is_default DESC, priority ASC, id ASC`)
      .map((r) => this.mapResearchProviderPublic(r));
  }

  getResearchProviderServerOnly(idOrKey?: string): (ResearchProviderPublicView & { api_key: string }) | null {
    const row = idOrKey
      ? this.db.queryOne('SELECT * FROM research_providers WHERE id = ? OR provider_key = ? LIMIT 1', [idOrKey, idOrKey])
      : this.db.queryOne('SELECT * FROM research_providers WHERE is_enabled = 1 AND is_archived = 0 ORDER BY is_default DESC, priority ASC LIMIT 1');
    if (!row) return null;
    const pub = this.mapResearchProviderPublic(row);
    const api_key = decryptSecret(String(row.encrypted_api_key || ''), this.db.storageDir);
    return { ...pub, api_key };
  }

  upsertResearchProvider(
    input: {
      id?: string;
      provider_key: string;
      display_name: string;
      engine_type: ResearchProviderPublicView['engine_type'];
      base_url: string;
      api_key?: string;
      clear_api_key?: boolean;
      default_model?: string;
      search_depth?: 'basic' | 'advanced';
      max_results?: number;
      timeout_ms?: number;
      language?: string;
      region?: string;
      include_domains?: string[];
      exclude_domains?: string[];
      freshness?: string;
      daily_limit?: number;
      monthly_limit?: number;
      priority?: number;
      is_enabled?: boolean;
      is_default?: boolean;
      is_archived?: boolean;
    },
    adminUserId: string
  ): ResearchProviderPublicView {
    const key = input.provider_key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    if (!key || !input.display_name.trim() || !input.base_url.trim()) {
      throw new Error('Provider key, display name, and base URL are required.');
    }
    const existing = this.db.queryOne('SELECT * FROM research_providers WHERE provider_key = ? OR id = ? LIMIT 1', [
      key,
      input.id || '',
    ]);
    const id = existing ? String(existing.id) : makeId('rprov');
    let nextEncKey = existing ? String(existing.encrypted_api_key || '') : '';
    if (input.clear_api_key) {
      nextEncKey = '';
    } else if (typeof input.api_key === 'string' && input.api_key.trim()) {
      nextEncKey = encryptSecret(input.api_key.trim(), this.db.storageDir);
    }

    const nextEnabled = input.is_enabled === undefined ? Boolean(existing?.is_enabled) : Boolean(input.is_enabled);
    const nextDefault = input.is_default === undefined ? Boolean(existing?.is_default) : Boolean(input.is_default);
    const nextArchived = input.is_archived === undefined ? Boolean(existing?.is_archived) : Boolean(input.is_archived);
    const nextHealth = !nextEnabled ? 'disabled' : existing ? String(existing.health_status || 'unknown') : 'unknown';

    const now = new Date().toISOString();
    this.db.execRaw('BEGIN');
    try {
      if (nextDefault) {
        this.db.runStmt('UPDATE research_providers SET is_default = 0');
      }
      this.db.runStmt(
        `INSERT OR REPLACE INTO research_providers (
          id, provider_key, display_name, engine_type, base_url, encrypted_api_key,
          default_model, search_depth, max_results, timeout_ms, language, region,
          include_domains_json, exclude_domains_json, freshness, daily_limit, monthly_limit,
          priority, is_enabled, is_default, is_archived, health_status,
          last_test_status, last_test_http_status, last_test_latency_ms, last_test_at, last_error_message, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          key,
          input.display_name.trim(),
          input.engine_type,
          input.base_url.trim(),
          nextEncKey,
          String(input.default_model ?? existing?.default_model ?? '').trim(),
          input.search_depth === 'advanced' ? 'advanced' : 'basic',
          Math.max(1, Math.min(20, Number(input.max_results ?? existing?.max_results ?? 5))),
          Math.max(2000, Math.min(60000, Number(input.timeout_ms ?? existing?.timeout_ms ?? 12000))),
          String(input.language ?? existing?.language ?? 'en').trim().slice(0, 12),
          String(input.region ?? existing?.region ?? '').trim().slice(0, 12),
          JSON.stringify(input.include_domains ?? JSON.parse(String(existing?.include_domains_json || '[]'))),
          JSON.stringify(input.exclude_domains ?? JSON.parse(String(existing?.exclude_domains_json || '[]'))),
          String(input.freshness ?? existing?.freshness ?? '').trim().slice(0, 30),
          Math.max(1, Number(input.daily_limit ?? existing?.daily_limit ?? 200)),
          Math.max(1, Number(input.monthly_limit ?? existing?.monthly_limit ?? 5000)),
          Number(input.priority ?? existing?.priority ?? 50),
          nextEnabled ? 1 : 0,
          nextDefault ? 1 : 0,
          nextArchived ? 1 : 0,
          nextHealth,
          String(existing?.last_test_status || ''),
          existing?.last_test_http_status ?? null,
          existing?.last_test_latency_ms ?? null,
          existing?.last_test_at ?? null,
          String(existing?.last_error_message || ''),
          now,
        ]
      );
      this.db.insertAuditStmt(adminUserId, 'upsert_research_provider', 'research_provider', id, {
        provider_key: key,
        engine_type: input.engine_type,
        is_enabled: nextEnabled,
      });
      this.db.execRaw('COMMIT');
      this.db.persistSqlJs();
      return this.listResearchProvidersAdmin(true).find((p) => p.id === id)!;
    } catch (err) {
      this.db.execRaw('ROLLBACK');
      throw err;
    }
  }

  recordResearchProviderTestResult(
    id: string,
    result: { ok: boolean; http_status: number | null; latency_ms: number; error_message?: string }
  ): void {
    const existing = this.db.queryOne('SELECT is_enabled FROM research_providers WHERE id = ? LIMIT 1', [id]);
    if (!existing) return;
    const now = new Date().toISOString();
    const health = result.ok ? 'connected' : 'error';
    this.db.runStmt(
      `UPDATE research_providers
       SET health_status = ?, last_test_status = ?, last_test_http_status = ?, last_test_latency_ms = ?, last_test_at = ?, last_error_message = ?, updated_at = ?
       WHERE id = ?`,
      [
        health,
        result.ok ? 'connected' : 'error',
        result.http_status,
        result.latency_ms,
        now,
        (result.error_message || '').slice(0, 300),
        now,
        id,
      ]
    );
    this.db.persistSqlJs();
  }

  deleteOrArchiveResearchProvider(id: string, adminUserId: string): { deleted: boolean; archived: boolean } {
    const hasLogs = Boolean(this.db.queryOne('SELECT id FROM research_usage_logs WHERE provider_id = ? LIMIT 1', [id]));
    if (hasLogs) {
      this.db.runStmt(
        "UPDATE research_providers SET is_enabled = 0, is_default = 0, is_archived = 1, health_status = 'disabled', updated_at = ? WHERE id = ?",
        [new Date().toISOString(), id]
      );
      this.db.insertAuditStmt(adminUserId, 'archive_research_provider', 'research_provider', id, {});
      this.db.persistSqlJs();
      return { deleted: false, archived: true };
    }
    const changes = this.db.runStmt('DELETE FROM research_providers WHERE id = ?', [id]);
    if (changes > 0) {
      this.db.insertAuditStmt(adminUserId, 'delete_research_provider', 'research_provider', id, {});
      this.db.persistSqlJs();
    }
    return { deleted: changes > 0, archived: false };
  }

  logResearchUsage(entry: {
    user_id: string | null;
    provider_id: string;
    query_text: string;
    status: 'success' | 'error';
    result_count: number;
    latency_ms: number;
    error_message?: string;
  }): void {
    this.db.runStmt(
      `INSERT INTO research_usage_logs (id, user_id, provider_id, query_text, status, result_count, latency_ms, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('rlog'),
        entry.user_id,
        entry.provider_id,
        entry.query_text.slice(0, 300),
        entry.status,
        entry.result_count,
        entry.latency_ms,
        (entry.error_message || '').slice(0, 300),
        new Date().toISOString(),
      ]
    );
    this.db.persistSqlJs();
  }

  listResearchUsageLogs(limit = 100): Record<string, unknown>[] {
    return this.db.queryAll('SELECT * FROM research_usage_logs ORDER BY created_at DESC LIMIT ?', [limit]);
  }
}
