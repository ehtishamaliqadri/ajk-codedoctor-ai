/**
 * AJK CodeDoctor AI — Advertisement Management Store (Free Users Only)
 * Enforces server-side subscription-aware ad eligibility, suppresses ads on paid plans
 * and inside the independent admin dashboard, and blocks arbitrary unsafe script injection.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import type { AdminDbAdapter } from './platformAdminConfig.ts';

export type AdPlacement = 'top' | 'bottom' | 'left' | 'right' | 'dashboard_inline' | 'public_banner';

export interface AdProviderRecord {
  id: string;
  provider_key: string;
  display_name: string;
  provider_type: 'house_banner' | 'adsense' | 'custom_safe';
  client_id: string;
  integration_status: 'not_configured' | 'pending_approval' | 'configured';
  is_enabled: boolean;
  notes: string;
  updated_at: string;
}

export interface AdCampaignRecord {
  id: string;
  name: string;
  provider_id: string;
  provider_type?: 'house_banner' | 'adsense' | 'custom_safe';
  provider_client_id?: string;
  placement: AdPlacement;
  headline: string;
  body_text: string;
  cta_label: string;
  cta_url: string;
  image_data_url: string;
  adsense_slot_id: string;
  eligible_plan_scope: 'free_only' | 'expired_as_free';
  device_visibility: 'all' | 'desktop' | 'mobile';
  starts_at: string | null;
  ends_at: string | null;
  is_enabled: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

const VALID_PLACEMENTS: ReadonlySet<string> = new Set([
  'top',
  'bottom',
  'left',
  'right',
  'dashboard_inline',
  'public_banner',
]);

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function isSafeUrl(url: string): boolean {
  if (!url) return true;
  return /^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(url.trim());
}

export class AdManagementStore {
  private readonly db: AdminDbAdapter;

  constructor(db: AdminDbAdapter) {
    this.db = db;
  }

  initSchema(): void {
    this.db.execRaw(`
      CREATE TABLE IF NOT EXISTS ad_providers (
        id TEXT PRIMARY KEY,
        provider_key TEXT UNIQUE NOT NULL,
        display_name TEXT NOT NULL,
        provider_type TEXT NOT NULL DEFAULT 'house_banner',
        client_id TEXT NOT NULL DEFAULT '',
        integration_status TEXT NOT NULL DEFAULT 'not_configured',
        is_enabled INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ad_campaigns (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider_id TEXT NOT NULL,
        placement TEXT NOT NULL,
        headline TEXT NOT NULL DEFAULT '',
        body_text TEXT NOT NULL DEFAULT '',
        cta_label TEXT NOT NULL DEFAULT '',
        cta_url TEXT NOT NULL DEFAULT '',
        image_data_url TEXT NOT NULL DEFAULT '',
        adsense_slot_id TEXT NOT NULL DEFAULT '',
        eligible_plan_scope TEXT NOT NULL DEFAULT 'free_only',
        device_visibility TEXT NOT NULL DEFAULT 'all',
        starts_at TEXT,
        ends_at TEXT,
        is_enabled INTEGER NOT NULL DEFAULT 1,
        display_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_ad_campaigns_place ON ad_campaigns(placement, is_enabled, display_order);
    `);

    const now = new Date().toISOString();
    if (!this.db.queryOne('SELECT id FROM ad_providers WHERE provider_key = ?', ['house_banner'])) {
      this.db.runStmt(
        `INSERT INTO ad_providers (id, provider_key, display_name, provider_type, client_id, integration_status, is_enabled, notes, updated_at)
         VALUES ('adp_house', 'house_banner', 'First-Party Promotional Banners', 'house_banner', '', 'configured', 1, 'Safe built-in promotional banners for free-plan users.', ?)`,
        [now]
      );
    }
    if (!this.db.queryOne('SELECT id FROM ad_providers WHERE provider_key = ?', ['google_adsense'])) {
      this.db.runStmt(
        `INSERT INTO ad_providers (id, provider_key, display_name, provider_type, client_id, integration_status, is_enabled, notes, updated_at)
         VALUES ('adp_adsense', 'google_adsense', 'Google AdSense', 'adsense', '', 'not_configured', 0, 'Enter your approved ca-pub-XXXXXXXXXXXXXXXX publisher ID after Google AdSense approves your domain.', ?)`,
        [now]
      );
    }
  }

  listProviders(): AdProviderRecord[] {
    return this.db.queryAll('SELECT * FROM ad_providers ORDER BY provider_key ASC').map((r) => ({
      id: String(r.id),
      provider_key: String(r.provider_key),
      display_name: String(r.display_name),
      provider_type: String(r.provider_type) as AdProviderRecord['provider_type'],
      client_id: String(r.client_id || ''),
      integration_status: String(r.integration_status) as AdProviderRecord['integration_status'],
      is_enabled: Boolean(r.is_enabled),
      notes: String(r.notes || ''),
      updated_at: String(r.updated_at),
    }));
  }

  upsertProvider(
    payload: {
      id?: string;
      provider_key: string;
      display_name: string;
      provider_type: AdProviderRecord['provider_type'];
      client_id?: string;
      integration_status?: AdProviderRecord['integration_status'];
      is_enabled?: boolean;
      notes?: string;
    },
    adminUserId: string
  ): AdProviderRecord {
    const cleanClientId = String(payload.client_id || '').trim().slice(0, 80);
    if (payload.provider_type === 'adsense' && cleanClientId && !/^ca-pub-\d{10,20}$/.test(cleanClientId)) {
      throw new Error('Google AdSense Publisher ID must match format ca-pub-XXXXXXXXXXXXXXXX.');
    }
    const status: AdProviderRecord['integration_status'] =
      payload.provider_type === 'adsense' && !cleanClientId
        ? 'not_configured'
        : payload.integration_status === 'configured' || payload.integration_status === 'pending_approval'
        ? payload.integration_status
        : 'not_configured';

    const existing = this.db.queryOne(
      'SELECT id FROM ad_providers WHERE id = ? OR provider_key = ? LIMIT 1',
      [payload.id || '', payload.provider_key]
    );
    const id = existing ? String(existing.id) : makeId('adp');
    const now = new Date().toISOString();

    this.db.runStmt(
      `INSERT OR REPLACE INTO ad_providers (
        id, provider_key, display_name, provider_type, client_id, integration_status, is_enabled, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        String(payload.provider_key).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 50),
        String(payload.display_name || payload.provider_key).trim().slice(0, 100),
        payload.provider_type,
        cleanClientId,
        status,
        payload.is_enabled ? 1 : 0,
        String(payload.notes || '').trim().slice(0, 300),
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'upsert_ad_provider', 'ad_provider', id, {
      provider_key: payload.provider_key,
      status,
      is_enabled: Boolean(payload.is_enabled),
    });
    this.db.persistSqlJs();
    return this.listProviders().find((p) => p.id === id)!;
  }

  listCampaigns(opts?: { placement?: string; onlyEnabled?: boolean }): AdCampaignRecord[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (opts?.placement && VALID_PLACEMENTS.has(opts.placement)) {
      clauses.push('c.placement = ?');
      params.push(opts.placement);
    }
    if (opts?.onlyEnabled) {
      clauses.push('c.is_enabled = 1 AND p.is_enabled = 1');
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db.queryAll(
      `SELECT c.*, p.provider_type, p.client_id AS provider_client_id
       FROM ad_campaigns c
       JOIN ad_providers p ON p.id = c.provider_id
       ${where}
       ORDER BY c.display_order ASC, c.created_at DESC`,
      params
    );
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      provider_id: String(r.provider_id),
      provider_type: String(r.provider_type) as AdProviderRecord['provider_type'],
      provider_client_id: String(r.provider_client_id || ''),
      placement: String(r.placement) as AdPlacement,
      headline: String(r.headline || ''),
      body_text: String(r.body_text || ''),
      cta_label: String(r.cta_label || ''),
      cta_url: String(r.cta_url || ''),
      image_data_url: String(r.image_data_url || ''),
      adsense_slot_id: String(r.adsense_slot_id || ''),
      eligible_plan_scope: r.eligible_plan_scope === 'expired_as_free' ? 'expired_as_free' : 'free_only',
      device_visibility: r.device_visibility === 'desktop' ? 'desktop' : r.device_visibility === 'mobile' ? 'mobile' : 'all',
      starts_at: r.starts_at ? String(r.starts_at) : null,
      ends_at: r.ends_at ? String(r.ends_at) : null,
      is_enabled: Boolean(r.is_enabled),
      display_order: Number(r.display_order ?? 0),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  }

  upsertCampaign(payload: Partial<AdCampaignRecord> & { name: string; provider_id: string; placement: AdPlacement }, adminUserId: string): AdCampaignRecord {
    if (!VALID_PLACEMENTS.has(payload.placement)) {
      throw new Error('Invalid advertisement placement.');
    }
    const name = String(payload.name || '').trim().slice(0, 120);
    if (!name) throw new Error('Campaign name is required.');
    if (!isSafeUrl(String(payload.cta_url || ''))) {
      throw new Error('CTA URL must use http(s):// or a relative path.');
    }
    if (!isSafeUrl(String(payload.image_data_url || ''))) {
      throw new Error('Ad image must be an https:// URL, relative path, or base64 image.');
    }
    const slotId = String(payload.adsense_slot_id || '').trim().slice(0, 40);
    if (slotId && !/^\d{6,20}$/.test(slotId)) {
      throw new Error('AdSense Slot ID must be numeric (6–20 digits).');
    }

    const existing = payload.id ? this.db.queryOne('SELECT created_at FROM ad_campaigns WHERE id = ?', [payload.id]) : null;
    const id = existing && payload.id ? payload.id : makeId('adc');
    const now = new Date().toISOString();

    this.db.runStmt(
      `INSERT OR REPLACE INTO ad_campaigns (
        id, name, provider_id, placement, headline, body_text, cta_label, cta_url,
        image_data_url, adsense_slot_id, eligible_plan_scope, device_visibility,
        starts_at, ends_at, is_enabled, display_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        name,
        payload.provider_id,
        payload.placement,
        String(payload.headline || '').trim().slice(0, 140),
        String(payload.body_text || '').trim().slice(0, 400),
        String(payload.cta_label || '').trim().slice(0, 60),
        String(payload.cta_url || '').trim().slice(0, 300),
        String(payload.image_data_url || '').trim().slice(0, 300_000),
        slotId,
        payload.eligible_plan_scope === 'expired_as_free' ? 'expired_as_free' : 'free_only',
        payload.device_visibility === 'desktop' ? 'desktop' : payload.device_visibility === 'mobile' ? 'mobile' : 'all',
        payload.starts_at || null,
        payload.ends_at || null,
        payload.is_enabled === false ? 0 : 1,
        Number.isFinite(Number(payload.display_order)) ? Number(payload.display_order) : 0,
        existing ? String(existing.created_at) : now,
        now,
      ]
    );
    this.db.insertAuditStmt(adminUserId, 'upsert_ad_campaign', 'ad_campaign', id, {
      name,
      placement: payload.placement,
      is_enabled: payload.is_enabled !== false,
    });
    this.db.persistSqlJs();
    return this.listCampaigns().find((c) => c.id === id)!;
  }

  deleteCampaign(id: string, adminUserId: string): boolean {
    const changes = this.db.runStmt('DELETE FROM ad_campaigns WHERE id = ?', [id]);
    if (changes > 0) {
      this.db.insertAuditStmt(adminUserId, 'delete_ad_campaign', 'ad_campaign', id, {});
      this.db.persistSqlJs();
    }
    return changes > 0;
  }

  getActiveAdsForViewer(opts: {
    surface: 'public' | 'dashboard' | 'admin';
    placement?: string;
    isAdmin?: boolean;
    adsEnabledForPlan: boolean;
    isExpiredFreeFallback?: boolean;
    now?: Date;
  }): { eligible: boolean; reason: string; ads: AdCampaignRecord[] } {
    if (opts.surface === 'admin' || opts.isAdmin) {
      return { eligible: false, reason: 'admin_surface_suppressed', ads: [] };
    }
    if (!opts.adsEnabledForPlan) {
      return { eligible: false, reason: 'paid_or_ad_free_plan', ads: [] };
    }
    const nowMs = (opts.now ?? new Date()).getTime();
    const ads = this.listCampaigns({ placement: opts.placement, onlyEnabled: true }).filter((c) => {
      if (c.starts_at && Date.parse(c.starts_at) > nowMs) return false;
      if (c.ends_at && Date.parse(c.ends_at) < nowMs) return false;
      if (opts.isExpiredFreeFallback && c.eligible_plan_scope !== 'expired_as_free') return false;
      return true;
    });
    return {
      eligible: true,
      reason: opts.isExpiredFreeFallback ? 'expired_fallback_eligible' : 'free_tier_eligible',
      ads,
    };
  }
}
