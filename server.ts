/**
 * AJK CodeDoctor AI — Express Backend + Vite Middleware Server (Port 3000)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { SqliteScanStore } from './server/db/sqliteStore.ts';
import { hasPhpCliBinary } from './server/engine/analyzers.ts';
import { generateCsvReport, generateHtmlReport, generateJsonReport } from './server/engine/reportGenerator.ts';
import { buildProjectContext, collectDirectorySafely, executeScan } from './server/engine/scanRunner.ts';
import {
  extractZipInMemorySafely,
  isPathInsideBase,
  isScannableFile,
  isUnsafeRelativePath,
  resolveServerMaxUploadBytes,
  sanitizeProjectLabel,
  SECURITY_LIMITS,
  shouldExcludePath,
} from './server/engine/securityUtils.ts';
import { generateSeoAuditHtmlReport, runNativeLocalSeoAudit } from './server/seo/seoAuditEngine.ts';
import { SeoAutomationService } from './server/seo/seoAutomationService.ts';
import { SeoSqliteStore } from './server/seo/seoStore.ts';
import {
  buildContentSecurityPolicyHeader,
  generateCspNonce,
  injectRouteSeoIntoHtml,
  isValidGa4MeasurementId,
} from './server/seo/ssrHtml.ts';
import { createApiV1Router } from './server/saas/apiV1Router.ts';
import { BRANDING_SLOTS, decodeDataUrlBuffer, getFallbackSlotAsset, type BrandingSlotKey } from './server/saas/brandingService.ts';
import { sha256Buffer } from './server/saas/cryptoUtils.ts';
import { PlatformSqliteStore } from './server/saas/platformStore.ts';
import { checkUploadAndScanQuota } from './server/saas/quotaEngine.ts';
import { isHttpsRequest, resolveScopedSession } from './server/saas/httpAuthSecurity.ts';
import { fetchSafeBinaryBuffer } from './server/scanner/ssrfGuard.ts';
import { isPrivateWorkbenchPath, normalizePublicPath } from './src/seo/siteCatalog.ts';
import { startMonitorSchedulerLoop } from './server/seo-intel/monitorWorker.ts';
import { probeJsRendererCapability } from './server/seo-intel/jsRenderer.ts';
import type { ScanMode, ScannedFileInput } from './server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Math.max(1, Math.min(65535, Number(process.env.PORT) || 3000));
const HOST = (process.env.HOST || '0.0.0.0').trim();
const STORAGE_ROOT = path.resolve(process.env.STORAGE_DIR || path.join(__dirname, 'storage'));
const PHP_REPO_DIR = path.join(__dirname, 'AJK-CodeDoctor-AI');
const FIXTURES_DIR = path.join(PHP_REPO_DIR, 'tests', 'Fixtures');
const DB_PATH = path.resolve(process.env.HISTORY_DB_PATH || path.join(STORAGE_ROOT, 'history', 'codedoctor.sqlite'));
const SEO_DB_PATH = path.resolve(process.env.SEO_DB_PATH || path.join(STORAGE_ROOT, 'seo', 'seo.sqlite'));
const PLATFORM_DB_PATH = path.resolve(process.env.PLATFORM_DB_PATH || path.join(STORAGE_ROOT, 'saas', 'platform.sqlite'));
const BUILD_DIR = path.join(__dirname, 'build');

const ALLOWED_MODES = new Set<ScanMode>(['quick', 'full', 'php', 'laravel', 'security', 'deployment', 'custom']);
const ALLOWED_CATEGORIES = new Set<string>([
  'syntax', 'static', 'version', 'extensions', 'laravel', 'composer',
  'environment', 'database', 'security', 'permissions', 'deployment', 'quality', 'errors',
]);
const SCAN_ID_REGEX = /^scan_[a-f0-9]{12,16}$/;

const FIXTURE_CATALOG = [
  { id: 'valid-php', label: 'Valid Core PHP Fixture', description: 'Clean PHP 8.2+ project with Calculator class and Composer lock.' },
  { id: 'invalid-syntax-php', label: 'Broken PHP Syntax Fixture', description: 'PHP script with an intentional missing semicolon syntax error.' },
  { id: 'laravel-sample', label: 'Laravel 11 Sample Fixture', description: 'Structured Laravel project with Artisan, public/index.php, and .env.' },
  { id: 'security-vuln-php', label: 'Security Test Fixture', description: 'Isolated vulnerable patterns (SQLi, XSS, path traversal, eval, weak hash).' },
  { id: 'missing-env-lock', label: 'Production Misconfig Fixture', description: 'Laravel fixture with APP_DEBUG=true in production, missing APP_KEY & composer.lock.' },
  { id: 'empty-project', label: 'Empty Project Fixture', description: 'Minimal empty folder edge case without PHP source files.' },
];

// In-memory rate limiter for API routes (120 req/min) with bounded memory & periodic pruning
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 120;
const RATE_LIMIT_MAX_KEYS = 10_000;
const rateMap = new Map<string, number[]>();

function pruneRateMap(now: number): void {
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  for (const [key, timestamps] of rateMap.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      rateMap.delete(key);
    } else if (active.length !== timestamps.length) {
      rateMap.set(key, active);
    }
  }
  if (rateMap.size > RATE_LIMIT_MAX_KEYS) {
    const excess = rateMap.size - RATE_LIMIT_MAX_KEYS;
    let removed = 0;
    for (const key of rateMap.keys()) {
      rateMap.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }
}

setInterval(() => pruneRateMap(Date.now()), RATE_LIMIT_WINDOW_MS).unref();

function rateLimit(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
  const now = Date.now();
  if (rateMap.size >= RATE_LIMIT_MAX_KEYS) {
    pruneRateMap(now);
  }
  const recent = (rateMap.get(ip) ?? []).filter((ts) => ts > now - RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait briefly before retrying.' });
    return;
  }
  recent.push(now);
  rateMap.set(ip, recent);
  next();
}

function resolveTrustProxySetting(raw: string | undefined): boolean | number | string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'false' || trimmed === '0') return false;
  if (trimmed.toLowerCase() === 'true') return 1;
  if (/^\d+$/.test(trimmed)) return Math.max(0, Number.parseInt(trimmed, 10));
  return trimmed;
}

function validateMode(raw: unknown): ScanMode {
  const m = String(raw || 'full').toLowerCase() as ScanMode;
  return ALLOWED_MODES.has(m) ? m : 'full';
}

function validateCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(String).filter((c) => ALLOWED_CATEGORIES.has(c));
}

const SAFE_HOST_HEADER_RE = /^[a-zA-Z0-9.\-:\[\]]+$/;

function resolveRequestOrigin(req: express.Request): string {
  const trustProxyEnabled = req.app.get('trust proxy') !== false;
  const rawHost = (trustProxyEnabled ? req.get('x-forwarded-host') : undefined) || req.get('host') || `127.0.0.1:${PORT}`;
  const candidateHost = rawHost.split(',')[0].trim();
  const safeHost = SAFE_HOST_HEADER_RE.test(candidateHost) ? candidateHost : `127.0.0.1:${PORT}`;
  const safeProto = isHttpsRequest(req) ? 'https' : 'http';
  return `${safeProto}://${safeHost}`;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY));

  const store = new SqliteScanStore(DB_PATH);
  await store.ensureReady();

  const seoStore = new SeoSqliteStore(SEO_DB_PATH);
  await seoStore.ensureReady();

  const platformStore = new PlatformSqliteStore(PLATFORM_DB_PATH);
  await platformStore.ensureReady();

  const isProd = process.env.NODE_ENV === 'production';
  const cspHeader = buildContentSecurityPolicyHeader({ isProd });

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Content-Security-Policy', cspHeader);
    if (isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (req.path.startsWith('/api/') || isPrivateWorkbenchPath(req.path)) {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    } else {
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    }
    next();
  });

  app.use(
    express.json({
      limit: '250mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ limit: '250mb', extended: true }));
  app.use('/api', rateLimit);
  const seoAutomation = new SeoAutomationService(seoStore);
  const stopSitemapLoop = seoAutomation.startOneMinuteLoop(
    () => (process.env.APP_URL || seoStore.getSettings().canonical_base_url || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '')
  );

  app.use('/api/v1', createApiV1Router(platformStore, { appVersion: '0.1.0', scanStore: store, seoAutomation }));

  // --- Crawlability, AI Discovery & Brand Icon Endpoints ---

  app.get('/robots.txt', (req, res) => {
    const origin = resolveRequestOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=UTF-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.send(seoAutomation.getRobotsTxt(origin));
  });

  app.get('/sitemap.xml', (req, res) => {
    const settings = seoStore.getSettings();
    if (!settings.sitemap_enabled) {
      res.status(404).type('text/plain').send('Sitemap disabled by administrator.');
      return;
    }
    const origin = resolveRequestOrigin(req);
    const refreshed = seoAutomation.refreshSitemapIfChanged(origin, 'request');
    res.setHeader('Content-Type', 'application/xml; charset=UTF-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.setHeader('X-Sitemap-Last-Generated', refreshed.status.last_generated_at || '');
    res.send(refreshed.xml);
  });

  app.get('/llm.xml', (req, res) => {
    const status = seoAutomation.getStatus();
    if (!status.llm_xml_enabled) {
      res.status(404).type('text/plain').send('llm.xml disabled by administrator.');
      return;
    }
    const origin = resolveRequestOrigin(req);
    res.setHeader('Content-Type', 'application/xml; charset=UTF-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(seoAutomation.getLlmXml(origin));
  });

  app.get('/llms.txt', (req, res) => {
    const status = seoAutomation.getStatus();
    if (!status.llms_txt_enabled) {
      res.status(404).type('text/plain').send('llms.txt disabled by administrator.');
      return;
    }
    const origin = resolveRequestOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=UTF-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(seoAutomation.getLlmsTxt(origin));
  });

  app.get('/api/branding/public', (_req, res) => {
    res.json(platformStore.ext.getBrandingBundle());
  });

  app.get('/api/branding/asset/:slot', (req, res) => {
    const slot = String(req.params.slot || '') as BrandingSlotKey;
    if (!BRANDING_SLOTS.includes(slot)) {
      res.status(404).json({ error: 'Unknown branding slot.' });
      return;
    }
    const bundle = platformStore.ext.getBrandingBundle();
    const info = bundle.slots[slot];
    const decoded = info?.is_custom ? decodeDataUrlBuffer(info.data_url) : null;
    const asset = decoded ?? getFallbackSlotAsset(slot, __dirname);
    res.setHeader('Content-Type', asset.mime);
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.send(asset.buffer);
  });

  app.get('/icon.png', (_req, res) => {
    const bundle = platformStore.ext.getBrandingBundle();
    const custom = bundle.slots.desktop_icon?.is_custom ? decodeDataUrlBuffer(bundle.slots.desktop_icon.data_url) : null;
    if (custom) {
      res.setHeader('Content-Type', custom.mime);
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.send(custom.buffer);
      return;
    }
    const iconPath = path.join(BUILD_DIR, 'icon.png');
    if (fs.existsSync(iconPath)) {
      res.sendFile(iconPath);
      return;
    }
    res.status(404).end();
  });

  app.get('/favicon.ico', (_req, res) => {
    const bundle = platformStore.ext.getBrandingBundle();
    const custom = bundle.slots.favicon?.is_custom ? decodeDataUrlBuffer(bundle.slots.favicon.data_url) : null;
    if (custom) {
      res.setHeader('Content-Type', custom.mime);
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.send(custom.buffer);
      return;
    }
    const icoPath = path.join(BUILD_DIR, 'icon.ico');
    if (fs.existsSync(icoPath)) {
      res.sendFile(icoPath);
      return;
    }
    res.status(404).end();
  });

  app.get('/:keyFile.txt', (req, res, next) => {
    const key = seoStore.getSettings().indexnow_key.trim();
    if (key && /^[a-z0-9-]{8,64}$/i.test(key) && req.params.keyFile === key) {
      res.type('text/plain').send(key);
      return;
    }
    next();
  });

  // --- Public Website SEO Configuration (Read-Only Non-Secret Hydration) ---

  app.get('/api/seo/public', (_req, res) => {
    const s = seoStore.getSettings();
    res.json({
      settings: {
        site_name: s.site_name,
        title_suffix: s.title_suffix,
        default_description: s.default_description,
        canonical_base_url: s.canonical_base_url,
        organization_name: s.organization_name,
        founder_name: s.founder_name,
        founder_role: s.founder_role,
        founder_bio: s.founder_bio,
        social_profiles: s.social_profiles,
        github_repo: s.github_repo,
        og_default_image: s.og_default_image,
      },
      overrides: seoStore.listPageOverrides(),
      redirects: seoStore.listRedirects().filter((r) => r.enabled),
    });
  });

  // --- Protected SEO & Visibility Admin APIs ---

  const seoAuthAttempts = new Map<string, number[]>();
  const seoAuthThrottle: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || '127.0.0.1';
    const now = Date.now();
    const recent = (seoAuthAttempts.get(ip) ?? []).filter((t) => t > now - 60_000);
    if (recent.length >= 15) {
      res.status(429).json({ error: 'Too many SEO admin authentication attempts. Wait one minute before retrying.' });
      return;
    }
    recent.push(now);
    seoAuthAttempts.set(ip, recent);
    next();
  };

  const requireSeoAdmin: express.RequestHandler = (req, res, next) => {
    if (seoStore.isTokenValid(req.headers.authorization)) {
      next();
      return;
    }
    const resolved = resolveScopedSession(req, platformStore, 'admin');
    if (!resolved.ok || !resolved.session) {
      res.status(resolved.statusCode || 401).json({ error: resolved.error || 'Admin authentication required.' });
      return;
    }
    req.saasUser = resolved.session.user;
    req.saasClientType = resolved.session.client_type;
    req.saasSessionId = resolved.session.session_id;
    req.saasPanelScope = 'admin';
    req.saasLastReauthAt = resolved.session.last_reauth_at;
    next();
  };

  app.get('/api/seo/admin/auth-status', (_req, res) => {
    res.json(seoStore.getAuthStatus());
  });

  app.post('/api/seo/admin/claim', seoAuthThrottle, (req, res) => {
    try {
      const token = seoStore.claimInitialPasscode(String(req.body?.passcode || ''));
      res.json({ token });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim admin passcode.' });
    }
  });

  app.post('/api/seo/admin/login', seoAuthThrottle, (req, res) => {
    const token = seoStore.verifyAndLogin(String(req.body?.passcode || ''));
    if (!token) {
      platformStore.ext.recordSecurityEvent('seo_admin_login_failed', 'WARNING', null, req.ip || '', '/api/seo/admin/login', {
        reason: 'Invalid SEO admin passcode',
      });
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    res.json({ token });
  });

  app.post('/api/seo/admin/logout', (req, res) => {
    seoStore.revokeToken(req.headers.authorization);
    res.json({ ok: true });
  });

  app.get('/api/seo/admin/state', requireSeoAdmin, (_req, res) => {
    res.json({
      settings: seoStore.getSettings(),
      overrides: seoStore.listPageOverrides(),
      redirects: seoStore.listRedirects(),
      audits: seoStore.listAudits(),
      latest_audit: seoStore.getLatestAudit(),
    });
  });

  app.put('/api/seo/admin/settings', requireSeoAdmin, (req, res) => {
    try {
      const updated = seoStore.updateSettings(req.body ?? {});
      res.json({ settings: updated });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update SEO settings.' });
    }
  });

  app.put('/api/seo/admin/page', requireSeoAdmin, (req, res) => {
    try {
      const updated = seoStore.upsertPageOverride(req.body ?? {});
      res.json({ override: updated });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update page SEO metadata.' });
    }
  });

  app.post('/api/seo/admin/redirects', requireSeoAdmin, (req, res) => {
    try {
      const rule = seoStore.addRedirect(
        String(req.body?.source_path || ''),
        String(req.body?.target_path || ''),
        Number(req.body?.status_code) === 302 ? 302 : 301
      );
      res.json({ redirect: rule });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create redirect rule.' });
    }
  });

  app.delete('/api/seo/admin/redirects/:id', requireSeoAdmin, (req, res) => {
    const ok = seoStore.deleteRedirect(String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({ error: 'Redirect rule not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/seo/admin/audit', requireSeoAdmin, async (_req, res) => {
    try {
      const report = await runNativeLocalSeoAudit(PORT);
      seoStore.saveAudit(report);
      res.json({ audit: report });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to execute local SEO self-audit.' });
    }
  });

  app.get('/api/seo/admin/audit/export', requireSeoAdmin, (req, res) => {
    const latest = seoStore.getLatestAudit();
    if (!latest) {
      res.status(404).json({ error: 'No SEO audit reports stored yet.' });
      return;
    }
    const format = String(req.query.format || 'json').toLowerCase();
    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=UTF-8');
      res.setHeader('Content-Disposition', `attachment; filename="${latest.id}.html"`);
      res.send(generateSeoAuditHtmlReport(latest));
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=UTF-8');
    res.setHeader('Content-Disposition', `attachment; filename="${latest.id}.json"`);
    res.send(JSON.stringify(latest, null, 2));
  });

  // --- Existing Diagnostic Scanner & Local Archive Endpoints ---

  app.get('/api/health', async (_req, res) => {
    const jsRenderer = await probeJsRendererCapability();
    res.json({
      ok: true,
      app: 'AJK CodeDoctor AI',
      version: '0.1.0',
      creator: 'Ehtisham Ali Qadri',
      node_env: process.env.NODE_ENV || 'development',
      uptime_seconds: Math.round(process.uptime()),
      php_cli_available: hasPhpCliBinary(),
      js_renderer_available: jsRenderer.available,
      monitor_worker_enabled: (process.env.MONITOR_WORKER_ENABLED || 'true').toLowerCase() !== 'false',
      online_scanning_enabled: true,
      ai_api_required: false,
      recovery_notice: store.getRecoveryNotice(),
    });
  });

  app.get('/api/fixtures', (_req, res) => {
    res.json({ fixtures: FIXTURE_CATALOG });
  });

  const requireAuthAccount: express.RequestHandler = (req, res, next) => {
    const resolved = resolveScopedSession(req, platformStore, 'user');
    if (!resolved.ok || !resolved.session) {
      res.status(resolved.statusCode || 401).json({
        error: resolved.error || 'Authentication required. Sign in to access scans, history, and reports.',
      });
      return;
    }
    req.saasUser = resolved.session.user;
    req.saasClientType = resolved.session.client_type;
    req.saasSessionId = resolved.session.session_id;
    req.saasPanelScope = 'user';
    req.saasLastReauthAt = resolved.session.last_reauth_at;
    next();
  };

  const requireAdminAccount: express.RequestHandler = (req, res, next) => {
    const resolved = resolveScopedSession(req, platformStore, 'admin');
    if (!resolved.ok || !resolved.session) {
      res.status(resolved.statusCode || 401).json({ error: resolved.error || 'Administrator authentication required.' });
      return;
    }
    req.saasUser = resolved.session.user;
    req.saasClientType = resolved.session.client_type;
    req.saasSessionId = resolved.session.session_id;
    req.saasPanelScope = 'admin';
    req.saasLastReauthAt = resolved.session.last_reauth_at;
    next();
  };

  const hasRecentAdminReauth = (req: express.Request, maxAgeMinutes = 60): boolean => {
    if (!req.saasLastReauthAt) return false;
    const ms = new Date(req.saasLastReauthAt).getTime();
    if (!Number.isFinite(ms)) return false;
    return Date.now() - ms <= maxAgeMinutes * 60_000;
  };

  app.get('/api/history', requireAuthAccount, (req, res) => {
    const user = req.saasUser!;
    const scans = store.listScans(user.id);
    res.json({ scans });
  });

  app.get('/api/history/backup', requireAdminAccount, (_req, res) => {
    const bytes = store.exportDatabaseBytes();
    const fname = `AJK-CodeDoctor-History-${new Date().toISOString().slice(0, 10)}.sqlite`;
    res.setHeader('Content-Type', 'application/x-sqlite3');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    res.send(bytes);
  });

  app.post('/api/history/restore', requireAdminAccount, async (req, res) => {
    if (!hasRecentAdminReauth(req)) {
      res.status(403).json({
        error: 'Recent administrator password reauthentication is required to restore scan history backups.',
        reauth_required: true,
      });
      return;
    }
    const b64 = typeof req.body?.sqlite_base64 === 'string' ? req.body.sqlite_base64 : '';
    if (!b64) {
      res.status(400).json({ error: 'Missing SQLite backup file payload.' });
      return;
    }
    try {
      const buf = Buffer.from(b64, 'base64');
      const result = await store.restoreFromBytes(buf);
      platformStore.recordAdminAudit(req.saasUser!.id, 'history.restore', 'scan_history', 'sqlite', {
        restoredCount: result.restoredCount,
      });
      res.json({ ok: true, restoredCount: result.restoredCount });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore backup database.' });
    }
  });

  app.get('/api/history/:id', requireAuthAccount, (req, res) => {
    const id = String(req.params.id || '');
    if (!SCAN_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid scan identifier.' });
      return;
    }
    const owned = store.getScanWithOwner(id);
    if (!owned) {
      res.status(404).json({ error: 'Scan report not found.' });
      return;
    }
    const user = req.saasUser!;
    if (owned.user_id !== user.id) {
      res.status(403).json({ error: 'You do not have permission to view this scan report.' });
      return;
    }
    res.json({ scan: owned.scan });
  });

  app.delete('/api/history/:id', requireAuthAccount, (req, res) => {
    const id = String(req.params.id || '');
    if (!SCAN_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid scan identifier.' });
      return;
    }
    const user = req.saasUser!;
    const deleted = store.deleteScanOwned(id, user.id, false);
    if (!deleted) {
      res.status(404).json({ error: 'Scan report not found or permission denied.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/history', requireAdminAccount, (req, res) => {
    if (!hasRecentAdminReauth(req)) {
      res.status(403).json({
        error: 'Recent administrator password reauthentication is required to clear all scan history.',
        reauth_required: true,
      });
      return;
    }
    store.clearAll();
    platformStore.recordAdminAudit(req.saasUser!.id, 'history.clear_all', 'scan_history', 'all', {});
    res.json({ ok: true });
  });

  const detectProjectKind = (files: { relative_path: string }[]): 'php' | 'source' =>
    files.some((f) => /\.(php[0-9]?|phtml)$/i.test(f.relative_path)) ? 'php' : 'source';

  app.post('/api/scan/fixture', requireAuthAccount, (req, res) => {
    const fixtureId = String(req.body?.fixture_id || '');
    const mode = validateMode(req.body?.scan_mode);
    const customCategories = validateCategories(req.body?.custom_categories);
    const user = req.saasUser!;

    const meta = FIXTURE_CATALOG.find((f) => f.id === fixtureId);
    if (!meta) {
      res.status(400).json({ error: 'Invalid fixture identifier.' });
      return;
    }

    const ent = platformStore.getUserEffectiveEntitlements(user.id);
    const qCheck = checkUploadAndScanQuota(ent, { isUploadAction: false, sourceType: 'fixture' });
    if (!qCheck.allowed) {
      res.status(403).json({ error: qCheck.error, quota: qCheck });
      return;
    }

    const targetDir = path.join(FIXTURES_DIR, meta.id);
    if (!isPathInsideBase(FIXTURES_DIR, targetDir) || !fs.existsSync(targetDir)) {
      res.status(404).json({ error: 'Fixture directory missing on disk.' });
      return;
    }

    const collected = collectDirectorySafely(targetDir);
    const ctx = buildProjectContext(meta.label, collected.files, collected.skipped, collected.directorySet);
    const report = executeScan(ctx, mode, customCategories);
    store.saveScan(report, user.id);
    platformStore.recordProjectAndUsage({
      user_id: user.id,
      project_name: meta.label,
      source_type: 'fixture',
      project_kind: detectProjectKind(collected.files),
      files: collected.files.map((f) => ({
        relative_path: f.relative_path,
        size: f.size,
        sha256: sha256Buffer(Buffer.from(f.content, 'utf8')),
      })),
      last_scan_id: report.id,
    });
    res.json({ scan: report });
  });

  app.post('/api/scan/files', requireAuthAccount, (req, res) => {
    const label = sanitizeProjectLabel(String(req.body?.project_label || 'Uploaded Project'));
    const mode = validateMode(req.body?.scan_mode);
    const customCategories = validateCategories(req.body?.custom_categories);
    const rawFiles = Array.isArray(req.body?.files) ? req.body.files : [];
    const user = req.saasUser!;

    if (rawFiles.length === 0) {
      res.status(400).json({ error: 'No files provided for scanning.' });
      return;
    }

    const ent = platformStore.getUserEffectiveEntitlements(user.id);
    const incomingBytesEstimate = rawFiles.reduce(
      (sum: number, item: { content?: unknown }) => sum + Buffer.byteLength(typeof item?.content === 'string' ? item.content : '', 'utf8'),
      0
    );

    const projectKind = detectProjectKind(rawFiles.map((f: { relative_path?: unknown }) => ({ relative_path: String(f?.relative_path || '') })));
    const qCheck = checkUploadAndScanQuota(ent, {
      incomingFileCount: rawFiles.length,
      incomingTotalBytes: incomingBytesEstimate,
      isUploadAction: true,
      sourceType: 'files',
      projectKind,
    });
    if (!qCheck.allowed) {
      res.status(403).json({ error: qCheck.error, quota: qCheck });
      return;
    }
    const maxFileBytes = qCheck.zip_limits.maxFileBytes ?? SECURITY_LIMITS.MAX_FILE_BYTES;
    const maxProjectBytes = qCheck.zip_limits.maxProjectBytes ?? SECURITY_LIMITS.MAX_PROJECT_BYTES;
    const allowedExt = qCheck.zip_limits.allowedExtensions;
    const blockedExt = qCheck.zip_limits.blockedExtensions;

    const validFiles: ScannedFileInput[] = [];
    const skipped: { relative_path: string; reason: string }[] = [];
    let totalBytes = 0;

    for (const item of rawFiles) {
      const rel = String(item?.relative_path || '').replace(/\\/g, '/').replace(/^\/+/, '');
      const content = typeof item?.content === 'string' ? item.content : '';
      if (isUnsafeRelativePath(rel)) {
        res.status(400).json({ error: `Security violation: invalid path "${rel}".` });
        return;
      }
      if (shouldExcludePath(rel)) {
        skipped.push({ relative_path: rel, reason: 'Excluded directory (vendor/node_modules/.git)' });
        continue;
      }
      if (!isScannableFile(rel, allowedExt, blockedExt)) {
        skipped.push({ relative_path: rel, reason: 'Non-target or blocked extension' });
        continue;
      }
      const byteSize = Buffer.byteLength(content, 'utf8');
      if (byteSize > maxFileBytes) {
        skipped.push({ relative_path: rel, reason: `Exceeds ${Math.round(maxFileBytes / 1024)} KB per-file limit` });
        continue;
      }
      totalBytes += byteSize;
      if (totalBytes > maxProjectBytes) {
        res.status(400).json({ error: `Project exceeds plan scan size cap (${Math.round(maxProjectBytes / (1024 * 1024))} MB).` });
        return;
      }
      validFiles.push({ relative_path: rel, content, size: byteSize });
    }

    const ctx = buildProjectContext(label, validFiles, skipped);
    const report = executeScan(ctx, mode, customCategories);
    store.saveScan(report, user.id);
    platformStore.recordProjectAndUsage({
      user_id: user.id,
      project_name: label,
      source_type: 'files',
      files: validFiles.map((f) => ({
        relative_path: f.relative_path,
        size: f.size,
        sha256: sha256Buffer(Buffer.from(f.content, 'utf8')),
      })),
      last_scan_id: report.id,
    });
    res.json({ scan: report });
  });

  app.get('/api/scan/limits', requireAuthAccount, (req, res) => {
    const user = req.saasUser!;
    const ent = platformStore.getUserEffectiveEntitlements(user.id);
    const serverCeiling = resolveServerMaxUploadBytes();
    const effectiveZipBytes = ent.max_zip_bytes === -1 ? serverCeiling : Math.min(ent.max_zip_bytes, serverCeiling);
    res.json({
      plan_name: ent.plan.name,
      package_zip_bytes: ent.max_zip_bytes,
      effective_zip_bytes: effectiveZipBytes,
      server_ceiling_bytes: serverCeiling,
      max_extracted_zip_bytes: ent.max_extracted_zip_bytes,
      max_total_source_bytes: ent.max_total_source_bytes,
      max_file_bytes: ent.max_file_bytes,
      max_files_per_project: ent.max_files_per_project,
      max_files_per_scan: ent.max_files_per_scan,
      max_directory_depth: ent.max_directory_depth,
      max_archive_nesting_depth: ent.max_archive_nesting_depth,
      max_compression_ratio: ent.max_compression_ratio,
      max_php_projects: ent.max_php_projects,
      max_source_code_projects: ent.max_source_code_projects,
      max_storage_bytes: ent.max_storage_bytes,
      remaining_storage_bytes: ent.remaining_storage_bytes,
      zip_scanning_enabled: ent.zip_scanning_enabled,
      git_scanning_enabled: ent.git_scanning_enabled,
      code_analysis_enabled: ent.code_analysis_enabled,
      ceiling_notice:
        ent.max_zip_bytes === -1 || ent.max_zip_bytes > serverCeiling
          ? `Server upload ceiling is ${Math.round(serverCeiling / (1024 * 1024))} MB, which is lower than your ${ent.plan.name} package ZIP allowance.`
          : null,
    });
  });

  // Streaming binary ZIP upload endpoint (avoids base64 inflation and 110 MB JSON limit)
  app.post('/api/scan/zip/stream', requireAuthAccount, async (req, res) => {
    const user = req.saasUser!;
    const label = sanitizeProjectLabel(String(req.query.project_label || 'ZIP Project'));
    const mode = validateMode(req.query.scan_mode);
    const rawCats = typeof req.query.custom_categories === 'string' && req.query.custom_categories.trim()
      ? req.query.custom_categories.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    const customCategories = validateCategories(rawCats);

    const ent = platformStore.getUserEffectiveEntitlements(user.id);
    const serverCeiling = resolveServerMaxUploadBytes();
    const packageZipLimit = ent.max_zip_bytes;
    const maxAllowedBytes = packageZipLimit === -1 ? serverCeiling : Math.min(packageZipLimit, serverCeiling);

    const preCheck = checkUploadAndScanQuota(ent, { isUploadAction: true, sourceType: 'zip' });
    if (!preCheck.allowed) {
      res.status(403).json({ error: preCheck.error, quota: preCheck });
      return;
    }

    const declaredLength = Number(req.headers['content-length'] || 0);
    if (Number.isFinite(declaredLength) && declaredLength > 0) {
      const sizeCheck = checkUploadAndScanQuota(ent, { incomingZipBytes: declaredLength, isUploadAction: true, sourceType: 'zip' });
      if (!sizeCheck.allowed) {
        res.status(sizeCheck.code === 'INFRA_LIMIT_EXCEEDED' ? 413 : 403).json({ error: sizeCheck.error, quota: sizeCheck });
        return;
      }
    }

    const tmpPath = path.join(os.tmpdir(), `ajk-zip-${Date.now()}-${Math.random().toString(36).slice(2)}.zip`);
    let receivedBytes = 0;
    let aborted = false;

    try {
      await new Promise<void>((resolve, reject) => {
        const ws = fs.createWriteStream(tmpPath);
        req.on('data', (chunk: Buffer) => {
          receivedBytes += chunk.byteLength;
          if (receivedBytes > maxAllowedBytes) {
            aborted = true;
            req.unpipe(ws);
            ws.destroy();
            const isInfra = packageZipLimit === -1 || packageZipLimit > serverCeiling;
            reject(
              new Error(
                isInfra && receivedBytes > serverCeiling
                  ? `Hosting server upload ceiling reached: maximum ${Math.round(serverCeiling / (1024 * 1024))} MB allowed on this server (package allows ${packageZipLimit === -1 ? 'unlimited' : `${Math.round(packageZipLimit / (1024 * 1024))} MB`}).`
                  : `ZIP file size exceeds your ${ent.plan.name} plan limit of ${Math.round(packageZipLimit / (1024 * 1024))} MB.`
              )
            );
          }
        });
        req.on('error', reject);
        ws.on('error', reject);
        ws.on('finish', resolve);
        req.pipe(ws);
      });

      if (receivedBytes === 0) {
        res.status(400).json({ error: 'Empty ZIP archive upload.' });
        return;
      }

      const diskSize = fs.statSync(tmpPath).size;
      const preCheck = checkUploadAndScanQuota(ent, { incomingZipBytes: diskSize, isUploadAction: true, sourceType: 'zip' });
      if (!preCheck.allowed) {
        res.status(preCheck.code === 'INFRA_LIMIT_EXCEEDED' ? 413 : 403).json({ error: preCheck.error, quota: preCheck });
        return;
      }

      const buf = fs.readFileSync(tmpPath);
      const qCheck = preCheck;

      const extracted = await extractZipInMemorySafely(buf, qCheck.zip_limits);
      if (!extracted.ok || !extracted.files) {
        res.status(400).json({ error: extracted.error || 'Failed to extract ZIP archive safely.' });
        return;
      }

      const zipKind = detectProjectKind(extracted.files);
      const postCheck = checkUploadAndScanQuota(ent, {
        incomingFileCount: extracted.files.length,
        incomingTotalBytes: extracted.files.reduce((a, f) => a + f.size, 0),
        isUploadAction: true,
        sourceType: 'zip',
        projectKind: zipKind,
      });
      if (!postCheck.allowed) {
        res.status(403).json({ error: postCheck.error, quota: postCheck });
        return;
      }

      const ctx = buildProjectContext(label, extracted.files, extracted.skipped ?? []);
      const report = executeScan(ctx, mode, customCategories);
      store.saveScan(report, user.id);
      platformStore.recordProjectAndUsage({
        user_id: user.id,
        project_name: label,
        source_type: 'zip',
        project_kind: zipKind,
        files: extracted.files.map((f) => ({
          relative_path: f.relative_path,
          size: f.size,
          sha256: sha256Buffer(Buffer.from(f.content, 'utf8')),
        })),
        last_scan_id: report.id,
      });
      res.json({ scan: report });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ZIP stream upload failed.';
      res.status(aborted ? 413 : 400).json({ error: msg });
    } finally {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
    }
  });

  app.post('/api/scan/zip', requireAuthAccount, async (req, res) => {
    const label = sanitizeProjectLabel(String(req.body?.project_label || 'ZIP Project'));
    const mode = validateMode(req.body?.scan_mode);
    const customCategories = validateCategories(req.body?.custom_categories);
    const zipBase64 = typeof req.body?.zip_base64 === 'string' ? req.body.zip_base64 : '';
    const user = req.saasUser!;

    if (!zipBase64) {
      res.status(400).json({ error: 'Missing ZIP archive payload.' });
      return;
    }

    const buf = Buffer.from(zipBase64, 'base64');
    const ent = platformStore.getUserEffectiveEntitlements(user.id);
    const qCheck = checkUploadAndScanQuota(ent, {
      incomingZipBytes: buf.byteLength,
      isUploadAction: true,
      sourceType: 'zip',
    });
    if (!qCheck.allowed) {
      res.status(qCheck.code === 'INFRA_LIMIT_EXCEEDED' ? 413 : 403).json({ error: qCheck.error, quota: qCheck });
      return;
    }
    const zipLimits = qCheck.zip_limits;

    const extracted = await extractZipInMemorySafely(buf, zipLimits);
    if (!extracted.ok || !extracted.files) {
      res.status(400).json({ error: extracted.error || 'Failed to extract ZIP archive safely.' });
      return;
    }

    const zipKind = detectProjectKind(extracted.files);
    const postCheck = checkUploadAndScanQuota(ent, {
      incomingFileCount: extracted.files.length,
      incomingTotalBytes: extracted.files.reduce((a, f) => a + f.size, 0),
      isUploadAction: true,
      sourceType: 'zip',
      projectKind: zipKind,
    });
    if (!postCheck.allowed) {
      res.status(403).json({ error: postCheck.error, quota: postCheck });
      return;
    }

    const ctx = buildProjectContext(label, extracted.files, extracted.skipped ?? []);
    const report = executeScan(ctx, mode, customCategories);
    store.saveScan(report, user.id);
    platformStore.recordProjectAndUsage({
      user_id: user.id,
      project_name: label,
      source_type: 'zip',
      project_kind: zipKind,
      files: extracted.files.map((f) => ({
        relative_path: f.relative_path,
        size: f.size,
        sha256: sha256Buffer(Buffer.from(f.content, 'utf8')),
      })),
      last_scan_id: report.id,
    });
    res.json({ scan: report });
  });

  app.post('/api/scan/git', requireAuthAccount, async (req, res) => {
    const rawRepoUrl = String(req.body?.repo_url || '').trim();
    const branch = String(req.body?.branch || 'main').trim().replace(/[^a-zA-Z0-9._/-]/g, '') || 'main';
    const mode = validateMode(req.body?.scan_mode);
    const customCategories = validateCategories(req.body?.custom_categories);
    const user = req.saasUser!;

    if (!rawRepoUrl) {
      res.status(400).json({ error: 'Public repository URL or direct .zip archive URL is required.' });
      return;
    }

    let archiveUrl = rawRepoUrl;
    let derivedLabel = 'Git Repository';
    try {
      const parsed = new URL(rawRepoUrl);
      if (parsed.protocol !== 'https:') {
        res.status(400).json({ error: 'Repository import requires an HTTPS URL.' });
        return;
      }
      if (parsed.hostname.toLowerCase() === 'github.com') {
        const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '').split('/');
        if (parts.length >= 2 && !parsed.pathname.endsWith('.zip')) {
          derivedLabel = `${parts[0]}/${parts[1]}`;
          archiveUrl = `https://github.com/${parts[0]}/${parts[1]}/archive/refs/heads/${encodeURIComponent(branch)}.zip`;
        }
      } else {
        derivedLabel = parsed.hostname;
      }
    } catch {
      res.status(400).json({ error: 'Invalid repository URL.' });
      return;
    }

    const label = sanitizeProjectLabel(String(req.body?.project_label || derivedLabel));
    const ent = platformStore.getUserEffectiveEntitlements(user.id);
    const preCheck = checkUploadAndScanQuota(ent, { isUploadAction: true, sourceType: 'git' });
    if (!preCheck.allowed) {
      res.status(403).json({ error: preCheck.error, quota: preCheck });
      return;
    }

    const maxBytes = preCheck.zip_limits.maxArchiveBytes ?? SECURITY_LIMITS.MAX_ARCHIVE_BYTES;
    try {
      const fetchedArchive = await fetchSafeBinaryBuffer(archiveUrl, { maxBytes, timeoutMs: 15000 });
      const extracted = await extractZipInMemorySafely(fetchedArchive.buffer, preCheck.zip_limits);
      if (!extracted.ok || !extracted.files) {
        res.status(400).json({ error: extracted.error || 'Failed to extract fetched repository archive.' });
        return;
      }

      const gitKind = detectProjectKind(extracted.files);
      const postCheck = checkUploadAndScanQuota(ent, {
        incomingFileCount: extracted.files.length,
        incomingTotalBytes: extracted.files.reduce((a, f) => a + f.size, 0),
        isUploadAction: true,
        sourceType: 'git',
        projectKind: gitKind,
      });
      if (!postCheck.allowed) {
        res.status(403).json({ error: postCheck.error, quota: postCheck });
        return;
      }

      const ctx = buildProjectContext(label, extracted.files, extracted.skipped ?? []);
      const report = executeScan(ctx, mode, customCategories);
      store.saveScan(report, user.id);
      platformStore.recordProjectAndUsage({
        user_id: user.id,
        project_name: label,
        source_type: 'git',
        project_kind: gitKind,
        files: extracted.files.map((f) => ({
          relative_path: f.relative_path,
          size: f.size,
          sha256: sha256Buffer(Buffer.from(f.content, 'utf8')),
        })),
        last_scan_id: report.id,
      });
      res.json({ scan: report });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to fetch or scan repository.' });
    }
  });

  app.get('/api/export/:id', requireAuthAccount, (req, res) => {
    const id = String(req.params.id || '');
    if (!SCAN_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid scan identifier.' });
      return;
    }
    const user = req.saasUser!;
    const ent = platformStore.getUserEffectiveEntitlements(user.id);
    if (!ent.exports_allowed) {
      res.status(403).json({ error: 'Report exports are disabled on your active plan.' });
      return;
    }
    const owned = store.getScanWithOwner(id);
    if (!owned) {
      res.status(404).json({ error: 'Scan report not found.' });
      return;
    }
    if (owned.user_id !== user.id) {
      res.status(403).json({ error: 'You do not have permission to export this report.' });
      return;
    }
    const scan = owned.scan;
    const format = String(req.query.format || 'json').toLowerCase();
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=UTF-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeId}.html"`);
      res.send(generateHtmlReport(scan));
      return;
    }
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=UTF-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeId}.csv"`);
      res.send(generateCsvReport(scan));
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=UTF-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeId}.json"`);
    res.send(generateJsonReport(scan));
  });

  const sendPhpCliArchive = async (
    req: express.Request,
    res: express.Response,
    archiveName: string,
    artifactKind: string
  ) => {
    const settings = platformStore.getAllSettings();
    if (!settings.downloads_enabled) {
      res.status(403).json({ error: 'Software downloads are disabled by the administrator.' });
      return;
    }
    if (!fs.existsSync(PHP_REPO_DIR)) {
      res.status(404).json({ error: 'PHP release directory not found.' });
      return;
    }
    const zip = new JSZip();
    const addDirToZip = (dir: string, prefix: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (['tests', 'storage', 'vendor', '.git'].includes(entry.name)) continue;
          addDirToZip(full, rel);
        } else if (entry.isFile()) {
          if (entry.name === '.env' || entry.name.startsWith('.env.')) continue;
          zip.file(`AJK-CodeDoctor-AI/${rel}`, fs.readFileSync(full));
        }
      }
    };
    addDirToZip(PHP_REPO_DIR, '');
    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const sha256 = sha256Buffer(buffer);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.setHeader('Content-Disposition', `attachment; filename="${archiveName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Artifact-Kind', artifactKind);
    res.setHeader('X-Artifact-SHA256', sha256);
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.send(buffer);
  };

  const handlePhpCliSourceDownload: express.RequestHandler = async (req, res) => {
    await sendPhpCliArchive(req, res, 'AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip', 'php-cli-source');
  };
  app.get('/api/download-release', handlePhpCliSourceDownload);
  app.head('/api/download-release', handlePhpCliSourceDownload);

  const handleDedicatedPhpCliDownload: express.RequestHandler = async (req, res) => {
    await sendPhpCliArchive(req, res, 'AJK-CodeDoctor-AI-PHP-CLI-0.1.0.zip', 'php-cli');
  };
  app.get('/api/download/php-cli', handleDedicatedPhpCliDownload);
  app.head('/api/download/php-cli', handleDedicatedPhpCliDownload);

  const handleDeveloperSourceDownload: express.RequestHandler = async (req, res) => {
    const settings = platformStore.getAllSettings();
    if (!settings.downloads_enabled) {
      res.status(403).json({ error: 'Software downloads are disabled by the administrator.' });
      return;
    }
    const excludedDirs = new Set([
      'node_modules',
      '.git',
      'storage',
      'release',
      'dist',
      'dist-electron',
      'vendor',
      'coverage',
      '.cache',
      'tmp',
      '.aistudio',
    ]);
    const zip = new JSZip();
    const walkSource = (dir: string, prefix: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (excludedDirs.has(entry.name)) continue;
          walkSource(full, rel);
        } else if (entry.isFile()) {
          const lower = entry.name.toLowerCase();
          if (
            lower === '.env' ||
            (lower.startsWith('.env.') && lower !== '.env.example') ||
            lower.endsWith('.sqlite') ||
            lower.endsWith('.sqlite-wal') ||
            lower.endsWith('.sqlite-shm') ||
            lower.endsWith('.db')
          ) {
            continue;
          }
          zip.file(`AJK-CodeDoctor-AI-Source/${rel}`, fs.readFileSync(full));
        }
      }
    };
    walkSource(__dirname, '');
    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const sha256 = sha256Buffer(buffer);
    const archiveName = 'AJK-CodeDoctor-AI-Developer-Source-0.1.0.zip';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.setHeader('Content-Disposition', `attachment; filename="${archiveName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Artifact-Kind', 'developer-source');
    res.setHeader('X-Artifact-SHA256', sha256);
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.send(buffer);
  };
  app.get('/api/download/source-code', handleDeveloperSourceDownload);
  app.head('/api/download/source-code', handleDeveloperSourceDownload);

  // --- Configured SEO 301 / 302 Redirects (Prior to SSR/Vite Routing) ---

  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/') || isPrivateWorkbenchPath(req.path)) {
      next();
      return;
    }
    const clean = normalizePublicPath(req.path);
    if (clean === '/downloads') {
      res.redirect(301, '/download');
      return;
    }
    const rule = seoStore.listRedirects().find((r) => r.enabled && r.source_path === clean);
    if (rule && rule.target_path.startsWith('/')) {
      res.redirect(rule.status_code, rule.target_path);
      return;
    }
    next();
  });

  // Explicit JSON 404 for unknown API endpoints (never fall through to SPA HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const isProd = process.env.NODE_ENV === 'production';
    const rawMsg = err instanceof Error ? err.message : 'Unexpected server error.';
    if (isProd) {
      console.error('[server-error]', rawMsg);
      res.status(500).json({ error: 'An unexpected server error occurred. Please try again later.' });
      return;
    }
    res.status(500).json({ error: rawMsg.slice(0, 300) });
  });

  const isAssetRequest = (reqPath: string) =>
    reqPath.startsWith('/src/') ||
    reqPath.startsWith('/@') ||
    reqPath.startsWith('/node_modules/') ||
    reqPath.startsWith('/assets/') ||
    /\.(js|mjs|ts|tsx|css|map|png|jpg|jpeg|webp|svg|ico|woff2?|json)$/i.test(reqPath);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (isAssetRequest(req.path)) {
        res.status(404).end();
        return;
      }
      try {
        const isAdminRoute = platformStore.adminConfig.matchesAdminPath(req.path);
        const isRetiredAdmin = !isAdminRoute && platformStore.adminConfig.isRetiredAdminPath(req.path);
        const rawTemplate = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        if (isAdminRoute) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
          res.setHeader('Referrer-Policy', 'no-referrer');
          res.status(200).set({ 'Content-Type': 'text/html; charset=UTF-8' }).send(transformed);
          return;
        }
        if (isRetiredAdmin) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
          res.status(404).set({ 'Content-Type': 'text/html; charset=UTF-8' }).send(
            injectRouteSeoIntoHtml(transformed, '/__not-found-retired-admin__', resolveRequestOrigin(req), seoStore.getSettings(), seoStore.listPageOverrides()).html
          );
          return;
        }
        const seoSettings = seoStore.getSettings();
        const cspNonce = isValidGa4MeasurementId(seoSettings.ga4_measurement_id) ? generateCspNonce() : undefined;
        const rendered = injectRouteSeoIntoHtml(
          transformed,
          req.path,
          resolveRequestOrigin(req),
          seoSettings,
          seoStore.listPageOverrides(),
          cspNonce ? { cspNonce } : undefined
        );
        if (rendered.ga4Injected && cspNonce) {
          res.setHeader('Content-Security-Policy', buildContentSecurityPolicyHeader({ isProd, ga4Enabled: true, cspNonce }));
        }
        if (rendered.isPrivate || rendered.statusCode === 404) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        res.status(rendered.statusCode).set({ 'Content-Type': 'text/html; charset=UTF-8' }).send(rendered.html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.join(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    let distIndexHtml = fs.existsSync(distIndexPath) ? fs.readFileSync(distIndexPath, 'utf8') : '';
    const loadDistIndex = (): string => {
      if (!distIndexHtml && fs.existsSync(distIndexPath)) {
        distIndexHtml = fs.readFileSync(distIndexPath, 'utf8');
      }
      return distIndexHtml;
    };
    app.use(express.static(distDir, { index: false }));

    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      if (isAssetRequest(req.path)) {
        res.status(404).end();
        return;
      }
      const htmlTemplate = loadDistIndex();
      if (!htmlTemplate) {
        res.status(503).set({ 'Content-Type': 'text/plain; charset=UTF-8' }).send(
          'Production build missing: dist/index.html not found. Run "npm run build" before starting the production server.'
        );
        return;
      }
      const isAdminRoute = platformStore.adminConfig.matchesAdminPath(req.path);
      const isRetiredAdmin = !isAdminRoute && platformStore.adminConfig.isRetiredAdminPath(req.path);
      if (isAdminRoute) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.status(200).set({ 'Content-Type': 'text/html; charset=UTF-8' }).send(htmlTemplate);
        return;
      }
      if (isRetiredAdmin) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.status(404).set({ 'Content-Type': 'text/html; charset=UTF-8' }).send(
          injectRouteSeoIntoHtml(htmlTemplate, '/__not-found-retired-admin__', resolveRequestOrigin(req), seoStore.getSettings(), seoStore.listPageOverrides()).html
        );
        return;
      }
      const seoSettings = seoStore.getSettings();
      const cspNonce = isValidGa4MeasurementId(seoSettings.ga4_measurement_id) ? generateCspNonce() : undefined;
      const rendered = injectRouteSeoIntoHtml(
        htmlTemplate,
        req.path,
        resolveRequestOrigin(req),
        seoSettings,
        seoStore.listPageOverrides(),
        cspNonce ? { cspNonce } : undefined
      );
      if (rendered.ga4Injected && cspNonce) {
        res.setHeader('Content-Security-Policy', buildContentSecurityPolicyHeader({ isProd, ga4Enabled: true, cspNonce }));
      }
      if (rendered.isPrivate || rendered.statusCode === 404) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      res.status(rendered.statusCode).set({ 'Content-Type': 'text/html; charset=UTF-8' }).send(rendered.html);
    });
  }

  const monitorEnabled = (process.env.MONITOR_WORKER_ENABLED || 'true').toLowerCase() !== 'false';
  const monitorHandle = monitorEnabled ? startMonitorSchedulerLoop(platformStore, { appVersion: '0.1.0' }) : null;

  const server = app.listen(PORT, HOST, () => {
    console.log(`AJK CodeDoctor AI running on http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`);
  });

  const shutdown = () => {
    monitorHandle?.stop();
    stopSitemapLoop();
    store.close();
    seoStore.close();
    platformStore.close();
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start AJK CodeDoctor AI server:', err);
  process.exit(1);
});

