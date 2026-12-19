/**
 * AJK CodeDoctor AI — Dedicated Web Research / Search Provider Gateway
 * Separate from chat AI models. Supports Perplexity, Tavily, Brave Search, Exa, SerpAPI.
 * Enforces SSRF protection, normalized citations, timeouts, and admin failure alerts.
 */

import { isSafeHttpUrl } from './cryptoUtils.ts';
import type { ResearchProviderPublicView } from './cmsAndAdminExtensions.ts';
import type { PlatformSqliteStore } from './platformStore.ts';

export interface NormalizedResearchSource {
  title: string;
  url: string;
  snippet: string;
  published_date?: string;
  source: string;
}

export interface ResearchQueryResult {
  ok: boolean;
  provider_key: string;
  provider_name: string;
  http_status: number | null;
  latency_ms: number;
  sources: NormalizedResearchSource[];
  provider_summary?: string;
  error_category?: string;
  error_message?: string;
  timestamp: string;
}

function isBlockedPrivateHost(urlStr: string): boolean {
  if (!isSafeHttpUrl(urlStr)) return true;
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function classifyHttpError(status: number | null, message: string): string {
  if (status === 401 || status === 403) return 'auth_error';
  if (status === 404) return 'endpoint_not_found';
  if (status === 429) return 'rate_limited';
  if (status && status >= 500) return 'provider_server_error';
  if (/abort|timeout/i.test(message)) return 'timeout';
  if (/ssrf|blocked|unsafe|invalid url/i.test(message)) return 'ssrf_blocked';
  return 'network_or_payload_error';
}

function sanitizeSafeError(raw: string, apiKey: string): string {
  let msg = raw || 'Request failed.';
  if (apiKey && apiKey.length >= 4) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  return msg.replace(/(Bearer\s+)[A-Za-z0-9._\-]{8,}/gi, '$1[REDACTED]').slice(0, 260);
}

export async function runResearchQueryWithConfig(
  cfg: {
    id: string;
    provider_key: string;
    display_name: string;
    engine_type: ResearchProviderPublicView['engine_type'];
    base_url: string;
    api_key: string;
    default_model?: string;
    search_depth?: 'basic' | 'advanced';
    max_results?: number;
    timeout_ms?: number;
    language?: string;
    region?: string;
    include_domains?: string[];
    exclude_domains?: string[];
    freshness?: string;
  },
  query: string,
  fetchFn: typeof fetch = fetch
): Promise<ResearchQueryResult> {
  const started = Date.now();
  const timestamp = new Date().toISOString();

  if (!query.trim()) {
    return {
      ok: false,
      provider_key: cfg.provider_key,
      provider_name: cfg.display_name,
      http_status: null,
      latency_ms: 0,
      sources: [],
      error_category: 'validation_error',
      error_message: 'Search query cannot be empty.',
      timestamp,
    };
  }
  if (!cfg.api_key.trim()) {
    return {
      ok: false,
      provider_key: cfg.provider_key,
      provider_name: cfg.display_name,
      http_status: null,
      latency_ms: 0,
      sources: [],
      error_category: 'auth_error',
      error_message: 'No API key configured for this research provider.',
      timestamp,
    };
  }
  if (isBlockedPrivateHost(cfg.base_url)) {
    return {
      ok: false,
      provider_key: cfg.provider_key,
      provider_name: cfg.display_name,
      http_status: null,
      latency_ms: 0,
      sources: [],
      error_category: 'ssrf_blocked',
      error_message: 'Blocked private, loopback, or invalid research provider base URL.',
      timestamp,
    };
  }

  const maxResults = Math.max(1, Math.min(20, cfg.max_results ?? 5));
  const timeoutMs = Math.max(2000, Math.min(60000, cfg.timeout_ms ?? 12000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let httpStatus: number | null = null;
  try {
    let response: Response;
    if (cfg.engine_type === 'tavily') {
      response = await fetchFn(cfg.base_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: cfg.api_key,
          query,
          search_depth: cfg.search_depth || 'basic',
          max_results: maxResults,
          include_domains: cfg.include_domains?.length ? cfg.include_domains : undefined,
          exclude_domains: cfg.exclude_domains?.length ? cfg.exclude_domains : undefined,
        }),
        signal: controller.signal,
      });
    } else if (cfg.engine_type === 'brave') {
      const url = new URL(cfg.base_url);
      url.searchParams.set('q', query);
      url.searchParams.set('count', String(maxResults));
      if (cfg.freshness) url.searchParams.set('freshness', cfg.freshness);
      if (cfg.language) url.searchParams.set('search_lang', cfg.language);
      if (cfg.region) url.searchParams.set('country', cfg.region);
      response = await fetchFn(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Subscription-Token': cfg.api_key,
        },
        signal: controller.signal,
      });
    } else if (cfg.engine_type === 'exa') {
      response = await fetchFn(cfg.base_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.api_key,
        },
        body: JSON.stringify({
          query,
          numResults: maxResults,
          includeDomains: cfg.include_domains?.length ? cfg.include_domains : undefined,
          excludeDomains: cfg.exclude_domains?.length ? cfg.exclude_domains : undefined,
          contents: { text: { maxCharacters: 400 } },
        }),
        signal: controller.signal,
      });
    } else if (cfg.engine_type === 'serpapi') {
      const url = new URL(cfg.base_url);
      url.searchParams.set('q', query);
      url.searchParams.set('api_key', cfg.api_key);
      url.searchParams.set('num', String(maxResults));
      if (cfg.language) url.searchParams.set('hl', cfg.language);
      if (cfg.region) url.searchParams.set('gl', cfg.region);
      response = await fetchFn(url.toString(), { method: 'GET', signal: controller.signal });
    } else {
      // Perplexity / custom OpenAI-compatible sonar endpoint
      const endpoint = cfg.base_url.replace(/\/+$/, '');
      const finalUrl = endpoint.endsWith('/chat/completions')
        ? endpoint
        : endpoint.endsWith('/v1')
          ? `${endpoint}/chat/completions`
          : endpoint;
      response = await fetchFn(finalUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.api_key}`,
        },
        body: JSON.stringify({
          model: cfg.default_model || 'sonar',
          messages: [{ role: 'user', content: query }],
          max_tokens: 400,
          temperature: 0.1,
        }),
        signal: controller.signal,
      });
    }

    httpStatus = response.status;
    const latency_ms = Date.now() - started;

    if (!response.ok) {
      const rawErr = await response.text().catch(() => '');
      return {
        ok: false,
        provider_key: cfg.provider_key,
        provider_name: cfg.display_name,
        http_status: httpStatus,
        latency_ms,
        sources: [],
        error_category: classifyHttpError(httpStatus, rawErr),
        error_message: sanitizeSafeError(`HTTP ${httpStatus}: ${rawErr}`, cfg.api_key),
        timestamp,
      };
    }

    const data = (await response.json()) as Record<string, unknown>;
    const sources: NormalizedResearchSource[] = [];
    let providerSummary: string | undefined;

    if (cfg.engine_type === 'tavily' && Array.isArray(data.results)) {
      for (const r of data.results as Record<string, unknown>[]) {
        sources.push({
          title: String(r.title || 'Source'),
          url: String(r.url || ''),
          snippet: String(r.content || '').slice(0, 400),
          published_date: r.published_date ? String(r.published_date) : undefined,
          source: 'Tavily',
        });
      }
    } else if (cfg.engine_type === 'brave') {
      const web = (data.web as Record<string, unknown> | undefined)?.results;
      if (Array.isArray(web)) {
        for (const r of web as Record<string, unknown>[]) {
          sources.push({
            title: String(r.title || 'Source'),
            url: String(r.url || ''),
            snippet: String(r.description || '').slice(0, 400),
            published_date: r.age ? String(r.age) : undefined,
            source: 'Brave Search',
          });
        }
      }
    } else if (cfg.engine_type === 'exa' && Array.isArray(data.results)) {
      for (const r of data.results as Record<string, unknown>[]) {
        sources.push({
          title: String(r.title || 'Source'),
          url: String(r.url || ''),
          snippet: String(r.text || '').slice(0, 400),
          published_date: r.publishedDate ? String(r.publishedDate) : undefined,
          source: 'Exa',
        });
      }
    } else if (cfg.engine_type === 'serpapi' && Array.isArray(data.organic_results)) {
      for (const r of data.organic_results as Record<string, unknown>[]) {
        sources.push({
          title: String(r.title || 'Source'),
          url: String(r.link || ''),
          snippet: String(r.snippet || '').slice(0, 400),
          published_date: r.date ? String(r.date) : undefined,
          source: 'SerpAPI',
        });
      }
    } else {
      // Perplexity citations + assistant message
      const choices = data.choices as { message?: { content?: string } }[] | undefined;
      providerSummary = choices?.[0]?.message?.content ? String(choices[0].message.content) : undefined;
      const citations = Array.isArray(data.citations) ? (data.citations as string[]) : [];
      for (const c of citations.slice(0, maxResults)) {
        sources.push({
          title: c,
          url: c,
          snippet: 'Cited source from Perplexity research response.',
          source: 'Perplexity',
        });
      }
    }

    return {
      ok: true,
      provider_key: cfg.provider_key,
      provider_name: cfg.display_name,
      http_status: httpStatus,
      latency_ms,
      sources: sources.filter((s) => isSafeHttpUrl(s.url)),
      provider_summary: providerSummary,
      timestamp,
    };
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : 'Research provider request failed.';
    return {
      ok: false,
      provider_key: cfg.provider_key,
      provider_name: cfg.display_name,
      http_status: httpStatus,
      latency_ms: Date.now() - started,
      sources: [],
      error_category: classifyHttpError(httpStatus, raw),
      error_message: sanitizeSafeError(raw, cfg.api_key),
      timestamp,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testResearchProviderConnection(
  store: PlatformSqliteStore,
  providerId?: string,
  draftOverride?: {
    provider_key?: string;
    display_name?: string;
    engine_type?: ResearchProviderPublicView['engine_type'];
    base_url?: string;
    api_key?: string;
    default_model?: string;
    max_results?: number;
    timeout_ms?: number;
  },
  fetchFn: typeof fetch = fetch
): Promise<ResearchQueryResult> {
  const saved = providerId ? store.cms.getResearchProviderServerOnly(providerId) : null;
  const cfg = {
    id: saved?.id || 'draft',
    provider_key: draftOverride?.provider_key || saved?.provider_key || 'draft',
    display_name: draftOverride?.display_name || saved?.display_name || 'Research Provider',
    engine_type: draftOverride?.engine_type || saved?.engine_type || 'tavily',
    base_url: draftOverride?.base_url || saved?.base_url || '',
    api_key: draftOverride?.api_key?.trim() ? draftOverride.api_key.trim() : saved?.api_key || '',
    default_model: draftOverride?.default_model ?? saved?.default_model ?? '',
    max_results: 2,
    timeout_ms: draftOverride?.timeout_ms ?? saved?.timeout_ms ?? 10000,
  };

  const result = await runResearchQueryWithConfig(cfg, 'OWASP Top 10 web security', fetchFn);

  if (saved) {
    store.cms.recordResearchProviderTestResult(saved.id, {
      ok: result.ok,
      http_status: result.http_status,
      latency_ms: result.latency_ms,
      error_message: result.error_message,
    });
    store.cms.logResearchUsage({
      user_id: null,
      provider_id: saved.id,
      query_text: '[CONNECTION_TEST]',
      status: result.ok ? 'success' : 'error',
      result_count: result.sources.length,
      latency_ms: result.latency_ms,
      error_message: result.error_message,
    });
    if (!result.ok) {
      store.cms.notifyAdmins({
        category: 'ai_failure',
        severity: 'warning',
        title: `Research Provider Test Failed: ${cfg.display_name}`,
        message: `${result.error_category || 'error'}: ${result.error_message || 'Connection test failed.'}`,
        metadata: { provider_id: saved.id, http_status: result.http_status },
      });
    }
  }

  return result;
}

export async function executeAuthorizedResearchQuery(
  store: PlatformSqliteStore,
  userId: string,
  query: string,
  preferredProviderKey?: string,
  fetchFn: typeof fetch = fetch
): Promise<ResearchQueryResult> {
  const provider = store.cms.getResearchProviderServerOnly(preferredProviderKey);
  if (!provider || !provider.is_enabled || provider.is_archived) {
    return {
      ok: false,
      provider_key: preferredProviderKey || 'none',
      provider_name: 'None Configured',
      http_status: null,
      latency_ms: 0,
      sources: [],
      error_category: 'not_configured',
      error_message: 'No enabled research provider is currently configured by the administrator.',
      timestamp: new Date().toISOString(),
    };
  }

  let ent;
  try {
    ent = store.getUserEffectiveEntitlements(userId);
  } catch {
    return {
      ok: false,
      provider_key: provider.provider_key,
      provider_name: provider.display_name,
      http_status: 403,
      latency_ms: 0,
      sources: [],
      error_category: 'auth_error',
      error_message: 'Valid user account is required to run research queries.',
      timestamp: new Date().toISOString(),
    };
  }
  if (!ent.account_active) {
    return {
      ok: false,
      provider_key: provider.provider_key,
      provider_name: provider.display_name,
      http_status: 403,
      latency_ms: 0,
      sources: [],
      error_category: 'account_suspended',
      error_message: 'Your account is suspended or inactive.',
      timestamp: new Date().toISOString(),
    };
  }
  if (
    ent.max_research_api_calls_monthly !== -1 &&
    ent.usage.research_api_calls_month >= ent.max_research_api_calls_monthly
  ) {
    return {
      ok: false,
      provider_key: provider.provider_key,
      provider_name: provider.display_name,
      http_status: 429,
      latency_ms: 0,
      sources: [],
      error_category: 'quota_exceeded',
      error_message: `Monthly research API call limit reached (${ent.usage.research_api_calls_month}/${ent.max_research_api_calls_monthly}) on your ${ent.plan.name} plan.`,
      timestamp: new Date().toISOString(),
    };
  }
  const result = await runResearchQueryWithConfig(provider, query, fetchFn);
  store.cms.logResearchUsage({
    user_id: userId,
    provider_id: provider.id,
    query_text: query,
    status: result.ok ? 'success' : 'error',
    result_count: result.sources.length,
    latency_ms: result.latency_ms,
    error_message: result.error_message,
  });
  return result;
}
