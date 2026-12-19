/**
 * AJK CodeDoctor AI — Deposit & Withdrawal Gateway Builder + Atomic Wallet Ledger
 * Supports dynamic currencies, exchange-rate snapshots, fixed/percent fees,
 * sanitized rich instruction builder, dynamic custom form builder with server validation,
 * and idempotent transactional deposit/withdrawal workflows.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import type { AdminDbAdapter } from './platformAdminConfig.ts';

export type GatewayKind = 'deposit' | 'withdrawal';
export type RateDirection = 'base_to_gateway' | 'gateway_to_base';
export type FeeDirection = 'add' | 'deduct';

export type DynamicFieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'phone'
  | 'number'
  | 'url'
  | 'password'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'date'
  | 'datetime'
  | 'file'
  | 'image'
  | 'screenshot'
  | 'transaction_id'
  | 'wallet_address'
  | 'reference_number'
  | 'bank_account'
  | 'country'
  | 'currency'
  | 'message'
  | 'hidden';

export interface GatewayFieldRecord {
  id: string;
  gateway_id: string;
  field_key: string;
  field_label: string;
  field_type: DynamicFieldType;
  placeholder: string;
  help_text: string;
  default_value: string;
  options: string[];
  is_required: boolean;
  min_length: number | null;
  max_length: number | null;
  min_value: number | null;
  max_value: number | null;
  accepted_formats: string;
  max_file_bytes: number;
  display_order: number;
  is_enabled: boolean;
}

export interface FinanceGatewayRecord {
  id: string;
  kind: GatewayKind;
  slug: string;
  name: string;
  logo_data_url: string;
  country: string;
  currency_name: string;
  currency_code: string;
  base_currency: string;
  exchange_rate: number;
  rate_direction: RateDirection;
  decimal_precision: number;
  rate_source: 'manual' | 'api';
  rate_updated_at: string;
  is_default_currency: boolean;
  min_amount: number;
  max_amount: number;
  fee_fixed_enabled: boolean;
  fee_fixed_amount: number;
  fee_percent_enabled: boolean;
  fee_percent_rate: number;
  fee_direction: FeeDirection;
  instructions_html_safe: string;
  display_order: number;
  is_enabled: boolean;
  fields: GatewayFieldRecord[];
  created_at: string;
  updated_at: string;
}

export interface FinanceCalculationBreakdown {
  base_currency: string;
  gateway_currency: string;
  requested_amount_base: number;
  exchange_rate: number;
  rate_direction: RateDirection;
  decimal_precision: number;
  converted_amount_gateway: number;
  fee_fixed_amount: number;
  fee_percent_rate: number;
  fee_percent_amount: number;
  total_fee_amount_gateway: number;
  fee_direction: FeeDirection;
  final_amount_gateway: number;
}

export interface FinanceRequestRecord {
  id: string;
  request_type: GatewayKind;
  user_id: string;
  user_email?: string;
  user_name?: string;
  gateway_id: string;
  gateway_name: string;
  currency_code: string;
  base_currency: string;
  requested_amount_base: number;
  exchange_rate_snapshot: number;
  rate_direction_snapshot: RateDirection;
  converted_amount_gateway: number;
  fee_fixed_snapshot: number;
  fee_percent_snapshot: number;
  total_fee_amount: number;
  final_amount: number;
  form_data: Record<string, string>;
  attachments: { field_key: string; field_label: string; file_name: string; mime_type: string; size_bytes: number; data_url: string }[];
  status: 'pending' | 'processing' | 'approved' | 'paid' | 'rejected';
  tx_reference: string;
  admin_notes: string;
  idempotency_key: string;
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
  updated_at: string;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

const ALLOWED_HTML_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small',
  'ul', 'ol', 'li', 'blockquote', 'code', 'pre',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'a', 'img', 'span', 'div',
]);

const ALLOWED_SAFE_URL_RE = /^(https?:\/\/|\/|mailto:|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i;
const SAFE_ATTACHMENT_DATA_URL_RE =
  /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf|text\/(plain|csv));base64,[A-Za-z0-9+/=]+$/i;
const SAFE_MIME_BY_EXT: Record<string, string[]> = {
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/jpg'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  pdf: ['application/pdf'],
  txt: ['text/plain'],
  csv: ['text/csv', 'text/plain'],
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;|&newline;/gi, '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

/**
 * Strict server-side allowlist HTML sanitizer for visual content builder output.
 * Eliminates script/iframe/object/style tags, inline event handlers, entity-encoded URL bypasses, and unsafe schemes.
 */
export function sanitizeRichHtml(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let html = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|meta|link|base)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select|svg|math|meta|link|base)\b[^>]*\/?>/gi, '');

  html = html.replace(/<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g, (_match, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) return '';
    if (slash === '/') return `</${tag}>`;

    const safeAttrs: string[] = [];
    const attrRe = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let m: RegExpExecArray | null;
    while ((m = attrRe.exec(rawAttrs)) !== null) {
      const name = m[1].toLowerCase();
      const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
      const decoded = decodeHtmlEntities(val).replace(/[\u0000-\u0020]+/g, '').trim();
      if (name.startsWith('on')) continue; // strip all inline JS handlers
      if (name === 'href' && tag === 'a' && ALLOWED_SAFE_URL_RE.test(decoded) && !/^data:/i.test(decoded)) {
        safeAttrs.push(`href="${val.replace(/"/g, '&quot;')}"`);
        safeAttrs.push('rel="noopener noreferrer"');
        safeAttrs.push('target="_blank"');
      } else if (name === 'src' && tag === 'img' && ALLOWED_SAFE_URL_RE.test(decoded)) {
        safeAttrs.push(`src="${val.replace(/"/g, '&quot;')}"`);
      } else if (name === 'alt' && tag === 'img') {
        safeAttrs.push(`alt="${val.replace(/"/g, '&quot;').slice(0, 160)}"`);
      } else if ((name === 'width' || name === 'height') && tag === 'img' && /^\d{1,4}(px|%)?$/.test(val)) {
        safeAttrs.push(`${name}="${val}"`);
      } else if (name === 'class') {
        const safeClasses = val
          .split(/\s+/)
          .filter((c) => /^(text-(left|center|right|justify|amber|emerald|red|blue|slate)(-\d{2,3})?|bg-(amber|emerald|red|blue|slate|yellow)(-\d{2,3})?|font-(bold|semibold|medium)|rounded|p-\d|border|border-(amber|emerald|red|blue|slate)(-\d{2,3})?)$/.test(c));
        if (safeClasses.length > 0) safeAttrs.push(`class="${safeClasses.join(' ')}"`);
      } else if (name === 'style') {
        // Only allow strictly safe visual styling properties (no url(), expression(), or positioning)
        const allowedProps: string[] = [];
        for (const decl of val.split(';')) {
          const [kRaw, vRaw] = decl.split(':');
          if (!kRaw || !vRaw) continue;
          const k = kRaw.trim().toLowerCase();
          const v = vRaw.trim();
          if (k === 'text-align' && /^(left|center|right|justify)$/.test(v)) allowedProps.push(`${k}:${v}`);
          if ((k === 'color' || k === 'background-color') && /^(#[0-9a-fA-F]{3,6}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\))$/.test(v)) {
            allowedProps.push(`${k}:${v}`);
          }
          if ((k === 'max-width' || k === 'width') && /^\d{1,4}(px|%)$/.test(v)) allowedProps.push(`${k}:${v}`);
        }
        if (allowedProps.length > 0) safeAttrs.push(`style="${allowedProps.join(';')}"`);
      }
    }
    return safeAttrs.length > 0 ? `<${tag} ${safeAttrs.join(' ')}>` : `<${tag}>`;
  });

  // Preserve full rich HTML (including modest base64 instruction images) without silent mid-tag truncation
  return html.slice(0, 1_500_000);
}

export function roundByPrecision(val: number, precision: number): number {
  const p = Math.min(8, Math.max(0, Math.floor(precision)));
  const factor = 10 ** p;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export function calculateGatewayAmount(
  gateway: Pick<
    FinanceGatewayRecord,
    | 'base_currency'
    | 'currency_code'
    | 'exchange_rate'
    | 'rate_direction'
    | 'decimal_precision'
    | 'fee_fixed_enabled'
    | 'fee_fixed_amount'
    | 'fee_percent_enabled'
    | 'fee_percent_rate'
    | 'fee_direction'
  >,
  requestedAmountBase: number
): FinanceCalculationBreakdown {
  const amount = Math.max(0, Number(requestedAmountBase || 0));
  const rate = gateway.exchange_rate > 0 ? gateway.exchange_rate : 1;
  const converted =
    gateway.rate_direction === 'gateway_to_base'
      ? roundByPrecision(amount / rate, gateway.decimal_precision)
      : roundByPrecision(amount * rate, gateway.decimal_precision);

  const fixedFee = gateway.fee_fixed_enabled ? Math.max(0, Number(gateway.fee_fixed_amount || 0)) : 0;
  const pctRate = gateway.fee_percent_enabled ? Math.max(0, Number(gateway.fee_percent_rate || 0)) : 0;
  const pctAmount = roundByPrecision((converted * pctRate) / 100, gateway.decimal_precision);
  const totalFee = roundByPrecision(fixedFee + pctAmount, gateway.decimal_precision);
  const finalAmount =
    gateway.fee_direction === 'deduct'
      ? roundByPrecision(Math.max(0, converted - totalFee), gateway.decimal_precision)
      : roundByPrecision(converted + totalFee, gateway.decimal_precision);

  return {
    base_currency: gateway.base_currency,
    gateway_currency: gateway.currency_code,
    requested_amount_base: roundByPrecision(amount, 4),
    exchange_rate: rate,
    rate_direction: gateway.rate_direction,
    decimal_precision: gateway.decimal_precision,
    converted_amount_gateway: converted,
    fee_fixed_amount: roundByPrecision(fixedFee, gateway.decimal_precision),
    fee_percent_rate: pctRate,
    fee_percent_amount: pctAmount,
    total_fee_amount_gateway: totalFee,
    fee_direction: gateway.fee_direction,
    final_amount_gateway: finalAmount,
  };
}

export class GatewayBuilderStore {
  private readonly db: AdminDbAdapter;

  constructor(db: AdminDbAdapter) {
    this.db = db;
  }

  initSchema(): void {
    this.db.execRaw(`
      CREATE TABLE IF NOT EXISTS finance_gateways (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK(kind IN ('deposit', 'withdrawal')),
        slug TEXT NOT NULL,
        name TEXT NOT NULL,
        logo_data_url TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT 'Global',
        currency_name TEXT NOT NULL DEFAULT 'US Dollar',
        currency_code TEXT NOT NULL DEFAULT 'USD',
        base_currency TEXT NOT NULL DEFAULT 'USD',
        exchange_rate REAL NOT NULL DEFAULT 1,
        rate_direction TEXT NOT NULL DEFAULT 'base_to_gateway',
        decimal_precision INTEGER NOT NULL DEFAULT 2,
        rate_source TEXT NOT NULL DEFAULT 'manual',
        rate_updated_at TEXT NOT NULL,
        is_default_currency INTEGER NOT NULL DEFAULT 0,
        min_amount REAL NOT NULL DEFAULT 5,
        max_amount REAL NOT NULL DEFAULT 10000,
        fee_fixed_enabled INTEGER NOT NULL DEFAULT 0,
        fee_fixed_amount REAL NOT NULL DEFAULT 0,
        fee_percent_enabled INTEGER NOT NULL DEFAULT 0,
        fee_percent_rate REAL NOT NULL DEFAULT 0,
        fee_direction TEXT NOT NULL DEFAULT 'add',
        instructions_html_safe TEXT NOT NULL DEFAULT '',
        display_order INTEGER NOT NULL DEFAULT 0,
        is_enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(kind, slug)
      );

      CREATE TABLE IF NOT EXISTS finance_gateway_fields (
        id TEXT PRIMARY KEY,
        gateway_id TEXT NOT NULL,
        field_key TEXT NOT NULL,
        field_label TEXT NOT NULL,
        field_type TEXT NOT NULL,
        placeholder TEXT NOT NULL DEFAULT '',
        help_text TEXT NOT NULL DEFAULT '',
        default_value TEXT NOT NULL DEFAULT '',
        options_json TEXT NOT NULL DEFAULT '[]',
        is_required INTEGER NOT NULL DEFAULT 0,
        min_length INTEGER,
        max_length INTEGER,
        min_value REAL,
        max_value REAL,
        accepted_formats TEXT NOT NULL DEFAULT '',
        max_file_bytes INTEGER NOT NULL DEFAULT 5242880,
        display_order INTEGER NOT NULL DEFAULT 0,
        is_enabled INTEGER NOT NULL DEFAULT 1,
        UNIQUE(gateway_id, field_key),
        FOREIGN KEY (gateway_id) REFERENCES finance_gateways(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS finance_requests (
        id TEXT PRIMARY KEY,
        request_type TEXT NOT NULL CHECK(request_type IN ('deposit', 'withdrawal')),
        user_id TEXT NOT NULL,
        gateway_id TEXT NOT NULL,
        gateway_name TEXT NOT NULL,
        currency_code TEXT NOT NULL,
        base_currency TEXT NOT NULL,
        requested_amount_base REAL NOT NULL,
        exchange_rate_snapshot REAL NOT NULL,
        rate_direction_snapshot TEXT NOT NULL,
        converted_amount_gateway REAL NOT NULL,
        fee_fixed_snapshot REAL NOT NULL,
        fee_percent_snapshot REAL NOT NULL,
        total_fee_amount REAL NOT NULL,
        final_amount REAL NOT NULL,
        form_data_json TEXT NOT NULL DEFAULT '{}',
        attachments_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'pending',
        tx_reference TEXT NOT NULL DEFAULT '',
        admin_notes TEXT NOT NULL DEFAULT '',
        idempotency_key TEXT UNIQUE NOT NULL,
        processed_by TEXT,
        processed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wallet_ledger (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        entry_type TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'USD',
        ref_id TEXT NOT NULL DEFAULT '',
        idempotency_key TEXT UNIQUE NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_fin_gw_kind ON finance_gateways(kind, is_enabled, display_order);
      CREATE INDEX IF NOT EXISTS idx_fin_req_user ON finance_requests(user_id, request_type, created_at);
      CREATE INDEX IF NOT EXISTS idx_fin_req_status ON finance_requests(request_type, status, created_at);
      CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON wallet_ledger(user_id, created_at);
    `);
  }

  private hydrateFields(gatewayId: string): GatewayFieldRecord[] {
    const rows = this.db.queryAll(
      'SELECT * FROM finance_gateway_fields WHERE gateway_id = ? ORDER BY display_order ASC, field_key ASC',
      [gatewayId]
    );
    return rows.map((r) => {
      let options: string[] = [];
      try {
        const p = JSON.parse(String(r.options_json || '[]'));
        if (Array.isArray(p)) options = p.map(String);
      } catch {
        options = [];
      }
      return {
        id: String(r.id),
        gateway_id: String(r.gateway_id),
        field_key: String(r.field_key),
        field_label: String(r.field_label),
        field_type: String(r.field_type) as DynamicFieldType,
        placeholder: String(r.placeholder || ''),
        help_text: String(r.help_text || ''),
        default_value: String(r.default_value || ''),
        options,
        is_required: Boolean(r.is_required),
        min_length: r.min_length === null || r.min_length === undefined ? null : Number(r.min_length),
        max_length: r.max_length === null || r.max_length === undefined ? null : Number(r.max_length),
        min_value: r.min_value === null || r.min_value === undefined ? null : Number(r.min_value),
        max_value: r.max_value === null || r.max_value === undefined ? null : Number(r.max_value),
        accepted_formats: String(r.accepted_formats || ''),
        max_file_bytes: Number(r.max_file_bytes || 5 * 1024 * 1024),
        display_order: Number(r.display_order || 0),
        is_enabled: Boolean(r.is_enabled),
      };
    });
  }

  private hydrateGateway(row: Record<string, unknown>): FinanceGatewayRecord {
    const id = String(row.id);
    return {
      id,
      kind: String(row.kind) as GatewayKind,
      slug: String(row.slug),
      name: String(row.name),
      logo_data_url: String(row.logo_data_url || ''),
      country: String(row.country || 'Global'),
      currency_name: String(row.currency_name || 'US Dollar'),
      currency_code: String(row.currency_code || 'USD'),
      base_currency: String(row.base_currency || 'USD'),
      exchange_rate: Number(row.exchange_rate || 1),
      rate_direction: (String(row.rate_direction || 'base_to_gateway') as RateDirection),
      decimal_precision: Number(row.decimal_precision ?? 2),
      rate_source: row.rate_source === 'api' ? 'api' : 'manual',
      rate_updated_at: String(row.rate_updated_at || row.updated_at),
      is_default_currency: Boolean(row.is_default_currency),
      min_amount: Number(row.min_amount ?? 5),
      max_amount: Number(row.max_amount ?? 10000),
      fee_fixed_enabled: Boolean(row.fee_fixed_enabled),
      fee_fixed_amount: Number(row.fee_fixed_amount ?? 0),
      fee_percent_enabled: Boolean(row.fee_percent_enabled),
      fee_percent_rate: Number(row.fee_percent_rate ?? 0),
      fee_direction: row.fee_direction === 'deduct' ? 'deduct' : 'add',
      instructions_html_safe: String(row.instructions_html_safe || ''),
      display_order: Number(row.display_order ?? 0),
      is_enabled: Boolean(row.is_enabled),
      fields: this.hydrateFields(id),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  listGateways(kind?: GatewayKind, onlyEnabled = false): FinanceGatewayRecord[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (kind) {
      clauses.push('kind = ?');
      params.push(kind);
    }
    if (onlyEnabled) {
      clauses.push('is_enabled = 1');
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db.queryAll(
      `SELECT * FROM finance_gateways ${where} ORDER BY display_order ASC, name ASC`,
      params
    );
    return rows.map((r) => this.hydrateGateway(r));
  }

  getGatewayById(id: string): FinanceGatewayRecord | null {
    const row = this.db.queryOne('SELECT * FROM finance_gateways WHERE id = ? LIMIT 1', [id]);
    return row ? this.hydrateGateway(row) : null;
  }

  upsertGateway(
    payload: Partial<FinanceGatewayRecord> & { kind: GatewayKind; name: string },
    adminUserId: string
  ): FinanceGatewayRecord {
    const kind: GatewayKind = payload.kind === 'withdrawal' ? 'withdrawal' : 'deposit';
    const name = String(payload.name || '').trim().slice(0, 120);
    if (!name) throw new Error('Gateway name is required.');

    const existing = payload.id ? this.getGatewayById(payload.id) : null;
    const id = existing ? existing.id : makeId(kind === 'deposit' ? 'dgw' : 'wgw');
    const slug = (payload.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || id;

    const logoDataUrl = String(payload.logo_data_url ?? existing?.logo_data_url ?? '').trim();
    if (logoDataUrl && !ALLOWED_SAFE_URL_RE.test(logoDataUrl)) {
      throw new Error('Gateway logo must be a valid https:// URL, relative path, or base64 image.');
    }

    const rate = Number(payload.exchange_rate ?? existing?.exchange_rate ?? 1);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error('Exchange rate must be a positive number.');
    }

    const minAmount = Math.max(0, Number(payload.min_amount ?? existing?.min_amount ?? 5));
    const maxAmount = Math.max(minAmount, Number(payload.max_amount ?? existing?.max_amount ?? 10000));
    const safeHtml = sanitizeRichHtml(String(payload.instructions_html_safe ?? existing?.instructions_html_safe ?? ''));
    const now = new Date().toISOString();
    const rateChanged = !existing || existing.exchange_rate !== rate || existing.rate_direction !== (payload.rate_direction ?? existing.rate_direction);

    this.db.execRaw('BEGIN');
    try {
      this.db.runStmt(
        `INSERT OR REPLACE INTO finance_gateways (
          id, kind, slug, name, logo_data_url, country, currency_name, currency_code,
          base_currency, exchange_rate, rate_direction, decimal_precision, rate_source,
          rate_updated_at, is_default_currency, min_amount, max_amount,
          fee_fixed_enabled, fee_fixed_amount, fee_percent_enabled, fee_percent_rate,
          fee_direction, instructions_html_safe, display_order, is_enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          kind,
          slug,
          name,
          logoDataUrl.slice(0, 300_000),
          String(payload.country ?? existing?.country ?? 'Global').trim().slice(0, 80),
          String(payload.currency_name ?? existing?.currency_name ?? 'US Dollar').trim().slice(0, 60),
          String(payload.currency_code ?? existing?.currency_code ?? 'USD').trim().toUpperCase().slice(0, 12),
          String(payload.base_currency ?? existing?.base_currency ?? 'USD').trim().toUpperCase().slice(0, 12),
          rate,
          payload.rate_direction === 'gateway_to_base' ? 'gateway_to_base' : 'base_to_gateway',
          Math.min(8, Math.max(0, Math.floor(Number(payload.decimal_precision ?? existing?.decimal_precision ?? 2)))),
          payload.rate_source === 'api' ? 'api' : 'manual',
          rateChanged ? now : existing?.rate_updated_at || now,
          payload.is_default_currency ? 1 : 0,
          minAmount,
          maxAmount,
          payload.fee_fixed_enabled ? 1 : 0,
          Math.max(0, Number(payload.fee_fixed_amount ?? existing?.fee_fixed_amount ?? 0)),
          payload.fee_percent_enabled ? 1 : 0,
          Math.min(100, Math.max(0, Number(payload.fee_percent_rate ?? existing?.fee_percent_rate ?? 0))),
          payload.fee_direction === 'deduct' ? 'deduct' : 'add',
          safeHtml,
          Number.isFinite(Number(payload.display_order)) ? Number(payload.display_order) : existing?.display_order ?? 0,
          payload.is_enabled === false ? 0 : 1,
          existing?.created_at || now,
          now,
        ]
      );

      if (Array.isArray(payload.fields)) {
        this.db.runStmt('DELETE FROM finance_gateway_fields WHERE gateway_id = ?', [id]);
        payload.fields.forEach((f, idx) => {
          const cleanKey = String(f.field_key || f.field_label || `field_${idx}`)
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 60) || `field_${idx}`;
          const fid = makeId('gfld');
          this.db.runStmt(
            `INSERT INTO finance_gateway_fields (
              id, gateway_id, field_key, field_label, field_type, placeholder, help_text,
              default_value, options_json, is_required, min_length, max_length,
              min_value, max_value, accepted_formats, max_file_bytes, display_order, is_enabled
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              fid,
              id,
              cleanKey,
              String(f.field_label || cleanKey).trim().slice(0, 120),
              String(f.field_type || 'text').trim().slice(0, 40),
              String(f.placeholder || '').trim().slice(0, 160),
              String(f.help_text || '').trim().slice(0, 240),
              String(f.default_value || '').trim().slice(0, 240),
              JSON.stringify(Array.isArray(f.options) ? f.options.map((o) => String(o).trim()).filter(Boolean) : []),
              f.is_required ? 1 : 0,
              f.min_length === null || f.min_length === undefined || String(f.min_length) === '' ? null : Number(f.min_length),
              f.max_length === null || f.max_length === undefined || String(f.max_length) === '' ? null : Number(f.max_length),
              f.min_value === null || f.min_value === undefined || String(f.min_value) === '' ? null : Number(f.min_value),
              f.max_value === null || f.max_value === undefined || String(f.max_value) === '' ? null : Number(f.max_value),
              String(f.accepted_formats || '').trim().slice(0, 160),
              Math.max(1024, Math.min(25 * 1024 * 1024, Number(f.max_file_bytes || 5 * 1024 * 1024))),
              Number.isFinite(Number(f.display_order)) ? Number(f.display_order) : idx,
              f.is_enabled === false ? 0 : 1,
            ]
          );
        });
      }

      this.db.insertAuditStmt(adminUserId, existing ? 'update_finance_gateway' : 'create_finance_gateway', 'finance_gateway', id, {
        kind,
        name,
        currency_code: payload.currency_code ?? existing?.currency_code ?? 'USD',
        exchange_rate: rate,
        fields_count: payload.fields?.length ?? existing?.fields.length ?? 0,
      });
      this.db.execRaw('COMMIT');
      this.db.persistSqlJs();
      return this.getGatewayById(id)!;
    } catch (err) {
      this.db.execRaw('ROLLBACK');
      throw err;
    }
  }

  deleteGateway(gatewayId: string, adminUserId: string): boolean {
    const inUse = this.db.queryOne('SELECT id FROM finance_requests WHERE gateway_id = ? LIMIT 1', [gatewayId]);
    if (inUse) {
      // Preserve historical integrity by disabling instead of deleting referenced gateways
      this.db.runStmt('UPDATE finance_gateways SET is_enabled = 0, updated_at = ? WHERE id = ?', [
        new Date().toISOString(),
        gatewayId,
      ]);
      this.db.insertAuditStmt(adminUserId, 'disable_finance_gateway', 'finance_gateway', gatewayId, { reason: 'has_history' });
      this.db.persistSqlJs();
      return true;
    }
    this.db.runStmt('DELETE FROM finance_gateway_fields WHERE gateway_id = ?', [gatewayId]);
    const deleted = this.db.runStmt('DELETE FROM finance_gateways WHERE id = ?', [gatewayId]);
    if (deleted > 0) {
      this.db.insertAuditStmt(adminUserId, 'delete_finance_gateway', 'finance_gateway', gatewayId, {});
      this.db.persistSqlJs();
    }
    return deleted > 0;
  }

  getWalletBalanceCents(userId: string): {
    available_cents: number;
    total_deposited_cents: number;
    total_withdrawn_cents: number;
    pending_withdrawal_cents: number;
  } {
    const available = Number(
      this.db.queryOne('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM wallet_ledger WHERE user_id = ?', [userId])?.s ?? 0
    );
    const deposited = Number(
      this.db.queryOne("SELECT COALESCE(SUM(amount_cents), 0) AS s FROM wallet_ledger WHERE user_id = ? AND entry_type = 'deposit'", [userId])?.s ?? 0
    );
    const withdrawn = Number(
      this.db.queryOne(
        "SELECT COALESCE(SUM(ABS(amount_cents)), 0) AS s FROM wallet_ledger WHERE user_id = ? AND entry_type = 'withdrawal'",
        [userId]
      )?.s ?? 0
    );
    const pendingW = Number(
      this.db.queryOne(
        "SELECT COALESCE(SUM(ROUND(requested_amount_base * 100)), 0) AS s FROM finance_requests WHERE user_id = ? AND request_type = 'withdrawal' AND status IN ('pending', 'processing')",
        [userId]
      )?.s ?? 0
    );
    return {
      available_cents: available,
      total_deposited_cents: deposited,
      total_withdrawn_cents: withdrawn,
      pending_withdrawal_cents: pendingW,
    };
  }

  private validateDynamicFields(
    fields: GatewayFieldRecord[],
    rawData: Record<string, unknown>,
    rawAttachments: { field_key: string; file_name: string; mime_type: string; size_bytes: number; data_url: string }[]
  ): { cleanData: Record<string, string>; cleanAttachments: FinanceRequestRecord['attachments'] } {
    const cleanData: Record<string, string> = {};
    const cleanAttachments: FinanceRequestRecord['attachments'] = [];
    const attByKey = new Map(rawAttachments.map((a) => [String(a.field_key || ''), a]));

    for (const f of fields) {
      if (!f.is_enabled) continue;
      const isFileType = f.field_type === 'file' || f.field_type === 'image' || f.field_type === 'screenshot';
      if (isFileType) {
        const att = attByKey.get(f.field_key);
        if (!att || !att.data_url) {
          if (f.is_required) throw new Error(`Required upload missing: "${f.field_label}".`);
          continue;
        }
        const dataUrlMatch = SAFE_ATTACHMENT_DATA_URL_RE.exec(String(att.data_url || '').trim());
        if (!dataUrlMatch) {
          throw new Error(`Invalid or unsupported file payload for "${f.field_label}". Allowed data types: PNG, JPG, WebP, GIF, PDF, TXT, CSV.`);
        }
        const detectedMime = dataUrlMatch[1].toLowerCase();
        if (f.field_type === 'image' || f.field_type === 'screenshot') {
          if (!detectedMime.startsWith('image/')) {
            throw new Error(`"${f.field_label}" requires an image file (PNG, JPG, WebP, or GIF).`);
          }
        }
        const maxAllowed = Math.max(1024, Math.min(20 * 1024 * 1024, Number(f.max_file_bytes || 5 * 1024 * 1024)));
        const rawBytes = Math.max(Number(att.size_bytes || 0), Math.floor(((att.data_url.length - att.data_url.indexOf(',') - 1) * 3) / 4));
        if (rawBytes > maxAllowed) {
          throw new Error(`File "${att.file_name}" exceeds max allowed size (${Math.round(maxAllowed / (1024 * 1024)) || 1} MB) for "${f.field_label}".`);
        }
        if (f.accepted_formats) {
          const allowed = f.accepted_formats.split(',').map((s) => s.trim().toLowerCase().replace(/^\./, '')).filter(Boolean);
          const ext = att.file_name.includes('.') ? att.file_name.split('.').pop()!.toLowerCase() : '';
          if (allowed.length > 0 && (!ext || !allowed.includes(ext))) {
            throw new Error(`File format ".${ext || 'unknown'}" is not permitted for "${f.field_label}". Allowed: ${allowed.join(', ')}.`);
          }
          if (ext && SAFE_MIME_BY_EXT[ext] && !SAFE_MIME_BY_EXT[ext].includes(detectedMime)) {
            throw new Error(`File content type (${detectedMime}) does not match extension ".${ext}" for "${f.field_label}".`);
          }
        }
        cleanAttachments.push({
          field_key: f.field_key,
          field_label: f.field_label,
          file_name: String(att.file_name || 'upload').replace(/[^\w.-]/g, '_').slice(0, 120),
          mime_type: detectedMime.slice(0, 80),
          size_bytes: rawBytes,
          data_url: String(att.data_url).slice(0, 7_000_000),
        });
        continue;
      }

      const rawVal = rawData[f.field_key];
      const val = rawVal === undefined || rawVal === null ? '' : String(rawVal).trim();
      if (!val) {
        if (f.is_required) throw new Error(`Required field missing: "${f.field_label}".`);
        continue;
      }
      if (f.min_length !== null && val.length < f.min_length) {
        throw new Error(`"${f.field_label}" must be at least ${f.min_length} characters.`);
      }
      if (f.max_length !== null && val.length > f.max_length) {
        throw new Error(`"${f.field_label}" must be at most ${f.max_length} characters.`);
      }
      if (f.field_type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        throw new Error(`"${f.field_label}" must be a valid email address.`);
      }
      if (f.field_type === 'url' && !/^https?:\/\//i.test(val)) {
        throw new Error(`"${f.field_label}" must be a valid http(s) URL.`);
      }
      if (f.field_type === 'number') {
        const n = Number(val);
        if (!Number.isFinite(n)) throw new Error(`"${f.field_label}" must be a valid number.`);
        if (f.min_value !== null && n < f.min_value) throw new Error(`"${f.field_label}" must be at least ${f.min_value}.`);
        if (f.max_value !== null && n > f.max_value) throw new Error(`"${f.field_label}" must be at most ${f.max_value}.`);
      }
      if ((f.field_type === 'select' || f.field_type === 'radio') && f.options.length > 0 && !f.options.includes(val)) {
        throw new Error(`Invalid option selected for "${f.field_label}".`);
      }
      cleanData[f.field_key] = val.slice(0, 2000);
    }

    return { cleanData, cleanAttachments };
  }

  submitRequest(
    userId: string,
    input: {
      request_type: GatewayKind;
      gateway_id: string;
      amount_base: number;
      form_data?: Record<string, unknown>;
      attachments?: { field_key: string; file_name: string; mime_type: string; size_bytes: number; data_url: string }[];
      idempotency_key?: string;
    }
  ): FinanceRequestRecord {
    const gateway = this.getGatewayById(input.gateway_id);
    if (!gateway || !gateway.is_enabled || gateway.kind !== input.request_type) {
      throw new Error(`Selected ${input.request_type} gateway is not available.`);
    }
    const amount = Number(input.amount_base);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Requested amount must be greater than zero.');
    }
    if (amount < gateway.min_amount) {
      throw new Error(`Amount is below minimum limit (${gateway.min_amount} ${gateway.base_currency}).`);
    }
    if (amount > gateway.max_amount) {
      throw new Error(`Amount exceeds maximum limit (${gateway.max_amount} ${gateway.base_currency}).`);
    }

    const idemKey = String(input.idempotency_key || makeId('idem')).trim().slice(0, 120);
    const existingByIdem = this.db.queryOne('SELECT * FROM finance_requests WHERE idempotency_key = ? LIMIT 1', [idemKey]);
    if (existingByIdem) {
      if (String(existingByIdem.user_id) !== userId) {
        throw new Error('Idempotency key conflicts with an existing request.');
      }
      return this.hydrateRequest(existingByIdem);
    }

    const { cleanData, cleanAttachments } = this.validateDynamicFields(
      gateway.fields,
      input.form_data || {},
      Array.isArray(input.attachments) ? input.attachments : []
    );

    const calc = calculateGatewayAmount(gateway, amount);
    const amountCents = Math.round(amount * 100);
    const id = makeId(input.request_type === 'deposit' ? 'dep' : 'wdr');
    const now = new Date().toISOString();

    this.db.execRaw('BEGIN');
    try {
      // Atomic balance reservation on withdrawal to prevent double spending
      if (input.request_type === 'withdrawal') {
        const balance = this.getWalletBalanceCents(userId).available_cents;
        if (balance < amountCents) {
          throw new Error(
            `Insufficient wallet balance. Available: ${(balance / 100).toFixed(2)} ${gateway.base_currency}, Requested: ${amount.toFixed(2)} ${gateway.base_currency}.`
          );
        }
        this.db.runStmt(
          `INSERT INTO wallet_ledger (id, user_id, entry_type, amount_cents, currency, ref_id, idempotency_key, notes, created_at)
           VALUES (?, ?, 'withdrawal', ?, ?, ?, ?, ?, ?)`,
          [
            makeId('wlg'),
            userId,
            -amountCents,
            gateway.base_currency,
            id,
            `hold_${idemKey}`,
            `Withdrawal reservation via ${gateway.name}`,
            now,
          ]
        );
      }

      this.db.runStmt(
        `INSERT INTO finance_requests (
          id, request_type, user_id, gateway_id, gateway_name, currency_code, base_currency,
          requested_amount_base, exchange_rate_snapshot, rate_direction_snapshot,
          converted_amount_gateway, fee_fixed_snapshot, fee_percent_snapshot, total_fee_amount,
          final_amount, form_data_json, attachments_json, status, tx_reference, admin_notes,
          idempotency_key, processed_by, processed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, NULL, NULL, ?, ?)`,
        [
          id,
          input.request_type,
          userId,
          gateway.id,
          gateway.name,
          gateway.currency_code,
          gateway.base_currency,
          calc.requested_amount_base,
          calc.exchange_rate,
          calc.rate_direction,
          calc.converted_amount_gateway,
          calc.fee_fixed_amount,
          calc.fee_percent_rate,
          calc.total_fee_amount_gateway,
          calc.final_amount_gateway,
          JSON.stringify(cleanData),
          JSON.stringify(cleanAttachments),
          idemKey,
          now,
          now,
        ]
      );
      this.db.execRaw('COMMIT');
      this.db.persistSqlJs();
      return this.getRequestById(id)!;
    } catch (err) {
      this.db.execRaw('ROLLBACK');
      throw err;
    }
  }

  private hydrateRequest(r: Record<string, unknown>): FinanceRequestRecord {
    let formData: Record<string, string> = {};
    let attachments: FinanceRequestRecord['attachments'] = [];
    try {
      const p = JSON.parse(String(r.form_data_json || '{}'));
      if (p && typeof p === 'object') formData = p as Record<string, string>;
    } catch {
      formData = {};
    }
    try {
      const p = JSON.parse(String(r.attachments_json || '[]'));
      if (Array.isArray(p)) attachments = p as FinanceRequestRecord['attachments'];
    } catch {
      attachments = [];
    }
    return {
      id: String(r.id),
      request_type: String(r.request_type) as GatewayKind,
      user_id: String(r.user_id),
      user_email: r.user_email ? String(r.user_email) : undefined,
      user_name: r.user_name ? String(r.user_name) : undefined,
      gateway_id: String(r.gateway_id),
      gateway_name: String(r.gateway_name),
      currency_code: String(r.currency_code),
      base_currency: String(r.base_currency),
      requested_amount_base: Number(r.requested_amount_base),
      exchange_rate_snapshot: Number(r.exchange_rate_snapshot),
      rate_direction_snapshot: String(r.rate_direction_snapshot) as RateDirection,
      converted_amount_gateway: Number(r.converted_amount_gateway),
      fee_fixed_snapshot: Number(r.fee_fixed_snapshot),
      fee_percent_snapshot: Number(r.fee_percent_snapshot),
      total_fee_amount: Number(r.total_fee_amount),
      final_amount: Number(r.final_amount),
      form_data: formData,
      attachments,
      status: String(r.status) as FinanceRequestRecord['status'],
      tx_reference: String(r.tx_reference || ''),
      admin_notes: String(r.admin_notes || ''),
      idempotency_key: String(r.idempotency_key),
      processed_by: r.processed_by ? String(r.processed_by) : null,
      processed_at: r.processed_at ? String(r.processed_at) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }

  getRequestById(id: string): FinanceRequestRecord | null {
    const r = this.db.queryOne(
      `SELECT fr.*, u.email AS user_email, u.full_name AS user_name
       FROM finance_requests fr LEFT JOIN users u ON u.id = fr.user_id
       WHERE fr.id = ? LIMIT 1`,
      [id]
    );
    return r ? this.hydrateRequest(r) : null;
  }

  listRequestsForUser(userId: string, kind?: GatewayKind): FinanceRequestRecord[] {
    const sql = kind
      ? 'SELECT * FROM finance_requests WHERE user_id = ? AND request_type = ? ORDER BY created_at DESC LIMIT 100'
      : 'SELECT * FROM finance_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 100';
    return this.db.queryAll(sql, kind ? [userId, kind] : [userId]).map((r) => this.hydrateRequest(r));
  }

  listRequestsAdmin(kind?: GatewayKind, status?: string): FinanceRequestRecord[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (kind) {
      clauses.push('fr.request_type = ?');
      params.push(kind);
    }
    if (status && status !== 'all') {
      clauses.push('fr.status = ?');
      params.push(status);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.db
      .queryAll(
        `SELECT fr.*, u.email AS user_email, u.full_name AS user_name
         FROM finance_requests fr LEFT JOIN users u ON u.id = fr.user_id
         ${where}
         ORDER BY fr.created_at DESC LIMIT 300`,
        params
      )
      .map((r) => this.hydrateRequest(r));
  }

  processRequestAdmin(
    requestId: string,
    action: 'processing' | 'approve' | 'paid' | 'reject',
    adminUserId: string,
    opts?: { tx_reference?: string; admin_notes?: string }
  ): FinanceRequestRecord {
    const req = this.getRequestById(requestId);
    if (!req) throw new Error('Request not found.');
    if (req.status === 'paid' || req.status === 'rejected') {
      throw new Error(`Request is already finalized as "${req.status}".`);
    }
    if (req.status === 'approved' && !(req.request_type === 'withdrawal' && action === 'paid')) {
      throw new Error(`Request is already finalized as "${req.status}".`);
    }

    const now = new Date().toISOString();
    const txRef = String(opts?.tx_reference || req.tx_reference || '').trim().slice(0, 140);
    const notes = String(opts?.admin_notes || req.admin_notes || '').trim().slice(0, 500);
    const amountCents = Math.round(req.requested_amount_base * 100);

    const nextStatus: FinanceRequestRecord['status'] =
      action === 'processing'
        ? 'processing'
        : action === 'reject'
        ? 'rejected'
        : action === 'paid'
        ? 'paid'
        : 'approved';

    this.db.execRaw('BEGIN');
    try {
      if (req.request_type === 'deposit' && (nextStatus === 'approved' || nextStatus === 'paid')) {
        this.db.runStmt(
          `INSERT OR IGNORE INTO wallet_ledger (id, user_id, entry_type, amount_cents, currency, ref_id, idempotency_key, notes, created_at)
           VALUES (?, ?, 'deposit', ?, ?, ?, ?, ?, ?)`,
          [
            makeId('wlg'),
            req.user_id,
            amountCents,
            req.base_currency,
            req.id,
            `dep_credit_${req.id}`,
            `Approved deposit via ${req.gateway_name}${txRef ? ` (Ref: ${txRef})` : ''}`,
            now,
          ]
        );
      }

      if (req.request_type === 'withdrawal' && nextStatus === 'rejected') {
        // Restore reserved wallet balance atomically on rejection
        this.db.runStmt(
          `INSERT OR IGNORE INTO wallet_ledger (id, user_id, entry_type, amount_cents, currency, ref_id, idempotency_key, notes, created_at)
           VALUES (?, ?, 'withdrawal_refund', ?, ?, ?, ?, ?, ?)`,
          [
            makeId('wlg'),
            req.user_id,
            amountCents,
            req.base_currency,
            req.id,
            `wdr_refund_${req.id}`,
            `Rejected withdrawal refunded (${req.gateway_name})`,
            now,
          ]
        );
      }

      this.db.runStmt(
        `UPDATE finance_requests
         SET status = ?, tx_reference = ?, admin_notes = ?, processed_by = ?, processed_at = ?, updated_at = ?
         WHERE id = ?`,
        [nextStatus, txRef, notes, adminUserId, now, now, req.id]
      );
      this.db.createNotificationInternal?.(
        req.user_id,
        `${req.request_type === 'deposit' ? 'Deposit' : 'Withdrawal'} ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)}`,
        `Your ${req.request_type} request (${req.requested_amount_base} ${req.base_currency} via ${req.gateway_name}) is now "${nextStatus}"${txRef ? ` — Ref: ${txRef}` : ''}.${notes ? ` Note: ${notes}` : ''}`,
        'billing'
      );
      this.db.insertAuditStmt(adminUserId, `finance_request_${action}`, 'finance_request', req.id, {
        request_type: req.request_type,
        next_status: nextStatus,
        tx_reference: txRef,
        amount_base: req.requested_amount_base,
      });
      this.db.execRaw('COMMIT');
      this.db.persistSqlJs();
      return this.getRequestById(req.id)!;
    } catch (err) {
      this.db.execRaw('ROLLBACK');
      throw err;
    }
  }
}
