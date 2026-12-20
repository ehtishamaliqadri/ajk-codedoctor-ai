/**
 * AJK CodeDoctor AI — Server-Side SEO Head & Semantic HTML Renderer
 * Ensures every public page delivers route-specific <title>, <meta description>,
 * <link rel="canonical">, OpenGraph/Twitter tags, Schema.org JSON-LD, and crawlable semantic HTML
 * before client React hydration—while marking /workbench* strictly noindex, nofollow.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import {
  buildJsonLdDocument,
  resolveCanonicalUrl,
  type SeoGlobalSettings,
  type SeoPageOverride,
} from '../../src/seo/schemaBuilder.ts';
import {
  isPrivateWorkbenchPath,
  normalizePublicPath,
  PRODUCT_FACTS,
  PUBLIC_PAGE_BY_PATH,
  PUBLIC_PAGES,
  type PublicPageSpec,
} from '../../src/seo/siteCatalog.ts';

export interface InjectRouteSeoOptions {
  cspNonce?: string;
}

const GA4_MEASUREMENT_ID_RE = /^G-[A-Z0-9]{6,14}$/i;
const SAFE_CSP_NONCE_RE = /^[A-Za-z0-9+/=_-]{16,128}$/;

export function isValidGa4MeasurementId(raw: string | undefined): boolean {
  return GA4_MEASUREMENT_ID_RE.test(String(raw || '').trim());
}

export function generateCspNonce(): string {
  return crypto.randomBytes(16).toString('base64');
}

export function buildContentSecurityPolicyHeader(options: {
  isProd: boolean;
  ga4Enabled?: boolean;
  cspNonce?: string;
}): string {
  const ga4Enabled = Boolean(options.ga4Enabled);
  const validNonce =
    options.cspNonce && SAFE_CSP_NONCE_RE.test(options.cspNonce) ? options.cspNonce : '';

  let scriptSrc: string;
  if (options.isProd) {
    if (ga4Enabled && validNonce) {
      scriptSrc = `script-src 'self' 'nonce-${validNonce}' https://www.googletagmanager.com`;
    } else if (ga4Enabled) {
      scriptSrc = "script-src 'self' https://www.googletagmanager.com";
    } else {
      scriptSrc = "script-src 'self'";
    }
  } else {
    // Keep Vite dev HMR inline preamble working without adding a nonce (nonces disable 'unsafe-inline')
    scriptSrc = ga4Enabled
      ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
  }

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https: wss:",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function resolveEffectivePageMeta(
  page: PublicPageSpec,
  baseOrigin: string,
  settings: SeoGlobalSettings,
  override?: SeoPageOverride
) {
  const title = (override?.custom_title || page.title).trim();
  const description = (override?.custom_description || page.description || settings.default_description).trim();
  const ogTitle = (override?.og_title || title).trim();
  const ogDescription = (override?.og_description || description).trim();
  const canonicalUrl = resolveCanonicalUrl(settings.canonical_base_url || baseOrigin, page.path, override?.canonical_override);
  const defaultRobots = page.excludeFromSitemap ? 'noindex, follow' : 'index, follow';
  const robots = !override
    ? defaultRobots
    : !override.published
      ? 'noindex, nofollow'
      : override.robots_directive;
  return { title, description, ogTitle, ogDescription, canonicalUrl, robots };
}

function renderSemanticFallbackHtml(page: PublicPageSpec): string {
  const navLinks = PUBLIC_PAGES.slice(0, 8)
    .map((p) => `<a href="${escapeHtml(p.path)}">${escapeHtml(p.navLabel)}</a>`)
    .join(' · ');

  const sectionHtml = page.sections
    .map((sec) => {
      const paras = sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
      const list = sec.bullets
        ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
        : '';
      const code = sec.codeBlock ? `<pre><code>${escapeHtml(sec.codeBlock)}</code></pre>` : '';
      return `<section><h2>${escapeHtml(sec.heading)}</h2>${paras}${list}${code}</section>`;
    })
    .join('');

  const faqHtml = page.faqs && page.faqs.length > 0
    ? `<section><h2>Questions &amp; Answers</h2>${page.faqs
        .map((f) => `<h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p>`)
        .join('')}</section>`
    : '';

  const relatedHtml = page.relatedLinks
    .map((l) => `<li><a href="${escapeHtml(l.path)}">${escapeHtml(l.label)}</a></li>`)
    .join('');

  const allFooterLinks = PUBLIC_PAGES.map(
    (p) => `<a href="${escapeHtml(p.path)}">${escapeHtml(p.navLabel)}</a>`
  ).join(' · ');

  return `
<div id="ssr-seo-shell">
  <header>
    <a href="/">${escapeHtml(PRODUCT_FACTS.productName)}</a>
    <nav aria-label="Primary">${navLinks}</nav>
    <a href="/workbench">Open Scanner</a>
  </header>
  <main>
    ${page.path !== '/' ? `<nav aria-label="Breadcrumb"><a href="/">Home</a> / <span>${escapeHtml(page.navLabel)}</span></nav>` : ''}
    <p>${escapeHtml(page.eyebrow)}</p>
    <h1>${escapeHtml(page.h1)}</h1>
    <p>${escapeHtml(page.lead)}</p>
    <section><h2>Summary</h2><p>${escapeHtml(page.directAnswer)}</p></section>
    ${sectionHtml}
    ${faqHtml}
    <section><h2>Related Pages</h2><ul>${relatedHtml}</ul></section>
  </main>
  <footer>
    <p>Founder &amp; Original Developer: ${escapeHtml(PRODUCT_FACTS.founderName)} · ${escapeHtml(PRODUCT_FACTS.license)}</p>
    <nav aria-label="Footer">${allFooterLinks}</nav>
  </footer>
</div>`.trim();
}

export function injectRouteSeoIntoHtml(
  templateHtml: string,
  reqPath: string,
  reqOrigin: string,
  settings: SeoGlobalSettings,
  overrides: SeoPageOverride[],
  options?: InjectRouteSeoOptions
): { html: string; statusCode: number; isPrivate: boolean; ga4Injected: boolean } {
  const cleanPath = normalizePublicPath(reqPath);
  const cleanOrigin = (settings.canonical_base_url || reqOrigin).replace(/\/+$/, '');
  const isPrivate = isPrivateWorkbenchPath(cleanPath);
  const page = PUBLIC_PAGE_BY_PATH.get(cleanPath);
  const override = overrides.find((o) => o.path === cleanPath);

  if (isPrivate) {
    const privateHeadTags = [
      `<title>AJK CodeDoctor AI — Local Diagnostic Workbench</title>`,
      `<meta name="description" content="Private local static code analysis workbench for AJK CodeDoctor AI." />`,
      `<meta name="robots" content="noindex, nofollow" />`,
      `<meta name="author" content="${escapeHtml(settings.founder_name || PRODUCT_FACTS.founderName)}" />`,
      `<link rel="icon" type="image/png" href="/icon.png" />`,
      `<link rel="shortcut icon" href="/favicon.ico" />`,
    ].join('\n    ');

    let out = templateHtml
      .replace(/<title>[\s\S]*?<\/title>/i, '')
      .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
      .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, '')
      .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, '')
      .replace('</head>', `    ${privateHeadTags}\n  </head>`);

    return { html: out, statusCode: 200, isPrivate: true, ga4Injected: false };
  }

  // Unknown public path -> clean 404 SEO response (noindex)
  if (!page) {
    const notFoundHead = [
      `<title>Page Not Found | AJK CodeDoctor AI</title>`,
      `<meta name="description" content="The requested AJK CodeDoctor AI page could not be found." />`,
      `<meta name="robots" content="noindex, follow" />`,
      `<link rel="icon" type="image/png" href="/icon.png" />`,
    ].join('\n    ');
    const notFoundBody = `<div id="root"><main style="padding:3rem;max-width:48rem;margin:0 auto"><h1>Page Not Found (404)</h1><p>Return to <a href="/">AJK CodeDoctor AI Home</a>.</p></main></div>`;
    const out = templateHtml
      .replace(/<title>[\s\S]*?<\/title>/i, '')
      .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
      .replace('</head>', `    ${notFoundHead}\n  </head>`)
      .replace('<div id="root"></div>', notFoundBody);
    return { html: out, statusCode: 404, isPrivate: false, ga4Injected: false };
  }

  const meta = resolveEffectivePageMeta(page, cleanOrigin, settings, override);
  const effectivePage: PublicPageSpec = {
    ...page,
    title: meta.title,
    description: meta.description,
  };
  const jsonLd = buildJsonLdDocument(effectivePage, cleanOrigin, settings);
  const ogImageUrl = settings.og_default_image.startsWith('http')
    ? settings.og_default_image
    : `${cleanOrigin}${settings.og_default_image.startsWith('/') ? '' : '/'}${settings.og_default_image}`;

  const verificationTags: string[] = [];
  if (settings.google_site_verification) {
    verificationTags.push(`<meta name="google-site-verification" content="${escapeHtml(settings.google_site_verification)}" />`);
  }
  if (settings.bing_site_verification) {
    verificationTags.push(`<meta name="msvalidate.01" content="${escapeHtml(settings.bing_site_verification)}" />`);
  }

  const ga4Id = String(settings.ga4_measurement_id || '').trim();
  const ga4Valid = isValidGa4MeasurementId(ga4Id);
  const safeNonce =
    options?.cspNonce && SAFE_CSP_NONCE_RE.test(options.cspNonce) ? options.cspNonce : '';
  const nonceAttr = safeNonce ? ` nonce="${escapeHtml(safeNonce)}"` : '';
  const ga4Tag = ga4Valid
    ? `\n    <script${nonceAttr} async src="https://www.googletagmanager.com/gtag/js?id=${escapeHtml(ga4Id)}"></script>\n    <script${nonceAttr}>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${escapeHtml(ga4Id)}');</script>`
    : '';

  const headTags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="robots" content="${escapeHtml(meta.robots)}" />`,
    `<meta name="author" content="${escapeHtml(settings.founder_name || PRODUCT_FACTS.founderName)}" />`,
    `<meta name="publisher" content="${escapeHtml(settings.organization_name || PRODUCT_FACTS.productName)}" />`,
    `<link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />`,
    `<link rel="icon" type="image/png" href="/icon.png" />`,
    `<link rel="apple-touch-icon" href="/icon.png" />`,
    `<link rel="shortcut icon" href="/favicon.ico" />`,
    `<meta property="og:type" content="${page.schemaTypes.includes('TechArticle') ? 'article' : 'website'}" />`,
    `<meta property="og:site_name" content="${escapeHtml(settings.site_name || PRODUCT_FACTS.productName)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.ogDescription)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImageUrl)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(meta.ogTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.ogDescription)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />`,
    ...verificationTags,
    `<script type="application/ld+json">${escapeJsonForScript(jsonLd)}</script>${ga4Tag}`,
  ].join('\n    ');

  const out = templateHtml
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, '')
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, '')
    .replace('</head>', `    ${headTags}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${renderSemanticFallbackHtml(page)}</div>`);

  return { html: out, statusCode: 200, isPrivate: false, ga4Injected: ga4Valid };
}
