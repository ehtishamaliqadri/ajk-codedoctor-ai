/**
 * AJK CodeDoctor AI — Centralized Branding, Logo & Icon Management Service
 * Validates uploaded SVG/PNG/ICO/JPEG/WebP data URLs safely (no active SVG scripts)
 * and serves unified branding assets to the website, dashboards, reports, invoices, emails & desktop app.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';

export const BRANDING_SLOTS = [
  'website_logo_light',
  'website_logo_dark',
  'favicon',
  'desktop_icon',
  'dashboard_logo',
  'invoice_logo',
  'email_header_logo',
  'og_image',
] as const;

export type BrandingSlotKey = (typeof BRANDING_SLOTS)[number];

export interface BrandingSlotInfo {
  slot_key: BrandingSlotKey;
  label: string;
  recommended_size: string;
  mime_type: string;
  data_url: string;
  is_custom: boolean;
  public_url: string;
  updated_at: string;
}

export interface BrandingPublicBundle {
  brand_name: string;
  tagline: string;
  footer_copyright: string;
  primary_accent_hex: string;
  slots: Record<BrandingSlotKey, BrandingSlotInfo>;
}

const SLOT_METADATA: Record<BrandingSlotKey, { label: string; recommended_size: string; fallbackFile: string; fallbackMime: string }> = {
  website_logo_light: {
    label: 'Website Header Logo (Light Mode)',
    recommended_size: '240x52 px SVG or PNG',
    fallbackFile: 'public/brand/logo-light.svg',
    fallbackMime: 'image/svg+xml',
  },
  website_logo_dark: {
    label: 'Website Header Logo (Dark Mode)',
    recommended_size: '240x52 px SVG or PNG',
    fallbackFile: 'public/brand/logo-dark.svg',
    fallbackMime: 'image/svg+xml',
  },
  favicon: {
    label: 'Browser Favicon',
    recommended_size: '32x32 / 64x64 ICO or PNG',
    fallbackFile: 'build/icon.ico',
    fallbackMime: 'image/x-icon',
  },
  desktop_icon: {
    label: 'Desktop App Icon',
    recommended_size: '512x512 px PNG or SVG',
    fallbackFile: 'build/icon.png',
    fallbackMime: 'image/png',
  },
  dashboard_logo: {
    label: 'User & Admin Dashboard Logo',
    recommended_size: '240x52 px SVG or PNG',
    fallbackFile: 'public/brand/logo-light.svg',
    fallbackMime: 'image/svg+xml',
  },
  invoice_logo: {
    label: 'Invoices & Security Report Header Logo',
    recommended_size: '240x52 px SVG or PNG',
    fallbackFile: 'public/brand/logo-light.svg',
    fallbackMime: 'image/svg+xml',
  },
  email_header_logo: {
    label: 'Email Header Logo',
    recommended_size: '240x52 px PNG',
    fallbackFile: 'public/brand/logo-light.svg',
    fallbackMime: 'image/svg+xml',
  },
  og_image: {
    label: 'Social Share / OpenGraph Banner',
    recommended_size: '1200x630 px PNG or SVG',
    fallbackFile: 'public/brand/og-share-card.svg',
    fallbackMime: 'image/svg+xml',
  },
};

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

export function validateBrandImageDataUrl(dataUrl: string, maxBytes = 2 * 1024 * 1024): { ok: true; mime: string; cleanDataUrl: string } | { ok: false; error: string } {
  const trimmed = dataUrl.trim();
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'Image must be a valid base64 data URL (PNG, SVG, JPG, WebP, or ICO).' };
  }
  const mime = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME.has(mime)) {
    return { ok: false, error: `Unsupported image format "${mime}". Allowed: PNG, SVG, JPG, WebP, ICO.` };
  }
  const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buf.byteLength === 0 || buf.byteLength > maxBytes) {
    return { ok: false, error: `Image file size must be between 1 byte and ${Math.round(maxBytes / 1024)} KB.` };
  }

  // Block embedded XSS scripts inside SVG uploads
  if (mime === 'image/svg+xml') {
    const svgText = buf.toString('utf8');
    if (/<script\b|javascript:|onload\s*=|onerror\s*=|<foreignObject/i.test(svgText)) {
      return { ok: false, error: 'SVG upload rejected: active scripts or inline event handlers are prohibited.' };
    }
    if (!/<svg\b/i.test(svgText)) {
      return { ok: false, error: 'Invalid SVG document.' };
    }
  }

  return { ok: true, mime, cleanDataUrl: `data:${mime};base64,${buf.toString('base64')}` };
}

export function decodeDataUrlBuffer(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  return {
    mime: match[1].toLowerCase(),
    buffer: Buffer.from(match[2], 'base64'),
  };
}

export function getFallbackSlotAsset(slotKey: BrandingSlotKey, rootDir = process.cwd()): { mime: string; buffer: Buffer } {
  const meta = SLOT_METADATA[slotKey];
  const candidate = path.resolve(rootDir, meta.fallbackFile);
  if (fs.existsSync(candidate)) {
    return {
      mime: meta.fallbackMime,
      buffer: fs.readFileSync(candidate),
    };
  }
  // Minimal deterministic inline fallback SVG so asset endpoint never returns broken 404
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 40" width="180" height="40"><rect width="36" height="36" x="2" y="2" rx="8" fill="#0F172A"/><path d="M20 9L28 12.5V19.5C28 24.4 24.5 28.4 20 30C15.5 28.4 12 24.4 12 19.5V12.5L20 9Z" fill="#2563EB"/><text x="46" y="25" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="#0F172A">AJK CodeDoctor AI</text></svg>`;
  return {
    mime: 'image/svg+xml',
    buffer: Buffer.from(svg, 'utf8'),
  };
}

export function getSlotMetadata(slotKey: BrandingSlotKey) {
  return SLOT_METADATA[slotKey];
}
