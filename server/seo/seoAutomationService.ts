/**
 * AJK CodeDoctor AI — Automated Sitemap (1-min refresh), robots.txt, llm.xml & llms.txt Service
 * Refreshes sitemap only when public canonical content hash changes, logs real timestamps,
 * and exposes honest AI crawler discovery manifests without fabricating ranking factors.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import { PUBLIC_PAGES } from '../../src/seo/siteCatalog.ts';
import {
  buildRobotsTxt,
  buildSitemapXml,
  type SeoGlobalSettings,
  type SeoPageOverride,
} from '../../src/seo/schemaBuilder.ts';
import type { SeoSqliteStore } from './seoStore.ts';

export interface SitemapAutomationStatus {
  sitemap_enabled: boolean;
  auto_refresh_enabled: boolean;
  refresh_interval_ms: number;
  last_checked_at: string | null;
  last_generated_at: string | null;
  last_trigger: string;
  url_count: number;
  content_hash: string;
  refresh_count: number;
  llm_xml_enabled: boolean;
  llms_txt_enabled: boolean;
  llm_xml_note: string;
}

const escapeXml = (str: string) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export function buildLlmXmlManifest(
  baseOrigin: string,
  settings: SeoGlobalSettings,
  overrides: SeoPageOverride[],
  note?: string
): string {
  const cleanOrigin = (settings.canonical_base_url || baseOrigin).replace(/\/+$/, '');
  const overrideMap = new Map(overrides.map((o) => [o.path, o]));
  const pages = PUBLIC_PAGES.filter((p) => {
    const ov = overrideMap.get(p.path);
    const noindex =
      Boolean(p.excludeFromSitemap) ||
      (ov?.robots_directive ? ov.robots_directive.startsWith('noindex') : false);
    return !noindex && !p.path.startsWith('/workbench') && p.path !== '/login' && p.path !== '/register';
  });

  const entries = pages
    .map((p) => {
      const ov = overrideMap.get(p.path);
      const url = `${cleanOrigin}${p.path === '/' ? '/' : p.path}`;
      const title = ov?.custom_title || p.title;
      const desc = ov?.custom_description || p.description;
      return `  <resource>\n    <url>${escapeXml(url)}</url>\n    <title>${escapeXml(title)}</title>\n    <description>${escapeXml(desc)}</description>\n  </resource>`;
    })
    .join('\n');

  const disclaimer =
    note?.trim() ||
    'Site-specific AI discovery manifest generated from public canonical pages. Note: llm.xml is not a universal search ranking standard; core indexing follows robots.txt, sitemap.xml, and crawlable HTML.';

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<ai-discovery version="1.0">',
    '  <site>',
    `    <name>${escapeXml(settings.site_name || 'AJK CodeDoctor AI')}</name>`,
    `    <url>${escapeXml(cleanOrigin)}/</url>`,
    '    <creator>Ehtisham Ali Qadri</creator>',
    `    <generated_at>${escapeXml(new Date().toISOString())}</generated_at>`,
    `    <note>${escapeXml(disclaimer)}</note>`,
    '  </site>',
    '  <resources>',
    entries,
    '  </resources>',
    '</ai-discovery>',
    '',
  ].join('\n');
}

export function buildLlmsTxt(
  baseOrigin: string,
  settings: SeoGlobalSettings,
  overrides: SeoPageOverride[]
): string {
  const cleanOrigin = (settings.canonical_base_url || baseOrigin).replace(/\/+$/, '');
  const overrideMap = new Map(overrides.map((o) => [o.path, o]));
  const pages = PUBLIC_PAGES.filter((p) => {
    const ov = overrideMap.get(p.path);
    const noindex =
      Boolean(p.excludeFromSitemap) ||
      (ov?.robots_directive ? ov.robots_directive.startsWith('noindex') : false);
    return !noindex && !p.path.startsWith('/workbench') && p.path !== '/login' && p.path !== '/register';
  });

  const lines = [
    `# ${settings.site_name || 'AJK CodeDoctor AI'}`,
    '',
    '> Developer By: Ehtisham Ali Qadri. Deterministic source code auditing, website security scanning, SEO/AEO/GEO intelligence, and AI visibility diagnostics.',
    '',
    '## Note',
    'This summary mirrors real public canonical pages only. No private routes, admin paths, or unverified claims are included.',
    '',
    '## Public Pages',
    ...pages.map((p) => {
      const ov = overrideMap.get(p.path);
      const url = `${cleanOrigin}${p.path === '/' ? '/' : p.path}`;
      return `- [${p.navLabel}](${url}): ${ov?.custom_description || p.description}`;
    }),
    '',
  ];
  return lines.join('\n');
}

export class SeoAutomationService {
  private readonly seoStore: SeoSqliteStore;
  private cachedSitemapXml = '';
  private status: SitemapAutomationStatus = {
    sitemap_enabled: true,
    auto_refresh_enabled: process.env.SITEMAP_AUTO_REFRESH_ENABLED !== 'false',
    refresh_interval_ms: 60_000,
    last_checked_at: null,
    last_generated_at: null,
    last_trigger: 'startup',
    url_count: 0,
    content_hash: '',
    refresh_count: 0,
    llm_xml_enabled: true,
    llms_txt_enabled: true,
    llm_xml_note:
      'Site-specific AI discovery manifest generated from public canonical pages. Not a universal search ranking standard.',
  };

  constructor(seoStore: SeoSqliteStore) {
    this.seoStore = seoStore;
    const saved = seoStore.getAutomationState();
    if (saved) {
      this.status = {
        ...this.status,
        auto_refresh_enabled: saved.auto_refresh_enabled,
        llm_xml_enabled: saved.llm_xml_enabled,
        llms_txt_enabled: saved.llms_txt_enabled,
        llm_xml_note: saved.llm_xml_note || this.status.llm_xml_note,
        last_checked_at: saved.last_checked_at,
        last_generated_at: saved.last_generated_at,
        last_trigger: saved.last_trigger,
        url_count: saved.url_count,
        content_hash: saved.content_hash,
        refresh_count: saved.refresh_count,
      };
    }
  }

  private persistStatus(): void {
    try {
      this.seoStore.saveAutomationState({
        auto_refresh_enabled: this.status.auto_refresh_enabled,
        llm_xml_enabled: this.status.llm_xml_enabled,
        llms_txt_enabled: this.status.llms_txt_enabled,
        llm_xml_note: this.status.llm_xml_note,
        last_checked_at: this.status.last_checked_at,
        last_generated_at: this.status.last_generated_at,
        last_trigger: this.status.last_trigger,
        url_count: this.status.url_count,
        content_hash: this.status.content_hash,
        refresh_count: this.status.refresh_count,
      });
    } catch {
      // Non-fatal during unit tests with minimal store mocks
    }
  }

  refreshSitemapIfChanged(origin: string, trigger = 'auto_1m'): { changed: boolean; xml: string; status: SitemapAutomationStatus } {
    const settings = this.seoStore.getSettings();
    const overrides = this.seoStore.listPageOverrides();
    const xml = buildSitemapXml(origin, settings, overrides);
    const hash = crypto.createHash('sha256').update(xml).digest('hex');
    const urlCount = (xml.match(/<loc>/g) || []).length;
    const now = new Date().toISOString();

    const changed = hash !== this.status.content_hash || !this.cachedSitemapXml;
    this.status.sitemap_enabled = settings.sitemap_enabled;
    this.status.last_checked_at = now;
    this.status.last_trigger = trigger;
    this.status.url_count = urlCount;

    if (changed) {
      const hashChanged = hash !== this.status.content_hash;
      this.cachedSitemapXml = xml;
      this.status.content_hash = hash;
      if (hashChanged) {
        this.status.last_generated_at = now;
        this.status.refresh_count += 1;
        try {
          this.seoStore.recordSitemapHistory({
            trigger,
            url_count: urlCount,
            content_hash: hash,
            generated_at: now,
          });
        } catch {
          // Non-fatal
        }
      }
    }
    this.persistStatus();

    return { changed, xml: this.cachedSitemapXml, status: this.getStatus() };
  }

  getHistory(limit = 20): { id: string; trigger: string; url_count: number; content_hash: string; generated_at: string }[] {
    return this.seoStore.listSitemapHistory(limit);
  }

  getRobotsSettings(): { canonical_base_url: string; robots_disallow_paths: string[] } {
    const settings = this.seoStore.getSettings();
    return {
      canonical_base_url: settings.canonical_base_url,
      robots_disallow_paths: settings.robots_disallow_paths,
    };
  }

  updateRobotsSettings(patch: { canonical_base_url?: string; robots_disallow_paths?: string[] }): SeoGlobalSettings {
    const next = this.seoStore.updateSettings({
      ...(patch.canonical_base_url !== undefined ? { canonical_base_url: patch.canonical_base_url } : {}),
      ...(Array.isArray(patch.robots_disallow_paths) ? { robots_disallow_paths: patch.robots_disallow_paths } : {}),
    });
    return next;
  }

  getRobotsTxt(origin: string): string {
    return buildRobotsTxt(origin, this.seoStore.getSettings());
  }

  getLlmXml(origin: string): string {
    return buildLlmXmlManifest(origin, this.seoStore.getSettings(), this.seoStore.listPageOverrides(), this.status.llm_xml_note);
  }

  getLlmsTxt(origin: string): string {
    return buildLlmsTxt(origin, this.seoStore.getSettings(), this.seoStore.listPageOverrides());
  }

  getStatus(): SitemapAutomationStatus {
    const settings = this.seoStore.getSettings();
    return {
      ...this.status,
      sitemap_enabled: settings.sitemap_enabled,
    };
  }

  updateAutomationConfig(patch: {
    llm_xml_enabled?: boolean;
    llms_txt_enabled?: boolean;
    llm_xml_note?: string;
    auto_refresh_enabled?: boolean;
  }): SitemapAutomationStatus {
    if (typeof patch.llm_xml_enabled === 'boolean') this.status.llm_xml_enabled = patch.llm_xml_enabled;
    if (typeof patch.llms_txt_enabled === 'boolean') this.status.llms_txt_enabled = patch.llms_txt_enabled;
    if (typeof patch.auto_refresh_enabled === 'boolean') this.status.auto_refresh_enabled = patch.auto_refresh_enabled;
    if (typeof patch.llm_xml_note === 'string') this.status.llm_xml_note = patch.llm_xml_note.trim().slice(0, 500);
    this.persistStatus();
    return this.getStatus();
  }

  startOneMinuteLoop(resolveOrigin: () => string): () => void {
    // Immediate initial generation on startup
    this.refreshSitemapIfChanged(resolveOrigin(), 'startup');
    const timer = setInterval(() => {
      if (!this.status.auto_refresh_enabled) return;
      try {
        this.refreshSitemapIfChanged(resolveOrigin(), 'auto_1m');
      } catch {
        // Keep server resilient on transient ticks
      }
    }, this.status.refresh_interval_ms);
    if (typeof timer.unref === 'function') timer.unref();
    return () => clearInterval(timer);
  }
}
