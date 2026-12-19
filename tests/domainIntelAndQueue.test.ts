/**
 * AJK CodeDoctor AI — Domain Infrastructure (DNS/TLS/RDAP), Official Authority APIs
 * (Moz/Ahrefs/Majestic), Priority Crawl Queue, JS Renderer Capability & SEO Enhancements Tests
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import {
  AUTHORITY_PROVIDER_DEFAULTS,
  fetchAhrefsDomainRating,
  fetchMajesticMetrics,
  fetchMozUrlMetrics,
  inspectDnsRecords,
  inspectRdapDomain,
  inspectTlsCertificate,
  type AuthorityProviderConfig,
  type DomainInfrastructureReport,
} from '../server/seo-intel/domainIntelService.ts';
import { PriorityCrawlJobQueue, resolveJobPriorityForEntitlement } from '../server/seo-intel/crawlJobQueue.ts';
import { probeJsRendererCapability } from '../server/seo-intel/jsRenderer.ts';
import { extractSiteKeywords, runComprehensiveWebsiteAudit } from '../server/seo-intel/auditEngine.ts';
import { parseHtmlPage } from '../server/seo-intel/crawlerEngine.ts';

function createTempStore(): { store: PlatformSqliteStore; dir: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-domintel-'));
  const store = new PlatformSqliteStore(path.join(dir, 'test.sqlite'));
  return { store, dir };
}

function makeProviderCfg(
  key: 'moz' | 'ahrefs' | 'majestic',
  overrides: Partial<AuthorityProviderConfig> = {}
): AuthorityProviderConfig {
  return {
    ...AUTHORITY_PROVIDER_DEFAULTS[key],
    enabled: true,
    api_key: 'test-token-value',
    ...overrides,
  };
}

function makeJsonFetch(status: number, payload: unknown): typeof fetch {
  return (async () =>
    new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;
}

test('inspectDnsRecords parses A/AAAA/CNAME/MX/NS/TXT/SOA and tolerates ENODATA', async () => {
  const res = await inspectDnsRecords('https://www.example.com/path', {
    resolve4: async () => ['93.184.216.34'],
    resolve6: async () => {
      const err = new Error('no AAAA') as NodeJS.ErrnoException;
      err.code = 'ENODATA';
      throw err;
    },
    resolveCname: async () => {
      const err = new Error('no CNAME') as NodeJS.ErrnoException;
      err.code = 'ENODATA';
      throw err;
    },
    resolveMx: async () => [
      { exchange: 'mail2.example.com', priority: 20 },
      { exchange: 'mail1.example.com', priority: 10 },
    ],
    resolveNs: async () => ['ns1.example.com', 'ns2.example.com'],
    resolveTxt: async () => [['v=spf1 ', '-all']],
    resolveSoa: async () => ({ nsname: 'ns1.example.com', serial: 2026121801 }),
  });

  assert.equal(res.domain, 'example.com');
  assert.equal(res.resolved, true);
  assert.deepEqual(res.a, ['93.184.216.34']);
  assert.deepEqual(res.aaaa, []);
  assert.equal(res.mx[0].exchange, 'mail1.example.com');
  assert.deepEqual(res.txt, ['v=spf1 -all']);
  assert.equal(res.soa?.serial, 2026121801);
  assert.equal(res.errors.length, 0);
});

test('inspectTlsCertificate blocks loopback and private hosts via URL guard', async () => {
  const resLocal = await inspectTlsCertificate('127.0.0.1');
  assert.equal(resLocal.available, false);
  assert.equal(resLocal.valid, false);
  assert.ok(resLocal.error && resLocal.error.length > 0);

  const resHost = await inspectTlsCertificate('localhost');
  assert.equal(resHost.available, false);
  assert.equal(resHost.valid, false);
});

test('inspectRdapDomain parses registration metadata, handles 404, and rejects invalid domains', async () => {
  const bad = await inspectRdapDomain('localhost');
  assert.equal(bad.available, false);
  assert.equal(bad.status, 'unavailable');

  const ok = await inspectRdapDomain('example.com', {
    allowLocalForTests: true,
    fetchFn: makeJsonFetch(200, {
      status: ['client transfer prohibited'],
      events: [
        { eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' },
        { eventAction: 'expiration', eventDate: '2030-01-01T00:00:00Z' },
      ],
      entities: [
        {
          roles: ['registrar'],
          vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar Inc.']]],
        },
      ],
    }),
  });
  assert.equal(ok.available, true);
  assert.equal(ok.status, 'available');
  assert.equal(ok.registrar, 'Example Registrar Inc.');
  assert.equal(ok.registered_at, '2020-01-01T00:00:00Z');
  assert.equal(ok.expires_at, '2030-01-01T00:00:00Z');
  assert.ok(ok.estimated_age_years !== null && ok.estimated_age_years >= 4);

  const notFound = await inspectRdapDomain('missing-example.invalid', {
    allowLocalForTests: true,
    fetchFn: makeJsonFetch(404, { title: 'Not Found' }),
  });
  assert.equal(notFound.available, false);
  assert.equal(notFound.status, 'unavailable');
});

test('Authority API fetchers parse official responses and never fabricate scores on missing/error states', async () => {
  // Moz disabled & not configured
  const mozOff = await fetchMozUrlMetrics(makeProviderCfg('moz', { enabled: false }), 'example.com');
  assert.equal(mozOff.status, 'disabled');
  assert.ok(mozOff.metrics.every((m) => m.value === null));

  const mozUnconf = await fetchMozUrlMetrics(makeProviderCfg('moz', { api_key: '' }), 'example.com');
  assert.equal(mozUnconf.status, 'not_configured');
  assert.ok(mozUnconf.metrics.every((m) => m.value === null));

  // Moz success
  const mozOk = await fetchMozUrlMetrics(
    makeProviderCfg('moz'),
    'example.com',
    makeJsonFetch(200, {
      results: [
        {
          domain_authority: 54,
          page_authority: 41,
          spam_score: 2,
          root_domains_to_root_domain: 320,
          external_pages_to_root_domain: 1450,
        },
      ],
    })
  );
  assert.equal(mozOk.status, 'available');
  assert.equal(mozOk.metrics.find((m) => m.metric_key === 'moz_domain_authority')?.value, 54);
  assert.equal(mozOk.metrics.find((m) => m.metric_key === 'moz_spam_score')?.value, 2);

  // Moz auth error (401) & rate limit (429)
  const mozAuth = await fetchMozUrlMetrics(makeProviderCfg('moz'), 'example.com', makeJsonFetch(401, 'Unauthorized'));
  assert.equal(mozAuth.status, 'auth_error');
  assert.ok(mozAuth.metrics.every((m) => m.value === null));

  const mozRate = await fetchMozUrlMetrics(makeProviderCfg('moz'), 'example.com', makeJsonFetch(429, 'Too Many Requests'));
  assert.equal(mozRate.status, 'rate_limited');
  assert.ok(mozRate.metrics.every((m) => m.value === null));

  // Ahrefs free endpoint with attribution
  const ahFree = await fetchAhrefsDomainRating(
    makeProviderCfg('ahrefs', { use_free_endpoint: true }),
    'example.com',
    makeJsonFetch(200, { domain_rating: 68 })
  );
  assert.equal(ahFree.status, 'available');
  assert.match(ahFree.attribution, /Domain Rating by Ahrefs/i);
  assert.equal(ahFree.metrics.length, 1);
  assert.equal(ahFree.metrics[0].value, 68);

  // Ahrefs paid endpoint with rank
  const ahPaid = await fetchAhrefsDomainRating(
    makeProviderCfg('ahrefs', { use_free_endpoint: false, base_url: 'https://api.ahrefs.com/v3/site-explorer/domain-rating' }),
    'example.com',
    makeJsonFetch(200, { domain_rating: { domain_rating: 72, ahrefs_rank: 12045 } })
  );
  assert.equal(ahPaid.status, 'available');
  assert.equal(ahPaid.metrics.find((m) => m.metric_key === 'ahrefs_domain_rating')?.value, 72);
  assert.equal(ahPaid.metrics.find((m) => m.metric_key === 'ahrefs_rank')?.value, 12045);

  // Majestic success & API error code
  const majOk = await fetchMajesticMetrics(
    makeProviderCfg('majestic'),
    'example.com',
    makeJsonFetch(200, {
      Code: 'OK',
      DataTables: {
        Results: {
          Data: [
            {
              TrustFlow: 46,
              CitationFlow: 51,
              RefDomains: 210,
              ExtBackLinks: 980,
              TopicalTrustFlow_Topic_0: 'Computers/Software',
              TopicalTrustFlow_Value_0: 44,
            },
          ],
        },
      },
    })
  );
  assert.equal(majOk.status, 'available');
  assert.equal(majOk.metrics.find((m) => m.metric_key === 'majestic_trust_flow')?.value, 46);
  assert.equal(majOk.metrics.find((m) => m.metric_key === 'majestic_topical_trust')?.value, 'Computers/Software (44)');

  const majErr = await fetchMajesticMetrics(
    makeProviderCfg('majestic'),
    'example.com',
    makeJsonFetch(200, { Code: 'InvalidKey', ErrorMessage: 'Bad API key' })
  );
  assert.equal(majErr.status, 'auth_error');
  assert.ok(majErr.metrics.every((m) => m.value === null));

  // Blocked custom endpoint hosts (private / loopback / link-local)
  let fetchCalled = false;
  const guardFetch: typeof fetch = (async () => {
    fetchCalled = true;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  const blockedMoz = await fetchMozUrlMetrics(
    makeProviderCfg('moz', { base_url: 'http://127.0.0.1:8080/metrics' }),
    'example.com',
    guardFetch
  );
  assert.equal(blockedMoz.status, 'error');
  assert.match(blockedMoz.error_message || '', /private|loopback|link-local/i);

  const blockedAh = await fetchAhrefsDomainRating(
    makeProviderCfg('ahrefs', { base_url: 'http://169.254.169.254/latest/meta-data/' }),
    'example.com',
    guardFetch
  );
  assert.equal(blockedAh.status, 'error');

  const blockedMaj = await fetchMajesticMetrics(
    makeProviderCfg('majestic', { base_url: 'file:///etc/passwd' }),
    'example.com',
    guardFetch
  );
  assert.equal(blockedMaj.status, 'error');
  assert.equal(fetchCalled, false);
});

test('PriorityCrawlJobQueue enforces priority order, per-user concurrency, fairness, cancellation, and retries', async () => {
  assert.equal(resolveJobPriorityForEntitlement(false, 'high'), 'normal');
  assert.equal(resolveJobPriorityForEntitlement(false, 'low'), 'low');
  assert.equal(resolveJobPriorityForEntitlement(true, 'high'), 'high');
  assert.equal(resolveJobPriorityForEntitlement(true), 'high');

  const queue = new PriorityCrawlJobQueue({ globalConcurrency: 1, perUserConcurrency: 1 });
  const executionOrder: string[] = [];
  let releaseBlocker!: () => void;
  const blocker = new Promise<void>((resolve) => {
    releaseBlocker = resolve;
  });

  // Occupy single global slot
  queue.enqueue({
    job_id: 'blocker',
    user_id: 'u0',
    website_id: 'w0',
    priority: 'normal',
    max_retries: 0,
    run: async () => {
      executionOrder.push('blocker');
      await blocker;
    },
  });

  // Queue low, normal (u1), normal (u2), high (u1), and a cancelled job
  queue.enqueue({ job_id: 'low-u1', user_id: 'u1', website_id: 'w1', priority: 'low', max_retries: 0, run: async () => { executionOrder.push('low-u1'); } });
  queue.enqueue({ job_id: 'norm-u1-a', user_id: 'u1', website_id: 'w2', priority: 'normal', max_retries: 0, run: async () => { executionOrder.push('norm-u1-a'); } });
  queue.enqueue({ job_id: 'norm-u2', user_id: 'u2', website_id: 'w3', priority: 'normal', max_retries: 0, run: async () => { executionOrder.push('norm-u2'); } });
  queue.enqueue({ job_id: 'high-u1', user_id: 'u1', website_id: 'w4', priority: 'high', max_retries: 0, run: async () => { executionOrder.push('high-u1'); } });
  queue.enqueue({ job_id: 'cancel-me', user_id: 'u3', website_id: 'w5', priority: 'high', max_retries: 0, run: async () => { executionOrder.push('cancel-me'); } });

  assert.equal(queue.cancel('cancel-me'), true);
  assert.equal(queue.cancel('does-not-exist'), false);

  const midSnap = queue.snapshot();
  assert.equal(midSnap.running_count, 1);
  assert.equal(midSnap.queued_count, 4);

  releaseBlocker();
  await queue.waitForIdle();

  assert.deepEqual(executionOrder[0], 'blocker');
  // High runs before normal, and round-robin serves u2 after u1 in normal tier
  assert.equal(executionOrder[1], 'high-u1');
  assert.equal(executionOrder[2], 'norm-u2');
  assert.equal(executionOrder[3], 'norm-u1-a');
  assert.equal(executionOrder[4], 'low-u1');
  assert.equal(executionOrder.includes('cancel-me'), false);

  // Retry on transient error
  let attempts = 0;
  queue.enqueue({
    job_id: 'retry-job',
    user_id: 'u9',
    website_id: 'w9',
    priority: 'normal',
    max_retries: 1,
    run: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('transient');
    },
  });
  // Wait long enough for single backoff retry (250ms)
  await new Promise((r) => setTimeout(r, 400));
  await queue.waitForIdle();
  assert.equal(attempts, 2);
  assert.equal(queue.snapshot().completed_count, 6);
  assert.equal(queue.snapshot().failed_count, 0);
});

test('WebsiteIntelStore encrypts authority provider keys, masks public reads, caches TTL intel, and stores infra snapshots', () => {
  const { store, dir } = createTempStore();
  try {
    const secretKey = 'moz-super-secret-token-xyz-999';
    const updated = store.seoIntel.upsertAuthorityProvider('moz', {
      enabled: true,
      api_key: secretKey,
      cache_ttl_hours: 48,
      daily_limit: 25,
    });
    assert.equal(updated.enabled, true);
    assert.equal(updated.has_api_key, true);
    assert.ok(!updated.api_key_masked.includes(secretKey));

    const publicList = store.seoIntel.listAuthorityProvidersPublic();
    assert.equal(publicList.length, 3);
    assert.ok(!JSON.stringify(publicList).includes(secretKey));

    const serverCfg = store.seoIntel.getAuthorityProviderServerOnly('moz');
    assert.equal(serverCfg.api_key, secretKey);

    // Cache hit & expiry
    store.seoIntel.saveCachedDomainIntel('example.com', 'moz', { ok: true, score: 50 }, 24);
    const hit = store.seoIntel.getCachedDomainIntel<{ ok: boolean; score: number }>('example.com', 'moz');
    assert.deepEqual(hit, { ok: true, score: 50 });

    const snap: DomainInfrastructureReport = {
      target_url: 'https://example.com/',
      domain: 'example.com',
      observed_at: new Date().toISOString(),
      dns: {
        domain: 'example.com',
        resolved: true,
        a: ['93.184.216.34'],
        aaaa: [],
        cname: [],
        mx: [],
        ns: ['ns1.example.com'],
        txt: [],
        soa: null,
        errors: [],
        observed_at: new Date().toISOString(),
        source: 'test',
        limitation: 'test',
      },
      tls: {
        host: 'example.com',
        port: 443,
        available: true,
        valid: true,
        hostname_match: true,
        protocol: 'TLSv1.3',
        issuer: 'Test CA',
        subject: 'example.com',
        valid_from: null,
        valid_to: null,
        days_remaining: 60,
        expired: false,
        observed_at: new Date().toISOString(),
        source: 'test',
      },
      canonical_checks: {
        http_redirects_to_https: true,
        http_status: 200,
        http_final_url: 'https://example.com/',
        www_consistent: true,
        www_final_url: 'https://example.com/',
        apex_final_url: 'https://example.com/',
        response_ms: 100,
        note: 'test',
      },
      rdap: {
        domain: 'example.com',
        available: false,
        status: 'unavailable',
        registrar: null,
        registered_at: null,
        expires_at: null,
        updated_at: null,
        estimated_age_years: null,
        domain_statuses: [],
        source: 'RDAP',
        observed_at: new Date().toISOString(),
        note: 'test',
      },
      limitations: [],
    };
    const user = store.registerUser({ email: 'infra-test@example.com', password: 'StrongPassword123!', full_name: 'Infra Tester' }).user;
    const site = store.seoIntel.createWebsite(user.id, { name: 'Example Site', primary_url: 'https://example.com/' });
    const saved = store.seoIntel.saveDomainInfraSnapshot(site.id, user.id, 'example.com', snap);
    assert.ok(saved.id.startsWith('inf_'));
    const loaded = store.seoIntel.getLatestDomainInfraSnapshot(site.id, user.id);
    assert.equal(loaded?.domain, 'example.com');
    assert.equal(loaded?.tls.protocol, 'TLSv1.3');
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('extractSiteKeywords and auditEngine emit observed phrases, TECH-015 orphan sitemap alerts, and recommendation metadata', () => {
  const home = parseHtmlPage(
    `<!doctype html><html><head><title>Technical SEO Platform & Crawler</title><meta name="description" content="Technical SEO crawler and website diagnostics." /></head><body><h1>Technical SEO Crawler</h1><p>Run automated technical SEO audits, inspect canonical tags, and track crawl errors across every technical SEO page.</p><a href="https://site.test/linked">Linked page</a></body></html>`,
    'https://site.test/',
    'site.test',
    { status_code: 200, redirect_chain: [], response_ms: 120, headers: { 'content-type': 'text/html' }, body_bytes: 900, crawl_depth: 0, discovered_from: 'seed' }
  );
  const orphan = parseHtmlPage(
    `<!doctype html><html><head><title>Orphan Guide</title></head><body><h1>Orphan Guide</h1><p>Not linked internally.</p></body></html>`,
    'https://site.test/orphan-page',
    'site.test',
    { status_code: 200, redirect_chain: [], response_ms: 110, headers: { 'content-type': 'text/html' }, body_bytes: 500, crawl_depth: 1, discovered_from: 'sitemap' }
  );

  const kw = extractSiteKeywords([home, orphan], 10);
  assert.ok(kw.length > 0);
  assert.ok(kw.every((k) => k.source === 'extracted_from_html'));
  assert.ok(kw.some((k) => k.phrase.includes('technical') || k.phrase.includes('crawler')));

  const audit = runComprehensiveWebsiteAudit({
    websiteUrl: 'https://site.test/',
    pages: [home, orphan],
    crawlState: {
      queue: [],
      visited: ['https://site.test/', 'https://site.test/orphan-page'],
      blocked_urls: [],
      incomplete_urls: [],
      discovered_urls: ['https://site.test/', 'https://site.test/orphan-page'],
      sitemap_urls: ['https://site.test/', 'https://site.test/orphan-page'],
      robots: { fetched: true, status: 200, disallow_paths: [], allow_paths: [], sitemaps: [], raw_excerpt: '' },
      indexnow_detected: false,
      broken_links_sample: [],
    },
    backlinks: [],
  });

  assert.ok(audit.findings.some((f) => f.rule_id === 'TECH-015' && f.affected_url.includes('orphan-page')));
  assert.ok(Array.isArray(audit.summary.orphan_page_candidates) && audit.summary.orphan_page_candidates.length >= 1);
  assert.ok(Array.isArray(audit.summary.extracted_keywords) && (audit.summary.extracted_keywords as unknown[]).length > 0);
  assert.ok(audit.recommendations.length > 0);
  assert.ok(audit.recommendations.every((r) => ['easy', 'moderate', 'advanced'].includes(r.difficulty)));
  assert.ok(audit.recommendations.every((r) => typeof r.auto_fixable === 'boolean'));
  assert.ok(audit.recommendations.every((r) => r.source_method === 'deterministic_rule'));
});

test('probeJsRendererCapability honestly reports unavailable when unconfigured and external_api when configured', async () => {
  const prevUrl = process.env.JS_RENDER_API_URL;
  const prevEnabled = process.env.JS_RENDERING_ENABLED;
  try {
    delete process.env.JS_RENDER_API_URL;
    process.env.JS_RENDERING_ENABLED = 'true';
    const capNone = await probeJsRendererCapability(true);
    assert.equal(capNone.available, false);
    assert.equal(capNone.engine, 'none');
    assert.equal(capNone.external_api_configured, false);

    process.env.JS_RENDER_API_URL = 'https://renderer.example.com/render';
    const capExt = await probeJsRendererCapability(true);
    assert.equal(capExt.available, true);
    assert.equal(capExt.engine, 'external_api');
    assert.equal(capExt.external_api_configured, true);
  } finally {
    if (prevUrl === undefined) delete process.env.JS_RENDER_API_URL;
    else process.env.JS_RENDER_API_URL = prevUrl;
    if (prevEnabled === undefined) delete process.env.JS_RENDERING_ENABLED;
    else process.env.JS_RENDERING_ENABLED = prevEnabled;
    await probeJsRendererCapability(true);
  }
});
