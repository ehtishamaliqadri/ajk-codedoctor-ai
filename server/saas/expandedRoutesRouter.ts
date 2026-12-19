/**
 * AJK CodeDoctor AI — Expanded Routes Router
 * Hosts Independent Admin Shell Config, Deposit/Withdrawal Gateway Builders,
 * Dynamic Form Requests, Wallet Balance, and Free-User Advertisement Management.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import express from 'express';
import { calculateGatewayAmount, sanitizeRichHtml, type GatewayKind } from './gatewayBuilderStore.ts';
import type { PlatformSqliteStore, SaasUser } from './platformStore.ts';
import type { SeoAutomationService } from '../seo/seoAutomationService.ts';

declare global {
  namespace Express {
    interface Request {
      saasUser?: SaasUser;
    }
  }
}

export function createExpandedRoutesRouter(
  store: PlatformSqliteStore,
  deps: {
    requireAuth: express.RequestHandler;
    requireAdmin: express.RequestHandler;
    resolveOptionalUser: (req: express.Request) => SaasUser | null;
    seoAutomation?: SeoAutomationService;
    resolveOrigin?: (req: express.Request) => string;
  }
): express.Router {
  const router = express.Router();
  const { requireAuth, requireAdmin, resolveOptionalUser, seoAutomation, resolveOrigin } = deps;

  // =========================================================================
  // 1. Independent Admin Shell Route Check & Config
  // =========================================================================

  /**
   * Public-safe route check: answers ONLY whether the supplied pathname matches the
   * configured admin base path without revealing the secret path to anonymous callers.
   */
  router.get('/admin-shell/match', (req, res) => {
    const pathname = String(req.query.path || '/');
    const matched = store.adminConfig.matchesAdminPath(pathname);
    const retired = !matched && store.adminConfig.isRetiredAdminPath(pathname);
    res.json({
      is_admin_route: matched,
      is_retired_route: retired,
      ...(matched ? { brand_title: store.adminConfig.getConfig().admin_brand_title } : {}),
    });
  });

  router.get('/admin/shell-config', requireAdmin, (_req, res) => {
    res.json({ config: store.adminConfig.getConfig() });
  });

  router.put('/admin/shell-config', requireAdmin, (req, res) => {
    try {
      const updated = store.adminConfig.updateConfig(req.body ?? {}, req.saasUser!.id);
      res.json({ config: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update admin shell configuration.' });
    }
  });

  // =========================================================================
  // 2. Deposit & Withdrawal Gateways (User & Admin)
  // =========================================================================

  router.get('/finance/gateways', (req, res) => {
    const rawKind = String(req.query.kind || '').toLowerCase();
    const kind: GatewayKind | undefined =
      rawKind === 'deposit' || rawKind === 'withdrawal' ? rawKind : undefined;
    res.json({ gateways: store.gateways.listGateways(kind, true) });
  });

  router.post('/finance/calculate', (req, res) => {
    const gatewayId = String(req.body?.gateway_id || '');
    const amountBase = Number(req.body?.amount_base || 0);
    const gw = store.gateways.getGatewayById(gatewayId);
    if (!gw || !gw.is_enabled) {
      res.status(404).json({ error: 'Gateway not found or disabled.' });
      return;
    }
    res.json({ breakdown: calculateGatewayAmount(gw, amountBase) });
  });

  router.get('/finance/wallet', requireAuth, (req, res) => {
    res.json({
      wallet: store.gateways.getWalletBalanceCents(req.saasUser!.id),
      requests: store.gateways.listRequestsForUser(req.saasUser!.id),
    });
  });

  router.post('/finance/requests', requireAuth, (req, res) => {
    try {
      const requestType: GatewayKind = req.body?.request_type === 'withdrawal' ? 'withdrawal' : 'deposit';
      const created = store.gateways.submitRequest(req.saasUser!.id, {
        request_type: requestType,
        gateway_id: String(req.body?.gateway_id || ''),
        amount_base: Number(req.body?.amount_base || 0),
        form_data:
          req.body?.form_data && typeof req.body.form_data === 'object'
            ? (req.body.form_data as Record<string, unknown>)
            : {},
        attachments: Array.isArray(req.body?.attachments) ? req.body.attachments : [],
        idempotency_key:
          typeof req.body?.idempotency_key === 'string' && req.body.idempotency_key.trim()
            ? req.body.idempotency_key.trim()
            : undefined,
      });
      // Notify admins about new pending deposit/withdrawal request
      try {
        store.cms.notifyAdmins({
          event_key: `finance_req_${created.id}`,
          category: 'payment',
          title: `New ${created.request_type === 'deposit' ? 'Deposit' : 'Withdrawal'} Request`,
          message: `${req.saasUser!.email} requested ${created.requested_amount_base} ${created.base_currency} via ${created.gateway_name}.`,
          severity: 'info',
          metadata: { target_type: 'finance_request', target_id: created.id },
        });
      } catch {
        // Non-blocking notification
      }
      res.status(201).json({
        request: created,
        wallet: store.gateways.getWalletBalanceCents(req.saasUser!.id),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit request.' });
    }
  });

  router.get('/admin/finance/gateways', requireAdmin, (req, res) => {
    const rawKind = String(req.query.kind || '').toLowerCase();
    const kind: GatewayKind | undefined =
      rawKind === 'deposit' || rawKind === 'withdrawal' ? rawKind : undefined;
    res.json({ gateways: store.gateways.listGateways(kind, false) });
  });

  router.post('/admin/finance/gateways', requireAdmin, (req, res) => {
    try {
      const gateway = store.gateways.upsertGateway(
        {
          ...(req.body ?? {}),
          kind: req.body?.kind === 'withdrawal' ? 'withdrawal' : 'deposit',
          name: String(req.body?.name || ''),
        },
        req.saasUser!.id
      );
      res.status(201).json({ gateway });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save gateway.' });
    }
  });

  router.put('/admin/finance/gateways/:id', requireAdmin, (req, res) => {
    try {
      const gateway = store.gateways.upsertGateway(
        {
          ...(req.body ?? {}),
          id: String(req.params.id),
          kind: req.body?.kind === 'withdrawal' ? 'withdrawal' : 'deposit',
          name: String(req.body?.name || ''),
        },
        req.saasUser!.id
      );
      res.json({ gateway });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update gateway.' });
    }
  });

  router.delete('/admin/finance/gateways/:id', requireAdmin, (req, res) => {
    const ok = store.gateways.deleteGateway(String(req.params.id), req.saasUser!.id);
    res.json({ ok });
  });

  router.post('/admin/finance/sanitize-preview', requireAdmin, (req, res) => {
    res.json({ safe_html: sanitizeRichHtml(String(req.body?.html || '')) });
  });

  router.get('/admin/finance/requests', requireAdmin, (req, res) => {
    const rawKind = String(req.query.kind || '').toLowerCase();
    const kind: GatewayKind | undefined =
      rawKind === 'deposit' || rawKind === 'withdrawal' ? rawKind : undefined;
    const status = String(req.query.status || 'all').toLowerCase();
    res.json({ requests: store.gateways.listRequestsAdmin(kind, status) });
  });

  router.post('/admin/finance/requests/:id/:action', requireAdmin, (req, res) => {
    const action = String(req.params.action || '');
    if (!['processing', 'approve', 'paid', 'reject'].includes(action)) {
      res.status(400).json({ error: 'Invalid request action.' });
      return;
    }
    try {
      const updated = store.gateways.processRequestAdmin(
        String(req.params.id),
        action as 'processing' | 'approve' | 'paid' | 'reject',
        req.saasUser!.id,
        {
          tx_reference: typeof req.body?.tx_reference === 'string' ? req.body.tx_reference : '',
          admin_notes: typeof req.body?.admin_notes === 'string' ? req.body.admin_notes : '',
        }
      );
      res.json({ request: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to process request.' });
    }
  });

  // =========================================================================
  // 3. Advertisement Management (Free Users Only — Zero Ads on Paid/Admin)
  // =========================================================================

  router.get('/ads/active', (req, res) => {
    const surfaceRaw = String(req.query.surface || 'public').toLowerCase();
    const surface: 'public' | 'dashboard' | 'admin' =
      surfaceRaw === 'admin' ? 'admin' : surfaceRaw === 'dashboard' ? 'dashboard' : 'public';
    const placement = typeof req.query.placement === 'string' ? req.query.placement : undefined;

    const viewer = resolveOptionalUser(req);
    let adsEnabledForPlan = true;
    let isAdmin = false;
    let isExpiredFreeFallback = false;
    if (viewer) {
      isAdmin = viewer.role === 'admin';
      try {
        const ent = store.getUserEffectiveEntitlements(viewer.id);
        adsEnabledForPlan = Boolean(ent.ads_enabled);
        isExpiredFreeFallback =
          Boolean(ent.plan?.is_free) &&
          ent.subscription !== null &&
          ['expired', 'canceled', 'cancelled'].includes(String(ent.subscription.status || '').toLowerCase());
      } catch {
        adsEnabledForPlan = false;
      }
    }
    const result = store.ads.getActiveAdsForViewer({
      surface,
      placement,
      isAdmin,
      adsEnabledForPlan,
      isExpiredFreeFallback,
    });
    res.json(result);
  });

  router.get('/admin/ads', requireAdmin, (_req, res) => {
    res.json({
      providers: store.ads.listProviders(),
      campaigns: store.ads.listCampaigns(),
    });
  });

  router.post('/admin/ads/providers', requireAdmin, (req, res) => {
    try {
      const provider = store.ads.upsertProvider(req.body ?? {}, req.saasUser!.id);
      res.json({ provider });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save ad provider.' });
    }
  });

  router.post('/admin/ads/campaigns', requireAdmin, (req, res) => {
    try {
      const campaign = store.ads.upsertCampaign(req.body ?? {}, req.saasUser!.id);
      res.status(201).json({ campaign });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save ad campaign.' });
    }
  });

  router.put('/admin/ads/campaigns/:id', requireAdmin, (req, res) => {
    try {
      const campaign = store.ads.upsertCampaign({ ...(req.body ?? {}), id: String(req.params.id) }, req.saasUser!.id);
      res.json({ campaign });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update ad campaign.' });
    }
  });

  router.delete('/admin/ads/campaigns/:id', requireAdmin, (req, res) => {
    res.json({ ok: store.ads.deleteCampaign(String(req.params.id), req.saasUser!.id) });
  });

  // =========================================================================
  // 4. SEO Automation (Sitemap 1-min refresh, robots.txt, llm.xml, llms.txt)
  // =========================================================================

  if (seoAutomation && resolveOrigin) {
    router.get('/admin/seo-automation/status', requireAdmin, (req, res) => {
      const origin = resolveOrigin(req);
      res.json({
        status: seoAutomation.getStatus(),
        history: seoAutomation.getHistory(20),
        robots_settings: seoAutomation.getRobotsSettings(),
        robots_preview: seoAutomation.getRobotsTxt(origin),
        llm_xml_preview: seoAutomation.getLlmXml(origin),
        llms_txt_preview: seoAutomation.getLlmsTxt(origin),
      });
    });

    router.put('/admin/seo-automation/config', requireAdmin, (req, res) => {
      const status = seoAutomation.updateAutomationConfig(req.body ?? {});
      res.json({ status });
    });

    router.put('/admin/seo-automation/robots', requireAdmin, (req, res) => {
      try {
        const canonical_base_url =
          typeof req.body?.canonical_base_url === 'string' ? req.body.canonical_base_url.trim() : undefined;
        const robots_disallow_paths = Array.isArray(req.body?.robots_disallow_paths)
          ? req.body.robots_disallow_paths.map((p: unknown) => String(p || '').trim()).filter(Boolean)
          : undefined;
        seoAutomation.updateRobotsSettings({ canonical_base_url, robots_disallow_paths });
        const origin = resolveOrigin(req);
        res.json({
          robots_settings: seoAutomation.getRobotsSettings(),
          robots_preview: seoAutomation.getRobotsTxt(origin),
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save robots.txt settings.' });
      }
    });

    router.post('/admin/seo-automation/refresh-sitemap', requireAdmin, (req, res) => {
      const result = seoAutomation.refreshSitemapIfChanged(resolveOrigin(req), 'manual_admin');
      res.json({ changed: result.changed, status: result.status, history: seoAutomation.getHistory(20) });
    });
  }

  return router;
}
