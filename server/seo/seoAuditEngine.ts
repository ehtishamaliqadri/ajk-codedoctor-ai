/**
 * AJK CodeDoctor AI — BeyondSEO-Inspired Native Self-Audit Crawler & Technical SEO Engine
 * Performs bounded local HTTP inspection of public pages, robots.txt, sitemap.xml,
 * metadata uniqueness, canonicals, JSON-LD syntax, internal links, entity attribution, and privacy boundaries.
 * Methodology inspired by BeyondSEO's evidence-led measurement boundaries (MIT License, Muhammad Tahir Ashraf).
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import { normalizePublicPath, PUBLIC_PAGES } from '../../src/seo/siteCatalog.ts';
import type { SeoAuditFinding, SeoAuditReport, SeoCrawledPageResult } from './seoStore.ts';

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(html: string): string {
  return decodeBasicEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function extractAttr(tagHtml: string, attr: string): string | null {
  const re = new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = re.exec(tagHtml);
  return m ? decodeBasicEntities((m[1] ?? m[2] ?? '').trim()) : null;
}

function extractMetaContent(html: string, attrName: 'name' | 'property', key: string): string | null {
  const re = new RegExp(`<meta\\b[^>]*\\b${attrName}\\s*=\\s*["']${key}["'][^>]*>`, 'i');
  const match = re.exec(html);
  if (!match) return null;
  return extractAttr(match[0], 'content');
}

function collectSchemaTypes(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaTypes(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  const t = obj['@type'];
  if (typeof t === 'string') out.add(t);
  else if (Array.isArray(t)) {
    for (const entry of t) if (typeof entry === 'string') out.add(entry);
  }
  for (const val of Object.values(obj)) {
    collectSchemaTypes(val, out);
  }
}

export function analyzeHtmlDocument(
  pagePath: string,
  url: string,
  status: number,
  headers: Headers,
  html: string,
  responseMs: number,
  originBase: string
): { page: SeoCrawledPageResult; internalPaths: string[] } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeBasicEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

  const description = extractMetaContent(html, 'name', 'description') ?? '';
  const robotsMeta = extractMetaContent(html, 'name', 'robots');
  const xRobotsTag = headers.get('x-robots-tag');

  let canonical: string | null = null;
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const rel = extractAttr(tag, 'rel');
    if (rel && rel.toLowerCase().split(/\s+/).includes('canonical')) {
      canonical = extractAttr(tag, 'href');
      break;
    }
  }

  const htmlTagMatch = /<html\b[^>]*>/i.exec(html);
  const htmlLang = htmlTagMatch ? extractAttr(htmlTagMatch[0], 'lang') : null;

  const h1Matches = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi) ?? [];
  const h1Text = h1Matches[0] ? stripTags(h1Matches[0]) : '';

  const ogTitle = extractMetaContent(html, 'property', 'og:title');
  const ogDesc = extractMetaContent(html, 'property', 'og:description');
  const ogUrl = extractMetaContent(html, 'property', 'og:url');
  const ogType = extractMetaContent(html, 'property', 'og:type');
  const ogComplete = Boolean(ogTitle && ogDesc && ogUrl && ogType);

  const jsonLdScripts = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const jsonldTypes = new Set<string>();
  let jsonldValid = jsonLdScripts.length > 0;
  for (const m of jsonLdScripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      collectSchemaTypes(parsed, jsonldTypes);
    } catch {
      jsonldValid = false;
    }
  }

  const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];
  let imagesMissingAlt = 0;
  for (const img of imgTags) {
    const alt = extractAttr(img, 'alt');
    if (alt === null || alt.trim() === '') imagesMissingAlt++;
  }

  const internalSet = new Set<string>();
  const anchorTags = html.match(/<a\b[^>]*>/gi) ?? [];
  for (const a of anchorTags) {
    const href = extractAttr(a, 'href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) continue;
    if (href.startsWith('/')) {
      internalSet.add(normalizePublicPath(href));
    } else if (href.startsWith(originBase)) {
      try {
        internalSet.add(normalizePublicPath(new URL(href).pathname));
      } catch {
        // Ignore invalid URL
      }
    }
  }

  const bodyText = stripTags(html);
  const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;
  const canonicalMatches = Boolean(
    canonical &&
      (canonical === `${originBase}${pagePath === '/' ? '/' : pagePath}` ||
        canonical.endsWith(pagePath === '/' ? '/' : pagePath))
  );

  return {
    page: {
      path: pagePath,
      url,
      status,
      redirected_to: null,
      title,
      title_length: title.length,
      description,
      description_length: description.length,
      canonical,
      canonical_matches: canonicalMatches,
      robots_meta: robotsMeta,
      x_robots_tag: xRobotsTag,
      h1_count: h1Matches.length,
      h1_text: h1Text,
      html_lang: htmlLang,
      og_complete: ogComplete,
      jsonld_count: jsonLdScripts.length,
      jsonld_valid: jsonldValid,
      jsonld_types: Array.from(jsonldTypes),
      images_missing_alt: imagesMissingAlt,
      internal_links_count: internalSet.size,
      broken_internal_links: [],
      founder_attributed: bodyText.includes('Ehtisham Ali Qadri') || html.includes('Ehtisham Ali Qadri'),
      product_attributed: bodyText.includes('AJK CodeDoctor AI') || html.includes('AJK CodeDoctor AI'),
      word_count: wordCount,
      response_ms: responseMs,
    },
    internalPaths: Array.from(internalSet),
  };
}

export async function runNativeLocalSeoAudit(localPort = 3000): Promise<SeoAuditReport> {
  const start = Date.now();
  const originBase = `http://127.0.0.1:${localPort}`;
  const findings: SeoAuditFinding[] = [];

  // 1. Inspect robots.txt
  let robotsStatus = 0;
  let robotsOk = false;
  try {
    const res = await fetch(`${originBase}/robots.txt`);
    robotsStatus = res.status;
    const body = await res.text();
    const ct = res.headers.get('content-type') || '';
    robotsOk = res.status === 200 && ct.includes('text/plain') && body.includes('Disallow: /workbench') && body.includes('Sitemap:');
    if (!robotsOk) {
      findings.push({
        id: 'SEO-ROBOTS-WARN',
        severity: 'HIGH',
        category: 'Indexing',
        url: `${originBase}/robots.txt`,
        message: `robots.txt check failed (status ${res.status}, content-type ${ct}).`,
        recommendation: 'Serve text/plain robots.txt disallowing /workbench and /api/ and referencing sitemap.xml.',
      });
    }
  } catch (err) {
    findings.push({
      id: 'SEO-ROBOTS-ERR',
      severity: 'HIGH',
      category: 'Indexing',
      url: `${originBase}/robots.txt`,
      message: `Unable to fetch robots.txt: ${err instanceof Error ? err.message : 'network error'}`,
      recommendation: 'Ensure /robots.txt is served directly by Express before SPA middleware.',
    });
  }

  // 2. Inspect sitemap.xml
  let sitemapStatus = 0;
  let sitemapOk = false;
  const sitemapUrls: string[] = [];
  try {
    const res = await fetch(`${originBase}/sitemap.xml`);
    sitemapStatus = res.status;
    const xml = await res.text();
    const ct = res.headers.get('content-type') || '';
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/gi)].map((m) => m[1].trim());
    sitemapUrls.push(...locs);
    sitemapOk = res.status === 200 && ct.includes('xml') && locs.length > 0;
    if (!sitemapOk) {
      findings.push({
        id: 'SEO-SITEMAP-WARN',
        severity: 'HIGH',
        category: 'Indexing',
        url: `${originBase}/sitemap.xml`,
        message: `sitemap.xml check incomplete (status ${res.status}, URLs found: ${locs.length}).`,
        recommendation: 'Serve application/xml sitemap containing all indexable public URLs.',
      });
    }
  } catch (err) {
    findings.push({
      id: 'SEO-SITEMAP-ERR',
      severity: 'HIGH',
      category: 'Indexing',
      url: `${originBase}/sitemap.xml`,
      message: `Unable to fetch sitemap.xml: ${err instanceof Error ? err.message : 'network error'}`,
      recommendation: 'Ensure /sitemap.xml responds with valid XML.',
    });
  }

  // 3. Verify private /workbench route is marked noindex
  try {
    const wbRes = await fetch(`${originBase}/workbench`, { redirect: 'manual' });
    const wbHtml = await wbRes.text();
    const wbXRobots = wbRes.headers.get('x-robots-tag') || '';
    const wbMeta = extractMetaContent(wbHtml, 'name', 'robots') || '';
    if (!wbXRobots.includes('noindex') && !wbMeta.includes('noindex')) {
      findings.push({
        id: 'SEO-PRIV-INDEX',
        severity: 'HIGH',
        category: 'Security & Headers',
        url: `${originBase}/workbench`,
        message: 'Private /workbench route lacks noindex protection.',
        recommendation: 'Emit X-Robots-Tag: noindex, nofollow and <meta name="robots" content="noindex, nofollow"> on /workbench*.',
      });
    } else {
      findings.push({
        id: 'SEO-PRIV-OK',
        severity: 'INFO',
        category: 'Security & Headers',
        url: `${originBase}/workbench`,
        message: 'Private workbench route is properly marked noindex, nofollow.',
        recommendation: 'Maintain noindex protection on all private scanner and SEO admin views.',
      });
    }
  } catch {
    // Ignore transient workbench check failure
  }

  // 4. Crawl all public pages in catalog (bounded)
  const crawledPages: SeoCrawledPageResult[] = [];
  const pathStatusCache = new Map<string, number>();
  const pageLinksMap = new Map<string, string[]>();

  for (const spec of PUBLIC_PAGES) {
    const targetUrl = `${originBase}${spec.path}`;
    const t0 = Date.now();
    try {
      const res = await fetch(targetUrl, { redirect: 'manual' });
      const elapsed = Date.now() - t0;
      pathStatusCache.set(spec.path, res.status);
      const html = await res.text();
      const parsed = analyzeHtmlDocument(spec.path, targetUrl, res.status, res.headers, html, elapsed, originBase);
      if (res.status >= 300 && res.status < 400) {
        parsed.page.redirected_to = res.headers.get('location');
      }
      crawledPages.push(parsed.page);
      pageLinksMap.set(spec.path, parsed.internalPaths);
    } catch (err) {
      findings.push({
        id: 'SEO-FETCH-ERR',
        severity: 'HIGH',
        category: 'Indexing',
        url: targetUrl,
        message: `Failed to fetch public route: ${err instanceof Error ? err.message : 'unknown error'}`,
        recommendation: 'Verify Express route registration and server availability.',
      });
    }
  }

  // 5. Cross-check internal links for broken targets (skip /api/download-release binary stream with HEAD)
  for (const page of crawledPages) {
    const links = pageLinksMap.get(page.path) ?? [];
    for (const targetPath of links) {
      if (targetPath.startsWith('/api/')) continue;
      let code = pathStatusCache.get(targetPath);
      if (code === undefined) {
        try {
          const checkRes = await fetch(`${originBase}${targetPath}`, { redirect: 'manual' });
          code = checkRes.status;
          pathStatusCache.set(targetPath, code);
        } catch {
          code = 0;
        }
      }
      if (code === 0 || code >= 400) {
        page.broken_internal_links.push(targetPath);
        findings.push({
          id: 'SEO-BROKEN-LINK',
          severity: 'HIGH',
          category: 'Links',
          url: page.url,
          message: `Broken internal link "${targetPath}" returned HTTP ${code}.`,
          recommendation: 'Fix the target href or configure a 301 redirect to the canonical page.',
        });
      }
    }
  }

  // 6. Per-page & cross-page checks
  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();

  for (const p of crawledPages) {
    if (p.title) {
      titleMap.set(p.title, [...(titleMap.get(p.title) ?? []), p.path]);
    } else {
      findings.push({
        id: 'SEO-TITLE-MISS',
        severity: 'HIGH',
        category: 'Metadata',
        url: p.url,
        message: 'Page is missing a <title> tag.',
        recommendation: 'Provide a unique 30-60 character <title> per page.',
      });
    }

    if (p.title_length > 65) {
      findings.push({
        id: 'SEO-TITLE-LEN',
        severity: 'LOW',
        category: 'Metadata',
        url: p.url,
        message: `Title length is ${p.title_length} characters (recommended <= 60).`,
        recommendation: 'Tighten title length to avoid search snippet truncation.',
      });
    }

    if (p.description) {
      descMap.set(p.description, [...(descMap.get(p.description) ?? []), p.path]);
    } else {
      findings.push({
        id: 'SEO-DESC-MISS',
        severity: 'HIGH',
        category: 'Metadata',
        url: p.url,
        message: 'Page is missing a meta description.',
        recommendation: 'Add a unique 120-160 character meta description.',
      });
    }

    if (!p.canonical) {
      findings.push({
        id: 'SEO-CANON-MISS',
        severity: 'MEDIUM',
        category: 'Indexing',
        url: p.url,
        message: 'Missing <link rel="canonical"> tag.',
        recommendation: 'Include an absolute self-referencing canonical URL on every public page.',
      });
    }

    if (p.h1_count !== 1) {
      findings.push({
        id: 'SEO-H1-COUNT',
        severity: 'MEDIUM',
        category: 'Metadata',
        url: p.url,
        message: `Expected exactly 1 H1 heading; observed ${p.h1_count}.`,
        recommendation: 'Ensure every public page has one primary H1 heading.',
      });
    }

    if (!p.html_lang) {
      findings.push({
        id: 'SEO-LANG-MISS',
        severity: 'LOW',
        category: 'Metadata',
        url: p.url,
        message: 'Missing lang attribute on <html>.',
        recommendation: 'Set <html lang="en"> on the document root.',
      });
    }

    if (!p.og_complete) {
      findings.push({
        id: 'SEO-OG-INCOMPLETE',
        severity: 'LOW',
        category: 'Metadata',
        url: p.url,
        message: 'Incomplete OpenGraph metadata (requires og:title, og:description, og:url, og:type).',
        recommendation: 'Emit complete OpenGraph and Twitter card metadata in SSR head.',
      });
    }

    if (p.jsonld_count === 0 || !p.jsonld_valid) {
      findings.push({
        id: 'SEO-JSONLD-ERR',
        severity: 'MEDIUM',
        category: 'Structured Data',
        url: p.url,
        message: p.jsonld_count === 0 ? 'No Schema.org JSON-LD found.' : 'Malformed JSON-LD script detected.',
        recommendation: 'Embed valid JSON-LD structured data matching visible page content.',
      });
    }

    if (p.images_missing_alt > 0) {
      findings.push({
        id: 'SEO-IMG-ALT',
        severity: 'LOW',
        category: 'Metadata',
        url: p.url,
        message: `${p.images_missing_alt} image(s) missing descriptive alt text.`,
        recommendation: 'Add meaningful alt attributes to all content images.',
      });
    }

    if (!p.founder_attributed || !p.product_attributed) {
      findings.push({
        id: 'SEO-ENTITY-ATTR',
        severity: 'LOW',
        category: 'AEO & GEO',
        url: p.url,
        message: 'Missing explicit product or founder entity attribution in page HTML.',
        recommendation: 'Ensure AJK CodeDoctor AI and Ehtisham Ali Qadri attribution appear naturally.',
      });
    }
  }

  const duplicateTitles = Array.from(titleMap.entries())
    .filter(([, paths]) => paths.length > 1)
    .map(([t, paths]) => `${t} (${paths.join(', ')})`);

  const duplicateDescriptions = Array.from(descMap.entries())
    .filter(([, paths]) => paths.length > 1)
    .map(([d, paths]) => `${d.slice(0, 60)}... (${paths.join(', ')})`);

  for (const dup of duplicateTitles) {
    findings.push({
      id: 'SEO-DUP-TITLE',
      severity: 'HIGH',
      category: 'Metadata',
      url: originBase,
      message: `Duplicate page title detected: ${dup}`,
      recommendation: 'Assign a unique title to each indexable route.',
    });
  }
  for (const dup of duplicateDescriptions) {
    findings.push({
      id: 'SEO-DUP-DESC',
      severity: 'HIGH',
      category: 'Metadata',
      url: originBase,
      message: `Duplicate meta description detected: ${dup}`,
      recommendation: 'Write a unique summary description for each route.',
    });
  }

  return {
    id: `seo_${crypto.randomBytes(6).toString('hex')}`,
    target_origin: originBase,
    created_at: new Date().toISOString(),
    duration_ms: Math.max(1, Date.now() - start),
    robots_txt_ok: robotsOk,
    robots_txt_status: robotsStatus,
    sitemap_xml_ok: sitemapOk,
    sitemap_xml_status: sitemapStatus,
    sitemap_url_count: sitemapUrls.length,
    pages_crawled: crawledPages.length,
    pages_ok: crawledPages.filter((p) => p.status === 200).length,
    duplicate_titles: duplicateTitles,
    duplicate_descriptions: duplicateDescriptions,
    findings,
    pages: crawledPages,
    limitations: [
      'Local HTTP crawl verifies server-rendered HTML, HTTP status codes, headers, canonicals, JSON-LD syntax, and internal links on the running server.',
      'JSON-LD syntax parsing does not guarantee Google Rich Results eligibility; verify live public URLs with Google Rich Results Test.',
      'HTTP response timings measure localhost transfer duration only—not field Core Web Vitals (LCP, INP, CLS) across real user networks.',
      'Search engine indexing, rankings, and AI citation visibility require live domain deployment and external Search Console / Analytics verification.',
    ],
  };
}

export function generateSeoAuditHtmlReport(report: SeoAuditReport): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rows = report.pages
    .map(
      (p) => `<tr>
        <td>${esc(p.path)}</td>
        <td>${p.status}</td>
        <td>${esc(p.title)} (${p.title_length})</td>
        <td>${p.h1_count}</td>
        <td>${p.canonical_matches ? 'OK' : 'Check'}</td>
        <td>${p.jsonld_valid ? esc(p.jsonld_types.join(', ')) : 'Invalid'}</td>
        <td>${p.word_count}</td>
      </tr>`
    )
    .join('\n');

  const findingItems = report.findings
    .map(
      (f) => `<li><strong>[${esc(f.severity)}] ${esc(f.category)}</strong> — ${esc(f.url)}: ${esc(f.message)} <em>(${esc(f.recommendation)})</em></li>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>AJK CodeDoctor AI — Native SEO Self-Audit Report (${esc(report.id)})</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 1100px; margin: 2rem auto; padding: 0 1.5rem; color: #0f172a; line-height: 1.5; }
    h1, h2 { margin-top: 1.5rem; }
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <h1>AJK CodeDoctor AI — Native SEO Audit Report</h1>
  <p><strong>Audit ID:</strong> ${esc(report.id)} · <strong>Target:</strong> ${esc(report.target_origin)} · <strong>Date:</strong> ${esc(report.created_at)}</p>
  <p><strong>Pages Crawled:</strong> ${report.pages_crawled} (${report.pages_ok} HTTP 200) · <strong>robots.txt:</strong> ${report.robots_txt_ok ? 'PASS' : 'CHECK'} · <strong>sitemap.xml:</strong> ${report.sitemap_xml_ok ? `PASS (${report.sitemap_url_count} URLs)` : 'CHECK'}</p>
  <h2>Findings (${report.findings.length})</h2>
  <ul>${findingItems || '<li>No technical SEO issues detected in this local crawl.</li>'}</ul>
  <h2>Crawled Pages Inventory</h2>
  <table>
    <thead><tr><th>Path</th><th>Status</th><th>Title (Length)</th><th>H1</th><th>Canonical</th><th>JSON-LD Types</th><th>Words</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <h2>Measurement Boundaries</h2>
  <ul>${report.limitations.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
  <footer style="margin-top:2rem;font-size:12px;color:#475569;">&copy; ${new Date().getFullYear()} AJK CodeDoctor AI. All Rights Reserved. &middot; Developer By: Ehtisham Ali Qadri</footer>
</body>
</html>`;
}
