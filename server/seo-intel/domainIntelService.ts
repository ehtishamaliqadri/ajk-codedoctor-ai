/**
 * AJK CodeDoctor AI — Domain Infrastructure (DNS/TLS/RDAP) & Official Authority Metrics Service
 * Strictly separates freely measurable infrastructure checks from third-party paid/keyed authority datasets:
 *  - Moz Links API v2: Domain Authority (DA), Page Authority (PA), Spam Score (x-moz-token)
 *  - Ahrefs API v3: Domain Rating (DR) via paid site-explorer or free public endpoint (requires API key & attribution)
 *  - Majestic API: Trust Flow (TF), Citation Flow (CF), ExtBackLinks, RefDomains (GetIndexItemInfo)
 * Never fabricates authority, backlink, age, or indexing scores when providers are unconfigured or fail.
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import dns from 'node:dns/promises';
import tls from 'node:tls';
import { fetchSafeUrl, parseAndValidatePublicUrl, type DnsLookupAllFn } from '../scanner/ssrfGuard.ts';

export interface AuthorityProviderConfig {
  provider_key: 'moz' | 'ahrefs' | 'majestic';
  display_name: string;
  enabled: boolean;
  api_key: string;
  base_url: string;
  use_free_endpoint?: boolean;
  cache_ttl_hours?: number;
  daily_limit?: number;
  pricing_note: string;
  docs_url: string;
  attribution_note: string;
}

export type MetricStatus =
  | 'available'
  | 'not_configured'
  | 'disabled'
  | 'auth_error'
  | 'rate_limited'
  | 'timeout'
  | 'error';

export interface AuthorityMetricEntry {
  provider: 'moz' | 'ahrefs' | 'majestic';
  provider_name: string;
  metric_key: string;
  metric_label: string;
  value: number | string | null;
  status: MetricStatus;
  target: string;
  retrieved_at: string;
  cached?: boolean;
  attribution: string;
  limitation: string;
}

export interface AuthorityProviderSnapshot {
  provider: 'moz' | 'ahrefs' | 'majestic';
  provider_name: string;
  status: MetricStatus;
  target: string;
  endpoint_used: string;
  retrieved_at: string;
  cached: boolean;
  http_status: number | null;
  error_message?: string;
  attribution: string;
  metrics: AuthorityMetricEntry[];
}

export interface DnsRecordsSnapshot {
  domain: string;
  resolved: boolean;
  a: string[];
  aaaa: string[];
  cname: string[];
  mx: { exchange: string; priority: number }[];
  ns: string[];
  txt: string[];
  soa: Record<string, string | number> | null;
  errors: string[];
  observed_at: string;
  source: string;
  limitation: string;
}

export interface TlsCertificateSnapshot {
  host: string;
  port: number;
  available: boolean;
  valid: boolean;
  hostname_match: boolean;
  protocol: string | null;
  issuer: string | null;
  subject: string | null;
  valid_from: string | null;
  valid_to: string | null;
  days_remaining: number | null;
  expired: boolean;
  error?: string;
  observed_at: string;
  source: string;
}

export interface RdapDomainSnapshot {
  domain: string;
  available: boolean;
  status: 'available' | 'unavailable' | 'timeout' | 'error';
  registrar: string | null;
  registered_at: string | null;
  expires_at: string | null;
  updated_at: string | null;
  estimated_age_years: number | null;
  domain_statuses: string[];
  source: string;
  observed_at: string;
  note: string;
}

export interface DomainCanonicalCheck {
  http_redirects_to_https: boolean | null;
  http_status: number | null;
  http_final_url: string | null;
  www_consistent: boolean | null;
  www_final_url: string | null;
  apex_final_url: string | null;
  response_ms: number | null;
  note: string;
}

export interface DomainInfrastructureReport {
  target_url: string;
  domain: string;
  observed_at: string;
  dns: DnsRecordsSnapshot;
  tls: TlsCertificateSnapshot;
  canonical_checks: DomainCanonicalCheck;
  rdap: RdapDomainSnapshot;
  limitations: string[];
}

export const AUTHORITY_PROVIDER_DEFAULTS: Record<'moz' | 'ahrefs' | 'majestic', Omit<AuthorityProviderConfig, 'api_key' | 'enabled'>> = {
  moz: {
    provider_key: 'moz',
    display_name: 'Moz Links API v2',
    base_url: 'https://lsapi.seomoz.com/v2/url_metrics',
    cache_ttl_hours: 72,
    daily_limit: 50,
    pricing_note: 'Requires a Moz API token (paid/quota-metered plan via moz.com/api/dashboard).',
    docs_url: 'https://moz.com/help/links-api/making-calls/url-metrics',
    attribution_note: 'DA, PA, and Spam Score are proprietary Moz metrics (not Google metrics).',
  },
  ahrefs: {
    provider_key: 'ahrefs',
    display_name: 'Ahrefs API v3',
    base_url: 'https://api.ahrefs.com/v3/public/domain-rating-free',
    use_free_endpoint: true,
    cache_ttl_hours: 72,
    daily_limit: 100,
    pricing_note: 'Free public DR endpoint requires a free Ahrefs API v3 key (subject to Ahrefs Domain Rating License & attribution). Paid /v3/site-explorer/domain-rating requires Lite+ plan and consumes API units.',
    docs_url: 'https://docs.ahrefs.com/docs/api/reference/introduction',
    attribution_note: 'Domain Rating by Ahrefs (https://ahrefs.com/). Not equivalent to Moz DA or Google metrics.',
  },
  majestic: {
    provider_key: 'majestic',
    display_name: 'Majestic API',
    base_url: 'https://api.majestic.com/api/json',
    cache_ttl_hours: 72,
    daily_limit: 50,
    pricing_note: 'Requires a paid Majestic API key; GetIndexItemInfo consumes Index Item Units.',
    docs_url: 'https://developer-support.majestic.com/',
    attribution_note: 'Trust Flow (TF) and Citation Flow (CF) are proprietary Majestic metrics (not Google metrics).',
  },
};

export function extractRegistrableHostname(input: string): string {
  const raw = input.trim().toLowerCase();
  if (!raw) return '';
  try {
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return new URL(withProto).hostname.replace(/^www\./, '').replace(/\.$/, '');
  } catch {
    return raw.replace(/^https?:\/\//i, '').replace(/^www\./, '').split('/')[0].split(':')[0].replace(/\.$/, '');
  }
}

export interface DnsInspectorDeps {
  resolve4?: (host: string) => Promise<string[]>;
  resolve6?: (host: string) => Promise<string[]>;
  resolveCname?: (host: string) => Promise<string[]>;
  resolveMx?: (host: string) => Promise<{ exchange: string; priority: number }[]>;
  resolveNs?: (host: string) => Promise<string[]>;
  resolveTxt?: (host: string) => Promise<string[][]>;
  resolveSoa?: (host: string) => Promise<Record<string, string | number>>;
}

export async function inspectDnsRecords(domainInput: string, deps: DnsInspectorDeps = {}): Promise<DnsRecordsSnapshot> {
  const domain = extractRegistrableHostname(domainInput);
  const now = new Date().toISOString();
  const errors: string[] = [];

  const safeCall = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'ENODATA' && code !== 'ENOTFOUND' && code !== 'SERVFAIL') {
        errors.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
      }
      return fallback;
    }
  };

  const [a, aaaa, cname, mx, ns, txtRows, soa] = await Promise.all([
    safeCall('A', () => (deps.resolve4 ? deps.resolve4(domain) : dns.resolve4(domain)), [] as string[]),
    safeCall('AAAA', () => (deps.resolve6 ? deps.resolve6(domain) : dns.resolve6(domain)), [] as string[]),
    safeCall('CNAME', () => (deps.resolveCname ? deps.resolveCname(domain) : dns.resolveCname(domain)), [] as string[]),
    safeCall('MX', () => (deps.resolveMx ? deps.resolveMx(domain) : dns.resolveMx(domain)), [] as { exchange: string; priority: number }[]),
    safeCall('NS', () => (deps.resolveNs ? deps.resolveNs(domain) : dns.resolveNs(domain)), [] as string[]),
    safeCall('TXT', () => (deps.resolveTxt ? deps.resolveTxt(domain) : dns.resolveTxt(domain)), [] as string[][]),
    safeCall(
      'SOA',
      () => (deps.resolveSoa ? deps.resolveSoa(domain) : (dns.resolveSoa(domain) as unknown as Promise<Record<string, string | number>>)),
      null as Record<string, string | number> | null
    ),
  ]);

  const txt = txtRows.map((parts) => parts.join('')).slice(0, 40);
  const resolved = a.length > 0 || aaaa.length > 0 || cname.length > 0 || ns.length > 0;

  return {
    domain,
    resolved,
    a: a.slice(0, 20),
    aaaa: aaaa.slice(0, 20),
    cname: cname.slice(0, 10),
    mx: mx.sort((x, y) => x.priority - y.priority).slice(0, 20),
    ns: ns.slice(0, 20),
    txt,
    soa,
    errors: errors.slice(0, 10),
    observed_at: now,
    source: 'node:dns/promises (system recursive resolver)',
    limitation: 'DNS records reflect server resolver view only. DNS resolution does not imply Google indexing or domain authority. Global propagation requires multi-region probes.',
  };
}

export async function inspectTlsCertificate(
  hostInput: string,
  opts: { port?: number; timeoutMs?: number; lookupFn?: DnsLookupAllFn; allowLocalForTests?: boolean } = {}
): Promise<TlsCertificateSnapshot> {
  const host = extractRegistrableHostname(hostInput);
  const port = opts.port ?? 443;
  const timeoutMs = Math.max(1500, Math.min(10000, opts.timeoutMs ?? 6000));
  const now = new Date().toISOString();

  try {
    await parseAndValidatePublicUrl(`https://${host}/`, {
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
    });
  } catch (err) {
    return {
      host,
      port,
      available: false,
      valid: false,
      hostname_match: false,
      protocol: null,
      issuer: null,
      subject: null,
      valid_from: null,
      valid_to: null,
      days_remaining: null,
      expired: false,
      error: err instanceof Error ? err.message : 'Host blocked by SSRF guard.',
      observed_at: now,
      source: 'node:tls (SSRF-guarded)',
    };
  }

  return await new Promise<TlsCertificateSnapshot>((resolve) => {
    let settled = false;
    const finish = (snap: TlsCertificateSnapshot) => {
      if (settled) return;
      settled = true;
      resolve(snap);
    };

    const socket = tls.connect({
      host,
      port,
      servername: host,
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });

    socket.once('secureConnect', () => {
      try {
        const cert = socket.getPeerCertificate(false);
        const authorized = socket.authorized;
        const authErr = socket.authorizationError ? String(socket.authorizationError) : undefined;
        const protocol = socket.getProtocol() || null;
        const validFrom = cert?.valid_from ? new Date(cert.valid_from).toISOString() : null;
        const validTo = cert?.valid_to ? new Date(cert.valid_to).toISOString() : null;
        const daysRemaining = validTo ? Math.floor((new Date(validTo).getTime() - Date.now()) / 86400000) : null;
        const expired = typeof daysRemaining === 'number' ? daysRemaining < 0 : false;
        const hostnameErr = tls.checkServerIdentity(host, cert);
        const pickCertField = (val: string | string[] | undefined): string | null =>
          Array.isArray(val) ? (val[0] ?? null) : (val ?? null);
        const issuerStr = cert?.issuer ? (pickCertField(cert.issuer.O) || pickCertField(cert.issuer.CN) || JSON.stringify(cert.issuer)) : null;
        const subjectStr = cert?.subject ? (pickCertField(cert.subject.CN) || JSON.stringify(cert.subject)) : null;
        socket.end();
        finish({
          host,
          port,
          available: Boolean(cert && Object.keys(cert).length > 0),
          valid: Boolean(authorized && !expired && !hostnameErr),
          hostname_match: !hostnameErr,
          protocol,
          issuer: issuerStr,
          subject: subjectStr,
          valid_from: validFrom,
          valid_to: validTo,
          days_remaining: daysRemaining,
          expired,
          error: authErr || (hostnameErr ? hostnameErr.message : undefined),
          observed_at: now,
          source: 'node:tls (direct TLS handshake)',
        });
      } catch (err) {
        socket.destroy();
        finish({
          host,
          port,
          available: false,
          valid: false,
          hostname_match: false,
          protocol: null,
          issuer: null,
          subject: null,
          valid_from: null,
          valid_to: null,
          days_remaining: null,
          expired: false,
          error: err instanceof Error ? err.message : 'TLS inspection error.',
          observed_at: now,
          source: 'node:tls (direct TLS handshake)',
        });
      }
    });

    socket.once('timeout', () => {
      socket.destroy();
      finish({
        host,
        port,
        available: false,
        valid: false,
        hostname_match: false,
        protocol: null,
        issuer: null,
        subject: null,
        valid_from: null,
        valid_to: null,
        days_remaining: null,
        expired: false,
        error: `TLS handshake timed out after ${timeoutMs}ms.`,
        observed_at: now,
        source: 'node:tls (direct TLS handshake)',
      });
    });

    socket.once('error', (err) => {
      socket.destroy();
      finish({
        host,
        port,
        available: false,
        valid: false,
        hostname_match: false,
        protocol: null,
        issuer: null,
        subject: null,
        valid_from: null,
        valid_to: null,
        days_remaining: null,
        expired: false,
        error: err.message,
        observed_at: now,
        source: 'node:tls (direct TLS handshake)',
      });
    });
  });
}

export async function inspectRdapDomain(
  domainInput: string,
  opts: { fetchFn?: typeof fetch; lookupFn?: DnsLookupAllFn; allowLocalForTests?: boolean; timeoutMs?: number } = {}
): Promise<RdapDomainSnapshot> {
  const domain = extractRegistrableHostname(domainInput);
  const now = new Date().toISOString();
  if (!domain || !domain.includes('.')) {
    return {
      domain,
      available: false,
      status: 'unavailable',
      registrar: null,
      registered_at: null,
      expires_at: null,
      updated_at: null,
      estimated_age_years: null,
      domain_statuses: [],
      source: 'RDAP (rdap.org)',
      observed_at: now,
      note: 'Valid registrable domain name is required for RDAP lookup.',
    };
  }
  try {
    const res = await fetchSafeUrl(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      fetchFn: opts.fetchFn,
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
      timeoutMs: opts.timeoutMs ?? 6000,
      maxBytes: 256 * 1024,
      maxRedirects: 4,
      headers: { Accept: 'application/rdap+json, application/json' },
    });
    if (res.status !== 200) {
      return {
        domain,
        available: false,
        status: 'unavailable',
        registrar: null,
        registered_at: null,
        expires_at: null,
        updated_at: null,
        estimated_age_years: null,
        domain_statuses: [],
        source: 'RDAP (rdap.org)',
        observed_at: now,
        note: `RDAP returned HTTP ${res.status}. Some ccTLDs restrict public RDAP lookups.`,
      };
    }
    const json = JSON.parse(res.bodyText) as {
      events?: { eventAction?: string; eventDate?: string }[];
      status?: string[];
      entities?: { roles?: string[]; vcardArray?: [string, [string, unknown, string, string][]] }[];
    };
    const findEvent = (action: string) =>
      json.events?.find((e) => String(e.eventAction || '').toLowerCase() === action)?.eventDate || null;
    const registeredAt = findEvent('registration');
    const expiresAt = findEvent('expiration');
    const updatedAt = findEvent('last changed') || findEvent('last update of rdap database');
    let registrar: string | null = null;
    const regEntity = json.entities?.find((ent) => ent.roles?.includes('registrar'));
    if (regEntity?.vcardArray?.[1]) {
      const fn = regEntity.vcardArray[1].find((row) => row[0] === 'fn');
      if (fn && typeof fn[3] === 'string') registrar = fn[3];
    }
    const ageYears = registeredAt
      ? Math.max(0, Number(((Date.now() - new Date(registeredAt).getTime()) / (365.25 * 86400000)).toFixed(2)))
      : null;

    return {
      domain,
      available: true,
      status: 'available',
      registrar,
      registered_at: registeredAt,
      expires_at: expiresAt,
      updated_at: updatedAt,
      estimated_age_years: Number.isFinite(ageYears) ? ageYears : null,
      domain_statuses: Array.isArray(json.status) ? json.status.slice(0, 12) : [],
      source: 'RDAP (rdap.org public bootstrap)',
      observed_at: now,
      note: 'Observed from public RDAP registration record. Domain age is informational and not a guaranteed ranking factor.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'RDAP lookup failed.';
    return {
      domain,
      available: false,
      status: /timeout|abort/i.test(msg) ? 'timeout' : 'error',
      registrar: null,
      registered_at: null,
      expires_at: null,
      updated_at: null,
      estimated_age_years: null,
      domain_statuses: [],
      source: 'RDAP (rdap.org)',
      observed_at: now,
      note: msg,
    };
  }
}

export async function inspectDomainCanonicalChecks(
  targetUrl: string,
  opts: { fetchFn?: typeof fetch; lookupFn?: DnsLookupAllFn; allowLocalForTests?: boolean; timeoutMs?: number } = {}
): Promise<DomainCanonicalCheck> {
  const domain = extractRegistrableHostname(targetUrl);
  const timeoutMs = opts.timeoutMs ?? 6000;
  let httpRedirectsToHttps: boolean | null = null;
  let httpStatus: number | null = null;
  let httpFinalUrl: string | null = null;
  let apexFinalUrl: string | null = null;
  let wwwFinalUrl: string | null = null;
  let responseMs: number | null = null;

  try {
    const started = Date.now();
    const res = await fetchSafeUrl(`http://${domain}/`, {
      fetchFn: opts.fetchFn,
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
      timeoutMs,
      maxBytes: 128 * 1024,
      maxRedirects: 5,
    });
    responseMs = Date.now() - started;
    httpStatus = res.status;
    httpFinalUrl = res.finalUrl;
    httpRedirectsToHttps = res.finalUrl.toLowerCase().startsWith('https://');
  } catch {
    // Non-fatal
  }

  try {
    const apex = await fetchSafeUrl(`https://${domain}/`, {
      fetchFn: opts.fetchFn,
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
      timeoutMs,
      maxBytes: 128 * 1024,
      maxRedirects: 5,
    });
    apexFinalUrl = apex.finalUrl;
  } catch {
    // Non-fatal
  }

  try {
    const www = await fetchSafeUrl(`https://www.${domain}/`, {
      fetchFn: opts.fetchFn,
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
      timeoutMs,
      maxBytes: 128 * 1024,
      maxRedirects: 5,
    });
    wwwFinalUrl = www.finalUrl;
  } catch {
    // Non-fatal
  }

  let wwwConsistent: boolean | null = null;
  if (apexFinalUrl && wwwFinalUrl) {
    try {
      const h1 = new URL(apexFinalUrl).hostname.toLowerCase();
      const h2 = new URL(wwwFinalUrl).hostname.toLowerCase();
      wwwConsistent = h1 === h2;
    } catch {
      wwwConsistent = null;
    }
  }

  return {
    http_redirects_to_https: httpRedirectsToHttps,
    http_status: httpStatus,
    http_final_url: httpFinalUrl,
    www_consistent: wwwConsistent,
    www_final_url: wwwFinalUrl,
    apex_final_url: apexFinalUrl,
    response_ms: responseMs,
    note: 'Observed via SSRF-guarded HTTP/HTTPS HEAD-equivalent GET checks.',
  };
}

export async function runDomainInfrastructureAudit(
  targetUrl: string,
  opts: {
    fetchFn?: typeof fetch;
    lookupFn?: DnsLookupAllFn;
    dnsDeps?: DnsInspectorDeps;
    allowLocalForTests?: boolean;
    includeRdap?: boolean;
  } = {}
): Promise<DomainInfrastructureReport> {
  const domain = extractRegistrableHostname(targetUrl);
  const now = new Date().toISOString();
  const [dnsRes, tlsRes, canonicalChecks, rdapRes] = await Promise.all([
    inspectDnsRecords(domain, opts.dnsDeps),
    inspectTlsCertificate(domain, { lookupFn: opts.lookupFn, allowLocalForTests: opts.allowLocalForTests }),
    inspectDomainCanonicalChecks(targetUrl, {
      fetchFn: opts.fetchFn,
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
    }),
    opts.includeRdap === false
      ? Promise.resolve<RdapDomainSnapshot>({
          domain,
          available: false,
          status: 'unavailable',
          registrar: null,
          registered_at: null,
          expires_at: null,
          updated_at: null,
          estimated_age_years: null,
          domain_statuses: [],
          source: 'RDAP',
          observed_at: now,
          note: 'RDAP check skipped.',
        })
      : inspectRdapDomain(domain, { fetchFn: opts.fetchFn, lookupFn: opts.lookupFn, allowLocalForTests: opts.allowLocalForTests }),
  ]);

  const limitations = [
    'DNS/TLS/RDAP checks reflect server network observations only and do not measure Google indexing or backlink authority.',
    'Multi-region DNS propagation requires distributed resolvers and is not inferred from a single lookup.',
  ];
  if (!rdapRes.available) {
    limitations.push(`RDAP domain registration data unavailable: ${rdapRes.note}`);
  }

  return {
    target_url: targetUrl,
    domain,
    observed_at: now,
    dns: dnsRes,
    tls: tlsRes,
    canonical_checks: canonicalChecks,
    rdap: rdapRes,
    limitations,
  };
}

// ==================== OFFICIAL AUTHORITY METRICS PROVIDERS ====================

function assertSafeProviderEndpoint(endpoint: string): void {
  const parsed = new URL(endpoint);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Authority provider base_url must use http:// or https://.');
  }
  const h = parsed.hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  ) {
    throw new Error('Authority provider base_url cannot target private, loopback, or link-local hosts.');
  }
}

function statusFromHttp(code: number): MetricStatus {
  if (code === 401 || code === 403) return 'auth_error';
  if (code === 429) return 'rate_limited';
  return 'error';
}

function makeUnavailableSnapshot(
  cfg: AuthorityProviderConfig,
  target: string,
  status: MetricStatus,
  endpoint: string,
  errorMessage: string,
  metricSpecs: { key: string; label: string }[]
): AuthorityProviderSnapshot {
  const now = new Date().toISOString();
  return {
    provider: cfg.provider_key,
    provider_name: cfg.display_name,
    status,
    target,
    endpoint_used: endpoint,
    retrieved_at: now,
    cached: false,
    http_status: null,
    error_message: errorMessage,
    attribution: cfg.attribution_note,
    metrics: metricSpecs.map((m) => ({
      provider: cfg.provider_key,
      provider_name: cfg.display_name,
      metric_key: m.key,
      metric_label: m.label,
      value: null,
      status,
      target,
      retrieved_at: now,
      attribution: cfg.attribution_note,
      limitation: errorMessage,
    })),
  };
}

export async function fetchMozUrlMetrics(
  cfg: AuthorityProviderConfig,
  targetInput: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 10000
): Promise<AuthorityProviderSnapshot> {
  const target = extractRegistrableHostname(targetInput);
  const endpoint = (cfg.base_url || AUTHORITY_PROVIDER_DEFAULTS.moz.base_url).trim();
  const specs = [
    { key: 'moz_domain_authority', label: 'Domain Authority (DA)' },
    { key: 'moz_page_authority', label: 'Page Authority (PA)' },
    { key: 'moz_spam_score', label: 'Spam Score' },
    { key: 'moz_linking_root_domains', label: 'Linking Root Domains' },
    { key: 'moz_external_links', label: 'External Links' },
  ];

  if (!cfg.enabled) {
    return makeUnavailableSnapshot(cfg, target, 'disabled', endpoint, 'Moz Links API provider is disabled by the administrator.', specs);
  }
  if (!cfg.api_key.trim()) {
    return makeUnavailableSnapshot(cfg, target, 'not_configured', endpoint, 'No Moz API token configured. DA, PA, and Spam Score require an authorized Moz Links API v2 token.', specs);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const now = new Date().toISOString();

  try {
    assertSafeProviderEndpoint(endpoint);
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-moz-token': cfg.api_key.trim(),
      },
      body: JSON.stringify({ targets: [target] }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const st = statusFromHttp(res.status);
      const snap = makeUnavailableSnapshot(cfg, target, st, endpoint, `Moz API HTTP ${res.status}: ${txt.slice(0, 180)}`, specs);
      snap.http_status = res.status;
      return snap;
    }
    const data = (await res.json()) as {
      results?: {
        domain_authority?: number;
        page_authority?: number;
        spam_score?: number;
        root_domains_to_root_domain?: number;
        external_pages_to_root_domain?: number;
      }[];
    };
    const row = data.results?.[0];
    if (!row) {
      return makeUnavailableSnapshot(cfg, target, 'error', endpoint, 'Moz API returned no url_metrics result for this target.', specs);
    }

    const mk = (key: string, label: string, val: number | undefined): AuthorityMetricEntry => ({
      provider: 'moz',
      provider_name: cfg.display_name,
      metric_key: key,
      metric_label: label,
      value: typeof val === 'number' && Number.isFinite(val) ? val : null,
      status: typeof val === 'number' && Number.isFinite(val) ? 'available' : 'error',
      target,
      retrieved_at: now,
      attribution: cfg.attribution_note,
      limitation: 'Official Moz Links API v2 metric.',
    });

    return {
      provider: 'moz',
      provider_name: cfg.display_name,
      status: 'available',
      target,
      endpoint_used: endpoint,
      retrieved_at: now,
      cached: false,
      http_status: res.status,
      attribution: cfg.attribution_note,
      metrics: [
        mk('moz_domain_authority', 'Domain Authority (DA)', row.domain_authority),
        mk('moz_page_authority', 'Page Authority (PA)', row.page_authority),
        mk('moz_spam_score', 'Spam Score', row.spam_score),
        mk('moz_linking_root_domains', 'Linking Root Domains', row.root_domains_to_root_domain),
        mk('moz_external_links', 'External Links', row.external_pages_to_root_domain),
      ],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Moz API request failed.';
    return makeUnavailableSnapshot(cfg, target, /abort|timeout/i.test(msg) ? 'timeout' : 'error', endpoint, msg, specs);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAhrefsDomainRating(
  cfg: AuthorityProviderConfig,
  targetInput: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 10000
): Promise<AuthorityProviderSnapshot> {
  const target = extractRegistrableHostname(targetInput);
  const useFree = cfg.use_free_endpoint !== false;
  const defaultEp = useFree
    ? 'https://api.ahrefs.com/v3/public/domain-rating-free'
    : 'https://api.ahrefs.com/v3/site-explorer/domain-rating';
  const baseEndpoint = (cfg.base_url || defaultEp).trim();
  const specs = useFree
    ? [{ key: 'ahrefs_domain_rating', label: 'Domain Rating (DR)' }]
    : [
        { key: 'ahrefs_domain_rating', label: 'Domain Rating (DR)' },
        { key: 'ahrefs_rank', label: 'Ahrefs Rank' },
      ];

  if (!cfg.enabled) {
    return makeUnavailableSnapshot(cfg, target, 'disabled', baseEndpoint, 'Ahrefs API v3 provider is disabled by the administrator.', specs);
  }
  if (!cfg.api_key.trim()) {
    return makeUnavailableSnapshot(cfg, target, 'not_configured', baseEndpoint, 'No Ahrefs API v3 bearer key configured. Even the free /v3/public/domain-rating-free endpoint requires an API key and attribution.', specs);
  }

  const today = new Date().toISOString().slice(0, 10);
  const url = new URL(baseEndpoint);
  url.searchParams.set('target', target);
  if (!useFree && !url.searchParams.has('date')) {
    url.searchParams.set('date', today);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const now = new Date().toISOString();

  try {
    assertSafeProviderEndpoint(url.toString());
    const res = await fetchFn(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${cfg.api_key.trim()}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const st = statusFromHttp(res.status);
      const snap = makeUnavailableSnapshot(cfg, target, st, baseEndpoint, `Ahrefs API HTTP ${res.status}: ${txt.slice(0, 180)}`, specs);
      snap.http_status = res.status;
      return snap;
    }
    const data = (await res.json()) as {
      domain_rating?: number | { domain_rating?: number; ahrefs_rank?: number };
      results?: { domain_rating?: number }[];
    };
    const drValue =
      typeof data.domain_rating === 'number'
        ? data.domain_rating
        : typeof data.domain_rating?.domain_rating === 'number'
          ? data.domain_rating.domain_rating
          : typeof data.results?.[0]?.domain_rating === 'number'
            ? data.results[0].domain_rating
            : null;
    const rankValue = typeof data.domain_rating === 'object' && data.domain_rating ? data.domain_rating.ahrefs_rank ?? null : null;

    const metrics: AuthorityMetricEntry[] = [
      {
        provider: 'ahrefs',
        provider_name: cfg.display_name,
        metric_key: 'ahrefs_domain_rating',
        metric_label: 'Domain Rating (DR)',
        value: drValue,
        status: drValue !== null ? 'available' : 'error',
        target,
        retrieved_at: now,
        attribution: 'Domain Rating by Ahrefs (https://ahrefs.com/)',
        limitation: useFree
          ? 'Fetched from Ahrefs free public endpoint (governed by Ahrefs Domain Rating License; attribution required).'
          : 'Fetched from Ahrefs paid Site Explorer API v3.',
      },
    ];
    if (!useFree) {
      metrics.push({
        provider: 'ahrefs',
        provider_name: cfg.display_name,
        metric_key: 'ahrefs_rank',
        metric_label: 'Ahrefs Rank',
        value: rankValue,
        status: rankValue !== null ? 'available' : 'error',
        target,
        retrieved_at: now,
        attribution: 'Domain Rating by Ahrefs (https://ahrefs.com/)',
        limitation: 'Paid Site Explorer API v3 metric.',
      });
    }
    return {
      provider: 'ahrefs',
      provider_name: cfg.display_name,
      status: drValue !== null ? 'available' : 'error',
      target,
      endpoint_used: baseEndpoint,
      retrieved_at: now,
      cached: false,
      http_status: res.status,
      attribution: 'Domain Rating by Ahrefs (https://ahrefs.com/)',
      metrics,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Ahrefs API request failed.';
    return makeUnavailableSnapshot(cfg, target, /abort|timeout/i.test(msg) ? 'timeout' : 'error', baseEndpoint, msg, specs);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchMajesticMetrics(
  cfg: AuthorityProviderConfig,
  targetInput: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 10000
): Promise<AuthorityProviderSnapshot> {
  const target = extractRegistrableHostname(targetInput);
  const endpoint = (cfg.base_url || AUTHORITY_PROVIDER_DEFAULTS.majestic.base_url).trim();
  const specs = [
    { key: 'majestic_trust_flow', label: 'Trust Flow (TF)' },
    { key: 'majestic_citation_flow', label: 'Citation Flow (CF)' },
    { key: 'majestic_ref_domains', label: 'Referring Domains' },
    { key: 'majestic_ext_backlinks', label: 'External Backlinks' },
    { key: 'majestic_topical_trust', label: 'Topical Trust Flow' },
  ];

  if (!cfg.enabled) {
    return makeUnavailableSnapshot(cfg, target, 'disabled', endpoint, 'Majestic API provider is disabled by the administrator.', specs);
  }
  if (!cfg.api_key.trim()) {
    return makeUnavailableSnapshot(cfg, target, 'not_configured', endpoint, 'No Majestic API key configured. Trust Flow, Citation Flow, and backlink counts require an authorized Majestic API key.', specs);
  }

  const url = new URL(endpoint);
  url.searchParams.set('app_api_key', cfg.api_key.trim());
  url.searchParams.set('cmd', 'GetIndexItemInfo');
  url.searchParams.set('items', '1');
  url.searchParams.set('item0', target);
  url.searchParams.set('datasource', 'fresh');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const now = new Date().toISOString();

  try {
    assertSafeProviderEndpoint(url.toString());
    const res = await fetchFn(url.toString(), { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const st = statusFromHttp(res.status);
      const snap = makeUnavailableSnapshot(cfg, target, st, endpoint, `Majestic API HTTP ${res.status}: ${txt.slice(0, 180)}`, specs);
      snap.http_status = res.status;
      return snap;
    }
    const data = (await res.json()) as {
      Code?: string;
      ErrorMessage?: string;
      DataTables?: { Results?: { Data?: Record<string, unknown>[] } };
    };
    if (data.Code && data.Code !== 'OK') {
      const st: MetricStatus = /key|auth|denied/i.test(data.Code + ' ' + (data.ErrorMessage || '')) ? 'auth_error' : 'error';
      return makeUnavailableSnapshot(cfg, target, st, endpoint, `Majestic API ${data.Code}: ${data.ErrorMessage || 'Unknown error'}`, specs);
    }
    const row = data.DataTables?.Results?.Data?.[0];
    if (!row) {
      return makeUnavailableSnapshot(cfg, target, 'error', endpoint, 'Majestic returned no Results table row.', specs);
    }
    const num = (k: string) => (typeof row[k] === 'number' && Number.isFinite(row[k]) ? Number(row[k]) : row[k] !== undefined && row[k] !== '' && Number.isFinite(Number(row[k])) ? Number(row[k]) : null);
    const topic0 = row.TopicalTrustFlow_Topic_0 ? `${row.TopicalTrustFlow_Topic_0} (${row.TopicalTrustFlow_Value_0 ?? 0})` : null;

    const mk = (key: string, label: string, val: number | string | null): AuthorityMetricEntry => ({
      provider: 'majestic',
      provider_name: cfg.display_name,
      metric_key: key,
      metric_label: label,
      value: val,
      status: val !== null ? 'available' : 'error',
      target,
      retrieved_at: now,
      attribution: cfg.attribution_note,
      limitation: 'Official Majestic API GetIndexItemInfo metric (fresh index).',
    });

    return {
      provider: 'majestic',
      provider_name: cfg.display_name,
      status: 'available',
      target,
      endpoint_used: endpoint,
      retrieved_at: now,
      cached: false,
      http_status: res.status,
      attribution: cfg.attribution_note,
      metrics: [
        mk('majestic_trust_flow', 'Trust Flow (TF)', num('TrustFlow')),
        mk('majestic_citation_flow', 'Citation Flow (CF)', num('CitationFlow')),
        mk('majestic_ref_domains', 'Referring Domains', num('RefDomains')),
        mk('majestic_ext_backlinks', 'External Backlinks', num('ExtBackLinks')),
        mk('majestic_topical_trust', 'Topical Trust Flow', topic0),
      ],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Majestic API request failed.';
    return makeUnavailableSnapshot(cfg, target, /abort|timeout/i.test(msg) ? 'timeout' : 'error', endpoint, msg, specs);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAllConfiguredAuthorityMetrics(
  configs: AuthorityProviderConfig[],
  targetInput: string,
  fetchFn: typeof fetch = fetch
): Promise<AuthorityProviderSnapshot[]> {
  const byKey = new Map(configs.map((c) => [c.provider_key, c]));
  const getCfg = (key: 'moz' | 'ahrefs' | 'majestic'): AuthorityProviderConfig =>
    byKey.get(key) || { ...AUTHORITY_PROVIDER_DEFAULTS[key], enabled: false, api_key: '' };

  return await Promise.all([
    fetchMozUrlMetrics(getCfg('moz'), targetInput, fetchFn),
    fetchAhrefsDomainRating(getCfg('ahrefs'), targetInput, fetchFn),
    fetchMajesticMetrics(getCfg('majestic'), targetInput, fetchFn),
  ]);
}
