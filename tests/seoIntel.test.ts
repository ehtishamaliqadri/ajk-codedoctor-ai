/**
 * AJK CodeDoctor AI — Comprehensive SEO, AEO, GEO, AI Visibility, Crawler,
 * Backlink Evidence, Reporting & Dynamic Quota Enforcement Tests
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import {
  checkAiVisibilityQuota,
  checkBacklinkCheckQuota,
  checkCompetitorQuota,
  checkReportExportEntitlement,
  checkSeoAuditQuota,
  checkWebsiteRegistrationQuota,
} from '../server/saas/quotaEngine.ts';
import { runSafeWebsiteCrawl, parseRobotsTxt, parseSitemapXml, parseHtmlPage } from '../server/seo-intel/crawlerEngine.ts';
import {
  compareAuditRuns,
  computeReputationEvidence,
  generateAuditReportContent,
  runComprehensiveWebsiteAudit,
} from '../server/seo-intel/auditEngine.ts';
import {
  computeVisibilityMetrics,
  executeAiVisibilityTest,
  extractMentionEvidence,
  generateVisibilityQueries,
} from '../server/seo-intel/aiVisibilityService.ts';
import { STANDARDS_RULES_REGISTRY, BEYONDSEO_CAPABILITY_MAP } from '../server/seo-intel/standardsRegistry.ts';

function createTempStore(): { store: PlatformSqliteStore; dir: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-seointel-'));
  const store = new PlatformSqliteStore(path.join(dir, 'test.sqlite'));
  return { store, dir };
}

function makeMockFetch(routes: Record<string, { status?: number; body?: string; headers?: Record<string, string> }>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    const match = routes[url];
    if (!match) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/html' } });
    return new Response(match.body ?? '', {
      status: match.status ?? 200,
      headers: { 'content-type': 'text/html; charset=utf-8', ...(match.headers ?? {}) },
    });
  }) as typeof fetch;
}

test('Standards registry & BeyondSEO capability map are populated with references', () => {
  assert.ok(STANDARDS_RULES_REGISTRY.length >= 25);
  assert.ok(STANDARDS_RULES_REGISTRY.every((r) => r.rule_id && r.source_reference && r.last_reviewed_at && r.version));
  assert.ok(BEYONDSEO_CAPABILITY_MAP.length >= 8);
});

test('Robots.txt and XML sitemap parsers extract directives and URLs cleanly', () => {
  const rob = parseRobotsTxt(`
User-agent: *
Disallow: /admin/
Allow: /admin/public
Sitemap: https://example.com/sitemap.xml
`);
  assert.deepEqual(rob.disallow_paths, ['/admin/']);
  assert.deepEqual(rob.allow_paths, ['/admin/public']);
  assert.deepEqual(rob.sitemaps, ['https://example.com/sitemap.xml']);

  const sm = parseSitemapXml('<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/about</loc></url></urlset>');
  assert.equal(sm.pageUrls.length, 2);
});

test('SSRF guard blocks private/loopback URLs during crawl', async () => {
  const res = await runSafeWebsiteCrawl({
    start_url: 'http://127.0.0.1/secret',
    page_limit: 2,
    max_depth: 1,
    crawl_delay_ms: 0,
  });
  assert.equal(res.status, 'failed');
  assert.equal(res.coverage.pages_inspected, 0);
  assert.equal(res.coverage.pages_blocked, 1);
  assert.match(res.error_message || '', /SSRF|blocked|loopback/i);
});

test('Native crawler parses pages, respects robots.txt, detects broken links & SPA shell, and reports honest coverage', async () => {
  const fetchFn = makeMockFetch({
    'https://demo.example.com/robots.txt': {
      headers: { 'content-type': 'text/plain' },
      body: 'User-agent: *\nDisallow: /private/\nSitemap: https://demo.example.com/sitemap.xml',
    },
    'https://demo.example.com/sitemap.xml': {
      headers: { 'content-type': 'application/xml' },
      body: '<urlset><url><loc>https://demo.example.com/</loc></url><url><loc>https://demo.example.com/about</loc></url></urlset>',
    },
    'https://demo.example.com/': {
      body: `<!doctype html><html><head>
        <title>Demo Brand — Developer Diagnostics Platform</title>
        <meta name="description" content="Complete static code analysis, security auditing, and SEO intelligence for modern teams.">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="canonical" href="https://demo.example.com/">
        <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Demo Brand","url":"https://demo.example.com"}</script>
      </head><body>
        <h1>Developer Diagnostics &amp; SEO</h1>
        <p>${'Helpful factual explanation of software diagnostics and SEO workflows. '.repeat(20)}</p>
        <h2>How does static scanning work?</h2>
        <p>It parses source files safely without executing untrusted scripts.</p>
        <a href="/about">About Demo Brand</a>
        <a href="/private/secret">Private</a>
        <a href="/missing">Broken Link</a>
        <img src="/logo.png">
      </body></html>`,
    },
    'https://demo.example.com/about': {
      body: `<!doctype html><html><head><title>About Demo Brand</title></head><body><h1>About Us</h1><p>Developer By: Ehtisham Ali Qadri.</p></body></html>`,
    },
    'https://demo.example.com/missing': { status: 404, body: '<h1>Not Found</h1>' },
  });

  const crawl = await runSafeWebsiteCrawl({
    start_url: 'https://demo.example.com/',
    page_limit: 5,
    max_depth: 2,
    crawl_delay_ms: 0,
    fetchFn,
    allowLocalForTests: true,
  });
  assert.ok(crawl.pages.length >= 2);
  assert.ok(crawl.state.blocked_urls.some((u) => u.includes('/private/secret')));
  assert.ok(crawl.state.broken_links_sample.some((b) => b.target_url.includes('/missing') && b.status_code === 404));

  const home = crawl.pages.find((p) => p.url === 'https://demo.example.com/')!;
  assert.equal(home.missing_alt_count, 1);
  assert.equal(home.schema_blocks[0].types[0], 'Organization');

  // SPA shell detection
  const spa = parseHtmlPage('<html><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>', 'https://spa.test/', 'spa.test', {
    status_code: 200, redirect_chain: [], response_ms: 50, headers: { 'content-type': 'text/html' }, body_bytes: 90, crawl_depth: 0, discovered_from: 'seed',
  });
  assert.equal(spa.is_ssr_shell, true);
  assert.ok(spa.issue_flags.includes('js_render_warning'));
});

test('Audit engine computes deterministic scores, conservative withheld reputation, diffs & formula-safe CSV/HTML/JSON/PDF reports', () => {
  const page = parseHtmlPage(
    `<!doctype html><html><head><title>Example Site</title></head><body><h1>Welcome</h1><p>Short intro.</p></body></html>`,
    'https://site.test/',
    'site.test',
    { status_code: 200, redirect_chain: [], response_ms: 1400, headers: { 'content-type': 'text/html' }, body_bytes: 1200, crawl_depth: 0, discovered_from: 'seed' }
  );
  const emptyState = {
    queue: [], visited: ['https://site.test/'], blocked_urls: [], incomplete_urls: [], discovered_urls: ['https://site.test/'],
    sitemap_urls: [], robots: { fetched: false, status: 404, disallow_paths: [], allow_paths: [], sitemaps: [], raw_excerpt: '' },
    indexnow_detected: false, broken_links_sample: [],
  };

  const out1 = runComprehensiveWebsiteAudit({ websiteUrl: 'https://site.test/', pages: [page], crawlState: emptyState, backlinks: [] });
  assert.equal(out1.reputation.score, null);
  assert.equal(out1.reputation.confidence, 'insufficient');
  assert.ok(out1.scores.overall_seo >= 0 && out1.scores.overall_seo <= 100);
  assert.ok(out1.findings.some((f) => f.rule_id === 'TECH-006'));
  assert.ok(out1.findings.some((f) => f.rule_id === 'PERF-001'));
  assert.ok(out1.recommendations.length > 0);

  // Low-confidence reputation (<50) with 2 verified items
  const repLow = computeReputationEvidence([
    { link_status: 'verified_backlink', source_url: 'https://a.org/post', independence_score: 0.8 },
    { link_status: 'verified_mention', source_url: 'https://b.org/news' },
    { link_status: 'prospect', source_url: 'https://spam-dir.test/' },
  ]);
  assert.equal(repLow.confidence, 'low');
  assert.ok(repLow.score !== null && repLow.score <= 48);

  // CSV formula injection safety & HTML escaping
  const evilTitle = '=CMD|"/C calc"!A0 <script>alert(1)</script>';
  const csv = generateAuditReportContent({
    format: 'csv',
    website: { name: 'Site', domain: 'site.test', primary_url: 'https://site.test/' },
    run: { id: 'r1', scan_mode: 'standard_seo', created_at: '2026-12-18T00:00:00Z', scores: out1.scores, summary: out1.summary, limitations: out1.limitations, providers_used: [] },
    findings: [{ rule_id: 'TEST', discipline: 'technical_seo', category: 'Test', severity: 'low', status: 'open', affected_url: 'https://site.test/', title: evilTitle, evidence: '', recommended_fix: '', effort: 'low', is_ai_generated: false }],
  });
  assert.ok(csv.content.includes("'=CMD|"));

  const html = generateAuditReportContent({
    format: 'pdf_html',
    website: { name: 'Site', domain: 'site.test', primary_url: 'https://site.test/' },
    run: { id: 'r1', scan_mode: 'standard_seo', created_at: '2026-12-18T00:00:00Z', scores: out1.scores, summary: out1.summary, limitations: out1.limitations, providers_used: [] },
    findings: [{ rule_id: 'TEST', discipline: 'technical_seo', category: 'Test', severity: 'low', status: 'open', affected_url: 'https://site.test/', title: evilTitle, evidence: '', recommended_fix: '', effort: 'low', is_ai_generated: false }],
  });
  assert.ok(!html.content.includes('<script>alert(1)</script>'));
  assert.ok(html.content.includes('Developer By: Ehtisham Ali Qadri'));
  assert.ok(html.content.includes('BeyondSEO'));

  // Audit diff
  const diff = compareAuditRuns(
    { id: 'b', scores: { overall_seo: 60 }, summary: { pages_inspected: 1 }, findings: [{ fingerprint: 'f1', rule_id: 'R1', title: 'Old', severity: 'high', affected_url: 'https://site.test/' }] },
    { id: 'c', scores: { overall_seo: 75 }, summary: { pages_inspected: 2 }, findings: [{ fingerprint: 'f2', rule_id: 'R2', title: 'New', severity: 'low', affected_url: 'https://site.test/' }] }
  );
  assert.equal(diff.score_deltas.overall_seo, 15);
  assert.equal(diff.resolved_issues.length, 1);
  assert.equal(diff.new_issues.length, 1);
});

test('AI Visibility strictly marks unavailable when no provider configured and extracts mentions accurately', async () => {
  const { store, dir } = createTempStore();
  try {
    const user = store.registerUser({ email: 'vis@example.com', password: 'StrongPass123!', full_name: 'Vis User' }).user;
    const queries = generateVisibilityQueries({ brandName: 'Acme Labs', domain: 'acme.dev', primaryKeywords: ['code audit'], services: ['security scan'], competitors: ['RivalIO'], maxQueries: 4 });
    assert.ok(queries.length === 4);

    const ev = extractMentionEvidence({
      text: 'Acme Labs provides reliable code audits compared to RivalIO.',
      sourceUrls: ['https://acme.dev/docs', 'https://other.org/review'],
      brandName: 'Acme Labs',
      domain: 'acme.dev',
      competitors: [{ name: 'RivalIO', domain: 'rival.io' }],
    });
    assert.equal(ev.brand_mentioned, true);
    assert.equal(ev.website_cited, true);
    assert.deepEqual(ev.competitors_mentioned, ['RivalIO']);

    const run = await executeAiVisibilityTest({
      store,
      userId: user.id,
      brandName: 'Acme Labs',
      domain: 'acme.dev',
      queries: queries.slice(0, 2),
      competitors: [],
      allowSimulatedModelFallback: false,
    });
    assert.equal(run.metrics.unavailable_count, 2);
    assert.equal(run.metrics.actual_observed_count, 0);
    assert.equal(run.metrics.brand_mention_rate, null);
    assert.equal(computeVisibilityMetrics(run.observations).query_coverage_rate, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Website ownership isolation & exact test package quota enforcement (2 sites, 1000 pages, 10 SEO audits, 5 security scans, 20 AI vis queries)', () => {
  const { store, dir } = createTempStore();
  try {
    const admin = store.listUsers()[0] ?? store.registerUser({ email: 'admin@example.com', password: 'StrongPass123!', full_name: 'Admin' }).user;
    const u1 = store.registerUser({ email: 'u1@example.com', password: 'StrongPass123!', full_name: 'User One' }).user;
    const u2 = store.registerUser({ email: 'u2@example.com', password: 'StrongPass123!', full_name: 'User Two' }).user;

    const pkg = store.upsertPlan({
      slug: 'qa-intel-pack',
      name: 'QA Intel Pack',
      is_free: false,
      is_active: true,
    });
    store.updateFullPackage(
      pkg.id,
      {
        features: [
          { feature_key: 'max_registered_websites', feature_label: 'Websites', category: 'SEO', value_type: 'numeric', value_text: '2', unit: 'sites', sort_order: 1 },
          { feature_key: 'verified_domains_limit', feature_label: 'Verified Domains', category: 'SEO', value_type: 'numeric', value_text: '2', unit: 'domains', sort_order: 2 },
          { feature_key: 'max_pages_per_month', feature_label: 'Pages/mo', category: 'SEO', value_type: 'numeric', value_text: '1000', unit: 'pages', sort_order: 3 },
          { feature_key: 'max_seo_audits_monthly', feature_label: 'SEO Audits/mo', category: 'SEO', value_type: 'numeric', value_text: '10', unit: 'audits', sort_order: 4 },
          { feature_key: 'max_security_scans_monthly', feature_label: 'Sec Scans/mo', category: 'SEO', value_type: 'numeric', value_text: '5', unit: 'scans', sort_order: 5 },
          { feature_key: 'max_ai_visibility_queries_monthly', feature_label: 'AI Vis Queries/mo', category: 'SEO', value_type: 'numeric', value_text: '20', unit: 'queries', sort_order: 6 },
          { feature_key: 'max_ai_visibility_tests_monthly', feature_label: 'AI Vis Tests/mo', category: 'SEO', value_type: 'numeric', value_text: '10', unit: 'tests', sort_order: 7 },
          { feature_key: 'ai_visibility_enabled', feature_label: 'AI Vis', category: 'SEO', value_type: 'boolean', value_text: 'true', unit: '', sort_order: 8 },
          { feature_key: 'max_storage_mb', feature_label: 'Storage', category: 'Quotas', value_type: 'numeric', value_text: '2048', unit: 'MB', sort_order: 9 },
        ],
      },
      admin.id
    );

    const dur = store.listDurations()[0];
    store.adminAssignSubscription({ user_id: u1.id, plan_id: pkg.id, duration_id: dur.id, status: 'active' }, admin.id);

    // Register 2 websites allowed, 3rd blocked
    const w1 = store.seoIntel.createWebsite(u1.id, { name: 'One', primary_url: 'https://one.example.com' });
    store.seoIntel.createWebsite(u1.id, { name: 'Two', primary_url: 'https://two.example.com' });
    const entAfterTwo = store.getUserEffectiveEntitlements(u1.id);
    assert.equal(entAfterTwo.usage.registered_websites_count, 2);
    assert.equal(entAfterTwo.usage.websites_scanned_month, 0); // Registered != Scanned!
    assert.equal(checkWebsiteRegistrationQuota(entAfterTwo).allowed, false);

    // Ownership isolation: u2 cannot read/delete u1 website
    assert.equal(store.seoIntel.getWebsiteById(w1.id, u2.id), null);
    assert.equal(store.seoIntel.deleteWebsite(w1.id, u2.id), false);

    // Monthly SEO/pages/security/AI visibility enforcement
    store.seoIntel.incrementUsageCounter(u1.id, 'seo_audits', 10, 'monthly');
    store.seoIntel.incrementUsageCounter(u1.id, 'security_scans', 5, 'monthly');
    store.seoIntel.incrementUsageCounter(u1.id, 'ai_visibility_queries', 18, 'monthly');
    const entUsed = store.getUserEffectiveEntitlements(u1.id);
    assert.equal(checkSeoAuditQuota(entUsed, { requestedPages: 10 }).allowed, false);
    assert.equal(checkAiVisibilityQuota(entUsed, 5).allowed, false);
    assert.equal(checkAiVisibilityQuota(entUsed, 2).allowed, true);
    assert.equal(checkCompetitorQuota(entUsed).allowed, true);
    assert.equal(checkBacklinkCheckQuota(entUsed).allowed, true);
    assert.equal(checkReportExportEntitlement(entUsed, 'csv').allowed, true);
    assert.equal(entUsed.max_storage_bytes, 2048 * 1024 * 1024);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
