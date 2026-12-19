/**
 * AJK CodeDoctor AI — Deterministic SEO, AEO, GEO, Schema, Performance & Local Audit Engine
 * Computes transparent, formula-documented scores, conservative evidence-based reputation scoring,
 * 30/60/90-day prioritized recommendations, before/after audit diffs, optional live PageSpeed Insights,
 * and escaped/formula-safe HTML, JSON, CSV, and printable PDF-ready HTML reports.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import {
  DEVELOPER_ATTRIBUTION,
  getCopyrightLine,
  PRODUCT_NAME,
  PRODUCT_VERSION,
} from '../../shared/productIdentity.ts';
import type { CrawledPageData, CrawlStateSnapshot } from './crawlerEngine.ts';
import { BEYONDSEO_LICENSE_NOTICE, GOOGLE_AI_GUIDANCE_NOTE, type RuleDiscipline, type RuleSeverity } from './standardsRegistry.ts';

export interface WebsiteBusinessProfile {
  business_name?: string;
  business_summary?: string;
  industry?: string;
  services_products?: string[];
  target_audience?: string;
  target_countries?: string[];
  target_locations?: string[];
  languages?: string[];
  primary_keywords?: string[];
  secondary_keywords?: string[];
  search_intent_notes?: string;
  competitor_notes?: string;
  business_goals?: string[];
  content_strategy?: string;
  local_nap?: {
    name?: string;
    address?: string;
    city?: string;
    region?: string;
    postal_code?: string;
    country?: string;
    phone?: string;
    email?: string;
  };
  organization_entity?: {
    legal_name?: string;
    brand_name?: string;
    official_url?: string;
    logo_url?: string;
    same_as?: string[];
    description?: string;
  };
  author_eeat?: {
    author_name?: string;
    author_role?: string;
    editorial_policy_url?: string;
    review_process?: string;
  };
  backlink_notes?: string;
  integrations_meta?: {
    gsc_property?: string;
    ga4_measurement_id?: string;
    bing_verified?: boolean;
    indexnow_key_configured?: boolean;
  };
  report_preferences?: {
    include_security?: boolean;
    include_ai_notes?: boolean;
    brand_footer?: string;
  };
}

export interface AuditFindingDraft {
  rule_id: string;
  discipline: RuleDiscipline;
  category: string;
  severity: RuleSeverity;
  affected_url: string;
  title: string;
  evidence: string;
  explanation: string;
  business_impact: string;
  recommended_fix: string;
  verification_method: string;
  effort: 'low' | 'medium' | 'high';
  priority_score: number;
  is_ai_generated: boolean;
  fingerprint: string;
}

export interface ScoreExplanation {
  discipline: string;
  score: number | null;
  status: 'measured' | 'withheld_insufficient_evidence' | 'not_applicable';
  formula: string;
  measured_items: number;
  deductions: string[];
  unavailable_data: string[];
}

export interface BacklinkEvidenceItem {
  link_status: 'verified_backlink' | 'verified_mention' | 'prospect' | 'unverified' | 'inaccessible' | 'broken';
  source_url: string;
  independence_score?: number;
  rel_attr?: string;
}

export interface ReputationEvidenceSummary {
  score: number | null;
  confidence: 'insufficient' | 'low' | 'moderate' | 'strong';
  verified_backlinks: number;
  verified_mentions: number;
  prospects_unverified: number;
  inaccessible_or_broken: number;
  unique_referring_domains: number;
  formula: string;
  note: string;
}

export interface PageSpeedObservation {
  available: boolean;
  source: 'pagespeed_insights_api' | 'unavailable';
  strategy: 'mobile' | 'desktop';
  performance_score: number | null;
  lcp_ms: number | null;
  cls: number | null;
  inp_ms: number | null;
  fcp_ms: number | null;
  ttfb_ms: number | null;
  field_data_present: boolean;
  fetched_at: string;
  note: string;
}

export interface AuditEngineOutput {
  scores: {
    overall_seo: number;
    technical_seo: number;
    on_page_seo: number;
    content_seo: number;
    schema_seo: number;
    performance_lab: number;
    local_seo: number | null;
    aeo: number;
    geo: number;
    reputation_evidence: number | null;
  };
  score_explanations: Record<string, ScoreExplanation>;
  findings: AuditFindingDraft[];
  recommendations: {
    phase: '30d' | '60d' | '90d';
    priority: number;
    effort: 'low' | 'medium' | 'high';
    difficulty: 'easy' | 'moderate' | 'advanced';
    auto_fixable: boolean;
    expected_benefit: string;
    source_method: 'deterministic_rule' | 'ai_assisted';
    title: string;
    affected_url: string;
    evidence: string;
    recommendation: string;
    reasoning: string;
    acceptance_criteria: string;
    is_ai_generated: boolean;
  }[];
  summary: {
    pages_inspected: number;
    pages_discovered: number;
    pages_blocked: number;
    pages_incomplete: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    info_count: number;
    schema_types_found: string[];
    extracted_keywords: { phrase: string; count: number; source: 'extracted_from_html' }[];
    orphan_page_candidates: string[];
    is_partial_sample: boolean;
  };
  reputation: ReputationEvidenceSummary;
  limitations: string[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'from', 'are', 'was', 'were', 'been',
  'have', 'has', 'had', 'not', 'but', 'all', 'can', 'will', 'more', 'about', 'into', 'out', 'our',
  'their', 'there', 'they', 'them', 'when', 'what', 'which', 'where', 'while', 'who', 'how', 'why',
  'any', 'also', 'just', 'over', 'some', 'such', 'than', 'then', 'very', 'only', 'most', 'other',
  'each', 'even', 'here', 'make', 'like', 'back', 'after', 'use', 'two', 'way', 'may', 'new',
  'get', 'one', 'page', 'home', 'site', 'web', 'www', 'http', 'https', 'com', 'click', 'read',
]);

export function extractSiteKeywords(pages: CrawledPageData[], maxResults = 20): { phrase: string; count: number; source: 'extracted_from_html' }[] {
  const counts = new Map<string, number>();
  for (const p of pages) {
    if (p.status_code !== 200) continue;
    const text = [p.title, p.meta_description, p.h1_list.join(' '), p.headings.map((h) => h.text).join(' '), p.text_snippet]
      .join(' ')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ');
    const tokens = text
      .split(/\s+/)
      .filter((t) => t.length >= 3 && t.length <= 28 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));

    // Unigrams
    for (const t of tokens) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    // Bigrams (for higher-signal topic phrases)
    for (let i = 0; i < Math.min(tokens.length - 1, 200); i++) {
      const a = tokens[i];
      const b = tokens[i + 1];
      if (a === b) continue;
      const bigram = `${a} ${b}`;
      counts.set(bigram, (counts.get(bigram) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .filter(([phrase, count]) => (phrase.includes(' ') ? count >= 2 : count >= 3))
    .sort((a, b) => {
      // Favor recurring multi-word phrases slightly
      const scoreA = a[1] * (a[0].includes(' ') ? 1.4 : 1);
      const scoreB = b[1] * (b[0].includes(' ') ? 1.4 : 1);
      return scoreB - scoreA;
    })
    .slice(0, maxResults)
    .map(([phrase, count]) => ({ phrase, count, source: 'extracted_from_html' as const }));
}

function makeFingerprint(ruleId: string, url: string, title: string): string {
  return crypto.createHash('sha256').update(`${ruleId}|${url}|${title}`).digest('hex').slice(0, 20);
}

function severityPenalty(sev: RuleSeverity): number {
  switch (sev) {
    case 'critical': return 18;
    case 'high': return 11;
    case 'medium': return 6;
    case 'low': return 3;
    case 'info': return 0;
  }
}

function priorityFor(sev: RuleSeverity, effort: 'low' | 'medium' | 'high'): number {
  const base = sev === 'critical' ? 95 : sev === 'high' ? 80 : sev === 'medium' ? 60 : sev === 'low' ? 35 : 15;
  const effAdj = effort === 'low' ? 5 : effort === 'high' ? -5 : 0;
  return Math.max(5, Math.min(100, base + effAdj));
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function normalizeShingleSet(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);
  const shingles = new Set<string>();
  for (let i = 0; i < Math.min(tokens.length - 2, 60); i++) {
    shingles.add(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`);
  }
  return shingles;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function computeReputationEvidence(items: BacklinkEvidenceItem[]): ReputationEvidenceSummary {
  const verifiedBacklinks = items.filter((i) => i.link_status === 'verified_backlink');
  const verifiedMentions = items.filter((i) => i.link_status === 'verified_mention');
  const prospects = items.filter((i) => i.link_status === 'prospect' || i.link_status === 'unverified');
  const broken = items.filter((i) => i.link_status === 'inaccessible' || i.link_status === 'broken');

  const refDomains = new Set<string>();
  for (const item of [...verifiedBacklinks, ...verifiedMentions]) {
    try {
      refDomains.add(new URL(item.source_url).hostname.toLowerCase().replace(/^www\./, ''));
    } catch {
      // ignore invalid
    }
  }

  const evidenceCount = verifiedBacklinks.length + verifiedMentions.length;
  const formula =
    'Conservative Evidence Score: withheld (null) when verified backlinks + mentions < 2. ' +
    'Low confidence (2–4 verified items): capped at 48. Moderate/Strong: base from unique referring domains (max 45) + ' +
    'verified dofollow/editorial backlinks (max 35) + verified brand mentions (max 20). Prospects & unverified directories contribute 0.';

  if (evidenceCount < 2) {
    return {
      score: null,
      confidence: 'insufficient',
      verified_backlinks: verifiedBacklinks.length,
      verified_mentions: verifiedMentions.length,
      prospects_unverified: prospects.length,
      inaccessible_or_broken: broken.length,
      unique_referring_domains: refDomains.size,
      formula,
      note: 'Reputation score intentionally withheld until at least 2 independent verified backlinks or brand mentions are observed.',
    };
  }

  const domainPts = Math.min(45, refDomains.size * 7);
  const linkPts = Math.min(
    35,
    verifiedBacklinks.reduce((sum, b) => {
      const ind = Math.max(0.2, Math.min(1, b.independence_score ?? 0.7));
      const relWeight = /nofollow|sponsored|ugc/i.test(b.rel_attr || '') ? 0.5 : 1;
      return sum + 7 * ind * relWeight;
    }, 0)
  );
  const mentionPts = Math.min(20, verifiedMentions.length * 4);
  const raw = Math.round(domainPts + linkPts + mentionPts);

  let confidence: ReputationEvidenceSummary['confidence'] = 'low';
  let finalScore = Math.min(48, raw);
  if (evidenceCount >= 10 && refDomains.size >= 6) {
    confidence = 'strong';
    finalScore = clampScore(raw);
  } else if (evidenceCount >= 5 && refDomains.size >= 3) {
    confidence = 'moderate';
    finalScore = Math.min(78, raw);
  }

  return {
    score: finalScore,
    confidence,
    verified_backlinks: verifiedBacklinks.length,
    verified_mentions: verifiedMentions.length,
    prospects_unverified: prospects.length,
    inaccessible_or_broken: broken.length,
    unique_referring_domains: refDomains.size,
    formula,
    note:
      confidence === 'low'
        ? 'Low-confidence conservative cap (<50) applied because verified independent evidence is limited.'
        : 'Score reflects only verified observations; unverified directories and prospects are excluded.',
  };
}

export async function fetchPageSpeedInsights(
  targetUrl: string,
  apiKey: string,
  strategy: 'mobile' | 'desktop' = 'mobile',
  fetchFn: typeof fetch = fetch
): Promise<PageSpeedObservation> {
  const now = new Date().toISOString();
  if (!apiKey.trim()) {
    return {
      available: false,
      source: 'unavailable',
      strategy,
      performance_score: null,
      lcp_ms: null,
      cls: null,
      inp_ms: null,
      fcp_ms: null,
      ttfb_ms: null,
      field_data_present: false,
      fetched_at: now,
      note: 'Google PageSpeed Insights API key is not configured. Only crawl-observed lab TTFB and HTTP headers are reported.',
    };
  }
  const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  endpoint.searchParams.set('url', targetUrl);
  endpoint.searchParams.set('strategy', strategy);
  endpoint.searchParams.set('category', 'performance');
  endpoint.searchParams.set('key', apiKey.trim());

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetchFn(endpoint.toString(), { method: 'GET', signal: controller.signal });
    if (!res.ok) {
      return {
        available: false,
        source: 'unavailable',
        strategy,
        performance_score: null,
        lcp_ms: null,
        cls: null,
        inp_ms: null,
        fcp_ms: null,
        ttfb_ms: null,
        field_data_present: false,
        fetched_at: now,
        note: `PageSpeed Insights API returned HTTP ${res.status}.`,
      };
    }
    const data = (await res.json()) as {
      lighthouseResult?: {
        categories?: { performance?: { score?: number } };
        audits?: Record<string, { numericValue?: number }>;
      };
      loadingExperience?: {
        metrics?: Record<string, { percentile?: number }>;
      };
    };
    const audits = data.lighthouseResult?.audits ?? {};
    const fieldMetrics = data.loadingExperience?.metrics ?? {};
    const fieldPresent = Object.keys(fieldMetrics).length > 0;
    return {
      available: true,
      source: 'pagespeed_insights_api',
      strategy,
      performance_score:
        typeof data.lighthouseResult?.categories?.performance?.score === 'number'
          ? Math.round(data.lighthouseResult.categories.performance.score * 100)
          : null,
      lcp_ms: fieldMetrics.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? audits['largest-contentful-paint']?.numericValue ?? null,
      cls: fieldMetrics.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile != null
        ? fieldMetrics.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100
        : audits['cumulative-layout-shift']?.numericValue ?? null,
      inp_ms: fieldMetrics.INTERACTION_TO_NEXT_PAINT?.percentile ?? null,
      fcp_ms: audits['first-contentful-paint']?.numericValue ?? null,
      ttfb_ms: fieldMetrics.EXPERIMENTAL_TIME_TO_FIRST_BYTE?.percentile ?? audits['server-response-time']?.numericValue ?? null,
      field_data_present: fieldPresent,
      fetched_at: now,
      note: fieldPresent
        ? 'Includes CrUX field metrics alongside Lighthouse lab observations.'
        : 'Lighthouse lab data only; insufficient CrUX field traffic for this URL.',
    };
  } catch (err) {
    return {
      available: false,
      source: 'unavailable',
      strategy,
      performance_score: null,
      lcp_ms: null,
      cls: null,
      inp_ms: null,
      fcp_ms: null,
      ttfb_ms: null,
      field_data_present: false,
      fetched_at: now,
      note: err instanceof Error ? err.message : 'PageSpeed Insights request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPageSpeedComparison(
  targetUrl: string,
  apiKey: string,
  strategy: 'mobile' | 'desktop' | 'both' = 'mobile',
  fetchFn: typeof fetch = fetch
): Promise<{ mobile: PageSpeedObservation | null; desktop: PageSpeedObservation | null }> {
  if (strategy === 'mobile') {
    return { mobile: await fetchPageSpeedInsights(targetUrl, apiKey, 'mobile', fetchFn), desktop: null };
  }
  if (strategy === 'desktop') {
    return { mobile: null, desktop: await fetchPageSpeedInsights(targetUrl, apiKey, 'desktop', fetchFn) };
  }
  const [mobile, desktop] = await Promise.all([
    fetchPageSpeedInsights(targetUrl, apiKey, 'mobile', fetchFn),
    fetchPageSpeedInsights(targetUrl, apiKey, 'desktop', fetchFn),
  ]);
  return { mobile, desktop };
}

export function runComprehensiveWebsiteAudit(params: {
  websiteUrl: string;
  pages: CrawledPageData[];
  crawlState: CrawlStateSnapshot;
  profile?: WebsiteBusinessProfile;
  backlinks?: BacklinkEvidenceItem[];
  pagespeed?: PageSpeedObservation | null;
}): AuditEngineOutput {
  const { websiteUrl, pages, crawlState, profile = {}, backlinks = [], pagespeed = null } = params;
  const findings: AuditFindingDraft[] = [];
  const limitations: string[] = [
    GOOGLE_AI_GUIDANCE_NOTE,
    'Raw HTTP HTML crawler used (no headless Chromium JS rendering in this runtime); SPA shells are flagged honestly.',
  ];
  if (!pagespeed?.available) {
    limitations.push('Core Web Vitals field data (CrUX / PageSpeed Insights) unavailable without a configured API key; performance reflects lab TTFB and response headers.');
  }

  const isPartial =
    crawlState.queue.length > 0 || crawlState.blocked_urls.length > 0 || crawlState.incomplete_urls.length > 0;
  if (isPartial) {
    limitations.push(
      `Partial crawl coverage: ${pages.length} inspected, ${crawlState.queue.length} remaining in queue, ${crawlState.blocked_urls.length} blocked, ${crawlState.incomplete_urls.length} incomplete.`
    );
  }

  const addFinding = (f: Omit<AuditFindingDraft, 'priority_score' | 'is_ai_generated' | 'fingerprint'>) => {
    const fingerprint = makeFingerprint(f.rule_id, f.affected_url, f.title);
    if (findings.some((existing) => existing.fingerprint === fingerprint)) return;
    findings.push({
      ...f,
      priority_score: priorityFor(f.severity, f.effort),
      is_ai_generated: false,
      fingerprint,
    });
  };

  // Site-level technical checks
  if (!crawlState.robots.fetched || crawlState.robots.status >= 400) {
    addFinding({
      rule_id: 'TECH-005',
      discipline: 'technical_seo',
      category: 'Robots.txt',
      severity: 'low',
      affected_url: websiteUrl,
      title: 'Missing or unreachable robots.txt',
      evidence: `GET /robots.txt returned status ${crawlState.robots.status || 'unreachable'}.`,
      explanation: 'No readable robots.txt was found at the site root.',
      business_impact: 'Search crawlers miss explicit sitemap pointers and crawl guidance.',
      recommended_fix: 'Publish a valid /robots.txt allowing public pages and declaring your Sitemap URL.',
      verification_method: 'Re-run crawl and verify /robots.txt returns HTTP 200.',
      effort: 'low',
    });
  }

  if (crawlState.sitemap_urls.length === 0) {
    addFinding({
      rule_id: 'TECH-006',
      discipline: 'technical_seo',
      category: 'XML Sitemaps',
      severity: 'medium',
      affected_url: websiteUrl,
      title: 'No XML sitemap URLs discovered',
      evidence: 'Checked robots.txt Sitemap directives, /sitemap.xml, and /sitemap_index.xml with 0 URLs parsed.',
      explanation: 'An accessible XML sitemap accelerates discovery of canonical pages.',
      business_impact: 'New or updated pages may take longer to be indexed.',
      recommended_fix: 'Generate and expose /sitemap.xml listing only canonical HTTP 200 URLs and reference it in robots.txt.',
      verification_method: 'Re-crawl and confirm sitemap_urls count > 0.',
      effort: 'low',
    });
  }

  if (!crawlState.indexnow_detected) {
    addFinding({
      rule_id: 'TECH-014',
      discipline: 'technical_seo',
      category: 'Indexing Readiness',
      severity: 'info',
      affected_url: websiteUrl,
      title: 'IndexNow verification file not detected',
      evidence: 'Optional /indexnow.txt check did not detect a key file.',
      explanation: 'IndexNow allows instant URL update notifications for participating engines such as Bing.',
      business_impact: 'Minor informational opportunity for faster re-crawling.',
      recommended_fix: 'Optionally configure an IndexNow key file if instant Bing/Yandex notifications are desired.',
      verification_method: 'Confirm key file returns HTTP 200.',
      effort: 'low',
    });
  }

  // Trailing slash consistency check
  const paths = pages.map((p) => {
    try { return new URL(p.url).pathname; } catch { return ''; }
  }).filter((p) => p && p !== '/');
  const withSlash = paths.filter((p) => p.endsWith('/')).length;
  const withoutSlash = paths.filter((p) => !p.endsWith('/')).length;
  if (withSlash >= 2 && withoutSlash >= 2) {
    addFinding({
      rule_id: 'TECH-012',
      discipline: 'technical_seo',
      category: 'URL Hygiene',
      severity: 'low',
      affected_url: websiteUrl,
      title: 'Mixed trailing slash URL convention',
      evidence: `${withSlash} crawled URLs end with "/", while ${withoutSlash} do not.`,
      explanation: 'Mixing trailing and non-trailing slash URLs increases duplicate URL risk.',
      business_impact: 'Split link equity and redundant crawling.',
      recommended_fix: 'Standardize on one URL format with 301 redirects and matching canonicals.',
      verification_method: 'Confirm all internal links follow a single slash convention.',
      effort: 'low',
    });
  }

  // Duplicate titles / descriptions / near-duplicate content
  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();
  const allSchemaTypes = new Set<string>();
  const linkedTargets = new Set<string>();
  let hasAboutOrContact = false;
  let hasFaqSitewide = false;
  let hasOrgSchema = false;
  let hasLocalSchema = false;

  for (const p of pages) {
    for (const l of p.internal_links) linkedTargets.add(l.url);
    if (p.title) {
      const k = p.title.toLowerCase().trim();
      titleMap.set(k, [...(titleMap.get(k) ?? []), p.url]);
    }
    if (p.meta_description) {
      const k = p.meta_description.toLowerCase().trim();
      descMap.set(k, [...(descMap.get(k) ?? []), p.url]);
    }
    if (/\/(about|contact|privacy|terms)\b/i.test(p.url)) hasAboutOrContact = true;
    if (p.has_faq_content) hasFaqSitewide = true;
    for (const sb of p.schema_blocks) {
      for (const t of sb.types) {
        allSchemaTypes.add(t);
        if (/organization|corporation|website/i.test(t)) hasOrgSchema = true;
        if (/localbusiness/i.test(t)) hasLocalSchema = true;
      }
    }
  }

  // Broken internal/external links observed
  for (const bl of crawlState.broken_links_sample.slice(0, 20)) {
    addFinding({
      rule_id: 'TECH-011',
      discipline: 'technical_seo',
      category: 'Broken Links',
      severity: bl.is_internal ? 'high' : 'medium',
      affected_url: bl.source_url,
      title: `Broken ${bl.is_internal ? 'internal' : 'external'} link (HTTP ${bl.status_code})`,
      evidence: `Link target ${bl.target_url} returned HTTP ${bl.status_code}.`,
      explanation: 'Visitors and crawlers encounter a dead destination when following this link.',
      business_impact: 'Harms navigation trust and wastes crawl budget.',
      recommended_fix: 'Update the link to a valid live URL or remove it if obsolete.',
      verification_method: 'Re-run crawl and verify HTTP 200.',
      effort: 'low',
    });
  }

  // Per-page deterministic rules
  const primaryKeywords = (profile.primary_keywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  for (const p of pages) {
    if (p.status_code >= 400) {
      addFinding({
        rule_id: 'TECH-001',
        discipline: 'technical_seo',
        category: 'HTTP Status',
        severity: p.status_code >= 500 ? 'critical' : 'high',
        affected_url: p.url,
        title: `Internal page returned HTTP ${p.status_code}`,
        evidence: `Crawler received status ${p.status_code} in ${p.response_ms}ms.`,
        explanation: 'Non-200 pages cannot reliably serve visitors or rank in search.',
        business_impact: 'Lost organic traffic and poor user experience.',
        recommended_fix: 'Fix the server error or redirect removed URLs to the closest active page (301).',
        verification_method: 'Re-fetch URL and confirm HTTP 200.',
        effort: 'medium',
      });
    }
    if (p.has_redirect_loop || p.redirect_chain.length >= 2) {
      addFinding({
        rule_id: 'TECH-002',
        discipline: 'technical_seo',
        category: 'Redirects',
        severity: p.has_redirect_loop ? 'critical' : 'medium',
        affected_url: p.url,
        title: p.has_redirect_loop ? 'Redirect loop detected' : `Redirect chain (${p.redirect_chain.length} hops)`,
        evidence: p.redirect_chain.join(' | ').slice(0, 320),
        explanation: 'Multiple redirect hops add latency and weaken crawl efficiency.',
        business_impact: 'Slower load times and potential indexing failures.',
        recommended_fix: 'Collapse redirects so source URLs jump directly to the final canonical URL in a single 301.',
        verification_method: 'Verify <= 1 redirect hop.',
        effort: 'low',
      });
    }
    if (p.url.startsWith('http://') || p.mixed_content_urls.length > 0) {
      addFinding({
        rule_id: 'TECH-007',
        discipline: 'technical_seo',
        category: 'HTTPS',
        severity: 'high',
        affected_url: p.url,
        title: p.url.startsWith('http://') ? 'Page served over insecure HTTP' : 'Mixed HTTP subresources on HTTPS page',
        evidence: p.mixed_content_urls.length > 0 ? p.mixed_content_urls.slice(0, 3).join(', ') : `Scheme is http:// on ${p.url}`,
        explanation: 'All pages and assets should load over HTTPS.',
        business_impact: 'Browser security warnings and weaker ranking trust.',
        recommended_fix: 'Enforce HTTPS redirects and rewrite asset URLs to https://.',
        verification_method: 'Re-crawl and verify zero HTTP subresources.',
        effort: 'medium',
      });
    }
    if (/noindex/i.test(p.meta_robots) || /noindex/i.test(p.x_robots_tag)) {
      addFinding({
        rule_id: 'TECH-004',
        discipline: 'technical_seo',
        category: 'Indexability',
        severity: 'info',
        affected_url: p.url,
        title: 'Noindex directive present',
        evidence: `meta robots="${p.meta_robots}" x-robots-tag="${p.x_robots_tag}"`,
        explanation: 'Search engines are instructed not to index this page.',
        business_impact: 'Intentional for private pages; critical if set accidentally on landing pages.',
        recommended_fix: 'Confirm noindex is intentional; remove it for public pages meant to rank.',
        verification_method: 'Inspect meta robots / headers after update.',
        effort: 'low',
      });
    }
    if (!p.canonical_url && p.status_code === 200) {
      addFinding({
        rule_id: 'TECH-003',
        discipline: 'technical_seo',
        category: 'Canonicalization',
        severity: 'medium',
        affected_url: p.url,
        title: 'Missing canonical link tag',
        evidence: 'No <link rel="canonical"> element found in HTML.',
        explanation: 'Canonical tags clarify preferred URLs when query parameters or mirrors exist.',
        business_impact: 'Potential duplicate indexing across URL variations.',
        recommended_fix: `Add <link rel="canonical" href="${p.url}"> inside <head>.`,
        verification_method: 'Re-crawl page and confirm canonical URL.',
        effort: 'low',
      });
    }
    if (!p.has_viewport_meta && p.status_code === 200) {
      addFinding({
        rule_id: 'TECH-013',
        discipline: 'technical_seo',
        category: 'Mobile Readiness',
        severity: 'high',
        affected_url: p.url,
        title: 'Missing responsive viewport meta tag',
        evidence: 'No <meta name="viewport"> declaration with width found.',
        explanation: 'Mobile-first indexing expects responsive viewport configuration.',
        business_impact: 'Poor mobile usability and search visibility.',
        recommended_fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
        verification_method: 'Re-crawl page HTML.',
        effort: 'low',
      });
    }
    if (p.is_ssr_shell) {
      addFinding({
        rule_id: 'TECH-008',
        discipline: 'technical_seo',
        category: 'Rendering',
        severity: 'medium',
        affected_url: p.url,
        title: 'Client-side JavaScript SPA shell detected',
        evidence: `Raw HTML contains only ${p.word_count} visible words with SPA root container.`,
        explanation: 'Crawlers inspecting raw HTML see minimal text before JavaScript executes.',
        business_impact: 'Slower indexing and reduced visibility for non-JS retrieval bots.',
        recommended_fix: 'Add SSR/SSG pre-rendering for public marketing/content routes or serve key meta/content in initial HTML.',
        verification_method: 'Inspect curl/raw HTML output after pre-rendering.',
        effort: 'high',
      });
    }
    if (p.crawl_depth > 3) {
      addFinding({
        rule_id: 'TECH-009',
        discipline: 'technical_seo',
        category: 'Crawl Depth',
        severity: 'medium',
        affected_url: p.url,
        title: `Page sits at crawl depth ${p.crawl_depth}`,
        evidence: `Discovered from ${p.discovered_from} (>3 clicks from homepage).`,
        explanation: 'Key pages buried deep are crawled less frequently.',
        business_impact: 'Weaker internal link authority.',
        recommended_fix: 'Link priority pages from top navigation, hub pages, or footer menus.',
        verification_method: 'Re-crawl and verify depth <= 3.',
        effort: 'medium',
      });
    }
    // On-page rules
    if (!p.title || p.title.length < 20 || p.title.length > 68) {
      addFinding({
        rule_id: 'ONP-001',
        discipline: 'on_page_seo',
        category: 'Title Tag',
        severity: !p.title ? 'high' : 'low',
        affected_url: p.url,
        title: !p.title ? 'Missing <title> tag' : `Suboptimal title length (${p.title.length} chars)`,
        evidence: p.title ? `Title: "${p.title}"` : 'No <title> found.',
        explanation: 'Ideal descriptive titles sit roughly between 25 and 65 characters.',
        business_impact: 'Unclear or truncated search result headlines.',
        recommended_fix: 'Write a concise, unique title summarizing the page topic and brand.',
        verification_method: 'Re-crawl and inspect title length.',
        effort: 'low',
      });
    }
    if (!p.meta_description || p.meta_description.length < 60 || p.meta_description.length > 170) {
      addFinding({
        rule_id: 'ONP-002',
        discipline: 'on_page_seo',
        category: 'Meta Description',
        severity: !p.meta_description ? 'medium' : 'low',
        affected_url: p.url,
        title: !p.meta_description ? 'Missing meta description' : `Meta description length (${p.meta_description.length} chars)`,
        evidence: p.meta_description ? p.meta_description.slice(0, 180) : 'No meta description tag.',
        explanation: 'Tailored descriptions (70–160 chars) improve search snippet clarity.',
        business_impact: 'Lower click-through potential from search results.',
        recommended_fix: 'Add a unique, factual meta description highlighting what visitors gain.',
        verification_method: 'Re-crawl and inspect meta description.',
        effort: 'low',
      });
    }
    if (p.h1_list.length === 0 || p.h1_list.length > 1) {
      addFinding({
        rule_id: 'ONP-004',
        discipline: 'on_page_seo',
        category: 'Headings',
        severity: p.h1_list.length === 0 ? 'medium' : 'low',
        affected_url: p.url,
        title: p.h1_list.length === 0 ? 'Missing H1 heading' : `Multiple H1 headings (${p.h1_list.length})`,
        evidence: p.h1_list.length ? p.h1_list.join(' | ').slice(0, 220) : 'No <h1> element detected.',
        explanation: 'One primary H1 with ordered H2/H3 subsections clarifies page hierarchy.',
        business_impact: 'Weakened structural scannability for users and assistive tools.',
        recommended_fix: 'Use one descriptive H1 matching the page topic and demote secondary headings to H2/H3.',
        verification_method: 'Re-crawl heading tree.',
        effort: 'low',
      });
    }
    if (p.missing_alt_count > 0) {
      addFinding({
        rule_id: 'ONP-005',
        discipline: 'on_page_seo',
        category: 'Image Alt Text',
        severity: p.missing_alt_count >= 5 ? 'medium' : 'low',
        affected_url: p.url,
        title: `${p.missing_alt_count} image(s) missing alt attributes`,
        evidence: `${p.missing_alt_count} of ${p.images.length} sampled <img> tags lacked descriptive alt text.`,
        explanation: 'Alt attributes support accessibility and image search indexing.',
        business_impact: 'Accessibility gaps and missed image discovery.',
        recommended_fix: 'Add concise alt text describing meaningful images; use alt="" + role="presentation" for decorative images.',
        verification_method: 'Re-crawl and confirm missing_alt_count = 0.',
        effort: 'low',
      });
    }
    if (!p.og['og:title'] || !p.og['og:description'] || !p.og['og:image']) {
      addFinding({
        rule_id: 'ONP-006',
        discipline: 'on_page_seo',
        category: 'Open Graph',
        severity: 'low',
        affected_url: p.url,
        title: 'Incomplete Open Graph social metadata',
        evidence: `Present OG tags: ${Object.keys(p.og).join(', ') || 'none'}.`,
        explanation: 'Missing og:title, og:description, or og:image weakens shared link cards.',
        business_impact: 'Inconsistent previews on messaging and social platforms.',
        recommended_fix: 'Add og:title, og:description, og:url, and a valid og:image URL.',
        verification_method: 'Re-crawl page OG tags.',
        effort: 'low',
      });
    }
    const genericAnchors = p.internal_links.filter((l) => !l.anchor_text || /^(click here|read more|here|more|learn more)$/i.test(l.anchor_text.trim()));
    if (genericAnchors.length >= 2) {
      addFinding({
        rule_id: 'ONP-007',
        discipline: 'on_page_seo',
        category: 'Anchor Text',
        severity: 'low',
        affected_url: p.url,
        title: `${genericAnchors.length} internal links use generic/empty anchor text`,
        evidence: genericAnchors.slice(0, 3).map((g) => `"${g.anchor_text || '(empty)'}" -> ${g.url}`).join('; '),
        explanation: 'Descriptive anchor text helps readers and search engines understand linked topics.',
        business_impact: 'Missed internal topical reinforcement.',
        recommended_fix: 'Replace generic anchors with concise topic-specific phrases.',
        verification_method: 'Re-crawl page links.',
        effort: 'low',
      });
    }

    // Content rules
    if (p.word_count < 120 && !p.is_ssr_shell && p.status_code === 200) {
      addFinding({
        rule_id: 'CNT-001',
        discipline: 'content_seo',
        category: 'Content Depth',
        severity: 'medium',
        affected_url: p.url,
        title: `Thin visible HTML content (${p.word_count} words)`,
        evidence: `Snippet: "${p.text_snippet.slice(0, 140)}"`,
        explanation: 'Short pages may leave key visitor questions unanswered.',
        business_impact: 'Higher bounce risk and weaker relevance coverage.',
        recommended_fix: 'Expand with genuinely helpful specifics, process details, or FAQs if this is an indexable landing page.',
        verification_method: 'Re-crawl word count.',
        effort: 'medium',
      });
    }
    if (p.crawl_depth === 0 && primaryKeywords.length > 0 && !p.is_ssr_shell) {
      const hay = `${p.title} ${p.h1_list.join(' ')} ${p.text_snippet}`.toLowerCase();
      const missingKw = primaryKeywords.filter((k) => !hay.includes(k));
      if (missingKw.length > 0) {
        addFinding({
          rule_id: 'CNT-003',
          discipline: 'content_seo',
          category: 'Keyword Coverage',
          severity: 'low',
          affected_url: p.url,
          title: `Configured keyword(s) missing from homepage core elements`,
          evidence: `Not found in title/H1/opening text: ${missingKw.slice(0, 4).join(', ')}`,
          explanation: 'Aligning core headings with real target topics improves topical clarity.',
          business_impact: 'Reduced alignment with declared SEO goals.',
          recommended_fix: 'Integrate relevant target phrases naturally into title, H1, or lead copy without stuffing.',
          verification_method: 'Re-crawl homepage and confirm keyword coverage.',
          effort: 'low',
        });
      }
    }

    // Schema validation
    if (p.schema_blocks.length === 0 && p.status_code === 200) {
      addFinding({
        rule_id: 'SCH-001',
        discipline: 'schema',
        category: 'JSON-LD',
        severity: 'low',
        affected_url: p.url,
        title: 'No JSON-LD structured data detected',
        evidence: '0 <script type="application/ld+json"> blocks parsed.',
        explanation: 'Valid Schema.org markup disambiguates your organization, services, and content.',
        business_impact: 'Missed rich-result and entity-clarity opportunities.',
        recommended_fix: 'Add accurate Organization/WebSite JSON-LD plus page-specific types (Service, Article, Product, FAQPage).',
        verification_method: 'Re-crawl and validate JSON-LD syntax.',
        effort: 'low',
      });
    }
    for (const sb of p.schema_blocks) {
      if (sb.error || !sb.parsed) {
        addFinding({
          rule_id: 'SCH-002',
          discipline: 'schema',
          category: 'JSON-LD Syntax',
          severity: 'high',
          affected_url: p.url,
          title: 'Invalid JSON-LD structured data syntax',
          evidence: sb.error || 'Failed to parse JSON-LD block.',
          explanation: 'Broken JSON-LD is ignored by search engines.',
          business_impact: 'Rich result eligibility lost.',
          recommended_fix: 'Fix JSON syntax errors and test against Schema.org requirements.',
          verification_method: 'Re-crawl and verify zero JSON-LD parse errors.',
          effort: 'low',
        });
      } else if (!sb.parsed['@context'] || sb.types.length === 0) {
        addFinding({
          rule_id: 'SCH-002',
          discipline: 'schema',
          category: 'JSON-LD Properties',
          severity: 'medium',
          affected_url: p.url,
          title: 'JSON-LD missing @context or @type',
          evidence: `Block keys: ${Object.keys(sb.parsed).join(', ')}`,
          explanation: 'Valid Schema.org objects require @context and @type declarations.',
          business_impact: 'Entity markup cannot be interpreted reliably.',
          recommended_fix: 'Include "@context": "https://schema.org" and an accurate "@type".',
          verification_method: 'Re-crawl page schema.',
          effort: 'low',
        });
      }
    }

    // Performance lab observations
    if (p.response_ms > 1200) {
      addFinding({
        rule_id: 'PERF-001',
        discipline: 'performance',
        category: 'Response Latency',
        severity: p.response_ms > 2500 ? 'high' : 'medium',
        affected_url: p.url,
        title: `Slow HTML response (${p.response_ms}ms TTFB observation)`,
        evidence: `Crawler fetch completed in ${p.response_ms}ms (lab observation, not CrUX field data).`,
        explanation: 'High server response time delays rendering and crawl throughput.',
        business_impact: 'Slower perceived speed and higher abandonment.',
        recommended_fix: 'Enable page caching, optimize slow DB queries, and review CDN edge caching.',
        verification_method: 'Re-crawl and measure response_ms < 800ms.',
        effort: 'medium',
      });
    }
    if (!p.cache_control && !p.content_encoding) {
      addFinding({
        rule_id: 'PERF-002',
        discipline: 'performance',
        category: 'HTTP Efficiency',
        severity: 'low',
        affected_url: p.url,
        title: 'Missing compression/cache-control headers',
        evidence: `content-encoding="${p.content_encoding || 'none'}", cache-control="${p.cache_control || 'none'}"`,
        explanation: 'Compression and caching headers reduce repeat transfer overhead.',
        business_impact: 'Slightly slower page delivery.',
        recommended_fix: 'Enable Brotli/gzip compression and configure appropriate Cache-Control headers.',
        verification_method: 'Inspect HTTP response headers.',
        effort: 'low',
      });
    }
    if (p.body_bytes > 250 * 1024) {
      addFinding({
        rule_id: 'PERF-003',
        discipline: 'performance',
        category: 'HTML Payload',
        severity: 'low',
        affected_url: p.url,
        title: `Heavy HTML payload (${Math.round(p.body_bytes / 1024)} KB)`,
        evidence: `Raw HTML size measured at ${p.body_bytes} bytes.`,
        explanation: 'Large HTML payloads slow parsing on mobile devices.',
        business_impact: 'Increased transfer and parse latency.',
        recommended_fix: 'Trim excessive inline scripts/styles or large serialized DOM state.',
        verification_method: 'Re-crawl and verify HTML < 250 KB.',
        effort: 'medium',
      });
    }

    // AEO & GEO per-page observations
    if (p.status_code === 200 && !p.is_ssr_shell && p.headings.length > 0 && !p.headings.some((h) => h.text.includes('?') || /^(what|how|why|when|where|who)\b/i.test(h.text))) {
      addFinding({
        rule_id: 'AEO-001',
        discipline: 'aeo',
        category: 'Question Structure',
        severity: 'low',
        affected_url: p.url,
        title: 'No question-led headings detected',
        evidence: `Inspected ${p.headings.length} headings; none phrased as direct user questions.`,
        explanation: 'Clear question headings paired with concise factual answers help readers find answers directly.',
        business_impact: 'Lower extractability for answer-focused search experiences.',
        recommended_fix: 'Add genuine customer question headings with 1–2 sentence direct factual answers.',
        verification_method: 'Re-crawl page headings.',
        effort: 'low',
      });
    }
    if (p.status_code === 200 && !p.has_author_signal && p.word_count >= 200) {
      addFinding({
        rule_id: 'AEO-003',
        discipline: 'aeo',
        category: 'Author & E-E-A-T',
        severity: 'low',
        affected_url: p.url,
        title: 'No visible author/reviewer attribution signal',
        evidence: 'Body text and JSON-LD lacked explicit author/reviewer metadata.',
        explanation: 'Clear accountability strengthens E-E-A-T credibility for informational pages.',
        business_impact: 'Weaker trust signals for readers and evaluators.',
        recommended_fix: 'Add transparent author or organization maintainer attribution where appropriate.',
        verification_method: 'Re-crawl page author signals.',
        effort: 'low',
      });
    }
    if (p.status_code === 200 && !p.has_date_signal && p.word_count >= 200) {
      addFinding({
        rule_id: 'GEO-004',
        discipline: 'geo',
        category: 'Freshness',
        severity: 'info',
        affected_url: p.url,
        title: 'No content freshness/update date metadata',
        evidence: 'No article:modified_time or JSON-LD dateModified detected.',
        explanation: 'Accurate modification dates clarify how current factual statements are.',
        business_impact: 'Informational signal for freshness-sensitive topics.',
        recommended_fix: 'Expose accurate datePublished / dateModified values on editorial and documentation pages.',
        verification_method: 'Re-crawl meta and JSON-LD tags.',
        effort: 'low',
      });
    }
    if (p.is_ssr_shell) {
      addFinding({
        rule_id: 'GEO-003',
        discipline: 'geo',
        category: 'Crawlable Facts',
        severity: 'medium',
        affected_url: p.url,
        title: 'Key business facts may not be present in raw HTML',
        evidence: `Only ${p.word_count} words visible in raw HTML response.`,
        explanation: 'Per Google AI features guidance, essential crawlable facts should exist cleanly in accessible HTML.',
        business_impact: 'Reduced reliability in search grounding and retrieval.',
        recommended_fix: 'Serve semantic headings, service facts, and entity details in initial SSR/static HTML.',
        verification_method: 'Inspect raw HTML word count and headings.',
        effort: 'high',
      });
    }
  }

  // Site-wide duplicate title/description checks
  for (const [val, urls] of titleMap.entries()) {
    if (urls.length > 1) {
      addFinding({
        rule_id: 'ONP-003',
        discipline: 'on_page_seo',
        category: 'Duplicate Titles',
        severity: 'medium',
        affected_url: urls[0],
        title: `Duplicate title tag across ${urls.length} pages`,
        evidence: `"${val.slice(0, 80)}" shared by ${urls.slice(0, 3).join(', ')}`,
        explanation: 'Unique titles help search engines distinguish each page purpose.',
        business_impact: 'Keyword cannibalization and unclear snippets.',
        recommended_fix: 'Write distinct titles reflecting each page’s specific topic.',
        verification_method: 'Re-crawl and confirm unique title map.',
        effort: 'low',
      });
    }
  }
  for (const [val, urls] of descMap.entries()) {
    if (urls.length > 1) {
      addFinding({
        rule_id: 'ONP-003',
        discipline: 'on_page_seo',
        category: 'Duplicate Meta Descriptions',
        severity: 'low',
        affected_url: urls[0],
        title: `Duplicate meta description across ${urls.length} pages`,
        evidence: `"${val.slice(0, 80)}" shared by ${urls.slice(0, 3).join(', ')}`,
        explanation: 'Repeated descriptions provide weaker page differentiation in search results.',
        business_impact: 'Less relevant snippet previews.',
        recommended_fix: 'Customize meta descriptions per URL.',
        verification_method: 'Re-crawl meta descriptions.',
        effort: 'low',
      });
    }
  }

  // Near-duplicate content comparison (bounded)
  const sampleForDup = pages.filter((p) => p.word_count >= 80 && !p.is_ssr_shell).slice(0, 25);
  const shingles = sampleForDup.map((p) => ({ url: p.url, set: normalizeShingleSet(p.text_snippet) }));
  for (let i = 0; i < shingles.length; i++) {
    for (let j = i + 1; j < shingles.length; j++) {
      const sim = jaccardSimilarity(shingles[i].set, shingles[j].set);
      if (sim >= 0.78) {
        addFinding({
          rule_id: 'CNT-002',
          discipline: 'content_seo',
          category: 'Near-Duplicate Content',
          severity: 'medium',
          affected_url: shingles[j].url,
          title: `Near-duplicate opening content (${Math.round(sim * 100)}% overlap)`,
          evidence: `High snippet similarity between ${shingles[i].url} and ${shingles[j].url}.`,
          explanation: 'Very similar pages compete for the same index slot.',
          business_impact: 'Diluted relevance signals.',
          recommended_fix: 'Differentiate page content or consolidate via canonical/301 redirect.',
          verification_method: 'Re-crawl and inspect snippet similarity.',
          effort: 'medium',
        });
      }
    }
  }

  // Site-wide AEO/GEO/Local checks
  if (!hasFaqSitewide) {
    addFinding({
      rule_id: 'AEO-002',
      discipline: 'aeo',
      category: 'FAQ Coverage',
      severity: 'low',
      affected_url: websiteUrl,
      title: 'No structured FAQ section detected across crawled pages',
      evidence: `Inspected ${pages.length} page(s); no FAQ heading cluster or FAQPage schema found.`,
      explanation: 'Clear FAQ answers help answer engines and visitors resolve common doubts accurately.',
      business_impact: 'Missed opportunity to address high-intent questions.',
      recommended_fix: 'Publish a concise FAQ page or section grounded in real user questions.',
      verification_method: 'Re-crawl and confirm FAQ headings/schema.',
      effort: 'medium',
    });
  }
  if (!hasOrgSchema) {
    addFinding({
      rule_id: 'GEO-001',
      discipline: 'geo',
      category: 'Entity Markup',
      severity: 'medium',
      affected_url: websiteUrl,
      title: 'Organization / WebSite entity schema missing',
      evidence: `Schema types discovered: ${Array.from(allSchemaTypes).join(', ') || 'none'}.`,
      explanation: 'Clear Organization schema with official URL, name, logo, and verified sameAs links aids entity clarity.',
      business_impact: 'Weaker brand disambiguation across retrieval systems.',
      recommended_fix: 'Add accurate Organization and WebSite JSON-LD to the homepage.',
      verification_method: 'Re-crawl and confirm Organization schema type.',
      effort: 'low',
    });
  }
  if (!hasAboutOrContact && pages.length >= 2) {
    addFinding({
      rule_id: 'GEO-002',
      discipline: 'geo',
      category: 'Trust Pages',
      severity: 'medium',
      affected_url: websiteUrl,
      title: 'About or Contact trust page not discovered',
      evidence: `Checked ${pages.length} crawled URL(s); no /about, /contact, /privacy, or /terms path seen.`,
      explanation: 'Accessible trust pages establish authentic business identity.',
      business_impact: 'Weakens E-E-A-T trust for both visitors and search engines.',
      recommended_fix: 'Link About, Contact, and legal pages visibly in navigation or footer.',
      verification_method: 'Re-crawl and confirm trust URLs are reachable.',
      effort: 'low',
    });
  }

  // Local SEO checks only when user configured local NAP / target locations
  const hasLocalTarget = Boolean(
    profile.local_nap?.address || profile.local_nap?.city || profile.local_nap?.phone || (profile.target_locations?.length ?? 0) > 0
  );
  if (hasLocalTarget) {
    const combinedText = pages.map((p) => p.text_snippet).join(' ').toLowerCase();
    const napMissing: string[] = [];
    if (profile.local_nap?.phone && !combinedText.includes(profile.local_nap.phone.toLowerCase().slice(-6))) napMissing.push('phone');
    if (profile.local_nap?.city && !combinedText.includes(profile.local_nap.city.toLowerCase())) napMissing.push('city');
    if (napMissing.length > 0) {
      addFinding({
        rule_id: 'LOC-001',
        discipline: 'local_seo',
        category: 'NAP Consistency',
        severity: 'medium',
        affected_url: websiteUrl,
        title: `Configured local contact details missing from crawled HTML (${napMissing.join(', ')})`,
        evidence: `Checked text snippets across ${pages.length} page(s).`,
        explanation: 'Consistent Name, Address, and Phone details reinforce local search confidence.',
        business_impact: 'Local ranking and visitor contact friction.',
        recommended_fix: 'Display exact NAP details matching your business profile in the footer and Contact page.',
        verification_method: 'Re-crawl and confirm NAP visibility.',
        effort: 'low',
      });
    }
    if (!hasLocalSchema) {
      addFinding({
        rule_id: 'LOC-002',
        discipline: 'local_seo',
        category: 'Local Schema',
        severity: 'low',
        affected_url: websiteUrl,
        title: 'LocalBusiness JSON-LD not detected',
        evidence: 'Site has local targets configured, but no LocalBusiness schema was found.',
        explanation: 'LocalBusiness markup communicates structured service area, address, and hours.',
        business_impact: 'Missed local structured data enhancement.',
        recommended_fix: 'Add valid LocalBusiness JSON-LD matching verified contact info.',
        verification_method: 'Re-crawl and validate schema types.',
        effort: 'low',
      });
    }
  }

  // Deterministic discipline scoring with explicit formulas
  const scoreDiscipline = (
    disc: RuleDiscipline,
    label: string,
    maxDeductionCap: number,
    unavailable: string[] = []
  ): ScoreExplanation => {
    const discFindings = findings.filter((f) => f.discipline === disc);
    const ded = discFindings.reduce((acc, f) => acc + severityPenalty(f.severity), 0);
    // Scale gently by inspected page count so large sites aren't unfairly zeroed by duplicate minor items
    const scale = pages.length > 1 ? Math.max(0.55, 1 / Math.sqrt(pages.length * 0.45)) : 1;
    const effectiveDeduction = Math.min(maxDeductionCap, Math.round(ded * scale));
    const score = clampScore(100 - effectiveDeduction);
    return {
      discipline: label,
      score,
      status: 'measured',
      formula: `100 - min(${maxDeductionCap}, round(sum(severity_penalties) * crawl_scale(${scale.toFixed(2)})))`,
      measured_items: pages.length,
      deductions: discFindings.slice(0, 6).map((f) => `${f.rule_id} (${f.severity}): ${f.title}`),
      unavailable_data: unavailable,
    };
  };

  const techExp = scoreDiscipline('technical_seo', 'Technical SEO', 95, ['Server log crawl budget data unavailable', 'Headless JS rendering unavailable']);
  const onPageExp = scoreDiscipline('on_page_seo', 'On-Page SEO', 90);
  const contentExp = scoreDiscipline('content_seo', 'Content SEO', 85, ['Search Console CTR/impressions not linked']);
  const schemaExp = scoreDiscipline('schema', 'Structured Data', 85);
  const perfExp = scoreDiscipline(
    'performance',
    'Performance (Lab)',
    80,
    pagespeed?.available ? [] : ['CrUX field CWV (LCP/INP/CLS) unavailable without PageSpeed Insights API key']
  );
  const aeoExp = scoreDiscipline('aeo', 'AEO Readiness', 80, ['Live answer-engine rankings require external research providers']);
  const geoExp = scoreDiscipline('geo', 'GEO Fundamentals', 80, ['Google AI Overviews / ChatGPT Search live placement cannot be scraped deterministically']);
  const localExp: ScoreExplanation = hasLocalTarget
    ? scoreDiscipline('local_seo', 'Local SEO', 80, ['Google Business Profile reviews/insights require external OAuth'])
    : {
        discipline: 'Local SEO',
        score: null,
        status: 'not_applicable',
        formula: 'Not scored because no local address/city/phone target is configured in Website Setup.',
        measured_items: 0,
        deductions: [],
        unavailable_data: ['Configure Local NAP in Website Setup to enable Local SEO checks.'],
      };

  const reputation = computeReputationEvidence(backlinks);
  const repExp: ScoreExplanation = {
    discipline: 'Reputation Evidence',
    score: reputation.score,
    status: reputation.score === null ? 'withheld_insufficient_evidence' : 'measured',
    formula: reputation.formula,
    measured_items: reputation.verified_backlinks + reputation.verified_mentions,
    deductions: reputation.score === null ? ['Insufficient verified independent evidence (<2 verified items)'] : [],
    unavailable_data: reputation.score === null ? ['Add and verify real backlinks or brand mentions to unlock conservative score.'] : [],
  };

  const overallSeo = clampScore(
    (techExp.score ?? 0) * 0.28 +
      (onPageExp.score ?? 0) * 0.22 +
      (contentExp.score ?? 0) * 0.16 +
      (schemaExp.score ?? 0) * 0.1 +
      (perfExp.score ?? 0) * 0.1 +
      (aeoExp.score ?? 0) * 0.07 +
      (geoExp.score ?? 0) * 0.07
  );

  // Orphan-page candidate indicator: sitemap URLs with zero inbound internal links from crawled pages
  const inboundTargets = new Set<string>();
  const normalizeCmp = (u: string) => u.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
  for (const p of pages) {
    for (const l of p.internal_links) {
      inboundTargets.add(normalizeCmp(l.url));
    }
  }
  const startNorm = normalizeCmp(websiteUrl);
  const orphanCandidates: string[] = [];
  if (pages.length >= 2 && crawlState.sitemap_urls.length > 0) {
    for (const smUrl of crawlState.sitemap_urls.slice(0, 100)) {
      const n = normalizeCmp(smUrl);
      if (n !== startNorm && !inboundTargets.has(n)) {
        orphanCandidates.push(smUrl);
      }
    }
    if (orphanCandidates.length > 0) {
      addFinding({
        rule_id: 'TECH-015',
        discipline: 'technical_seo',
        category: 'Internal Linking',
        severity: orphanCandidates.length >= 5 ? 'medium' : 'low',
        affected_url: orphanCandidates[0],
        title: `${orphanCandidates.length} sitemap URL(s) appear orphaned (0 inbound links in sample)`,
        evidence: `No internal link found from the ${pages.length} crawled page(s) to: ${orphanCandidates.slice(0, 4).join(', ')}`,
        explanation: 'Pages listed in the sitemap without internal navigation links are harder for users and crawlers to discover.',
        business_impact: 'Reduced crawl efficiency and weaker internal authority distribution.',
        recommended_fix: 'Add contextual internal links from relevant hub or navigation pages, or remove obsolete URLs from the sitemap.',
        verification_method: 'Re-crawl site and confirm inbound internal links exist.',
        effort: 'medium',
      });
    }
  }

  const extractedKeywords = extractSiteKeywords(pages, 20);

  // Build 30 / 60 / 90-day prioritized recommendations from real findings
  const sortedFindings = [...findings]
    .filter((f) => f.severity !== 'info')
    .sort((a, b) => b.priority_score - a.priority_score);

  const AUTO_FIX_CANDIDATE_RULES = new Set(['ONP-001', 'ONP-002', 'ONP-003', 'ONP-005', 'ONP-006', 'SCH-001', 'TECH-005', 'TECH-006']);

  const recommendations = sortedFindings.slice(0, 24).map((f) => {
    const phase: '30d' | '60d' | '90d' =
      f.severity === 'critical' || f.severity === 'high' || (f.severity === 'medium' && f.effort === 'low')
        ? '30d'
        : f.severity === 'medium'
          ? '60d'
          : '90d';
    const difficulty: 'easy' | 'moderate' | 'advanced' =
      f.effort === 'low' ? 'easy' : f.effort === 'high' ? 'advanced' : 'moderate';
    return {
      phase,
      priority: f.priority_score,
      effort: f.effort,
      difficulty,
      auto_fixable: AUTO_FIX_CANDIDATE_RULES.has(f.rule_id),
      expected_benefit: f.business_impact || 'Improves technical clarity, discoverability, and crawl quality.',
      source_method: 'deterministic_rule' as const,
      title: f.title,
      affected_url: f.affected_url,
      evidence: f.evidence,
      recommendation: f.recommended_fix,
      reasoning: `${f.explanation} Impact: ${f.business_impact}`,
      acceptance_criteria: f.verification_method,
      is_ai_generated: false,
    };
  });

  const summary = {
    pages_inspected: pages.length,
    pages_discovered: crawlState.discovered_urls.length,
    pages_blocked: crawlState.blocked_urls.length,
    pages_incomplete: crawlState.incomplete_urls.length,
    critical_count: findings.filter((f) => f.severity === 'critical').length,
    high_count: findings.filter((f) => f.severity === 'high').length,
    medium_count: findings.filter((f) => f.severity === 'medium').length,
    low_count: findings.filter((f) => f.severity === 'low').length,
    info_count: findings.filter((f) => f.severity === 'info').length,
    schema_types_found: Array.from(allSchemaTypes),
    extracted_keywords: extractedKeywords,
    orphan_page_candidates: orphanCandidates.slice(0, 25),
    is_partial_sample: isPartial,
  };

  return {
    scores: {
      overall_seo: overallSeo,
      technical_seo: techExp.score ?? 0,
      on_page_seo: onPageExp.score ?? 0,
      content_seo: contentExp.score ?? 0,
      schema_seo: schemaExp.score ?? 0,
      performance_lab: perfExp.score ?? 0,
      local_seo: localExp.score,
      aeo: aeoExp.score ?? 0,
      geo: geoExp.score ?? 0,
      reputation_evidence: reputation.score,
    },
    score_explanations: {
      technical_seo: techExp,
      on_page_seo: onPageExp,
      content_seo: contentExp,
      schema_seo: schemaExp,
      performance_lab: perfExp,
      local_seo: localExp,
      aeo: aeoExp,
      geo: geoExp,
      reputation_evidence: repExp,
    },
    findings,
    recommendations,
    summary,
    reputation,
    limitations,
  };
}

export interface AuditDiffResult {
  baseline_run_id: string;
  current_run_id: string;
  score_deltas: Record<string, number | null>;
  new_issues: { rule_id: string; title: string; severity: string; affected_url: string }[];
  resolved_issues: { rule_id: string; title: string; severity: string; affected_url: string }[];
  unchanged_count: number;
  coverage_delta: { inspected_delta: number; baseline_inspected: number; current_inspected: number };
}

export function compareAuditRuns(
  baseline: { id: string; scores: Record<string, number | null>; summary: { pages_inspected?: number }; findings: { fingerprint: string; rule_id: string; title: string; severity: string; affected_url: string }[] },
  current: { id: string; scores: Record<string, number | null>; summary: { pages_inspected?: number }; findings: { fingerprint: string; rule_id: string; title: string; severity: string; affected_url: string }[] }
): AuditDiffResult {
  const baseMap = new Map(baseline.findings.map((f) => [f.fingerprint, f]));
  const currMap = new Map(current.findings.map((f) => [f.fingerprint, f]));
  const newIssues = current.findings.filter((f) => !baseMap.has(f.fingerprint)).map((f) => ({ rule_id: f.rule_id, title: f.title, severity: f.severity, affected_url: f.affected_url }));
  const resolvedIssues = baseline.findings.filter((f) => !currMap.has(f.fingerprint)).map((f) => ({ rule_id: f.rule_id, title: f.title, severity: f.severity, affected_url: f.affected_url }));
  const unchangedCount = current.findings.filter((f) => baseMap.has(f.fingerprint)).length;

  const scoreDeltas: Record<string, number | null> = {};
  const keys = new Set([...Object.keys(baseline.scores), ...Object.keys(current.scores)]);
  for (const k of keys) {
    const b = baseline.scores[k];
    const c = current.scores[k];
    scoreDeltas[k] = typeof b === 'number' && typeof c === 'number' ? c - b : null;
  }

  const baseInsp = baseline.summary.pages_inspected ?? 0;
  const currInsp = current.summary.pages_inspected ?? 0;
  return {
    baseline_run_id: baseline.id,
    current_run_id: current.id,
    score_deltas: scoreDeltas,
    new_issues: newIssues,
    resolved_issues: resolvedIssues,
    unchanged_count: unchangedCount,
    coverage_delta: {
      inspected_delta: currInsp - baseInsp,
      baseline_inspected: baseInsp,
      current_inspected: currInsp,
    },
  };
}

function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvSafeCell(val: unknown): string {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function generateAuditReportContent(params: {
  format: 'html' | 'json' | 'csv' | 'pdf_html';
  website: { name: string; domain: string; primary_url: string };
  run: {
    id: string;
    scan_mode: string;
    created_at: string;
    scores: Record<string, number | null>;
    summary: Record<string, unknown>;
    limitations: string[];
    providers_used: string[];
  };
  findings: {
    rule_id: string;
    discipline: string;
    category: string;
    severity: string;
    status: string;
    affected_url: string;
    title: string;
    evidence: string;
    recommended_fix: string;
    effort: string;
    is_ai_generated: boolean;
  }[];
  recommendations?: { phase: string; title: string; recommendation: string; effort: string; acceptance_criteria: string }[];
  competitors?: { name: string; domain: string }[];
  backlinkSummary?: Record<string, unknown>;
  aiVisibilitySummary?: Record<string, unknown>;
}): { content: string; mimeType: string; extension: string } {
  const year = new Date().getFullYear();
  const payload = {
    product: PRODUCT_NAME,
    version: PRODUCT_VERSION,
    attribution: `${getCopyrightLine(year)} · ${DEVELOPER_ATTRIBUTION}`,
    beyondseo_license_notice: BEYONDSEO_LICENSE_NOTICE,
    website: params.website,
    audit_date: params.run.created_at,
    audit_run_id: params.run.id,
    scan_mode: params.run.scan_mode,
    scores: params.run.scores,
    summary: params.run.summary,
    providers_used: params.run.providers_used,
    limitations: params.run.limitations,
    findings: params.findings,
    recommendations_30_60_90: params.recommendations ?? [],
    competitors: params.competitors ?? [],
    backlink_summary: params.backlinkSummary ?? null,
    ai_visibility_summary: params.aiVisibilitySummary ?? null,
  };

  if (params.format === 'json') {
    return { content: JSON.stringify(payload, null, 2), mimeType: 'application/json; charset=utf-8', extension: 'json' };
  }

  if (params.format === 'csv') {
    const headers = ['Rule ID', 'Discipline', 'Category', 'Severity', 'Status', 'Affected URL', 'Title', 'Evidence', 'Recommended Fix', 'Effort', 'AI Generated'];
    const rows = params.findings.map((f) =>
      [f.rule_id, f.discipline, f.category, f.severity, f.status, f.affected_url, f.title, f.evidence, f.recommended_fix, f.effort, f.is_ai_generated ? 'Yes' : 'No']
        .map(csvSafeCell)
        .join(',')
    );
    return { content: [headers.map(csvSafeCell).join(','), ...rows].join('\r\n'), mimeType: 'text/csv; charset=utf-8', extension: 'csv' };
  }

  const scoreCards = Object.entries(params.run.scores)
    .map(
      ([k, v]) => `<div class="score-cell"><div class="score-label">${escapeHtml(k.replace(/_/g, ' '))}</div><div class="score-val">${v === null || v === undefined ? 'N/A' : `${escapeHtml(String(v))}/100`}</div></div>`
    )
    .join('');

  const findingsRows = params.findings
    .slice(0, 200)
    .map(
      (f) => `<tr>
        <td>${escapeHtml(f.rule_id)}</td>
        <td><strong>${escapeHtml(f.severity.toUpperCase())}</strong></td>
        <td>${escapeHtml(f.discipline.replace(/_/g, ' '))}</td>
        <td>${escapeHtml(f.title)}<div class="muted">${escapeHtml(f.affected_url)}</div><div class="muted">Evidence: ${escapeHtml(f.evidence)}</div></td>
        <td>${escapeHtml(f.recommended_fix)}</td>
        <td>${escapeHtml(f.status)}</td>
      </tr>`
    )
    .join('');

  const recsHtml = (params.recommendations ?? [])
    .slice(0, 24)
    .map(
      (r) => `<li><strong>[${escapeHtml(r.phase.toUpperCase())}]</strong> ${escapeHtml(r.title)} — ${escapeHtml(r.recommendation)} <span class="muted">(Effort: ${escapeHtml(r.effort)})</span></li>`
    )
    .join('');

  const limitationsHtml = params.run.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('');
  const printStyle = params.format === 'pdf_html' ? '@media print { body { margin: 0.4in; } .no-print { display:none; } }' : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(params.website.name)} — SEO &amp; Website Intelligence Report | ${escapeHtml(PRODUCT_NAME)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px auto; max-width: 1040px; padding: 0 20px; line-height: 1.5; }
  h1, h2 { margin-top: 28px; color: #0f172a; }
  .meta { color: #475569; font-size: 13px; }
  .scores { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; margin: 18px 0; }
  .score-cell { border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; }
  .score-label { font-size: 11px; text-transform: capitalize; color: #64748b; }
  .score-val { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
  th, td { border: 1px solid #e2e8f0; padding: 8px; text-align: left; vertical-align: top; }
  th { background: #f8fafc; }
  .muted { color: #64748b; font-size: 11px; margin-top: 2px; word-break: break-word; }
  footer { margin-top: 36px; border-top: 1px solid #e2e8f0; padding-top: 14px; font-size: 12px; color: #475569; }
  ${printStyle}
</style>
</head>
<body>
  ${params.format === 'pdf_html' ? '<div class="no-print" style="margin-bottom:16px;"><button onclick="window.print()" style="padding:8px 14px;cursor:pointer;">Print / Save as PDF</button></div>' : ''}
  <h1>${escapeHtml(params.website.name)} — Website Intelligence Report</h1>
  <div class="meta">
    URL: ${escapeHtml(params.website.primary_url)} · Domain: ${escapeHtml(params.website.domain)} ·
    Scan Mode: ${escapeHtml(params.run.scan_mode)} · Audit Date: ${escapeHtml(params.run.created_at)} ·
    Version: ${escapeHtml(PRODUCT_VERSION)}
  </div>
  <h2>Scores &amp; Evidence Overview</h2>
  <div class="scores">${scoreCards}</div>
  <div class="meta">
    Pages Inspected: ${escapeHtml(String(params.run.summary.pages_inspected ?? 0))} ·
    Discovered: ${escapeHtml(String(params.run.summary.pages_discovered ?? 0))} ·
    Blocked: ${escapeHtml(String(params.run.summary.pages_blocked ?? 0))} ·
    Incomplete: ${escapeHtml(String(params.run.summary.pages_incomplete ?? 0))} ·
    Providers Used: ${escapeHtml(params.run.providers_used.join(', ') || 'Native Crawler (deterministic)')}
  </div>
  <h2>30 / 60 / 90-Day Action Plan</h2>
  ${recsHtml ? `<ol>${recsHtml}</ol>` : '<p class="meta">No prioritized action items recorded for this audit run.</p>'}
  <h2>Audit Findings (${params.findings.length})</h2>
  <table>
    <thead><tr><th>Rule</th><th>Severity</th><th>Discipline</th><th>Finding &amp; Evidence</th><th>Recommended Fix</th><th>Status</th></tr></thead>
    <tbody>${findingsRows || '<tr><td colspan="6">No findings detected.</td></tr>'}</tbody>
  </table>
  <h2>Measurement Scope &amp; Limitations</h2>
  <ul>${limitationsHtml}</ul>
  <footer>
    <div>${escapeHtml(getCopyrightLine(year))} · ${escapeHtml(DEVELOPER_ATTRIBUTION)}</div>
    <div style="margin-top:4px;">${escapeHtml(BEYONDSEO_LICENSE_NOTICE)}</div>
  </footer>
</body>
</html>`;

  return {
    content: html,
    mimeType: 'text/html; charset=utf-8',
    extension: params.format === 'pdf_html' ? 'print.html' : 'html',
  };
}
