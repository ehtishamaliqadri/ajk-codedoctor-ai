/**
 * AJK CodeDoctor AI — Validated Schema.org JSON-LD & Metadata Builder
 * Generates truthful, grounded structured data with zero fabricated reviews, ratings, or counts.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { PRODUCT_FACTS, PUBLIC_PAGES, type PublicPageSpec } from './siteCatalog.ts';

export interface SeoGlobalSettings {
  site_name: string;
  title_suffix: string;
  default_description: string;
  canonical_base_url: string;
  organization_name: string;
  founder_name: string;
  founder_role: string;
  founder_bio: string;
  social_profiles: string[];
  github_repo: string;
  google_site_verification: string;
  bing_site_verification: string;
  ga4_measurement_id: string;
  indexnow_key: string;
  sitemap_enabled: boolean;
  sitemap_changefreq: 'weekly' | 'monthly';
  robots_disallow_paths: string[];
  og_default_image: string;
  updated_at: string;
}

export interface SeoPageOverride {
  path: string;
  custom_title: string;
  custom_description: string;
  canonical_override: string;
  og_title: string;
  og_description: string;
  robots_directive: 'index, follow' | 'noindex, follow' | 'noindex, nofollow';
  published: boolean;
  updated_at: string;
}

export interface SeoRedirectRule {
  id: string;
  source_path: string;
  target_path: string;
  status_code: 301 | 302;
  enabled: boolean;
  created_at: string;
}

export function resolveCanonicalUrl(baseOrigin: string, pagePath: string, override?: string): string {
  const cleanBase = baseOrigin.replace(/\/+$/, '');
  if (override && override.trim()) {
    const trimmed = override.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/')) return `${cleanBase}${trimmed}`;
  }
  return pagePath === '/' ? `${cleanBase}/` : `${cleanBase}${pagePath}`;
}

export function buildStructuredDataGraph(
  page: PublicPageSpec,
  baseOrigin: string,
  settings: SeoGlobalSettings
): Record<string, unknown>[] {
  const cleanOrigin = (settings.canonical_base_url || baseOrigin).replace(/\/+$/, '');
  const pageUrl = page.path === '/' ? `${cleanOrigin}/` : `${cleanOrigin}${page.path}`;
  const founderId = `${cleanOrigin}/founder-ehtisham-ali-qadri#person`;
  const orgId = `${cleanOrigin}/#organization`;
  const websiteId = `${cleanOrigin}/#website`;
  const softwareId = `${cleanOrigin}/#software`;

  const sameAs = settings.social_profiles
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));

  const nodes: Record<string, unknown>[] = [];

  if (page.schemaTypes.includes('Organization') || page.path === '/') {
    nodes.push({
      '@type': 'Organization',
      '@id': orgId,
      name: settings.organization_name || PRODUCT_FACTS.productName,
      url: `${cleanOrigin}/`,
      founder: { '@id': founderId },
      logo: `${cleanOrigin}/icon.png`,
      ...(sameAs.length > 0 ? { sameAs } : {}),
    });
  }

  if (page.schemaTypes.includes('Person') || page.path === '/' || page.path === '/founder-ehtisham-ali-qadri') {
    nodes.push({
      '@type': 'Person',
      '@id': founderId,
      name: settings.founder_name || PRODUCT_FACTS.founderName,
      jobTitle: settings.founder_role || PRODUCT_FACTS.founderRole,
      description: settings.founder_bio,
      url: `${cleanOrigin}/founder-ehtisham-ali-qadri`,
      ...(sameAs.length > 0 ? { sameAs } : {}),
    });
  }

  if (page.schemaTypes.includes('WebSite')) {
    nodes.push({
      '@type': 'WebSite',
      '@id': websiteId,
      name: settings.site_name || PRODUCT_FACTS.productName,
      url: `${cleanOrigin}/`,
      description: settings.default_description,
      publisher: { '@id': orgId },
      author: { '@id': founderId },
      inLanguage: 'en',
    });
  }

  if (page.schemaTypes.includes('SoftwareApplication')) {
    nodes.push({
      '@type': 'SoftwareApplication',
      '@id': softwareId,
      name: PRODUCT_FACTS.productName,
      applicationCategory: 'DeveloperApplication',
      applicationSubCategory: 'Static Code Analysis & Security Scanner',
      operatingSystem: 'Windows 10, Windows 11, Linux, macOS (PHP 8.2+ CLI)',
      softwareVersion: PRODUCT_FACTS.version,
      license: 'https://opensource.org/licenses/MIT',
      url: `${cleanOrigin}/`,
      downloadUrl: `${cleanOrigin}/api/download-release`,
      author: { '@id': founderId },
      publisher: { '@id': orgId },
      description: PRODUCT_FACTS.tagline,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    });
  }

  if (page.schemaTypes.includes('TechArticle')) {
    nodes.push({
      '@type': 'TechArticle',
      headline: page.h1,
      description: page.description,
      url: pageUrl,
      author: { '@id': founderId },
      publisher: { '@id': orgId },
      about: { '@id': softwareId },
      inLanguage: 'en',
    });
  } else if (page.schemaTypes.includes('WebPage')) {
    nodes.push({
      '@type': 'WebPage',
      '@id': `${pageUrl}#webpage`,
      name: page.title,
      description: page.description,
      url: pageUrl,
      isPartOf: { '@id': websiteId },
      about: { '@id': softwareId },
      author: { '@id': founderId },
      inLanguage: 'en',
    });
  }

  if (page.schemaTypes.includes('FAQPage') && page.faqs && page.faqs.length > 0) {
    nodes.push({
      '@type': 'FAQPage',
      mainEntity: page.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  if (page.schemaTypes.includes('BreadcrumbList')) {
    const itemListElement: Record<string, unknown>[] = [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${cleanOrigin}/`,
      },
    ];
    if (page.path !== '/') {
      itemListElement.push({
        '@type': 'ListItem',
        position: 2,
        name: page.navLabel,
        item: pageUrl,
      });
    }
    nodes.push({
      '@type': 'BreadcrumbList',
      itemListElement,
    });
  }

  return nodes;
}

export function buildJsonLdDocument(
  page: PublicPageSpec,
  baseOrigin: string,
  settings: SeoGlobalSettings
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': buildStructuredDataGraph(page, baseOrigin, settings),
  };
}

export function buildRobotsTxt(baseOrigin: string, settings: SeoGlobalSettings): string {
  const cleanOrigin = (settings.canonical_base_url || baseOrigin).replace(/\/+$/, '');
  const disallows = settings.robots_disallow_paths.length > 0
    ? settings.robots_disallow_paths
    : ['/workbench', '/workbench/', '/api/', '/storage/'];
  const lines = [
    '# AJK CodeDoctor AI — Robots Exclusion Policy',
    'User-agent: *',
    'Allow: /',
    ...disallows.map((p) => `Disallow: ${p}`),
  ];
  if (settings.sitemap_enabled) {
    lines.push(`Sitemap: ${cleanOrigin}/sitemap.xml`);
  }
  return lines.join('\n') + '\n';
}

export function buildSitemapXml(
  baseOrigin: string,
  settings: SeoGlobalSettings,
  overrides: SeoPageOverride[]
): string {
  const cleanOrigin = (settings.canonical_base_url || baseOrigin).replace(/\/+$/, '');
  const overrideMap = new Map(overrides.map((o) => [o.path, o]));
  const today = new Date().toISOString().slice(0, 10);

  const escapeXml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const urls = PUBLIC_PAGES.filter((p) => {
    if (p.excludeFromSitemap) return false;
    const ov = overrideMap.get(p.path);
    if (!ov) return true;
    return ov.published && !ov.robots_directive.includes('noindex');
  }).map((p) => {
    const ov = overrideMap.get(p.path);
    const loc = resolveCanonicalUrl(cleanOrigin, p.path, ov?.canonical_override);
    const lastmod = ov?.updated_at ? ov.updated_at.slice(0, 10) : today;
    const freq = settings.sitemap_changefreq || p.changefreq;
    return [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
      `    <changefreq>${escapeXml(freq)}</changefreq>`,
      `    <priority>${escapeXml(p.sitemapPriority)}</priority>`,
      '  </url>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}
