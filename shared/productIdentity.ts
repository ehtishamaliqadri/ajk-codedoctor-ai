/**
 * AJK CodeDoctor AI — Shared Product Identity & Storage Formatting Constants
 * Single source of truth for Website, Admin, User Dashboard, Desktop App, Reports & Emails.
 */

export const PRODUCT_NAME = 'AJK CodeDoctor AI';
export const DEVELOPER_NAME = 'Ehtisham Ali Qadri';
export const DEVELOPER_ATTRIBUTION = `Developer By: ${DEVELOPER_NAME}`;
export const PRODUCT_VERSION = '0.1.0';
export const PRODUCT_LICENSE = 'MIT License';

export function getCopyrightLine(year: number = new Date().getFullYear()): string {
  return `© ${year} ${PRODUCT_NAME}. All Rights Reserved.`;
}

export const DEFAULT_DEVELOPER_PROFILE = {
  name: DEVELOPER_NAME,
  role_title: 'Developer & Maintainer',
  image_data_url: '',
  short_bio:
    'Ehtisham Ali Qadri is the developer of AJK CodeDoctor AI, building practical static code analysis, security auditing, and deployment readiness tools for PHP, Laravel, and web development teams.',
  detailed_bio:
    'AJK CodeDoctor AI is developed by Ehtisham Ali Qadri to give developers a unified, privacy-conscious platform for inspecting source code, reviewing website security posture, tracking project findings, and preparing production deployments across web and desktop environments. This profile contains only approved factual product attribution without unverified claims.',
  website_url: '',
  social_links: [] as { label: string; url: string }[],
  is_visible: true,
};

/**
 * Authoritative binary storage formatter (1 GiB = 1024 MiB, 1 MiB = 1024 KiB).
 * Labels clearly distinguish binary units (KiB/MiB/GiB) or show exact equivalent so
 * Admin, User Dashboard, API, and Desktop displays never silently diverge.
 */
export function formatStorageBytes(bytes: number): string {
  if (bytes === -1) return 'Unlimited';
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const KiB = 1024;
  const MiB = 1024 * 1024;
  const GiB = 1024 * 1024 * 1024;
  if (bytes >= GiB) {
    const gib = bytes / GiB;
    const formatted = Number.isInteger(gib) ? String(gib) : gib.toFixed(2).replace(/\.?0+$/, '');
    return `${formatted} GB (${Math.round(bytes / MiB)} MB)`;
  }
  if (bytes >= MiB) {
    const mib = bytes / MiB;
    const formatted = Number.isInteger(mib) ? String(mib) : mib.toFixed(1).replace(/\.0$/, '');
    return `${formatted} MB`;
  }
  if (bytes >= KiB) {
    return `${Math.round(bytes / KiB)} KB`;
  }
  return `${Math.round(bytes)} B`;
}

export function mbToBytes(mb: number): number {
  if (mb === -1) return -1;
  return Math.max(0, Math.round(Number(mb) * 1024 * 1024));
}

export function bytesToMb(bytes: number): number {
  if (bytes === -1) return -1;
  return Math.round((Number(bytes) / (1024 * 1024)) * 100) / 100;
}

export function kbToBytes(kb: number): number {
  if (kb === -1) return -1;
  return Math.max(0, Math.round(Number(kb) * 1024));
}

export const SUPPORTED_LANGUAGES_CATALOG = [
  {
    name: 'PHP',
    status: 'available' as const,
    extensions: '.php, .phtml, .inc',
    analyzers: 'Syntax, native php -l (when installed), PHP 8.2+ compatibility, inferred extensions, static bug checks, SQLi/XSS/command security heuristics.',
  },
  {
    name: 'Laravel',
    status: 'available' as const,
    extensions: 'artisan, composer.json, .env, routes/, app/, storage/',
    analyzers: 'Structure readiness, APP_KEY & APP_DEBUG checks, storage permissions, Composer dependency inspection, database configuration safety.',
  },
  {
    name: 'JavaScript / TypeScript',
    status: 'available' as const,
    extensions: '.js, .jsx, .mjs, .cjs, .ts, .tsx',
    analyzers: 'Static security sink detection (eval, innerHTML, dangerouslySetInnerHTML, hardcoded secrets, insecure HTTP/TLS flags).',
  },
  {
    name: 'Python',
    status: 'available' as const,
    extensions: '.py',
    analyzers: 'Static security heuristics for dangerous execution sinks (eval, exec, pickle, shell=True), debug flags, and hardcoded credentials.',
  },
  {
    name: 'HTML / CSS / Config',
    status: 'available' as const,
    extensions: '.html, .htm, .css, .json, .env, .htaccess, .ini',
    analyzers: 'Unsafe form/CSRF checks, inline script patterns, .env exposure and secret redaction, deployment and header readiness.',
  },
] as const;

export const PLATFORM_FEATURES_CATALOG = [
  { id: 'source-scan', name: 'Source-Code Scanning', category: 'Code Analysis', status: 'available' as const, description: 'Inspect local code files and pasted snippets passively without executing untrusted scripts.' },
  { id: 'project-scan', name: 'Project Scanning', category: 'Code Analysis', status: 'available' as const, description: 'Scan multi-file PHP, Laravel, JS/TS, Python, and web project directories with unified reporting.' },
  { id: 'zip-scan', name: 'ZIP Archive Scanning', category: 'Code Analysis', status: 'available' as const, description: 'Extract and audit ZIP uploads safely in memory with ZIP Slip, symlink, and reserved-name protection.' },
  { id: 'vuln-detect', name: 'Security Vulnerability Detection', category: 'Security', status: 'available' as const, description: 'Context-aware static detection for SQLi, XSS, command execution, CSRF gaps, weak hashes, and secrets.' },
  { id: 'file-analysis', name: 'File-by-File Analysis', category: 'Code Analysis', status: 'available' as const, description: 'Review line numbers, exact file paths, severity levels, and finding categories for every issue.' },
  { id: 'quality-analysis', name: 'Code Quality Analysis', category: 'Code Analysis', status: 'available' as const, description: 'Flag maintainability warnings, error-handling gaps, and PHP 8.2+ deprecation notices.' },
  { id: 'static-analysis', name: 'Static Code Analysis', category: 'Code Analysis', status: 'available' as const, description: 'Run deterministic AST/lexical pattern checks across 13 analyzer modules with honest SKIPPED states.' },
  { id: 'sec-recs', name: 'Security Recommendations', category: 'Security', status: 'available' as const, description: 'Actionable remediation guidance paired with every static finding and redacted evidence excerpt.' },
  { id: 'scan-reports', name: 'Scan Reports (HTML / JSON / CSV)', category: 'Reporting', status: 'available' as const, description: 'Export sanitized, secret-redacted reports with CSV formula injection protection.' },
  { id: 'scan-history', name: 'Scan History & SQLite Backup', category: 'Reporting', status: 'available' as const, description: 'Persistent local and account-linked scan history with backup and restore controls.' },
  { id: 'ai-explain', name: 'AI-Powered Code Explanations', category: 'AI Assistance', status: 'beta' as const, description: 'Optional administrator-configured AI providers explain findings when enabled and entitled by plan.' },
  { id: 'ai-debug', name: 'AI Debugging Assistance', category: 'AI Assistance', status: 'beta' as const, description: 'Contextual debugging help using real configured OpenAI, Gemini, Claude, Cohere, or compatible APIs.' },
  { id: 'ai-fix', name: 'AI Fix Suggestions', category: 'AI Assistance', status: 'beta' as const, description: 'Draft patch suggestions generated only through live configured AI gateways with usage budgets.' },
  { id: 'ai-improve', name: 'AI Code Improvement Suggestions', category: 'AI Assistance', status: 'beta' as const, description: 'Optional refactoring notes clearly separated from deterministic scanner findings.' },
  { id: 'web-scanner', name: 'Website Security Scanning', category: 'Web Security', status: 'available' as const, description: 'SSRF-guarded URL security scanning inspecting HTTP headers, TLS status, cookies, and exposure risks.' },
  { id: 'domain-verify', name: 'Authorized Domain Scanning', category: 'Web Security', status: 'available' as const, description: 'DNS TXT and HTTP file domain verification unlocks deeper authorized scans for verified owners.' },
  { id: 'subscriptions', name: 'Subscription Plans & Billing', category: 'Platform', status: 'available' as const, description: 'Database-driven packages, multi-year billing durations, coupons, invoices, and verified payment flows.' },
  { id: 'cloud-sync', name: 'Cloud Account Synchronization', category: 'Platform', status: 'available' as const, description: 'Sync authenticated user entitlements, API keys, and account history between web and desktop apps.' },
  { id: 'desktop-app', name: 'Desktop Application', category: 'Desktop', status: 'beta' as const, description: 'Hardened Electron desktop workbench supporting local offline scanning and optional account sync.' },
  { id: 'software-updates', name: 'Software Updates & Checksums', category: 'Desktop', status: 'available' as const, description: 'Update checks and SHA-256 checksums driven strictly by real published admin releases.' },
  { id: 'research-intel', name: 'Web Research Intelligence', category: 'AI Assistance', status: 'beta' as const, description: 'Dedicated Perplexity, Tavily, Brave, Exa, and SerpAPI adapters returning cited external sources.' },
  { id: 'ide-plugins', name: 'Native IDE Extensions', category: 'Roadmap', status: 'planned' as const, description: 'Planned editor integrations for inline diagnostics (not yet released).' },
] as const;
