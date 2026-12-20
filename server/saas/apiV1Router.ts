/**
 * AJK CodeDoctor AI — Modular Versioned REST API Router (/api/v1/*)
 * Connects Public Website, User Dashboard, 25-Section Admin Control Center, Binance Pay,
 * Affiliate System, Website Security Scanner, Branding, Email/SMTP & Multi-OS Releases.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import JSZip from 'jszip';
import {
  SLOT_EXTENSION_MAP,
  getPlatformForSlot,
  inspectZipEntriesForDesktopSlot,
  isDesktopBinarySlot,
} from '../../shared/releaseSlots.ts';
import type { SqliteScanStore } from '../db/sqliteStore.ts';
import {
  generateWebsiteScanCsvReport,
  generateWebsiteScanHtmlReport,
  runWebsiteSecurityScanJob,
  verifyDomainOwnership,
  type WebsiteScanReportPayload,
} from '../scanner/websiteScanner.ts';
import { resolveServerMaxUploadBytes } from '../engine/securityUtils.ts';
import { parseAndValidatePublicUrl } from '../scanner/ssrfGuard.ts';
import { createSeoIntelRouter } from '../seo-intel/seoIntelRouter.ts';
import { executeAuthorizedAiAssist, testAiProviderConnection, type AiAssistAction } from './aiGateway.ts';
import {
  createBinancePayOrder,
  queryAndReconcileBinanceOrder,
  testBinancePayConnection,
  verifyAndProcessBinanceWebhook,
} from './binancePay.ts';
import { BRANDING_SLOTS, type BrandingSlotKey } from './brandingService.ts';
import { sha256Buffer, verifyHmacSignature } from './cryptoUtils.ts';
import { sendPasswordResetEmail, sendTestEmail, sendVerificationEmail } from './emailService.ts';
import type { PlatformSqliteStore, SaasUser, SubscriptionStatus } from './platformStore.ts';
import { calculateSubscriptionPrice, type CouponRuleInput } from './pricingEngine.ts';
import { checkUploadAndScanQuota, checkWebsiteScanQuota } from './quotaEngine.ts';
import { AI_PROVIDER_PRESETS, RESEARCH_PROVIDER_PRESETS } from './cmsAndAdminExtensions.ts';
import { executeAuthorizedResearchQuery, testResearchProviderConnection } from './researchGateway.ts';
import { createExpandedRoutesRouter } from './expandedRoutesRouter.ts';
import {
  ADMIN_SESSION_COOKIE,
  USER_SESSION_COOKIE,
  clearScopedSessionCookie,
  ensureCsrfCookie,
  parseCookieHeader,
  resolveOptionalViewer,
  resolveScopedSession,
  setScopedSessionCookies,
  verifyCsrfForCookieAuth,
} from './httpAuthSecurity.ts';
import type { SeoAutomationService } from '../seo/seoAutomationService.ts';

declare global {
  namespace Express {
    interface Request {
      saasUser?: SaasUser;
      saasClientType?: 'web' | 'desktop';
      saasSessionId?: string;
      saasPanelScope?: 'user' | 'admin';
      saasLastReauthAt?: string | null;
      rawBody?: string;
    }
  }
}

function resolveOrigin(req: express.Request): string {
  const host = (req.get('x-forwarded-host') || req.get('host') || '127.0.0.1:3000').split(',')[0].trim();
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}

export function createApiV1Router(
  store: PlatformSqliteStore,
  options?: { appVersion?: string; scanStore?: SqliteScanStore; seoAutomation?: SeoAutomationService }
): express.Router {
  const router = express.Router();
  const appVersion = options?.appVersion || '0.1.0';
  const scanStore = options?.scanStore;
  const seoAutomation = options?.seoAutomation;

  const authFailMap = new Map<string, number[]>();
  const authThrottle: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || '127.0.0.1';
    const now = Date.now();
    const recent = (authFailMap.get(ip) ?? []).filter((t) => t > now - 60_000);
    if (recent.length >= 30) {
      res.status(429).json({ error: 'Too many authentication attempts. Wait one minute before retrying.' });
      return;
    }
    recent.push(now);
    authFailMap.set(ip, recent);
    next();
  };

  const downloadRateMap = new Map<string, number[]>();
  const downloadThrottle: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || '127.0.0.1';
    const now = Date.now();
    const recent = (downloadRateMap.get(ip) ?? []).filter((t) => t > now - 15 * 60_000);
    if (recent.length >= 60) {
      res.status(429).json({ error: 'Download rate limit exceeded. Please wait before trying again.' });
      return;
    }
    recent.push(now);
    downloadRateMap.set(ip, recent);
    next();
  };

  const getInstallerMimeType = (fileName: string): string => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.exe')) return 'application/vnd.microsoft.portable-executable';
    if (lower.endsWith('.msi')) return 'application/x-msi';
    if (lower.endsWith('.dmg')) return 'application/x-apple-diskimage';
    if (lower.endsWith('.pkg')) return 'application/x-newton-compatible-pkg';
    if (lower.endsWith('.deb')) return 'application/vnd.debian.binary-package';
    if (lower.endsWith('.rpm')) return 'application/x-rpm';
    if (lower.endsWith('.appimage')) return 'application/vnd.appimage';
    if (lower.endsWith('.zip')) return 'application/zip';
    if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'application/gzip';
    return 'application/octet-stream';
  };

  const sanitizeDownloadFileName = (fileName: string): string => {
    const base = path.basename(fileName).replace(/[^\w.\-() ]+/g, '_').trim();
    return base || 'installer.bin';
  };

  const rawInstallerUpload = express.raw({ type: 'application/octet-stream', limit: '500mb' });

  const attachOptionalUser: express.RequestHandler = (req, _res, next) => {
    const viewer = resolveOptionalViewer(req, store);
    if (viewer) {
      req.saasUser = viewer.user;
      req.saasPanelScope = viewer.panel_scope;
    }
    next();
  };

  const requireAuth: express.RequestHandler = (req, res, next) => {
    const resolved = resolveScopedSession(req, store, 'user');
    if (!resolved.ok || !resolved.session) {
      res.status(resolved.statusCode || 401).json({ error: resolved.error || 'Authentication required. Please sign in.' });
      return;
    }
    req.saasUser = resolved.session.user;
    req.saasClientType = resolved.session.client_type;
    req.saasSessionId = resolved.session.session_id;
    req.saasPanelScope = 'user';
    req.saasLastReauthAt = resolved.session.last_reauth_at;
    next();
  };

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const resolved = resolveScopedSession(req, store, 'admin');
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

  // --- 1. Public Platform Bootstrap, Catalog, Tracking, Releases & Contact ---

  router.get('/bootstrap', (_req, res) => {
    res.json(store.getPublicBootstrap());
  });

  router.get('/public/cms/pages', (_req, res) => {
    const pages = store.cms.listCmsPages(false);
    res.json({ pages });
  });

  router.get('/public/cms/pages/:slug', (req, res) => {
    const page = store.cms.getCmsPageBySlug(String(req.params.slug || ''), false);
    if (!page) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    res.json({ page });
  });

  router.get('/public/developer-profile', (_req, res) => {
    res.json({ profile: store.cms.getDeveloperProfile() });
  });

  router.get('/public/ai-capabilities', (_req, res) => {
    const providers = store
      .listAiProvidersAdmin(false)
      .filter((p) => p.is_enabled && !p.is_archived && p.api_key_configured)
      .map((p) => ({
        provider_key: p.provider_key,
        display_name: p.display_name,
        model: p.default_model,
        wire_format: p.api_format,
        is_primary: p.is_primary,
        health_status: p.health_status,
        last_test_status: p.last_test_status,
        verified_connected: p.health_status === 'connected' || p.last_test_status === 'connected',
      }));
    const research = store.cms
      .listResearchProvidersAdmin(false)
      .filter((r) => r.is_enabled && !r.is_archived && r.api_key_configured)
      .map((r) => ({
        provider_key: r.provider_key,
        display_name: r.display_name,
        is_default: r.is_default,
        health_status: r.health_status,
        verified_connected: r.health_status === 'connected' || r.last_test_status === 'connected',
      }));
    res.json({
      any_ai_enabled: providers.length > 0,
      any_ai_verified: providers.some((p) => p.verified_connected),
      ai_providers: providers,
      any_research_enabled: research.length > 0,
      research_providers: research,
    });
  });

  router.post('/research/query', requireAuth, async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim();
      if (!query) {
        res.status(400).json({ error: 'Research query is required.' });
        return;
      }
      const result = await executeAuthorizedResearchQuery(
        store,
        req.saasUser!.id,
        query,
        typeof req.body?.provider_key === 'string' ? req.body.provider_key : undefined
      );
      res.status(result.ok ? 200 : 502).json(result);
    } catch (err: unknown) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Research query failed.' });
    }
  });

  router.post('/affiliates/track-click', (req, res) => {
    const code = String(req.body?.referral_code || '').trim();
    const landingPath = String(req.body?.landing_path || '/').slice(0, 180);
    if (!code) {
      res.status(400).json({ recorded: false, error: 'Missing referral code.' });
      return;
    }
    const result = store.ext.recordAffiliateClick(code, req.ip || '', String(req.headers['user-agent'] || ''), landingPath);
    res.json(result);
  });

  router.get('/plans', (req, res) => {
    const coupon = typeof req.query.coupon === 'string' ? req.query.coupon : undefined;
    const durations = store.listDurations(true);
    const plans = store.listPlans({ includeInactive: false, includeArchived: false, couponCode: coupon });
    const settings = store.getAllSettings();
    const seoSettings = store.seoIntel.getSettings();
    res.json({
      currency: settings.billing_currency,
      subscriptions_enabled: settings.subscriptions_enabled,
      payments_enabled: settings.payments_enabled,
      infrastructure_ceilings: {
        server_max_upload_bytes: resolveServerMaxUploadBytes(),
        global_max_pages_per_audit: seoSettings.global_max_pages_per_audit,
        global_max_depth: seoSettings.global_max_depth,
      },
      durations,
      plans,
    });
  });

  router.post('/pricing/preview', attachOptionalUser, (req, res) => {
    try {
      const planId = String(req.body?.plan_id || '');
      const durationId = String(req.body?.duration_id || '');
      const couponCode = typeof req.body?.coupon_code === 'string' ? req.body.coupon_code.trim() : undefined;
      const plan = store.getPlanById(planId);
      if (!plan || !plan.is_active || plan.is_archived) {
        res.status(404).json({ error: 'Package not found.' });
        return;
      }
      const priceRow = plan.pricing.find((p) => p.duration_id === durationId);
      if (!priceRow || !priceRow.is_available) {
        res.status(404).json({ error: 'Duration pricing not available.' });
        return;
      }
      const coupon = couponCode ? store.getCouponByCode(couponCode) : null;
      if (couponCode && !coupon) {
        res.status(400).json({ error: 'Coupon code is invalid.' });
        return;
      }

      let couponRule: CouponRuleInput | null = null;
      if (coupon) {
        const uid = req.saasUser?.id;
        couponRule = {
          ...coupon,
          user_redemptions_count: uid ? store.ext.getUserCouponRedemptionCount(coupon.id, uid) : 0,
          user_has_prior_purchase: uid ? store.ext.hasUserPriorPaidPurchase(uid) : false,
        };
      }

      const computed = calculateSubscriptionPrice(
        {
          base_price_cents: priceRow.base_price_cents,
          discount_type: priceRow.discount_type,
          discount_value: priceRow.discount_value,
          promo_starts_at: priceRow.promo_starts_at,
          promo_ends_at: priceRow.promo_ends_at,
        },
        priceRow.months || 1,
        couponRule,
        plan.slug,
        Date.now(),
        { planId: plan.id, durationId: priceRow.duration_id }
      );
      if (couponRule && !computed.coupon_applied && computed.coupon_rejection_reason) {
        res.status(400).json({ error: computed.coupon_rejection_reason, computed });
        return;
      }
      res.json({
        plan_name: plan.name,
        duration_label: priceRow.duration_label,
        coupon_applied: computed.coupon_applied,
        computed,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to preview price.' });
    }
  });

  router.get('/releases', (_req, res) => {
    const settings = store.getAllSettings();
    res.json({
      downloads_enabled: settings.downloads_enabled,
      releases: settings.downloads_enabled ? store.listReleases(false) : [],
    });
  });

  const handleLegacyDownload: express.RequestHandler = (req, res) => {
    const settings = store.getAllSettings();
    const releaseId = String(req.params.id || '');
    const artifact = req.params.artifact === 'portable' ? 'portable' : req.params.artifact === 'setup' ? 'setup' : null;
    if (!settings.downloads_enabled) {
      store.logDownload(releaseId, artifact || String(req.params.artifact), req.saasUser?.id ?? null, req.ip || '', req.saasClientType || 'web', {
        status: 'failed',
        errorMessage: 'Downloads disabled by admin',
      });
      res.status(403).json({ error: 'Software downloads are disabled by the administrator.' });
      return;
    }
    if (!artifact) {
      res.status(400).json({ error: 'Invalid artifact type. Use "setup" or "portable".' });
      return;
    }
    const item = store.getReleaseArtifactPath(releaseId, artifact);
    if (!item || !item.release.published || item.release.archived) {
      res.status(404).json({ error: 'Release binary file has not been uploaded or published yet.' });
      return;
    }

    const slot = artifact === 'setup' ? 'windows_setup' : 'windows_portable';
    const evalRes = store.evaluateReleaseDownloadAccess(item.release, slot, req.saasUser?.id ?? null);
    if (!evalRes.allowed) {
      store.logDownload(releaseId, artifact, req.saasUser?.id ?? null, req.ip || '', req.saasClientType || 'web', {
        osPlatform: getPlatformForSlot(slot),
        status: 'failed',
        errorMessage: evalRes.error || 'Download access denied',
      });
      res.status(evalRes.statusCode).json({ error: evalRes.error || 'Download access denied.' });
      return;
    }

    const safeName = sanitizeDownloadFileName(item.fileName);
    res.setHeader('Content-Type', getInstallerMimeType(safeName));
    res.setHeader('Content-Length', String(item.sizeBytes));
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Artifact-SHA256', item.sha256);

    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }

    store.logDownload(item.release.id, artifact, req.saasUser?.id ?? null, req.ip || '', req.saasClientType || 'web', {
      osPlatform: getPlatformForSlot(slot),
      status: 'success',
    });
    fs.createReadStream(item.filePath).pipe(res);
  };

  router.get('/releases/:id/download/:artifact', downloadThrottle, attachOptionalUser, handleLegacyDownload);
  router.head('/releases/:id/download/:artifact', downloadThrottle, attachOptionalUser, handleLegacyDownload);

  const handleOsSlotDownload: express.RequestHandler = (req, res) => {
    const settings = store.getAllSettings();
    const releaseId = String(req.params.id || '');
    const slot = String(req.params.slot || '').trim().toLowerCase();
    if (!settings.downloads_enabled) {
      store.logDownload(releaseId, slot, req.saasUser?.id ?? null, req.ip || '', req.saasClientType || 'web', {
        status: 'failed',
        errorMessage: 'Downloads disabled by admin',
      });
      res.status(403).json({ error: 'Software downloads are disabled by the administrator.' });
      return;
    }
    if (!/^[a-z0-9_\-]{2,40}$/.test(slot)) {
      res.status(400).json({ error: 'Invalid OS artifact slot.' });
      return;
    }

    const release = store.listReleases(true).find((r) => r.id === releaseId);
    if (!release || !release.published || release.archived) {
      res.status(404).json({ error: 'Release is not published.' });
      return;
    }

    let item = store.ext.getMultiOsReleaseArtifactPath(releaseId, slot);
    if (!item && (slot === 'windows_setup' || slot === 'windows_portable')) {
      const legacy = store.getReleaseArtifactPath(releaseId, slot === 'windows_setup' ? 'setup' : 'portable');
      if (legacy) {
        item = { filePath: legacy.filePath, fileName: legacy.fileName, sha256: legacy.sha256, osPlatform: 'windows', sizeBytes: legacy.sizeBytes };
      }
    }
    if (!item) {
      res.status(404).json({ error: 'Requested desktop installer is temporarily unavailable or has not been published.' });
      return;
    }

    const evalRes = store.evaluateReleaseDownloadAccess(release, slot, req.saasUser?.id ?? null);
    if (!evalRes.allowed) {
      store.logDownload(releaseId, slot, req.saasUser?.id ?? null, req.ip || '', req.saasClientType || 'web', {
        osPlatform: item.osPlatform || getPlatformForSlot(slot),
        status: 'failed',
        errorMessage: evalRes.error || 'Download access denied',
      });
      res.status(evalRes.statusCode).json({ error: evalRes.error || 'Download access denied.' });
      return;
    }

    const safeName = sanitizeDownloadFileName(item.fileName);
    res.setHeader('Content-Type', getInstallerMimeType(safeName));
    res.setHeader('Content-Length', String(item.sizeBytes));
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Artifact-SHA256', item.sha256);

    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }

    store.logDownload(releaseId, slot, req.saasUser?.id ?? null, req.ip || '', req.saasClientType || 'web', {
      osPlatform: item.osPlatform,
      status: 'success',
    });
    fs.createReadStream(item.filePath).pipe(res);
  };

  router.get('/releases/:id/download-os/:slot', downloadThrottle, attachOptionalUser, handleOsSlotDownload);
  router.head('/releases/:id/download-os/:slot', downloadThrottle, attachOptionalUser, handleOsSlotDownload);

  router.get('/desktop/update-check', attachOptionalUser, (req, res) => {
    const settings = store.getAllSettings();
    const latest = settings.downloads_enabled ? store.getLatestPublishedRelease() : null;
    const currentVer = String(req.query.version || appVersion).trim();
    const updateAvailable = Boolean(latest && latest.version !== currentVer);
    res.json({
      desktop_auth_enabled: settings.desktop_auth_enabled,
      downloads_enabled: settings.downloads_enabled,
      current_version: currentVer,
      latest_release: latest,
      update_available: updateAvailable,
      authenticated: Boolean(req.saasUser),
    });
  });

  router.post('/contact', (req, res) => {
    const email = String(req.body?.email || '').trim();
    const subject = String(req.body?.subject || 'General Inquiry').trim();
    const message = String(req.body?.message || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 8) {
      res.status(400).json({ error: 'Provide a valid email and a message of at least 8 characters.' });
      return;
    }
    store.createContactInquiry(email, subject, message);
    res.json({ ok: true, message: 'Inquiry recorded cleanly.' });
  });

  // --- 2. Strict Panel-Separated Authentication (User Panel vs Independent Admin Panel) ---

  router.get('/auth/admin-bootstrap-status', (_req, res) => {
    res.json(store.getAdminBootstrapStatus());
  });

  router.get('/admin/auth/bootstrap-status', (_req, res) => {
    res.json(store.getAdminBootstrapStatus());
  });

  const handleAdminClaim: express.RequestHandler = (req, res) => {
    try {
      const result = store.claimInitialAdmin({
        email: String(req.body?.email || ''),
        full_name: String(req.body?.full_name || 'Ehtisham Ali Qadri'),
        password: String(req.body?.password || ''),
        user_agent: String(req.headers['user-agent'] || ''),
        ip_address: req.ip || '',
      });
      const ttlHours = Math.min(8, Math.max(1, store.getAllSettings().session_ttl_hours));
      const csrfToken = setScopedSessionCookies(req, res, 'admin', result.token, ttlHours * 3600);
      res.json({
        user: result.user,
        csrf_token: csrfToken,
        panel_scope: 'admin',
        entitlements: store.getUserEffectiveEntitlements(result.user.id),
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to initialize administrator.' });
    }
  };

  router.post('/auth/claim-admin', authThrottle, handleAdminClaim);
  router.post('/admin/auth/claim', authThrottle, handleAdminClaim);

  router.post('/admin/auth/login', authThrottle, (req, res) => {
    try {
      const result = store.loginAdmin({
        email: String(req.body?.email || ''),
        password: String(req.body?.password || ''),
        totp_code: typeof req.body?.totp_code === 'string' ? req.body.totp_code : undefined,
        user_agent: String(req.headers['user-agent'] || ''),
        ip_address: req.ip || '',
      });
      const ttlHours = Math.min(8, Math.max(1, store.getAllSettings().session_ttl_hours));
      const csrfToken = setScopedSessionCookies(req, res, 'admin', result.token, ttlHours * 3600);
      res.json({
        user: result.user,
        csrf_token: csrfToken,
        panel_scope: 'admin',
        entitlements: store.getUserEffectiveEntitlements(result.user.id),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Admin authentication failed.';
      const mfaRequired = msg.startsWith('MFA_REQUIRED:');
      res.status(mfaRequired ? 403 : 401).json({
        error: msg.replace(/^MFA_REQUIRED:\s*/, ''),
        mfa_required: mfaRequired,
      });
    }
  });

  router.post('/admin/auth/logout', (req, res) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[ADMIN_SESSION_COOKIE];
    if (cookieToken && !req.headers.authorization) {
      const csrf = verifyCsrfForCookieAuth(req);
      if (!csrf.ok) {
        res.status(403).json({ error: csrf.error || 'CSRF verification failed.' });
        return;
      }
      store.revokeRawToken(cookieToken);
    } else {
      store.revokeSession(req.headers.authorization);
    }
    clearScopedSessionCookie(req, res, 'admin');
    res.json({ ok: true });
  });

  router.get('/admin/auth/me', requireAdmin, (req, res) => {
    const csrfToken = ensureCsrfCookie(req, res);
    res.json({
      user: req.saasUser,
      csrf_token: csrfToken,
      panel_scope: 'admin',
      last_reauth_at: req.saasLastReauthAt || null,
    });
  });

  router.post('/admin/auth/reauth', requireAdmin, authThrottle, (req, res) => {
    try {
      const result = store.reauthenticateAdminSession(
        req.saasSessionId || '',
        req.saasUser!.id,
        String(req.body?.password || ''),
        typeof req.body?.totp_code === 'string' ? req.body.totp_code : undefined
      );
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Re-authentication failed.' });
    }
  });

  router.post('/admin/auth/mfa/setup', requireAdmin, (_req, res) => {
    try {
      res.json(store.setupAdminMfa(String(_req.saasUser!.id)));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to initialize MFA.' });
    }
  });

  router.post('/admin/auth/mfa/enable', requireAdmin, (req, res) => {
    try {
      res.json(store.enableAdminMfa(req.saasUser!.id, String(req.body?.totp_code || '')));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to enable MFA.' });
    }
  });

  router.post('/admin/auth/mfa/disable', requireAdmin, (req, res) => {
    try {
      res.json(
        store.disableAdminMfa(
          req.saasUser!.id,
          String(req.body?.password || ''),
          String(req.body?.totp_code || '')
        )
      );
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to disable MFA.' });
    }
  });

  router.post('/auth/register', authThrottle, async (req, res) => {
    try {
      const clientType = req.body?.client_type === 'desktop' ? 'desktop' : 'web';
      const result = store.registerUser({
        email: String(req.body?.email || ''),
        full_name: String(req.body?.full_name || ''),
        phone: String(req.body?.phone || ''),
        password: String(req.body?.password || ''),
        referral_code: typeof req.body?.referral_code === 'string' ? req.body.referral_code : undefined,
        client_type: clientType,
        user_agent: String(req.headers['user-agent'] || ''),
        ip_address: req.ip || '',
      });

      let emailSent = false;
      if (result.requires_verification && result.verification_token) {
        const dispatch = await sendVerificationEmail(
          store,
          result.user.email,
          result.user.full_name,
          result.verification_token,
          resolveOrigin(req)
        );
        emailSent = dispatch.sent;
      }

      let csrfToken = '';
      if (result.token && clientType === 'web') {
        const ttlHours = Math.max(1, store.getAllSettings().session_ttl_hours);
        csrfToken = setScopedSessionCookies(req, res, 'user', result.token, ttlHours * 3600);
      }

      res.json({
        user: result.user,
        ...(clientType === 'desktop' && result.token ? { token: result.token } : {}),
        csrf_token: csrfToken,
        panel_scope: 'user',
        entitlements: store.getUserEffectiveEntitlements(result.user.id),
        email_verification_required: result.requires_verification,
        verification_email_sent: emailSent,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    }
  });

  router.post('/auth/login', authThrottle, (req, res) => {
    try {
      const clientType = req.body?.client_type === 'desktop' ? 'desktop' : 'web';
      const result = store.loginUser({
        email: String(req.body?.email || ''),
        password: String(req.body?.password || ''),
        client_type: clientType,
        user_agent: String(req.headers['user-agent'] || ''),
        ip_address: req.ip || '',
      });
      if (clientType === 'desktop') {
        res.json({
          user: result.user,
          token: result.token,
          panel_scope: 'user',
          entitlements: store.getUserEffectiveEntitlements(result.user.id),
        });
        return;
      }
      const ttlHours = Math.max(1, store.getAllSettings().session_ttl_hours);
      const csrfToken = setScopedSessionCookies(req, res, 'user', result.token, ttlHours * 3600);
      res.json({
        user: result.user,
        csrf_token: csrfToken,
        panel_scope: 'user',
        entitlements: store.getUserEffectiveEntitlements(result.user.id),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      store.ext.recordSecurityEvent('login_failed', 'WARNING', null, req.ip || '', String(req.body?.email || ''), {
        reason: msg,
      });
      const isAdminBlocked = /Admin Console/i.test(msg);
      res.status(isAdminBlocked ? 403 : 401).json({ error: msg });
    }
  });

  router.post('/auth/logout', (req, res) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[USER_SESSION_COOKIE];
    if (cookieToken && !req.headers.authorization) {
      const csrf = verifyCsrfForCookieAuth(req);
      if (!csrf.ok) {
        res.status(403).json({ error: csrf.error || 'CSRF verification failed.' });
        return;
      }
      store.revokeRawToken(cookieToken);
    } else {
      store.revokeSession(req.headers.authorization);
    }
    clearScopedSessionCookie(req, res, 'user');
    res.json({ ok: true });
  });

  router.post('/auth/verify-email', (req, res) => {
    const ok = store.verifyEmailToken(String(req.body?.token || ''));
    if (!ok) {
      res.status(400).json({ error: 'Invalid or already used verification token.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/auth/request-password-reset', authThrottle, async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim();
      const result = store.requestPasswordReset(email);
      let emailSent = false;
      if (result.reset_token) {
        const dispatch = await sendPasswordResetEmail(store, email, result.reset_token, resolveOrigin(req));
        emailSent = dispatch.sent;
      }
      res.json({
        ok: true,
        email_sent: emailSent,
        message: 'If an account with that email exists, password reset instructions have been sent.',
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to request password reset.' });
    }
  });

  router.post('/auth/reset-password', authThrottle, (req, res) => {
    try {
      store.resetPasswordWithToken(String(req.body?.token || ''), String(req.body?.new_password || ''));
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Password reset failed.' });
    }
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    const ent = store.getUserEffectiveEntitlements(req.saasUser!.id);
    const settings = store.getPublicBootstrap();
    const csrfToken = ensureCsrfCookie(req, res);
    res.json({
      user: ent.user,
      entitlements: ent,
      platform: settings,
      client_type: req.saasClientType,
      panel_scope: 'user',
      csrf_token: csrfToken,
    });
  });

  // --- 3. Authenticated User Dashboard, Profile, API Keys, Quotas, Billing & AI Assistance ---

  router.get('/account/overview', requireAuth, (req, res) => {
    const settings = store.getAllSettings();
    if (!settings.user_dashboard_enabled && req.saasUser!.role !== 'admin') {
      res.status(403).json({ error: 'User dashboard is currently disabled by the administrator.' });
      return;
    }
    const uid = req.saasUser!.id;
    const ent = store.getUserEffectiveEntitlements(uid);
    const userScans = scanStore ? scanStore.listScans(uid) : [];
    const totalSecurityFindings = userScans.reduce(
      (sum, s) => sum + s.summary.failed_count + s.summary.warning_count,
      0
    );
    const criticalFindings = userScans.reduce((sum, s) => sum + s.summary.critical_count, 0);

    const userWebsiteScans = store.ext.listWebsiteScanJobs(uid, 20);
    const userDomains = store.ext.listUserDomains(uid);

    res.json({
      entitlements: ent,
      projects: store.listUserProjects(uid),
      payments: store.listPayments(uid),
      invoices: store.listUserInvoices(uid),
      notifications: store.listNotifications(uid),
      available_plans: store.listPlans({ includeInactive: false, includeArchived: false }),
      durations: store.listDurations(true),
      payment_providers: store.listPaymentProviders().filter((p) => p.is_enabled),
      website_scans: userWebsiteScans,
      recent_website_scans: userWebsiteScans,
      verified_domains: userDomains,
      website_scans_summary: {
        total_website_scans: userWebsiteScans.length,
        verified_domains: userDomains.filter((d) => String(d.status) === 'verified').length,
      },
      api_keys: store.ext.listUserApiKeys(uid),
      code_scans_summary: {
        total_code_scans: userScans.length,
        total_security_findings: totalSecurityFindings,
        critical_findings: criticalFindings,
        recent_scans: userScans.slice(0, 6),
      },
    });
  });

  router.get('/account/downloads', requireAuth, (req, res) => {
    try {
      res.json(store.getUserDownloadsSummary(req.saasUser!.id));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to load downloads summary.' });
    }
  });

  router.put('/account/profile', requireAuth, (req, res) => {
    try {
      const updated = store.updateOwnAccountProfile(req.saasUser!.id, {
        full_name: typeof req.body?.full_name === 'string' ? req.body.full_name : undefined,
        notification_prefs:
          req.body?.notification_prefs && typeof req.body.notification_prefs === 'object'
            ? (req.body.notification_prefs as Record<string, boolean>)
            : undefined,
      });
      res.json({ user: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update profile.' });
    }
  });

  router.post('/account/delete', requireAuth, (req, res) => {
    const confirmEmail = String(req.body?.confirm_email || '').trim().toLowerCase();
    if (!confirmEmail || confirmEmail !== req.saasUser!.email.toLowerCase()) {
      res.status(400).json({ error: 'Confirmation email does not match your account email.' });
      return;
    }
    try {
      store.softDeleteUser(req.saasUser!.id, req.saasUser!.id, 'Self-service deletion');
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete account.' });
    }
  });

  router.get('/account/api-keys', requireAuth, (req, res) => {
    res.json({ api_keys: store.ext.listUserApiKeys(req.saasUser!.id) });
  });

  router.post('/account/api-keys', requireAuth, (req, res) => {
    try {
      const created = store.ext.createUserApiKey(
        req.saasUser!.id,
        String(req.body?.name || 'CLI / Automation Key'),
        Array.isArray(req.body?.scopes) ? req.body.scopes.map(String) : ['scan', 'history']
      );
      res.json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create API key.' });
    }
  });

  router.delete('/account/api-keys/:id', requireAuth, (req, res) => {
    const ok = store.ext.revokeUserApiKey(req.saasUser!.id, String(req.params.id || ''), req.saasUser!.role === 'admin');
    if (!ok) {
      res.status(404).json({ error: 'API key not found or already revoked.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/account/notifications/:id/read', requireAuth, (req, res) => {
    store.markNotificationRead(req.saasUser!.id, String(req.params.id || ''));
    res.json({ ok: true });
  });

  router.post('/account/notifications/read-all', requireAuth, (req, res) => {
    store.markAllNotificationsRead(req.saasUser!.id);
    res.json({ ok: true });
  });

  router.post('/account/projects', requireAuth, (req, res) => {
    try {
      const created = store.createManualProject(req.saasUser!.id, {
        name: String(req.body?.name || ''),
        source_type: req.body?.source_type ? String(req.body.source_type) : undefined,
        description: req.body?.description ? String(req.body.description) : undefined,
        website_url: req.body?.website_url ? String(req.body.website_url) : undefined,
      });
      res.status(201).json({ project: created, entitlements: store.getUserEffectiveEntitlements(req.saasUser!.id) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create project.' });
    }
  });

  router.put('/account/projects/:id', requireAuth, (req, res) => {
    try {
      const updated = store.updateUserProject(req.saasUser!.id, String(req.params.id || ''), {
        name: req.body?.name !== undefined ? String(req.body.name) : undefined,
        source_type: req.body?.source_type !== undefined ? String(req.body.source_type) : undefined,
        description: req.body?.description !== undefined ? String(req.body.description) : undefined,
        website_url: req.body?.website_url !== undefined ? String(req.body.website_url) : undefined,
        status: req.body?.status === 'archived' || req.body?.status === 'active' ? req.body.status : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      res.json({ project: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update project.' });
    }
  });

  router.delete('/account/projects/:id', requireAuth, (req, res) => {
    const deleted = store.deleteUserProject(req.saasUser!.id, String(req.params.id || ''));
    if (!deleted) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ ok: true, entitlements: store.getUserEffectiveEntitlements(req.saasUser!.id) });
  });

  router.get('/account/dashboard-summary', requireAuth, (req, res) => {
    const uid = req.saasUser!.id;
    const ent = store.getUserEffectiveEntitlements(uid);
    const unified = store.getUserUnifiedSummary(uid);
    const userScans = scanStore ? scanStore.listScans(uid) : [];
    const totalFilesScanned = userScans
      .filter((s) => s.status === 'COMPLETED')
      .reduce((acc, s) => acc + (s.summary.files_examined || 0), 0);
    const completedCodeScans = userScans.filter((s) => s.status === 'COMPLETED').length;
    const websiteScans = store.ext.listWebsiteScanJobs(uid, 40);
    const projects = store.listUserProjects(uid);
    const aiProvidersPublic = store
      .listAiProvidersAdmin(false)
      .filter((p) => p.is_enabled && !p.is_archived && p.api_key_configured)
      .map((p) => ({
        provider_key: p.provider_key,
        display_name: p.display_name,
        model: p.default_model,
        wire_format: p.api_format,
        is_primary: p.is_primary,
        health_status: p.health_status,
        last_test_status: p.last_test_status,
        verified_connected: p.health_status === 'connected' || p.last_test_status === 'connected',
      }));
    const researchPublic = store.cms
      .listResearchProvidersAdmin(false)
      .filter((r) => r.is_enabled && !r.is_archived && r.api_key_configured)
      .map((r) => ({
        provider_key: r.provider_key,
        display_name: r.display_name,
        is_default: r.is_default,
        health_status: r.health_status,
        verified_connected: r.health_status === 'connected' || r.last_test_status === 'connected',
      }));
    const aiCapabilities = {
      any_ai_enabled: aiProvidersPublic.length > 0,
      any_ai_verified: aiProvidersPublic.some((p) => p.verified_connected),
      ai_providers: aiProvidersPublic,
      any_research_enabled: researchPublic.length > 0,
      research_providers: researchPublic,
    };
    res.json({
      entitlements: ent,
      counts: {
        total_projects: unified.total_projects,
        registered_websites: unified.registered_websites,
        files_scanned: totalFilesScanned,
        websites_scanned: unified.websites_scanned,
        code_scans: completedCodeScans,
        seo_audits: unified.seo_audits_count,
        security_scans: unified.website_security_scans_count + completedCodeScans,
        website_security_scans: unified.website_security_scans_count,
        ai_analysis_ops: unified.ai_analysis_ops_count,
      },
      projects,
      website_scans: websiteScans,
      crawl_jobs: unified.crawl_jobs,
      seo_audits: unified.seo_audits,
      seo_reports: unified.seo_reports,
      ai_visibility_tests: unified.ai_visibility_tests,
      ai_capabilities: aiCapabilities,
    });
  });

  router.post('/account/scans/quota-check', requireAuth, (req, res) => {
    const ent = store.getUserEffectiveEntitlements(req.saasUser!.id);
    const check = checkUploadAndScanQuota(ent, {
      incomingFileCount: req.body?.file_count !== undefined ? Number(req.body.file_count) : undefined,
      incomingTotalBytes: req.body?.total_bytes !== undefined ? Number(req.body.total_bytes) : undefined,
      incomingZipBytes: req.body?.zip_bytes !== undefined ? Number(req.body.zip_bytes) : undefined,
      isUploadAction: Boolean(req.body?.is_upload),
    });
    if (!check.allowed) {
      res.status(403).json(check);
      return;
    }
    res.json(check);
  });

  router.post('/account/subscriptions/checkout', requireAuth, async (req, res) => {
    try {
      const providerKey = String(req.body?.provider_key || 'manual_bank');
      const order = store.createCheckoutOrder({
        user_id: req.saasUser!.id,
        plan_id: String(req.body?.plan_id || ''),
        duration_id: String(req.body?.duration_id || ''),
        provider_key: providerKey,
        coupon_code: typeof req.body?.coupon_code === 'string' ? req.body.coupon_code : undefined,
        bank_reference: typeof req.body?.bank_reference === 'string' ? req.body.bank_reference : undefined,
        payer_note: typeof req.body?.payer_note === 'string' ? req.body.payer_note : undefined,
        custom_fields:
          req.body?.custom_fields && typeof req.body.custom_fields === 'object'
            ? (req.body.custom_fields as Record<string, string>)
            : undefined,
      });

      let binanceOrder: Record<string, unknown> | null = null;
      if (providerKey === 'binance_pay' && !order.activated_immediately) {
        try {
          binanceOrder = await createBinancePayOrder(store, String(order.payment.id), resolveOrigin(req));
        } catch (bpErr) {
          // Roll back pending payment if Binance Pay API creation failed immediately
          store.rejectOrRefundPayment(
            String(order.payment.id),
            'reject',
            bpErr instanceof Error ? bpErr.message : 'Binance Pay checkout initialization failed',
            'system:binance_pay'
          );
          res.status(400).json({ error: bpErr instanceof Error ? bpErr.message : 'Binance Pay checkout initialization failed.' });
          return;
        }
      }

      res.json({
        ...order,
        payment: store.getPaymentByIdOrTradeNo(String(order.payment.id)) ?? order.payment,
        binance_order: binanceOrder,
        entitlements: store.getUserEffectiveEntitlements(req.saasUser!.id),
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Checkout failed.' });
    }
  });

  router.post('/account/payments/:id/reconcile-binance', requireAuth, async (req, res) => {
    try {
      const pay = store.getPaymentByIdOrTradeNo(String(req.params.id || ''));
      if (!pay) {
        res.status(404).json({ error: 'Payment order not found.' });
        return;
      }
      if (req.saasUser!.role !== 'admin' && String(pay.user_id) !== req.saasUser!.id) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const result = await queryAndReconcileBinanceOrder(store, String(pay.id), req.saasUser!.id);
      res.json({ ...result, entitlements: store.getUserEffectiveEntitlements(req.saasUser!.id) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Binance Pay order query failed.' });
    }
  });

  router.post('/account/subscriptions/cancel', requireAuth, (req, res) => {
    try {
      const sub = store.cancelUserSubscription(req.saasUser!.id);
      res.json({ subscription: sub, entitlements: store.getUserEffectiveEntitlements(req.saasUser!.id) });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to cancel subscription.' });
    }
  });

  router.post('/ai/assist', requireAuth, async (req, res) => {
    const action = String(req.body?.action || 'explain_issue') as AiAssistAction;
    if (!['explain_issue', 'suggest_fix', 'refactoring_guidance', 'report_summary', 'code_analysis', 'security_analysis', 'seo_analysis'].includes(action)) {
      res.status(400).json({ error: 'Invalid AI assist action.' });
      return;
    }
    const result = await executeAuthorizedAiAssist(store, req.saasUser!.id, {
      action,
      finding_check_id: req.body?.finding_check_id ? String(req.body.finding_check_id) : undefined,
      finding_title: String(req.body?.finding_title || 'Code Diagnostic Issue'),
      finding_description: String(req.body?.finding_description || ''),
      finding_file_path: String(req.body?.finding_file_path || 'unknown'),
      finding_line: req.body?.finding_line !== undefined && req.body.finding_line !== null ? Number(req.body.finding_line) : null,
      code_snippet: typeof req.body?.code_snippet === 'string' ? req.body.code_snippet : undefined,
      language_hint: typeof req.body?.language_hint === 'string' ? req.body.language_hint : undefined,
    });
    res.status(result.status_code).json(result);
  });

  // --- 3B. Authorized Website Security Scanner & Domain Verifications ---

  router.get('/scanner/domains', requireAuth, (req, res) => {
    res.json({ domains: store.ext.listUserDomains(req.saasUser!.id) });
  });

  router.post('/scanner/domains', requireAuth, (req, res) => {
    try {
      const uid = req.saasUser!.id;
      const ent = store.getUserEffectiveEntitlements(uid);
      const existingDomains = store.ext.listUserDomains(uid);
      const domainRaw = String(req.body?.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
      const alreadyOwned = existingDomains.some((d) => String(d.domain) === domainRaw);
      if (!alreadyOwned && ent.verified_domains_limit !== -1 && existingDomains.length >= ent.verified_domains_limit) {
        res.status(403).json({ error: `Verified domain limit reached (${ent.verified_domains_limit}) on ${ent.plan.name}.` });
        return;
      }
      const methodRaw = String(req.body?.verification_method || 'dns_txt');
      const method = methodRaw === 'html_file' || methodRaw === 'meta_tag' ? methodRaw : 'dns_txt';
      const domain = store.ext.createOrGetDomainVerification(uid, domainRaw, method);
      res.json({ domain });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add domain.' });
    }
  });

  router.post('/scanner/domains/:id/verify', requireAuth, async (req, res) => {
    const uid = req.saasUser!.id;
    const domains = store.ext.listUserDomains(uid);
    const domain = domains.find((d) => String(d.id) === String(req.params.id || ''));
    if (!domain) {
      res.status(404).json({ error: 'Domain verification record not found.' });
      return;
    }
    const method = (String(req.body?.verification_method || domain.verification_method) as 'dns_txt' | 'html_file' | 'meta_tag');
    const check = await verifyDomainOwnership(String(domain.domain), String(domain.verification_token), method);
    const updated = store.ext.updateDomainVerificationStatus(String(domain.id), check.verified, check.verified ? '' : check.details);
    if (check.verified) {
      store.ext.recordSecurityEvent('domain_verified', 'INFO', uid, req.ip || '', String(domain.domain), { method });
    }
    res.json({ verified: check.verified, detail: check.details, domain: updated });
  });

  router.delete('/scanner/domains/:id', requireAuth, (req, res) => {
    const ok = store.ext.deleteUserDomain(req.saasUser!.id, String(req.params.id || ''), req.saasUser!.role === 'admin');
    if (!ok) {
      res.status(404).json({ error: 'Domain not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/scanner/jobs', requireAuth, (req, res) => {
    const limit = Math.max(1, Math.min(200, Number(req.query.limit || 50)));
    res.json({ jobs: store.ext.listWebsiteScanJobs(req.saasUser!.id, limit) });
  });

  router.get('/scanner/jobs/:id', requireAuth, (req, res) => {
    const job = store.ext.getWebsiteScanJob(String(req.params.id || ''));
    if (!job) {
      res.status(404).json({ error: 'Website scan job not found.' });
      return;
    }
    if (req.saasUser!.role !== 'admin' && String(job.user_id) !== req.saasUser!.id) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }
    let result: WebsiteScanReportPayload | null = null;
    try {
      const parsed = JSON.parse(String(job.result_json || '{}'));
      if (parsed && parsed.target_url) result = parsed as WebsiteScanReportPayload;
    } catch {
      result = null;
    }
    res.json({ job: { ...job, domain_verified: Boolean(job.domain_verified), result } });
  });

  router.post('/scanner/jobs', requireAuth, async (req, res) => {
    const scannerSettings = store.ext.getScannerSettings();
    if (!scannerSettings.website_scanner_enabled && req.saasUser!.role !== 'admin') {
      res.status(403).json({ error: 'Website security scanner is currently disabled by the administrator.' });
      return;
    }
    const uid = req.saasUser!.id;
    const rawUrl = String(req.body?.target_url || '').trim();
    const scanMode = req.body?.scan_mode === 'verified_deep' ? 'verified_deep' : 'passive';

    const ent = store.getUserEffectiveEntitlements(uid);
    const quota = checkWebsiteScanQuota(ent, { isVerifiedDeep: scanMode === 'verified_deep' });
    if (!quota.allowed) {
      res.status(403).json({ error: quota.error, quota });
      return;
    }

    if (scanMode === 'passive' && !scannerSettings.passive_mode_allowed && req.saasUser!.role !== 'admin') {
      res.status(403).json({ error: 'Passive website scans are disabled; verified deep mode is required.' });
      return;
    }

    let validatedTarget: { url: URL; hostname: string; resolvedIps: string[] };
    try {
      validatedTarget = await parseAndValidatePublicUrl(rawUrl);
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : 'Unsafe or invalid target URL.';
      store.ext.recordSecurityEvent('website_scan_ssrf_blocked', 'HIGH', uid, req.ip || '', rawUrl, {
        reason,
      });
      res.status(400).json({ error: reason });
      return;
    }

    const hostname = validatedTarget.hostname.toLowerCase();
    const verifiedDom = store.ext.getVerifiedDomainForUser(uid, hostname);
    const isVerified = Boolean(verifiedDom);
    if (scanMode === 'verified_deep' && scannerSettings.require_verification_for_deep && !isVerified) {
      res.status(403).json({
        error: `Verified domain ownership is required for Deep Scan mode on "${hostname}". Verify the domain first or use Passive mode.`,
      });
      return;
    }

    const job = store.ext.createWebsiteScanJob({
      user_id: uid,
      target_url: validatedTarget.url.toString(),
      hostname,
      scan_mode: scanMode,
      domain_verified: isVerified,
    });

    // Launch scan asynchronously so frontend polls live stages cleanly
    void runWebsiteSecurityScanJob(store, String(job.id));

    res.json({ job: { ...job, domain_verified: Boolean(job.domain_verified) } });
  });

  router.post('/scanner/jobs/:id/cancel', requireAuth, (req, res) => {
    const ok = store.ext.cancelWebsiteScanJob(req.saasUser!.id, String(req.params.id || ''), req.saasUser!.role === 'admin');
    if (!ok) {
      res.status(400).json({ error: 'Scan job cannot be cancelled or was not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/scanner/jobs/:id/export', requireAuth, (req, res) => {
    const job = store.ext.getWebsiteScanJob(String(req.params.id || ''));
    if (!job) {
      res.status(404).json({ error: 'Website scan job not found.' });
      return;
    }
    if (req.saasUser!.role !== 'admin' && String(job.user_id) !== req.saasUser!.id) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }
    let payload: WebsiteScanReportPayload | null = null;
    try {
      const parsed = JSON.parse(String(job.result_json || '{}'));
      if (parsed && parsed.target_url) payload = parsed as WebsiteScanReportPayload;
    } catch {
      payload = null;
    }
    if (!payload) {
      res.status(400).json({ error: 'Scan report payload is not complete yet.' });
      return;
    }
    const format = String(req.query.format || 'json').toLowerCase();
    const safeId = String(job.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=UTF-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeId}.html"`);
      res.send(generateWebsiteScanHtmlReport(payload, store.ext.getBrandingBundle().brand_name));
      return;
    }
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=UTF-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeId}.csv"`);
      res.send(generateWebsiteScanCsvReport(payload));
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=UTF-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeId}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  });

  // --- 3C. Affiliate Marketing User Portal ---

  router.get('/affiliates/me', requireAuth, (req, res) => {
    const origin = resolveOrigin(req);
    res.json(store.ext.getAffiliateDashboard(req.saasUser!.id, origin));
  });

  router.post('/affiliates/apply', requireAuth, (req, res) => {
    try {
      const origin = resolveOrigin(req);
      const aff = store.ext.applyForAffiliate(req.saasUser!.id, {
        preferred_code: typeof req.body?.preferred_code === 'string' ? req.body.preferred_code : undefined,
        payout_method: typeof req.body?.payout_method === 'string' ? req.body.payout_method : undefined,
        payout_details:
          req.body?.payout_details && typeof req.body.payout_details === 'object'
            ? (req.body.payout_details as Record<string, unknown>)
            : undefined,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      res.json({ affiliate: aff, dashboard: store.ext.getAffiliateDashboard(req.saasUser!.id, origin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to register affiliate profile.' });
    }
  });

  router.put('/affiliates/referral-code', requireAuth, (req, res) => {
    try {
      const origin = resolveOrigin(req);
      const newCode = String(req.body?.referral_code || '');
      const aff = store.ext.updateAffiliateReferralCode(req.saasUser!.id, newCode);
      res.json({
        ok: true,
        referral_code: String(aff.referral_code),
        dashboard: store.ext.getAffiliateDashboard(req.saasUser!.id, origin),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update referral code.' });
    }
  });

  router.post('/affiliates/payouts', requireAuth, (req, res) => {
    try {
      const origin = resolveOrigin(req);
      const payout = store.ext.requestAffiliatePayout(req.saasUser!.id, {
        gateway_id: typeof req.body?.gateway_id === 'string' ? req.body.gateway_id : undefined,
        payout_method: typeof req.body?.payout_method === 'string' ? req.body.payout_method : undefined,
        payout_details:
          req.body?.payout_details && typeof req.body.payout_details === 'object'
            ? (req.body.payout_details as Record<string, unknown>)
            : undefined,
        amount_cents: req.body?.amount_cents !== undefined ? Number(req.body.amount_cents) : undefined,
        idempotency_key: typeof req.body?.idempotency_key === 'string' ? req.body.idempotency_key : undefined,
      });
      res.json({ payout, dashboard: store.ext.getAffiliateDashboard(req.saasUser!.id, origin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to request payout.' });
    }
  });

  // --- 4. Server-Verified Payment Webhooks ---

  router.post('/webhooks/binance-pay', async (req, res) => {
    const rawBody = req.rawBody ?? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
    const result = await verifyAndProcessBinanceWebhook(store, rawBody, req.headers);
    res.status(result.statusCode).json({
      returnCode: result.returnCode || (result.ok ? 'SUCCESS' : 'FAIL'),
      returnMessage: result.returnMessage ?? (result.error || null),
    });
  });

  router.post('/webhooks/payment/:provider', (req, res) => {
    const secret = (process.env.AJK_PAYMENT_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      res.status(503).json({ error: 'Webhook verification secret (AJK_PAYMENT_WEBHOOK_SECRET) is not configured on the server.' });
      return;
    }
    const sig = String(req.headers['x-ajk-signature'] || req.headers['stripe-signature'] || '');
    const rawPayload = req.rawBody ?? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
    if (!verifyHmacSignature(rawPayload, sig, secret)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    try {
      const paymentId = String(req.body?.payment_id || '');
      const eventType = String(req.body?.event_type || 'payment.succeeded');
      const externalRef = String(req.body?.external_ref || `wh_${Date.now()}`);
      if (!paymentId) {
        res.status(400).json({ error: 'Missing payment_id in webhook payload.' });
        return;
      }
      const eventId = String(req.body?.event_id || `${req.params.provider}_${paymentId}_${eventType}_${externalRef}`);
      const dedup = store.ext.recordWebhookEventOnce({
        provider_key: String(req.params.provider),
        event_id: eventId,
        event_type: eventType,
        payment_id: paymentId,
        signature_valid: true,
        payload_json: rawPayload,
      });
      if (dedup.isDuplicate) {
        res.json({ ok: true, duplicate: true });
        return;
      }
      if (eventType === 'payment.succeeded') {
        const payment = store.confirmPaymentAndActivate(paymentId, `webhook:${req.params.provider}`, externalRef);
        res.json({ ok: true, payment });
        return;
      }
      res.json({ ok: true, ignored_event: eventType });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Webhook processing error.' });
    }
  });

  // --- 5. Admin SaaS Control Center (/api/v1/admin/*, Strict RBAC) ---

  router.get('/admin/overview', requireAdmin, (_req, res) => {
    res.json({
      metrics: store.getAdminOverviewMetrics(),
      settings: store.getAllSettings(),
      audit_logs: store.listAdminAuditLogs(40),
    });
  });

  router.get('/admin/analytics', requireAdmin, (_req, res) => {
    const codeScans = scanStore ? scanStore.listScans() : [];
    const totalCodeFindings = codeScans.reduce((s, r) => s + r.summary.failed_count + r.summary.warning_count, 0);
    const criticalCodeFindings = codeScans.reduce((s, r) => s + r.summary.critical_count, 0);
    const users = store.listUsers('');

    res.json({
      overview: store.getAdminOverviewMetrics(),
      accounting: store.ext.getAccountingOverview(),
      website_scanner: store.ext.getSecurityScannerAnalytics(),
      downloads: store.ext.getDownloadAnalytics(),
      users_summary: {
        total: users.length,
        active: users.filter((u) => u.status === 'active' && !u.deleted_at).length,
        suspended: users.filter((u) => u.status === 'suspended' && !u.deleted_at).length,
        deleted: users.filter((u) => Boolean(u.deleted_at)).length,
        verified: users.filter((u) => u.email_verified).length,
      },
      code_scanner: {
        total_scans: codeScans.length,
        total_findings: totalCodeFindings,
        critical_findings: criticalCodeFindings,
        laravel_scans: codeScans.filter((s) => s.is_laravel).length,
      },
      ai_budget: store.getGlobalAiBudgetCounts(),
    });
  });

  router.get('/admin/settings', requireAdmin, (_req, res) => {
    res.json({ settings: store.getAllSettings() });
  });

  router.put('/admin/settings', requireAdmin, (req, res) => {
    try {
      const updated = store.updateSettings(req.body ?? {}, req.saasUser!.id);
      res.json({ settings: updated });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update centralized settings.' });
    }
  });

  // Admin Users & Lifecycle
  router.get('/admin/users', requireAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    res.json({ users: store.listUsers(search) });
  });

  router.put('/admin/users/:id', requireAdmin, (req, res) => {
    try {
      const updated = store.updateUserAdmin(String(req.params.id), req.body ?? {}, req.saasUser!.id);
      res.json({ user: updated });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user.' });
    }
  });

  router.post('/admin/users/:id/soft-delete', requireAdmin, (req, res) => {
    try {
      store.softDeleteUser(String(req.params.id), req.saasUser!.id, String(req.body?.reason || 'Deleted by admin'));
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to soft delete user.' });
    }
  });

  router.post('/admin/users/:id/restore', requireAdmin, (req, res) => {
    try {
      const user = store.restoreSoftDeletedUser(String(req.params.id), req.saasUser!.id);
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore user.' });
    }
  });

  router.post('/admin/users/:id/revoke-sessions', requireAdmin, (req, res) => {
    const count = store.revokeAllUserSessions(String(req.params.id), req.saasUser!.id);
    res.json({ ok: true, revoked_count: count });
  });

  router.post('/admin/users/:id/subscription', requireAdmin, (req, res) => {
    try {
      const sub = store.adminAssignSubscription(
        {
          user_id: String(req.params.id),
          plan_id: String(req.body?.plan_id || ''),
          duration_id: String(req.body?.duration_id || ''),
          status: String(req.body?.status || 'active') as SubscriptionStatus,
          expires_at: req.body?.expires_at === undefined ? undefined : req.body.expires_at,
          notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
        },
        req.saasUser!.id
      );
      res.json({ subscription: sub });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to assign user subscription.' });
    }
  });

  router.put('/admin/users/:id/download-access', requireAdmin, (req, res) => {
    try {
      const override = String(req.body?.override || 'default') as 'default' | 'granted' | 'revoked';
      if (!['default', 'granted', 'revoked'].includes(override)) {
        res.status(400).json({ error: 'override must be "default", "granted", or "revoked".' });
        return;
      }
      const user = store.setUserDownloadAccessOverride(String(req.params.id), override, req.saasUser!.id);
      res.json({ user });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user download access.' });
    }
  });

  // Admin Subscriptions, Durations, Packages, Features, Pricing & Coupons
  router.get('/admin/subscriptions', requireAdmin, (_req, res) => {
    res.json({ subscriptions: store.ext.listSubscriptionsAdmin() });
  });

  router.get('/admin/packages', requireAdmin, (_req, res) => {
    res.json({
      durations: store.listDurations(false),
      plans: store.listPlans({ includeInactive: true, includeArchived: true }),
      coupons: store.listCoupons(),
      coupon_analytics: store.ext.getCouponAnalytics(),
    });
  });

  router.post('/admin/durations', requireAdmin, (req, res) => {
    try {
      const dur = store.upsertDuration(req.body ?? {}, req.saasUser!.id);
      res.json({ duration: dur });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid billing duration.' });
    }
  });

  router.delete('/admin/durations/:id', requireAdmin, (req, res) => {
    store.deleteDuration(String(req.params.id), req.saasUser!.id);
    res.json({ ok: true });
  });

  router.get('/admin/entitlement-definitions', requireAdmin, (_req, res) => {
    res.json({ definitions: store.getEntitlementRegistrySummary() });
  });

  router.post('/admin/packages', requireAdmin, (req, res) => {
    try {
      const plan = store.upsertPlan(req.body ?? {}, req.saasUser!.id);
      res.json({ plan });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save package.' });
    }
  });

  router.post('/admin/packages/:id/duplicate', requireAdmin, (req, res) => {
    try {
      const plan = store.duplicatePlan(String(req.params.id), req.saasUser!.id);
      res.json({ plan });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to duplicate package.' });
    }
  });

  router.post('/admin/packages/:id/lifecycle', requireAdmin, (req, res) => {
    try {
      const action = String(req.body?.action || '') as 'activate' | 'deactivate' | 'archive' | 'unarchive' | 'delete';
      if (!['activate', 'deactivate', 'archive', 'unarchive', 'delete'].includes(action)) {
        res.status(400).json({ error: 'Invalid package lifecycle action.' });
        return;
      }
      const result = store.setPlanLifecycle(String(req.params.id), action, req.saasUser!.id);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to change package state.' });
    }
  });

  router.put('/admin/packages/:id/features', requireAdmin, (req, res) => {
    try {
      const feat = store.upsertPlanFeature(String(req.params.id), req.body ?? {}, req.saasUser!.id);
      res.json({ feature: feat });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update package feature.' });
    }
  });

  router.delete('/admin/packages/:id/features/:featureKey', requireAdmin, (req, res) => {
    store.deletePlanFeature(String(req.params.id), String(req.params.featureKey), req.saasUser!.id);
    res.json({ ok: true });
  });

  router.put('/admin/packages/:id/pricing', requireAdmin, (req, res) => {
    try {
      const pricing = store.upsertPlanDurationPricing(String(req.params.id), req.body ?? {}, req.saasUser!.id);
      res.json({ pricing });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid pricing configuration.' });
    }
  });

  router.post('/admin/coupons', requireAdmin, (req, res) => {
    try {
      const coupon = store.upsertCoupon(req.body ?? {}, req.saasUser!.id);
      res.json({ coupon });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid coupon.' });
    }
  });

  router.delete('/admin/coupons/:id', requireAdmin, (req, res) => {
    const ok = store.deleteCoupon(String(req.params.id), req.saasUser!.id);
    if (!ok) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/admin/coupons/analytics', requireAdmin, (_req, res) => {
    res.json({ coupons: store.ext.getCouponAnalytics() });
  });

  // Admin Payments, Payment Method Builder, Binance Pay, Invoices & Accounting
  router.get('/admin/payments', requireAdmin, (_req, res) => {
    res.json({
      payments: store.listPayments(),
      providers: store.listPaymentProviders(),
    });
  });

  router.put('/admin/payment-providers', requireAdmin, (req, res) => {
    try {
      const provider = store.upsertPaymentProvider(req.body ?? {}, req.saasUser!.id);
      res.json({ provider });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save payment provider.' });
    }
  });

  router.delete('/admin/payment-providers/:id', requireAdmin, (req, res) => {
    const ok = store.deletePaymentProvider(String(req.params.id), req.saasUser!.id);
    if (!ok) {
      res.status(404).json({ error: 'Payment provider not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/admin/binance-pay', requireAdmin, (_req, res) => {
    res.json({ config: store.ext.getBinancePayConfigAdminView() });
  });

  router.put('/admin/binance-pay', requireAdmin, (req, res) => {
    try {
      const config = store.ext.saveBinancePayConfig(req.body ?? {}, req.saasUser!.id);
      res.json({ config });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save Binance Pay configuration.' });
    }
  });

  router.post('/admin/binance-pay/test', requireAdmin, async (_req, res) => {
    const result = await testBinancePayConnection(store);
    res.json(result);
  });

  router.post('/admin/payments/:id/reconcile-binance', requireAdmin, async (req, res) => {
    try {
      const result = await queryAndReconcileBinanceOrder(store, String(req.params.id), req.saasUser!.id);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Reconciliation failed.' });
    }
  });

  router.post('/admin/payments/:id/approve', requireAdmin, (req, res) => {
    try {
      const payment = store.confirmPaymentAndActivate(
        String(req.params.id),
        req.saasUser!.id,
        String(req.body?.external_ref || 'admin_manual_approval')
      );
      res.json({ payment });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to approve payment.' });
    }
  });

  router.post('/admin/payments/:id/reject', requireAdmin, (req, res) => {
    try {
      const payment = store.rejectOrRefundPayment(
        String(req.params.id),
        'reject',
        String(req.body?.reason || 'Rejected by administrator'),
        req.saasUser!.id
      );
      res.json({ payment });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reject payment.' });
    }
  });

  router.post('/admin/payments/:id/refund', requireAdmin, (req, res) => {
    try {
      const payment = store.rejectOrRefundPayment(
        String(req.params.id),
        'refund',
        String(req.body?.reason || 'Refund issued by administrator'),
        req.saasUser!.id
      );
      res.json({ payment });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to process refund.' });
    }
  });

  router.get('/admin/invoices', requireAdmin, (_req, res) => {
    res.json({ invoices: store.ext.listInvoicesAdmin() });
  });

  router.get('/admin/refunds', requireAdmin, (_req, res) => {
    res.json({ refunds: store.ext.listRefundsAdmin() });
  });

  router.get('/admin/expenses', requireAdmin, (_req, res) => {
    res.json({ expenses: store.ext.listExpenses() });
  });

  router.post('/admin/expenses', requireAdmin, (req, res) => {
    try {
      const expense = store.ext.upsertExpense(req.body ?? {}, req.saasUser!.id);
      res.json({ expense });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid expense.' });
    }
  });

  router.delete('/admin/expenses/:id', requireAdmin, (req, res) => {
    const ok = store.ext.deleteExpense(String(req.params.id), req.saasUser!.id);
    if (!ok) {
      res.status(404).json({ error: 'Expense record not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/admin/accounting', requireAdmin, (_req, res) => {
    res.json({
      accounting: store.ext.getAccountingOverview(),
      expenses: store.ext.listExpenses(),
      refunds: store.ext.listRefundsAdmin(),
    });
  });

  // Admin Affiliates, Commissions, Payouts & Settings
  router.get('/admin/affiliates', requireAdmin, (_req, res) => {
    res.json({
      affiliates: store.ext.listAffiliatesAdmin(),
      settings: store.ext.getAffiliateSettings(),
      ...store.ext.listCommissionsAndPayoutsAdmin(),
    });
  });

  router.put('/admin/affiliates/settings', requireAdmin, (req, res) => {
    try {
      const settings = store.ext.updateAffiliateSettings(req.body ?? {}, req.saasUser!.id);
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save affiliate settings.' });
    }
  });

  router.put('/admin/affiliates/:id', requireAdmin, (req, res) => {
    try {
      const affiliate = store.ext.updateAffiliateAdmin(String(req.params.id), req.body ?? {}, req.saasUser!.id);
      res.json({ affiliate });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update affiliate.' });
    }
  });

  router.get('/admin/commissions-payouts', requireAdmin, (_req, res) => {
    res.json(store.ext.listCommissionsAndPayoutsAdmin());
  });

  router.put('/admin/commissions/:id', requireAdmin, (req, res) => {
    try {
      const status = String(req.body?.status || '') as 'approved' | 'payable' | 'paid' | 'reversed' | 'rejected';
      if (!['approved', 'payable', 'paid', 'reversed', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Invalid commission status.' });
        return;
      }
      const commission = store.ext.updateCommissionStatusAdmin(
        String(req.params.id),
        status,
        req.saasUser!.id,
        String(req.body?.notes || '')
      );
      res.json({ commission });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update commission.' });
    }
  });

  router.post('/admin/payouts/:id/:action', requireAdmin, (req, res) => {
    try {
      const action = String(req.params.action || '') as 'approve' | 'mark_paid' | 'reject';
      if (!['approve', 'mark_paid', 'reject'].includes(action)) {
        res.status(400).json({ error: 'Invalid payout action.' });
        return;
      }
      const payout = store.ext.processPayoutAdmin(
        String(req.params.id),
        action,
        {
          transaction_reference: typeof req.body?.transaction_reference === 'string' ? req.body.transaction_reference : undefined,
          admin_notes: typeof req.body?.admin_notes === 'string' ? req.body.admin_notes : undefined,
        },
        req.saasUser!.id
      );
      res.json({ payout });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to process payout.' });
    }
  });

  // Admin Website Security Scanner, Domains & Settings
  router.get('/admin/website-scans', requireAdmin, (_req, res) => {
    res.json({
      jobs: store.ext.listWebsiteScanJobs(undefined, 150),
      domains: store.ext.listAllDomainsAdmin(),
      analytics: store.ext.getSecurityScannerAnalytics(),
      settings: store.ext.getScannerSettings(),
    });
  });

  router.get('/admin/domains', requireAdmin, (_req, res) => {
    res.json({ domains: store.ext.listAllDomainsAdmin() });
  });

  router.delete('/admin/domains/:id', requireAdmin, (req, res) => {
    const ok = store.ext.deleteUserDomain(req.saasUser!.id, String(req.params.id), true);
    if (!ok) {
      res.status(404).json({ error: 'Domain not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/admin/scanner-settings', requireAdmin, (_req, res) => {
    res.json({ settings: store.ext.getScannerSettings() });
  });

  router.put('/admin/scanner-settings', requireAdmin, (req, res) => {
    try {
      const settings = store.ext.updateScannerSettings(req.body ?? {}, req.saasUser!.id);
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save scanner settings.' });
    }
  });

  // Admin Branding & Website Content Sliders/Banners
  router.get('/admin/branding', requireAdmin, (_req, res) => {
    res.json({ branding: store.ext.getBrandingBundle() });
  });

  router.put('/admin/branding/slot', requireAdmin, (req, res) => {
    try {
      const slot = String(req.body?.slot_key || '') as BrandingSlotKey;
      const dataUrl = String(req.body?.data_url || '');
      if (!BRANDING_SLOTS.includes(slot)) {
        res.status(400).json({ error: 'Invalid branding slot.' });
        return;
      }
      const updated = store.ext.upsertBrandingSlot(slot, dataUrl, req.saasUser!.id);
      res.json({ slot: updated, branding: store.ext.getBrandingBundle() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save branding asset.' });
    }
  });

  router.delete('/admin/branding/slot/:slot', requireAdmin, (req, res) => {
    const slot = String(req.params.slot || '') as BrandingSlotKey;
    if (!BRANDING_SLOTS.includes(slot)) {
      res.status(404).json({ error: 'Invalid branding slot.' });
      return;
    }
    const updated = store.ext.resetBrandingSlot(slot, req.saasUser!.id);
    res.json({ slot: updated, branding: store.ext.getBrandingBundle() });
  });

  router.put('/admin/branding/meta', requireAdmin, (req, res) => {
    try {
      const branding = store.ext.updateBrandingMeta(req.body ?? {}, req.saasUser!.id);
      res.json({ branding });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save branding metadata.' });
    }
  });

  router.get('/admin/website-content', requireAdmin, (_req, res) => {
    res.json({ items: store.ext.listWebsiteContent(false) });
  });

  router.post('/admin/website-content', requireAdmin, (req, res) => {
    try {
      const item = store.ext.upsertWebsiteContent(req.body ?? {}, req.saasUser!.id);
      res.json({ item });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save website content item.' });
    }
  });

  router.delete('/admin/website-content/:id', requireAdmin, (req, res) => {
    const ok = store.ext.deleteWebsiteContent(String(req.params.id), req.saasUser!.id);
    if (!ok) {
      res.status(404).json({ error: 'Website content item not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Admin Email / SMTP Configuration & Logs
  router.get('/admin/email', requireAdmin, (_req, res) => {
    res.json({
      settings: store.ext.getEmailSettingsAdmin(),
      logs: store.ext.listEmailLogs(100),
    });
  });

  router.put('/admin/email', requireAdmin, (req, res) => {
    try {
      const settings = store.ext.updateEmailSettings(req.body ?? {}, req.saasUser!.id);
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save email settings.' });
    }
  });

  router.post('/admin/email/test', requireAdmin, async (req, res) => {
    const recipient = String(req.body?.recipient || req.saasUser!.email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      res.status(400).json({ error: 'Enter a valid recipient email address.' });
      return;
    }
    const result = await sendTestEmail(store, recipient);
    res.json(result);
  });

  router.get('/admin/email/logs', requireAdmin, (_req, res) => {
    res.json({ logs: store.ext.listEmailLogs(150) });
  });

  // Admin Software Releases & Cross-Platform Binary Uploads
  router.get('/admin/releases', requireAdmin, (_req, res) => {
    res.json({
      releases: store.listReleases(true),
      download_logs: store.listDownloadLogs(),
      analytics: store.ext.getDownloadAnalytics(),
    });
  });

  router.post('/admin/releases', requireAdmin, (req, res) => {
    try {
      const release = store.upsertRelease(req.body ?? {}, req.saasUser!.id);
      res.json({ release });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save release.' });
    }
  });

  router.delete('/admin/releases/:id', requireAdmin, (req, res) => {
    const ok = store.deleteRelease(String(req.params.id), req.saasUser!.id);
    if (!ok) {
      res.status(404).json({ error: 'Release record not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.patch('/admin/releases/:id/artifacts/:slot', requireAdmin, (req, res) => {
    try {
      const enabled = Boolean(req.body?.enabled);
      const slot = String(req.params.slot || '').trim().toLowerCase();
      const artifact = store.ext.toggleMultiOsArtifactEnabled(String(req.params.id), slot, enabled, req.saasUser!.id);
      const release = store.listReleases(true).find((r) => r.id === String(req.params.id));
      res.json({ artifact, release });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to toggle release artifact.' });
    }
  });

  const extractUploadedBinary = (req: express.Request): { fileName: string; buf: Buffer; mimeHeader: string } => {
    const mimeHeader = String(req.get('x-file-mime') || req.get('content-type') || '').toLowerCase();
    if (Buffer.isBuffer(req.body)) {
      const rawHeaderName = String(req.get('x-file-name') || '').trim();
      let decodedName = '';
      if (rawHeaderName) {
        try {
          decodedName = decodeURIComponent(rawHeaderName);
        } catch {
          throw new Error('Malformed percent-encoding in X-File-Name header.');
        }
      }
      return { fileName: decodedName, buf: req.body, mimeHeader };
    }
    const fileName = String(req.body?.file_name || '');
    const contentB64 = String(req.body?.content_base64 || '');
    return { fileName, buf: contentB64 ? Buffer.from(contentB64, 'base64') : Buffer.alloc(0), mimeHeader };
  };

  router.post('/admin/releases/:id/upload/:artifact', requireAdmin, rawInstallerUpload, async (req, res) => {
    try {
      const artifact = req.params.artifact === 'portable' ? 'portable' : req.params.artifact === 'setup' ? 'setup' : null;
      if (!artifact) {
        res.status(400).json({ error: 'Artifact must be "setup" or "portable".' });
        return;
      }
      const { fileName, buf, mimeHeader } = extractUploadedBinary(req);
      if (!fileName || buf.byteLength === 0) {
        res.status(400).json({ error: 'Installer file_name and non-empty binary payload are required.' });
        return;
      }
      if (/text\/html|text\/php|application\/x-php|image\/svg/i.test(mimeHeader)) {
        res.status(400).json({ error: 'Rejected disallowed upload MIME type.' });
        return;
      }
      const lower = fileName.toLowerCase();
      if (/\.(php|phtml|phar|html|htm|js|mjs|sh|bat|cmd|ps1|svg)(\.|$)/i.test(lower)) {
        res.status(400).json({ error: 'Disallowed script extension inside installer filename.' });
        return;
      }
      const ext = path.extname(fileName).toLowerCase();
      if (!['.exe', '.zip', '.msi', '.appimage', '.dmg', '.deb', '.rpm', '.pkg'].includes(ext)) {
        res.status(400).json({ error: 'Unsupported release installer extension.' });
        return;
      }
      if (buf.byteLength > 500 * 1024 * 1024) {
        res.status(400).json({ error: 'Binary size exceeds 500 MB upload cap.' });
        return;
      }
      if (ext === '.zip') {
        let zip: JSZip;
        try {
          zip = await JSZip.loadAsync(buf);
        } catch {
          res.status(400).json({ error: 'Invalid or corrupted ZIP archive.' });
          return;
        }
        const check = inspectZipEntriesForDesktopSlot(Object.keys(zip.files));
        if (!check.valid) {
          res.status(400).json({ error: check.reason || 'Desktop ZIP verification failed.' });
          return;
        }
      }
      const safeFileName = sanitizeDownloadFileName(fileName);
      const storageName = `${String(req.params.id).replace(/[^a-zA-Z0-9_\-]/g, '_')}_${artifact}_${Date.now()}${ext}`;
      const targetPath = path.join(store.releasesDir, storageName);
      fs.writeFileSync(targetPath, buf);
      const sha256 = sha256Buffer(buf);
      const release = store.attachReleaseArtifact(
        String(req.params.id),
        artifact,
        safeFileName,
        storageName,
        sha256,
        buf.byteLength,
        req.saasUser!.id
      );
      res.json({ release });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Release binary upload failed.' });
    }
  });

  router.post('/admin/releases/:id/upload-os/:slot', requireAdmin, rawInstallerUpload, async (req, res) => {
    try {
      const slot = String(req.params.slot || '').trim().toLowerCase();
      const allowedExts = SLOT_EXTENSION_MAP[slot];
      if (!allowedExts) {
        res.status(400).json({ error: 'Unsupported OS artifact slot.' });
        return;
      }
      const { fileName, buf, mimeHeader } = extractUploadedBinary(req);
      if (!fileName || buf.byteLength === 0) {
        res.status(400).json({ error: 'Installer file_name and non-empty binary payload are required.' });
        return;
      }
      if (/text\/html|text\/php|application\/x-php|image\/svg/i.test(mimeHeader)) {
        res.status(400).json({ error: 'Rejected disallowed upload MIME type.' });
        return;
      }
      const lower = fileName.toLowerCase();
      if (/\.(php|phtml|phar|html|htm|js|mjs|sh|bat|cmd|ps1|svg)(\.|$)/i.test(lower)) {
        res.status(400).json({ error: 'Disallowed script extension inside installer filename.' });
        return;
      }
      const matchedExt = allowedExts.find((e) => lower.endsWith(e));
      if (!matchedExt) {
        res.status(400).json({ error: `Invalid file extension for "${slot}". Expected: ${allowedExts.join(', ')}` });
        return;
      }
      if (buf.byteLength > 500 * 1024 * 1024) {
        res.status(400).json({ error: 'Binary size exceeds 500 MB upload cap.' });
        return;
      }
      if (isDesktopBinarySlot(slot) && matchedExt === '.zip') {
        let zip: JSZip;
        try {
          zip = await JSZip.loadAsync(buf);
        } catch {
          res.status(400).json({ error: 'Invalid or corrupted ZIP archive.' });
          return;
        }
        const check = inspectZipEntriesForDesktopSlot(Object.keys(zip.files));
        if (!check.valid) {
          res.status(400).json({ error: check.reason || 'Desktop ZIP verification failed.' });
          return;
        }
      }
      const safeFileName = sanitizeDownloadFileName(fileName);
      const storageName = `${String(req.params.id).replace(/[^a-zA-Z0-9_\-]/g, '_')}_${slot}_${Date.now()}${matchedExt}`;
      const targetPath = path.join(store.releasesDir, storageName);
      fs.writeFileSync(targetPath, buf);
      const sha256 = sha256Buffer(buf);
      const artifact = store.ext.attachMultiOsReleaseArtifact(
        String(req.params.id),
        slot,
        safeFileName,
        storageName,
        sha256,
        buf.byteLength,
        req.saasUser!.id
      );
      const release = store.listReleases(true).find((r) => r.id === String(req.params.id));
      res.json({ artifact, release });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'OS release upload failed.' });
    }
  });

  // Admin Full Package Atomic Editor
  router.put('/admin/packages/:id/full', requireAdmin, (req, res) => {
    try {
      const plan = store.updateFullPackage(String(req.params.id), req.body ?? {}, req.saasUser!.id);
      res.json({ plan });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update package.' });
    }
  });

  // Admin Real-Time Notification System
  router.get('/admin/notifications', requireAdmin, (req, res) => {
    const unreadOnly = req.query.unread === '1' || req.query.unread === 'true';
    const data = store.cms.listAdminNotifications({ unreadOnly, limit: 100 });
    const prefs = store.cms.getAdminNotificationPrefs();
    res.json({ ...data, prefs });
  });

  router.post('/admin/notifications/:id/read', requireAdmin, (req, res) => {
    store.cms.markAdminNotificationRead(String(req.params.id));
    res.json({ ok: true });
  });

  router.post('/admin/notifications/read-all', requireAdmin, (_req, res) => {
    store.cms.markAllAdminNotificationsRead();
    res.json({ ok: true });
  });

  router.put('/admin/notifications/prefs', requireAdmin, (req, res) => {
    try {
      const prefs = store.cms.updateAdminNotificationPrefs(req.body ?? {}, req.saasUser!.id);
      res.json({ prefs });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update notification preferences.' });
    }
  });

  // Admin Website Pages / CMS & Version History
  router.get('/admin/cms/pages', requireAdmin, (_req, res) => {
    res.json({ pages: store.cms.listCmsPages(true) });
  });

  router.post('/admin/cms/pages', requireAdmin, (req, res) => {
    try {
      const page = store.cms.upsertCmsPage(req.body ?? {}, req.saasUser!.id);
      res.json({ page });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save CMS page.' });
    }
  });

  router.delete('/admin/cms/pages/:id', requireAdmin, (req, res) => {
    try {
      const ok = store.cms.deleteCmsPage(String(req.params.id), req.saasUser!.id);
      if (!ok) {
        res.status(404).json({ error: 'CMS page not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete CMS page.' });
    }
  });

  router.get('/admin/cms/pages/:id/versions', requireAdmin, (req, res) => {
    res.json({ versions: store.cms.listCmsPageVersions(String(req.params.id)) });
  });

  router.post('/admin/cms/pages/:id/restore/:versionId', requireAdmin, (req, res) => {
    try {
      const page = store.cms.restoreCmsPageVersion(String(req.params.id), String(req.params.versionId), req.saasUser!.id);
      res.json({ page });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore page version.' });
    }
  });

  // Admin Developer Profile
  router.get('/admin/developer-profile', requireAdmin, (_req, res) => {
    res.json({ profile: store.cms.getDeveloperProfile() });
  });

  router.put('/admin/developer-profile', requireAdmin, (req, res) => {
    try {
      const profile = store.cms.updateDeveloperProfile(req.body ?? {}, req.saasUser!.id);
      res.json({ profile });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save developer profile.' });
    }
  });

  // Admin AI Provider Config, Draft Testing, Archive/Delete, Dynamic Models & Logs
  router.get('/admin/ai-providers', requireAdmin, (_req, res) => {
    res.json({
      providers: store.listAiProvidersAdmin(),
      presets: AI_PROVIDER_PRESETS,
      models: store.cms.listAiModels(),
      usage_logs: store.listAiUsageLogs(100),
      budget_counts: store.getGlobalAiBudgetCounts(),
    });
  });

  router.put('/admin/ai-providers', requireAdmin, (req, res) => {
    try {
      const provider = store.upsertAiProvider(req.body ?? {}, req.saasUser!.id);
      res.json({ provider });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save AI provider.' });
    }
  });

  router.post('/admin/ai-providers/test-draft', requireAdmin, async (req, res) => {
    try {
      const result = await testAiProviderConnection(store, undefined, req.body ?? {});
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({
        ok: false,
        provider: String(req.body?.provider_key || 'custom'),
        model: String(req.body?.model || ''),
        http_status: null,
        latency_ms: 0,
        timestamp: new Date().toISOString(),
        error_category: 'request_error',
        message: err instanceof Error ? err.message : 'Draft test failed.',
      });
    }
  });

  router.post('/admin/ai-providers/:id/test', requireAdmin, async (req, res) => {
    try {
      const hasDraftOverrides = req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0;
      const result = await testAiProviderConnection(
        store,
        String(req.params.id),
        hasDraftOverrides ? req.body : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({
        ok: false,
        provider: String(req.params.id),
        model: '',
        http_status: null,
        latency_ms: 0,
        timestamp: new Date().toISOString(),
        error_category: 'request_error',
        message: err instanceof Error ? err.message : 'Test failed.',
      });
    }
  });

  router.delete('/admin/ai-providers/:id', requireAdmin, (req, res) => {
    try {
      const result = store.deleteOrArchiveAiProvider(String(req.params.id), req.saasUser!.id);
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove AI provider.' });
    }
  });

  // Dynamic AI Model Management
  router.get('/admin/ai-models', requireAdmin, (req, res) => {
    const providerKey = typeof req.query.provider_key === 'string' ? req.query.provider_key : undefined;
    res.json({ models: store.cms.listAiModels(providerKey) });
  });

  router.post('/admin/ai-models', requireAdmin, (req, res) => {
    try {
      const model = store.cms.upsertAiModel(req.body ?? {}, req.saasUser!.id);
      res.json({ model });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save AI model.' });
    }
  });

  router.delete('/admin/ai-models/:id', requireAdmin, (req, res) => {
    const ok = store.cms.deleteAiModel(String(req.params.id), req.saasUser!.id);
    if (!ok) {
      res.status(404).json({ error: 'Model not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Dedicated Research / Web Search Provider Management
  router.get('/admin/research-providers', requireAdmin, (_req, res) => {
    res.json({
      providers: store.cms.listResearchProvidersAdmin(),
      presets: RESEARCH_PROVIDER_PRESETS,
      usage_logs: store.cms.listResearchUsageLogs(100),
    });
  });

  router.put('/admin/research-providers', requireAdmin, (req, res) => {
    try {
      const provider = store.cms.upsertResearchProvider(req.body ?? {}, req.saasUser!.id);
      res.json({ provider });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save research provider.' });
    }
  });

  router.post('/admin/research-providers/test-draft', requireAdmin, async (req, res) => {
    try {
      const result = await testResearchProviderConnection(store, undefined, req.body ?? {});
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({
        ok: false,
        provider_key: String(req.body?.provider_key || 'custom'),
        provider_name: String(req.body?.display_name || 'Custom Research'),
        http_status: null,
        latency_ms: 0,
        sources: [],
        error_category: 'request_error',
        error_message: err instanceof Error ? err.message : 'Draft research test failed.',
        timestamp: new Date().toISOString(),
      });
    }
  });

  router.post('/admin/research-providers/:id/test', requireAdmin, async (req, res) => {
    try {
      const hasDraftOverrides = req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0;
      const result = await testResearchProviderConnection(
        store,
        String(req.params.id),
        hasDraftOverrides ? req.body : undefined
      );
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({
        ok: false,
        provider_key: String(req.params.id),
        provider_name: String(req.params.id),
        http_status: null,
        latency_ms: 0,
        sources: [],
        error_category: 'request_error',
        error_message: err instanceof Error ? err.message : 'Research provider test failed.',
        timestamp: new Date().toISOString(),
      });
    }
  });

  router.delete('/admin/research-providers/:id', requireAdmin, (req, res) => {
    try {
      const result = store.cms.deleteOrArchiveResearchProvider(String(req.params.id), req.saasUser!.id);
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove research provider.' });
    }
  });

  router.get('/admin/audit-logs', requireAdmin, (_req, res) => {
    res.json({ logs: store.listAdminAuditLogs(150) });
  });

  router.get('/admin/security-events', requireAdmin, (_req, res) => {
    res.json({ events: store.ext.listSecurityEvents(150) });
  });

  router.use(
    createSeoIntelRouter(store, {
      appVersion,
      requireAuth,
      requireAdmin,
    })
  );

  router.use(
    createExpandedRoutesRouter(store, {
      requireAuth,
      requireAdmin,
      resolveOptionalUser: (req) => resolveOptionalViewer(req, store)?.user ?? null,
      seoAutomation,
      resolveOrigin,
    })
  );

  return router;
}
