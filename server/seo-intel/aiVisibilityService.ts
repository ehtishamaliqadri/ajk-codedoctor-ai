/**
 * AJK CodeDoctor AI — AI Search Visibility Testing & Citation Extraction Service
 * Strictly separates observation types:
 *  - actual_observed: verified external search/research API (Perplexity, Tavily, Brave, Exa, SerpAPI)
 *  - simulated_model_test: ordinary LLM API call (NOT a live Google/ChatGPT Search/Perplexity ranking!)
 *  - provider_estimate: third-party estimate (reserved when configured)
 *  - unavailable: no authorized research or AI provider is configured
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import type { PlatformSqliteStore } from '../saas/platformStore.ts';
import { executeAuthorizedResearchQuery } from '../saas/researchGateway.ts';
import { executeAuthorizedAiAssist } from '../saas/aiGateway.ts';

export type ObservationType = 'actual_observed' | 'simulated_model_test' | 'provider_estimate' | 'unavailable';

export interface VisibilityQuerySpec {
  query: string;
  topic: string;
  intent: 'branded' | 'commercial' | 'informational' | 'navigational' | 'comparison';
}

export interface VisibilityObservationResult {
  query: string;
  topic: string;
  intent: VisibilityQuerySpec['intent'];
  observation_type: ObservationType;
  platform: string;
  model: string;
  brand_mentioned: boolean;
  website_cited: boolean;
  cited_urls: string[];
  competitors_mentioned: string[];
  response_excerpt: string;
  missing_info: string;
  recommendation: string;
  error_message?: string;
  created_at: string;
}

export interface VisibilityMetricsSummary {
  total_queries: number;
  actual_observed_count: number;
  simulated_count: number;
  unavailable_count: number;
  brand_mention_rate: number | null;
  website_citation_rate: number | null;
  query_coverage_rate: number;
  topic_visibility: { topic: string; queries: number; mentions: number; citations: number }[];
  competitor_mention_share: { competitor: string; mentions: number }[];
  citation_url_distribution: { url: string; count: number }[];
  formula_note: string;
}

export function generateVisibilityQueries(params: {
  brandName: string;
  domain: string;
  primaryKeywords: string[];
  services: string[];
  competitors: string[];
  location?: string;
  maxQueries?: number;
}): VisibilityQuerySpec[] {
  const max = Math.max(1, Math.min(25, params.maxQueries ?? 8));
  const brand = params.brandName.trim() || params.domain;
  const loc = params.location?.trim() ? ` in ${params.location.trim()}` : '';
  const list: VisibilityQuerySpec[] = [
    { query: `What is ${brand}?`, topic: 'Brand Identity', intent: 'branded' },
    { query: `${brand} reviews and official website`, topic: 'Brand Trust', intent: 'navigational' },
  ];

  for (const kw of params.primaryKeywords.slice(0, 3)) {
    const clean = kw.trim();
    if (!clean) continue;
    list.push({ query: `Best ${clean}${loc}`, topic: clean, intent: 'commercial' });
    list.push({ query: `How to choose ${clean}${loc}`, topic: clean, intent: 'informational' });
  }
  for (const svc of params.services.slice(0, 2)) {
    const clean = svc.trim();
    if (!clean) continue;
    list.push({ query: `Recommended providers for ${clean}${loc}`, topic: clean, intent: 'commercial' });
  }
  for (const comp of params.competitors.slice(0, 2)) {
    const clean = comp.trim();
    if (!clean) continue;
    list.push({ query: `${brand} vs ${clean}`, topic: 'Comparison', intent: 'comparison' });
  }

  const deduped: VisibilityQuerySpec[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const k = item.query.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(item);
    if (deduped.length >= max) break;
  }
  return deduped;
}

function normalizeHost(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return raw.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  }
}

export function extractMentionEvidence(params: {
  text: string;
  sourceUrls: string[];
  brandName: string;
  domain: string;
  competitors: { name: string; domain: string }[];
}): {
  brand_mentioned: boolean;
  website_cited: boolean;
  cited_urls: string[];
  competitors_mentioned: string[];
} {
  const hay = params.text.toLowerCase();
  const targetHost = normalizeHost(params.domain);
  const brandLower = params.brandName.toLowerCase().trim();

  const brandMentioned =
    (brandLower.length >= 2 && hay.includes(brandLower)) || (targetHost.length >= 3 && hay.includes(targetHost));

  const citedUrls = params.sourceUrls.filter((u) => {
    const h = normalizeHost(u);
    return h === targetHost || h.endsWith(`.${targetHost}`);
  });
  const websiteCited = citedUrls.length > 0;

  const compSet = new Set<string>();
  for (const c of params.competitors) {
    const ch = normalizeHost(c.domain);
    const cn = c.name.toLowerCase().trim();
    if (
      (cn.length >= 2 && hay.includes(cn)) ||
      (ch.length >= 3 && (hay.includes(ch) || params.sourceUrls.some((u) => normalizeHost(u).includes(ch))))
    ) {
      compSet.add(c.name || c.domain);
    }
  }

  return {
    brand_mentioned: brandMentioned,
    website_cited: websiteCited,
    cited_urls: Array.from(new Set(citedUrls)),
    competitors_mentioned: Array.from(compSet),
  };
}

export function computeVisibilityMetrics(observations: VisibilityObservationResult[]): VisibilityMetricsSummary {
  const measured = observations.filter((o) => o.observation_type !== 'unavailable');
  const actual = observations.filter((o) => o.observation_type === 'actual_observed');
  const simulated = observations.filter((o) => o.observation_type === 'simulated_model_test');
  const unavailable = observations.filter((o) => o.observation_type === 'unavailable');

  const brandMentions = measured.filter((o) => o.brand_mentioned).length;
  const siteCitations = measured.filter((o) => o.website_cited).length;

  const topicMap = new Map<string, { topic: string; queries: number; mentions: number; citations: number }>();
  const compMap = new Map<string, number>();
  const urlMap = new Map<string, number>();

  for (const o of observations) {
    const t = topicMap.get(o.topic) ?? { topic: o.topic, queries: 0, mentions: 0, citations: 0 };
    t.queries++;
    if (o.brand_mentioned) t.mentions++;
    if (o.website_cited) t.citations++;
    topicMap.set(o.topic, t);
    for (const c of o.competitors_mentioned) compMap.set(c, (compMap.get(c) ?? 0) + 1);
    for (const u of o.cited_urls) urlMap.set(u, (urlMap.get(u) ?? 0) + 1);
  }

  return {
    total_queries: observations.length,
    actual_observed_count: actual.length,
    simulated_count: simulated.length,
    unavailable_count: unavailable.length,
    brand_mention_rate: measured.length > 0 ? Math.round((brandMentions / measured.length) * 100) : null,
    website_citation_rate: measured.length > 0 ? Math.round((siteCitations / measured.length) * 100) : null,
    query_coverage_rate: observations.length > 0 ? Math.round((measured.length / observations.length) * 100) : 0,
    topic_visibility: Array.from(topicMap.values()),
    competitor_mention_share: Array.from(compMap.entries()).map(([competitor, mentions]) => ({ competitor, mentions })),
    citation_url_distribution: Array.from(urlMap.entries()).map(([url, count]) => ({ url, count })).sort((a, b) => b.count - a.count),
    formula_note:
      'Rates divide matching observations by executed (non-unavailable) queries. ' +
      'Simulated LLM model tests are tracked separately and never presented as live Google AI Overviews, ChatGPT Search, or Perplexity rankings.',
  };
}

export async function executeAiVisibilityTest(params: {
  store: PlatformSqliteStore;
  userId: string;
  brandName: string;
  domain: string;
  queries: VisibilityQuerySpec[];
  competitors: { name: string; domain: string }[];
  preferredResearchProviderKey?: string;
  allowSimulatedModelFallback?: boolean;
  fetchFn?: typeof fetch;
}): Promise<{ observations: VisibilityObservationResult[]; metrics: VisibilityMetricsSummary; providers_used: string[] }> {
  const { store, userId, brandName, domain, queries, competitors } = params;
  const observations: VisibilityObservationResult[] = [];
  const providersUsed = new Set<string>();

  const enabledResearch = store.cms.listResearchProvidersAdmin(false).filter((p) => p.is_enabled && !p.is_archived && p.api_key_configured);
  const chosenResearchKey =
    params.preferredResearchProviderKey && enabledResearch.some((p) => p.provider_key === params.preferredResearchProviderKey)
      ? params.preferredResearchProviderKey
      : enabledResearch[0]?.provider_key;

  for (const spec of queries) {
    const now = new Date().toISOString();
    // 1. Prefer real research/search provider (actual_observed)
    if (chosenResearchKey) {
      const r = await executeAuthorizedResearchQuery(store, userId, spec.query, chosenResearchKey, params.fetchFn);
      if (r.ok) {
        providersUsed.add(r.provider_name);
        const combinedText = [r.provider_summary || '', ...r.sources.map((s) => `${s.title} ${s.snippet}`)].join(' ');
        const urls = r.sources.map((s) => s.url);
        const ev = extractMentionEvidence({ text: combinedText, sourceUrls: urls, brandName, domain, competitors });
        observations.push({
          query: spec.query,
          topic: spec.topic,
          intent: spec.intent,
          observation_type: 'actual_observed',
          platform: r.provider_name,
          model: chosenResearchKey,
          brand_mentioned: ev.brand_mentioned,
          website_cited: ev.website_cited,
          cited_urls: ev.cited_urls,
          competitors_mentioned: ev.competitors_mentioned,
          response_excerpt: (r.provider_summary || r.sources.map((s) => `${s.title}: ${s.snippet}`).join(' | ')).slice(0, 600),
          missing_info: ev.website_cited
            ? ''
            : 'Website domain did not appear in returned source citations for this query.',
          recommendation: ev.website_cited
            ? 'Preserve factual clarity and freshness on cited URLs.'
            : `Create or strengthen authoritative content addressing "${spec.query}" with clear entity attribution.`,
          created_at: now,
        });
        continue;
      }
    }

    // 2. Optional simulated model test (explicitly labeled — NOT a live search ranking!)
    if (params.allowSimulatedModelFallback) {
      const aiRes = await executeAuthorizedAiAssist(
        store,
        userId,
        {
          action: 'report_summary',
          finding_title: `AI Visibility Simulation Query: ${spec.query}`,
          finding_description: `Respond objectively in 3-5 sentences to the user query: "${spec.query}". Only mention brands or websites you are confident exist.`,
          finding_file_path: domain,
          language_hint: 'text',
        },
        params.fetchFn
      );
      if (aiRes.ok && aiRes.response_markdown) {
        providersUsed.add(`${aiRes.provider_name || 'AI'} (simulated)`);
        const ev = extractMentionEvidence({
          text: aiRes.response_markdown,
          sourceUrls: [],
          brandName,
          domain,
          competitors,
        });
        observations.push({
          query: spec.query,
          topic: spec.topic,
          intent: spec.intent,
          observation_type: 'simulated_model_test',
          platform: aiRes.provider_name || 'Configured LLM',
          model: aiRes.model_used || 'default',
          brand_mentioned: ev.brand_mentioned,
          website_cited: false, // Ordinary LLM completion has no live web citation verification
          cited_urls: [],
          competitors_mentioned: ev.competitors_mentioned,
          response_excerpt: aiRes.response_markdown.slice(0, 600),
          missing_info: 'Simulated LLM recall test only; live search citations were not verified.',
          recommendation: ev.brand_mentioned
            ? 'Confirm live search presence by configuring a web research provider (Perplexity, Tavily, Brave, Exa, or SerpAPI).'
            : 'Improve entity documentation, structured data, and independent citations, then verify with a live research API.',
          created_at: now,
        });
        continue;
      }
    }

    // 3. Honest unavailable state
    observations.push({
      query: spec.query,
      topic: spec.topic,
      intent: spec.intent,
      observation_type: 'unavailable',
      platform: 'none',
      model: 'none',
      brand_mentioned: false,
      website_cited: false,
      cited_urls: [],
      competitors_mentioned: [],
      response_excerpt: '',
      missing_info: 'No authorized web research provider (Perplexity, Tavily, Brave, Exa, or SerpAPI) is configured.',
      recommendation: 'Administrator must enable and add an API key for at least one research provider in Admin -> Research Intelligence.',
      error_message: 'Live AI search visibility measurement unavailable without configured research credentials.',
      created_at: now,
    });
  }

  return {
    observations,
    metrics: computeVisibilityMetrics(observations),
    providers_used: Array.from(providersUsed),
  };
}
