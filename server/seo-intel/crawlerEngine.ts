/**
 * AJK CodeDoctor AI — Native TypeScript SSRF-Safe Website Crawler
 * Supports robots.txt, XML sitemaps (incl. sitemap indexes), bounded BFS link traversal,
 * redirect chain/loop tracking, broken link checks, canonical/hreflang/OG/JSON-LD extraction,
 * SPA/JS-shell detection, cancellation, resumable queue state, and honest coverage reporting.
 * Strictly routes every HTTP fetch and redirect hop through server/scanner/ssrfGuard.ts.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { fetchSafeUrl, parseAndValidatePublicUrl, type DnsLookupAllFn } from '../scanner/ssrfGuard.ts';

export interface CrawledImage {
  src: string;
  alt: string;
  has_alt: boolean;
}

export interface CrawledLink {
  url: string;
  anchor_text: string;
  rel: string;
  is_internal: boolean;
  is_nofollow: boolean;
}

export interface CrawledPageData {
  url: string;
  canonical_url: string;
  status_code: number;
  redirect_chain: string[];
  has_redirect_loop: boolean;
  response_ms: number;
  content_type: string;
  content_encoding: string;
  cache_control: string;
  body_bytes: number;
  title: string;
  meta_description: string;
  has_viewport_meta: boolean;
  h1_list: string[];
  headings: { level: number; text: string }[];
  word_count: number;
  text_snippet: string;
  meta_robots: string;
  x_robots_tag: string;
  hreflang: { lang: string; href: string }[];
  og: Record<string, string>;
  schema_blocks: { raw: string; parsed: Record<string, unknown> | null; error?: string; types: string[] }[];
  internal_links: CrawledLink[];
  external_links: CrawledLink[];
  images: CrawledImage[];
  missing_alt_count: number;
  mixed_content_urls: string[];
  is_ssr_shell: boolean;
  has_faq_content: boolean;
  has_author_signal: boolean;
  has_date_signal: boolean;
  crawl_depth: number;
  discovered_from: string;
  issue_flags: string[];
  error_message?: string;
  fetched_at: string;
}

export interface RobotsResult {
  fetched: boolean;
  status: number;
  disallow_paths: string[];
  allow_paths: string[];
  sitemaps: string[];
  raw_excerpt: string;
  error?: string;
}

export interface CrawlStateSnapshot {
  queue: { url: string; depth: number; from: string }[];
  visited: string[];
  blocked_urls: string[];
  incomplete_urls: string[];
  discovered_urls: string[];
  sitemap_urls: string[];
  robots: RobotsResult;
  indexnow_detected: boolean;
  broken_links_sample: { source_url: string; target_url: string; status_code: number; is_internal: boolean; error?: string }[];
}

export interface CrawlExecutionOptions {
  start_url: string;
  page_limit: number;
  max_depth: number;
  crawl_delay_ms?: number;
  timeout_ms?: number;
  max_body_bytes?: number;
  priority_urls?: string[];
  user_agent?: string;
  respect_robots?: boolean;
  check_external_links_sample?: number;
  resume_state?: Partial<CrawlStateSnapshot>;
  existing_pages?: CrawledPageData[];
  should_cancel?: () => boolean;
  on_progress?: (info: {
    pages_inspected: number;
    pages_blocked: number;
    pages_incomplete: number;
    pages_discovered: number;
    state: CrawlStateSnapshot;
    latest_page?: CrawledPageData;
  }) => void;
  lookupFn?: DnsLookupAllFn;
  fetchFn?: typeof fetch;
  allowLocalForTests?: boolean;
}

export interface CrawlExecutionResult {
  status: 'completed' | 'completed_with_warnings' | 'cancelled' | 'failed';
  pages: CrawledPageData[];
  state: CrawlStateSnapshot;
  coverage: {
    pages_discovered: number;
    pages_inspected: number;
    pages_blocked: number;
    pages_incomplete: number;
    remaining_pages: number;
    is_partial_sample: boolean;
  };
  warnings: string[];
  error_message?: string;
}

const SKIP_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.avif',
  '.pdf', '.zip', '.tar', '.gz', '.rar', '.7z', '.mp4', '.mp3', '.wav',
  '.woff', '.woff2', '.ttf', '.eot', '.css', '.js', '.mjs', '.map',
  '.json', '.xml', '.csv', '.doc', '.docx', '.xls', '.xlsx',
]);

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => {
      const n = Number(num);
      return Number.isFinite(n) && n > 0 && n < 1114112 ? String.fromCodePoint(n) : ' ';
    });
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function getAttr(tag: string, name: string): string {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`, 'i');
  const m = re.exec(tag);
  if (!m) return '';
  return decodeEntities((m[1] ?? m[2] ?? m[3] ?? '').trim());
}

export function normalizeCrawlUrl(rawUrl: string, baseUrl?: string): string | null {
  try {
    const u = baseUrl ? new URL(rawUrl.trim(), baseUrl) : new URL(rawUrl.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    if ((u.protocol === 'https:' && u.port === '443') || (u.protocol === 'http:' && u.port === '80')) {
      u.port = '';
    }
    // Drop common tracking query params so duplicate URLs collapse cleanly
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']) {
      u.searchParams.delete(key);
    }
    if (!u.pathname) u.pathname = '/';
    return u.toString();
  } catch {
    return null;
  }
}

export function isSameSiteHostname(urlStr: string, originHostname: string): boolean {
  try {
    const h = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
    const orig = originHostname.toLowerCase().replace(/^www\./, '');
    return h === orig;
  } catch {
    return false;
  }
}

function isNonHtmlAssetUrl(urlStr: string): boolean {
  try {
    const p = new URL(urlStr).pathname.toLowerCase();
    const dot = p.lastIndexOf('.');
    if (dot === -1) return false;
    return SKIP_EXTENSIONS.has(p.slice(dot));
  } catch {
    return true;
  }
}

export function parseRobotsTxt(text: string): Pick<RobotsResult, 'disallow_paths' | 'allow_paths' | 'sitemaps'> {
  const disallow: string[] = [];
  const allow: string[] = [];
  const sitemaps: string[] = [];
  let inRelevantAgent = false;
  let seenAnyAgent = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === 'sitemap' && value) {
      sitemaps.push(value);
      continue;
    }
    if (field === 'user-agent') {
      if (!seenAnyAgent || inRelevantAgent) {
        // Keep reading unless we already moved past
      }
      const ua = value.toLowerCase();
      inRelevantAgent = ua === '*' || ua.includes('ajk') || ua.includes('codedoctor');
      seenAnyAgent = true;
      continue;
    }
    if (inRelevantAgent && field === 'disallow' && value) disallow.push(value);
    if (inRelevantAgent && field === 'allow' && value) allow.push(value);
  }
  return {
    disallow_paths: Array.from(new Set(disallow)),
    allow_paths: Array.from(new Set(allow)),
    sitemaps: Array.from(new Set(sitemaps)),
  };
}

export function isPathBlockedByRobots(urlStr: string, robots: RobotsResult): boolean {
  let pathWithQuery = '/';
  try {
    const u = new URL(urlStr);
    pathWithQuery = u.pathname + u.search;
  } catch {
    return false;
  }
  let bestAllow = -1;
  let bestDisallow = -1;
  for (const rule of robots.allow_paths) {
    if (rule && pathWithQuery.startsWith(rule.replace(/\$$/, ''))) {
      bestAllow = Math.max(bestAllow, rule.length);
    }
  }
  for (const rule of robots.disallow_paths) {
    if (rule && pathWithQuery.startsWith(rule.replace(/\$$/, ''))) {
      bestDisallow = Math.max(bestDisallow, rule.length);
    }
  }
  if (bestDisallow === -1) return false;
  return bestDisallow > bestAllow;
}

export function parseSitemapXml(xml: string): { pageUrls: string[]; childSitemaps: string[] } {
  const pageUrls: string[] = [];
  const childSitemaps: string[] = [];
  const isIndex = /<sitemapindex\b/i.test(xml);
  const locRe = /<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = locRe.exec(xml)) !== null) {
    const loc = decodeEntities(match[1].trim());
    if (!loc) continue;
    if (isIndex) childSitemaps.push(loc);
    else pageUrls.push(loc);
  }
  return {
    pageUrls: Array.from(new Set(pageUrls)).slice(0, 500),
    childSitemaps: Array.from(new Set(childSitemaps)).slice(0, 20),
  };
}

function extractSchemaTypes(obj: unknown): string[] {
  const types = new Set<string>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const rec = node as Record<string, unknown>;
    const t = rec['@type'];
    if (typeof t === 'string') types.add(t);
    else if (Array.isArray(t)) {
      for (const x of t) if (typeof x === 'string') types.add(x);
    }
    if (Array.isArray(rec['@graph'])) walk(rec['@graph']);
  };
  walk(obj);
  return Array.from(types);
}

export function parseHtmlPage(
  html: string,
  finalUrl: string,
  originHostname: string,
  meta: {
    status_code: number;
    redirect_chain: string[];
    response_ms: number;
    headers: Record<string, string>;
    body_bytes: number;
    crawl_depth: number;
    discovered_from: string;
  }
): CrawledPageData {
  const issueFlags: string[] = [];
  const fetchedAt = new Date().toISOString();

  // Redirect loop detection
  const seenRedirectTargets = new Set<string>();
  let hasRedirectLoop = false;
  for (const hop of meta.redirect_chain) {
    const target = hop.split('->')[1]?.trim() || hop;
    if (seenRedirectTargets.has(target)) hasRedirectLoop = true;
    seenRedirectTargets.add(target);
  }
  if (meta.redirect_chain.length >= 2) issueFlags.push('redirect_chain');
  if (hasRedirectLoop) issueFlags.push('redirect_loop');

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 260) : '';

  let metaDescription = '';
  let metaRobots = '';
  let hasViewportMeta = false;
  const og: Record<string, string> = {};
  let hasDateSignal = false;

  const metaTagRe = /<meta\b[^>]*>/gi;
  let mm: RegExpExecArray | null;
  while ((mm = metaTagRe.exec(html)) !== null) {
    const tag = mm[0];
    const name = getAttr(tag, 'name').toLowerCase();
    const prop = getAttr(tag, 'property').toLowerCase();
    const content = getAttr(tag, 'content');
    if (name === 'description' && !metaDescription) metaDescription = content.slice(0, 400);
    if (name === 'robots') metaRobots = (metaRobots ? `${metaRobots}, ` : '') + content;
    if (name === 'viewport' && content.toLowerCase().includes('width')) hasViewportMeta = true;
    if (prop.startsWith('og:') && content) og[prop] = content.slice(0, 300);
    if (prop === 'article:modified_time' || prop === 'article:published_time' || name === 'last-modified') {
      if (content) hasDateSignal = true;
    }
  }

  let canonicalUrl = '';
  const hreflang: { lang: string; href: string }[] = [];
  const linkTagRe = /<link\b[^>]*>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkTagRe.exec(html)) !== null) {
    const tag = lm[0];
    const rel = getAttr(tag, 'rel').toLowerCase();
    const href = getAttr(tag, 'href');
    if (!href) continue;
    if (rel === 'canonical' && !canonicalUrl) {
      canonicalUrl = normalizeCrawlUrl(href, finalUrl) || href;
    } else if (rel === 'alternate') {
      const hl = getAttr(tag, 'hreflang');
      if (hl) hreflang.push({ lang: hl, href: normalizeCrawlUrl(href, finalUrl) || href });
    }
  }

  const headings: { level: number; text: string }[] = [];
  const h1List: string[] = [];
  const hRe = /<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = hRe.exec(html)) !== null) {
    const level = Number(hm[1][1]);
    const text = stripTags(hm[2]).slice(0, 220);
    if (!text) continue;
    headings.push({ level, text });
    if (level === 1) h1List.push(text);
  }

  // JSON-LD extraction
  const schemaBlocks: CrawledPageData['schema_blocks'] = [];
  const ldRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let sm: RegExpExecArray | null;
  while ((sm = ldRe.exec(html)) !== null) {
    const raw = sm[1].trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const types = extractSchemaTypes(parsed);
      if (raw.toLowerCase().includes('datemodified') || raw.toLowerCase().includes('datepublished')) {
        hasDateSignal = true;
      }
      schemaBlocks.push({ raw: raw.slice(0, 4000), parsed, types });
    } catch (err) {
      schemaBlocks.push({
        raw: raw.slice(0, 1000),
        parsed: null,
        error: err instanceof Error ? err.message : 'Invalid JSON-LD syntax',
        types: [],
      });
    }
  }

  // Anchors & links
  const internalLinks: CrawledLink[] = [];
  const externalLinks: CrawledLink[] = [];
  const seenInt = new Set<string>();
  const seenExt = new Set<string>();
  const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let am: RegExpExecArray | null;
  while ((am = aRe.exec(html)) !== null) {
    const attrs = am[1];
    const href = getAttr(`<a ${attrs}>`, 'href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) {
      continue;
    }
    const normalized = normalizeCrawlUrl(href, finalUrl);
    if (!normalized) continue;
    const anchorText = stripTags(am[2]).slice(0, 140);
    const rel = getAttr(`<a ${attrs}>`, 'rel').toLowerCase();
    const isInternal = isSameSiteHostname(normalized, originHostname);
    const isNofollow = rel.includes('nofollow');
    const linkObj: CrawledLink = { url: normalized, anchor_text: anchorText, rel, is_internal: isInternal, is_nofollow: isNofollow };
    if (isInternal) {
      if (!seenInt.has(normalized) && internalLinks.length < 300) {
        seenInt.add(normalized);
        internalLinks.push(linkObj);
      }
    } else if (!seenExt.has(normalized) && externalLinks.length < 150) {
      seenExt.add(normalized);
      externalLinks.push(linkObj);
    }
  }

  // Images
  const images: CrawledImage[] = [];
  let missingAltCount = 0;
  const imgRe = /<img\b[^>]*>/gi;
  let im: RegExpExecArray | null;
  while ((im = imgRe.exec(html)) !== null) {
    const tag = im[0];
    const src = getAttr(tag, 'src');
    if (!src) continue;
    const hasAltAttr = /\balt\s*=/i.test(tag);
    const alt = hasAltAttr ? getAttr(tag, 'alt') : '';
    const isDecorativeEmpty = hasAltAttr && alt === '' && /aria-hidden\s*=\s*["']true["']|role\s*=\s*["']presentation["']/i.test(tag);
    const hasMeaningfulAlt = (hasAltAttr && alt.trim().length > 0) || isDecorativeEmpty;
    if (!hasMeaningfulAlt) missingAltCount++;
    if (images.length < 100) images.push({ src: src.slice(0, 300), alt: alt.slice(0, 160), has_alt: hasMeaningfulAlt });
  }

  // Mixed content detection on HTTPS pages
  const mixedContentUrls: string[] = [];
  if (finalUrl.startsWith('https://')) {
    const resRe = /<(?:img|script|link|iframe)\b[^>]*\b(?:src|href)\s*=\s*["'](http:\/\/[^"']+)["']/gi;
    let rm: RegExpExecArray | null;
    while ((rm = resRe.exec(html)) !== null) {
      if (mixedContentUrls.length < 20) mixedContentUrls.push(rm[1]);
    }
  }

  // Main body text
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const bodyText = stripTags(bodyMatch ? bodyMatch[1] : html);
  const words = bodyText ? bodyText.split(/\s+/).filter((w) => w.length > 0) : [];
  const wordCount = words.length;
  const textSnippet = bodyText.slice(0, 600);

  // SPA / client-side JS shell detection
  const hasSpaMount = /<div[^>]+id=["'](?:root|app|__next|__nuxt)["'][^>]*>\s*<\/div>/i.test(html);
  const isSsrShell = wordCount < 45 && (hasSpaMount || /<script[^>]+type=["']module["']/i.test(html));
  if (isSsrShell) issueFlags.push('js_render_warning');

  const hasFaqContent =
    schemaBlocks.some((b) => b.types.some((t) => /FAQPage/i.test(t))) ||
    headings.some((h) => /\b(faq|frequently asked questions)\b/i.test(h.text)) ||
    headings.filter((h) => h.text.endsWith('?')).length >= 2;

  const hasAuthorSignal =
    /\b(?:written by|author|reviewed by|developer by)\b/i.test(bodyText) ||
    schemaBlocks.some((b) => b.types.some((t) => /Person/i.test(t)) || /"author"\s*:/i.test(b.raw));

  const xRobotsTag = meta.headers['x-robots-tag'] || '';
  if (/noindex/i.test(metaRobots) || /noindex/i.test(xRobotsTag)) issueFlags.push('noindex');
  if (!title) issueFlags.push('missing_title');
  if (!metaDescription) issueFlags.push('missing_meta_description');
  if (h1List.length === 0) issueFlags.push('missing_h1');
  if (h1List.length > 1) issueFlags.push('multiple_h1');
  if (!canonicalUrl) issueFlags.push('missing_canonical');
  if (missingAltCount > 0) issueFlags.push('missing_image_alt');
  if (mixedContentUrls.length > 0) issueFlags.push('mixed_content');
  if (meta.status_code >= 400) issueFlags.push('http_error');
  if (wordCount < 120 && !isSsrShell) issueFlags.push('thin_content');

  return {
    url: finalUrl,
    canonical_url: canonicalUrl,
    status_code: meta.status_code,
    redirect_chain: meta.redirect_chain,
    has_redirect_loop: hasRedirectLoop,
    response_ms: meta.response_ms,
    content_type: meta.headers['content-type'] || '',
    content_encoding: meta.headers['content-encoding'] || '',
    cache_control: meta.headers['cache-control'] || '',
    body_bytes: meta.body_bytes,
    title,
    meta_description: metaDescription,
    has_viewport_meta: hasViewportMeta,
    h1_list: h1List,
    headings: headings.slice(0, 80),
    word_count: wordCount,
    text_snippet: textSnippet,
    meta_robots: metaRobots,
    x_robots_tag: xRobotsTag,
    hreflang,
    og,
    schema_blocks: schemaBlocks,
    internal_links: internalLinks,
    external_links: externalLinks,
    images,
    missing_alt_count: missingAltCount,
    mixed_content_urls: mixedContentUrls,
    is_ssr_shell: isSsrShell,
    has_faq_content: hasFaqContent,
    has_author_signal: hasAuthorSignal,
    has_date_signal: hasDateSignal,
    crawl_depth: meta.crawl_depth,
    discovered_from: meta.discovered_from,
    issue_flags: Array.from(new Set(issueFlags)),
    fetched_at: fetchedAt,
  };
}

export async function runSafeWebsiteCrawl(options: CrawlExecutionOptions): Promise<CrawlExecutionResult> {
  const warnings: string[] = [];
  const pageLimit = Math.max(1, Math.min(2000, options.page_limit));
  const maxDepth = Math.max(0, Math.min(10, options.max_depth));
  const delayMs = Math.max(0, Math.min(2000, options.crawl_delay_ms ?? 150));
  const timeoutMs = Math.max(2000, Math.min(25000, options.timeout_ms ?? 8000));
  const maxBodyBytes = Math.max(64 * 1024, Math.min(4 * 1024 * 1024, options.max_body_bytes ?? 1500 * 1024));
  const userAgent = options.user_agent || 'AJK-CodeDoctor-SEOIntel/1.0 (+https://ajk-codedoctor.local)';
  const respectRobots = options.respect_robots !== false;

  const normalizedStart = normalizeCrawlUrl(options.start_url);
  if (!normalizedStart) {
    return {
      status: 'failed',
      pages: [],
      state: {
        queue: [],
        visited: [],
        blocked_urls: [],
        incomplete_urls: [],
        discovered_urls: [],
        sitemap_urls: [],
        robots: { fetched: false, status: 0, disallow_paths: [], allow_paths: [], sitemaps: [], raw_excerpt: '' },
        indexnow_detected: false,
        broken_links_sample: [],
      },
      coverage: { pages_discovered: 0, pages_inspected: 0, pages_blocked: 0, pages_incomplete: 0, remaining_pages: 0, is_partial_sample: false },
      warnings: [],
      error_message: 'Invalid start URL. Include http:// or https://.',
    };
  }

  let validatedOrigin: { url: URL; hostname: string };
  try {
    const v = await parseAndValidatePublicUrl(normalizedStart, {
      lookupFn: options.lookupFn,
      allowLocalForTests: options.allowLocalForTests,
    });
    validatedOrigin = { url: v.url, hostname: v.hostname };
  } catch (err) {
    return {
      status: 'failed',
      pages: [],
      state: {
        queue: [],
        visited: [],
        blocked_urls: [normalizedStart],
        incomplete_urls: [],
        discovered_urls: [normalizedStart],
        sitemap_urls: [],
        robots: { fetched: false, status: 0, disallow_paths: [], allow_paths: [], sitemaps: [], raw_excerpt: '', error: err instanceof Error ? err.message : 'Blocked URL' },
        indexnow_detected: false,
        broken_links_sample: [],
      },
      coverage: { pages_discovered: 1, pages_inspected: 0, pages_blocked: 1, pages_incomplete: 0, remaining_pages: 0, is_partial_sample: false },
      warnings: [],
      error_message: err instanceof Error ? err.message : 'Target URL blocked by SSRF guard.',
    };
  }

  const origin = `${validatedOrigin.url.protocol}//${validatedOrigin.url.host}`;
  const pages: CrawledPageData[] = [...(options.existing_pages ?? [])];
  const visited = new Set<string>(options.resume_state?.visited ?? []);
  const blockedUrls = new Set<string>(options.resume_state?.blocked_urls ?? []);
  const incompleteUrls = new Set<string>(options.resume_state?.incomplete_urls ?? []);
  const discoveredUrls = new Set<string>(options.resume_state?.discovered_urls ?? []);
  const queue: { url: string; depth: number; from: string }[] = [...(options.resume_state?.queue ?? [])];
  const sitemapUrls = new Set<string>(options.resume_state?.sitemap_urls ?? []);
  let robots: RobotsResult = options.resume_state?.robots ?? {
    fetched: false,
    status: 0,
    disallow_paths: [],
    allow_paths: [],
    sitemaps: [],
    raw_excerpt: '',
  };
  let indexnowDetected = options.resume_state?.indexnow_detected ?? false;
  const brokenLinksSample: CrawlStateSnapshot['broken_links_sample'] = [...(options.resume_state?.broken_links_sample ?? [])];

  const enqueue = (rawUrl: string, depth: number, from: string) => {
    const n = normalizeCrawlUrl(rawUrl, origin);
    if (!n) return;
    if (!isSameSiteHostname(n, validatedOrigin.hostname)) return;
    if (isNonHtmlAssetUrl(n)) return;
    discoveredUrls.add(n);
    if (visited.has(n) || blockedUrls.has(n) || queue.some((q) => q.url === n)) return;
    if (depth > maxDepth) return;
    queue.push({ url: n, depth, from });
  };

  // Initial discovery on fresh crawl
  if (!options.resume_state?.visited?.length) {
    enqueue(normalizedStart, 0, 'seed');
    for (const p of options.priority_urls ?? []) enqueue(p, 0, 'priority');

    // Fetch robots.txt
    try {
      const robRes = await fetchSafeUrl(`${origin}/robots.txt`, {
        timeoutMs: Math.min(timeoutMs, 6000),
        maxBytes: 128 * 1024,
        userAgent,
        lookupFn: options.lookupFn,
        fetchFn: options.fetchFn,
        allowLocalForTests: options.allowLocalForTests,
      });
      if (robRes.status >= 200 && robRes.status < 300 && robRes.bodyText.trim()) {
        const parsedRob = parseRobotsTxt(robRes.bodyText);
        robots = {
          fetched: true,
          status: robRes.status,
          ...parsedRob,
          raw_excerpt: robRes.bodyText.slice(0, 1000),
        };
      } else {
        robots = { fetched: true, status: robRes.status, disallow_paths: [], allow_paths: [], sitemaps: [], raw_excerpt: '' };
      }
    } catch (err) {
      robots = {
        fetched: false,
        status: 0,
        disallow_paths: [],
        allow_paths: [],
        sitemaps: [],
        raw_excerpt: '',
        error: err instanceof Error ? err.message : 'robots.txt unreachable',
      };
    }

    // Fetch XML sitemaps (up to 3 sitemap files)
    const sitemapCandidates = Array.from(new Set([...robots.sitemaps, `${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`])).slice(0, 4);
    let fetchedSitemaps = 0;
    const processedSitemaps = new Set<string>();
    while (sitemapCandidates.length > 0 && fetchedSitemaps < 4) {
      const smUrl = sitemapCandidates.shift()!;
      if (processedSitemaps.has(smUrl)) continue;
      processedSitemaps.add(smUrl);
      try {
        const smRes = await fetchSafeUrl(smUrl, {
          timeoutMs: Math.min(timeoutMs, 6000),
          maxBytes: 512 * 1024,
          userAgent,
          lookupFn: options.lookupFn,
          fetchFn: options.fetchFn,
          allowLocalForTests: options.allowLocalForTests,
        });
        if (smRes.status >= 200 && smRes.status < 300 && /<urlset|<sitemapindex/i.test(smRes.bodyText)) {
          fetchedSitemaps++;
          const parsed = parseSitemapXml(smRes.bodyText);
          for (const child of parsed.childSitemaps) {
            if (!processedSitemaps.has(child) && sitemapCandidates.length < 6) sitemapCandidates.push(child);
          }
          for (const u of parsed.pageUrls) {
            const norm = normalizeCrawlUrl(u, origin);
            if (norm && isSameSiteHostname(norm, validatedOrigin.hostname)) {
              sitemapUrls.add(norm);
              enqueue(norm, 1, 'sitemap');
            }
          }
        }
      } catch {
        // Sitemap optional
      }
    }

    // Lightweight check for optional IndexNow indicator
    try {
      const inRes = await fetchSafeUrl(`${origin}/indexnow.txt`, {
        timeoutMs: 3000,
        maxBytes: 4096,
        userAgent,
        lookupFn: options.lookupFn,
        fetchFn: options.fetchFn,
        allowLocalForTests: options.allowLocalForTests,
      });
      indexnowDetected = inRes.status === 200 && inRes.bodyText.trim().length >= 8;
    } catch {
      indexnowDetected = false;
    }
  }

  let cancelled = false;
  while (queue.length > 0 && pages.length < pageLimit) {
    if (options.should_cancel?.()) {
      cancelled = true;
      break;
    }
    const item = queue.shift()!;
    if (visited.has(item.url)) continue;

    if (respectRobots && item.depth > 0 && isPathBlockedByRobots(item.url, robots)) {
      blockedUrls.add(item.url);
      warnings.push(`Blocked by robots.txt: ${item.url}`);
      continue;
    }

    visited.add(item.url);
    const started = Date.now();
    try {
      const res = await fetchSafeUrl(item.url, {
        timeoutMs,
        maxBytes: maxBodyBytes,
        maxRedirects: 5,
        userAgent,
        lookupFn: options.lookupFn,
        fetchFn: options.fetchFn,
        allowLocalForTests: options.allowLocalForTests,
      });
      const responseMs = Date.now() - started;
      const contentType = res.headers['content-type'] || '';
      const isHtml = contentType.includes('text/html') || contentType.includes('application/xhtml') || /^\s*<!doctype\s+html|<html/i.test(res.bodyText);

      if (!isHtml && res.status >= 200 && res.status < 300) {
        incompleteUrls.add(item.url);
        continue;
      }

      const page = parseHtmlPage(res.bodyText, res.finalUrl, validatedOrigin.hostname, {
        status_code: res.status,
        redirect_chain: res.redirectChain,
        response_ms: responseMs,
        headers: res.headers,
        body_bytes: res.bodyBytes,
        crawl_depth: item.depth,
        discovered_from: item.from,
      });
      pages.push(page);
      visited.add(res.finalUrl);

      if (page.status_code >= 400 && item.from !== 'seed') {
        brokenLinksSample.push({
          source_url: item.from,
          target_url: item.url,
          status_code: page.status_code,
          is_internal: true,
        });
      }

      if (page.is_ssr_shell) {
        warnings.push(`Client-side JS shell detected on ${page.url}; headless browser rendering is unavailable in this runtime.`);
      }

      if (item.depth < maxDepth) {
        for (const l of page.internal_links) {
          if (discoveredUrls.size < Math.max(pageLimit * 5, 250)) {
            enqueue(l.url, item.depth + 1, page.url);
          }
        }
      }

      options.on_progress?.({
        pages_inspected: pages.length,
        pages_blocked: blockedUrls.size,
        pages_incomplete: incompleteUrls.size,
        pages_discovered: discoveredUrls.size,
        latest_page: page,
        state: {
          queue: queue.slice(0, 500),
          visited: Array.from(visited).slice(0, 1000),
          blocked_urls: Array.from(blockedUrls).slice(0, 500),
          incomplete_urls: Array.from(incompleteUrls).slice(0, 500),
          discovered_urls: Array.from(discoveredUrls).slice(0, 1000),
          sitemap_urls: Array.from(sitemapUrls).slice(0, 500),
          robots,
          indexnow_detected: indexnowDetected,
          broken_links_sample: brokenLinksSample.slice(0, 100),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fetch error';
      if (/ssrf|blocked|restricted/i.test(msg)) {
        blockedUrls.add(item.url);
        warnings.push(`Security guard blocked ${item.url}: ${msg}`);
      } else {
        incompleteUrls.add(item.url);
        warnings.push(`Incomplete fetch for ${item.url}: ${msg}`);
      }
    }

    if (delayMs > 0 && queue.length > 0 && pages.length < pageLimit) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  // Bounded external broken link sample check (safe HEAD/GET)
  const extSampleLimit = Math.min(10, options.check_external_links_sample ?? 0);
  if (!cancelled && extSampleLimit > 0 && pages.length > 0) {
    const extChecked = new Set<string>();
    for (const p of pages) {
      for (const ext of p.external_links) {
        if (extChecked.size >= extSampleLimit) break;
        if (extChecked.has(ext.url)) continue;
        extChecked.add(ext.url);
        try {
          const r = await fetchSafeUrl(ext.url, {
            method: 'HEAD',
            timeoutMs: 4000,
            maxBytes: 1024,
            maxRedirects: 3,
            userAgent,
            lookupFn: options.lookupFn,
            fetchFn: options.fetchFn,
            allowLocalForTests: options.allowLocalForTests,
          });
          if (r.status >= 400 && r.status !== 405 && r.status !== 403) {
            brokenLinksSample.push({
              source_url: p.url,
              target_url: ext.url,
              status_code: r.status,
              is_internal: false,
            });
          }
        } catch {
          // Do not falsely mark unreachable external hosts as 404
        }
      }
    }
  }

  const remainingPages = queue.length;
  const state: CrawlStateSnapshot = {
    queue: queue.slice(0, 500),
    visited: Array.from(visited).slice(0, 1000),
    blocked_urls: Array.from(blockedUrls).slice(0, 500),
    incomplete_urls: Array.from(incompleteUrls).slice(0, 500),
    discovered_urls: Array.from(discoveredUrls).slice(0, 1000),
    sitemap_urls: Array.from(sitemapUrls).slice(0, 500),
    robots,
    indexnow_detected: indexnowDetected,
    broken_links_sample: brokenLinksSample.slice(0, 100),
  };

  const isPartial = remainingPages > 0 || blockedUrls.size > 0 || incompleteUrls.size > 0;
  const finalStatus: CrawlExecutionResult['status'] = cancelled
    ? 'cancelled'
    : pages.length === 0
      ? 'failed'
      : warnings.length > 0 || isPartial
        ? 'completed_with_warnings'
        : 'completed';

  return {
    status: finalStatus,
    pages,
    state,
    coverage: {
      pages_discovered: discoveredUrls.size,
      pages_inspected: pages.length,
      pages_blocked: blockedUrls.size,
      pages_incomplete: incompleteUrls.size,
      remaining_pages: remainingPages,
      is_partial_sample: isPartial,
    },
    warnings: Array.from(new Set(warnings)).slice(0, 50),
    error_message: pages.length === 0 ? warnings[0] || 'No HTML pages could be inspected.' : undefined,
  };
}
