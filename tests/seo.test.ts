/**
 * AJK CodeDoctor AI — SEO, Schema, SSR HTML, Store & Native Crawler Unit Tests
 * Runs deterministically via `npx tsx --test tests/seo.test.ts`
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { analyzeHtmlDocument } from '../server/seo/seoAuditEngine.ts';
import { buildDefaultSeoSettings, SeoSqliteStore } from '../server/seo/seoStore.ts';
import { injectRouteSeoIntoHtml } from '../server/seo/ssrHtml.ts';
import {
  buildJsonLdDocument,
  buildRobotsTxt,
  buildSitemapXml,
  resolveCanonicalUrl,
} from '../src/seo/schemaBuilder.ts';
import { isPrivateWorkbenchPath, normalizePublicPath, PUBLIC_PAGES } from '../src/seo/siteCatalog.ts';

test('siteCatalog defines all 29 unique public routes with unique titles and descriptions', () => {
  assert.equal(PUBLIC_PAGES.length, 29);
  const paths = new Set(PUBLIC_PAGES.map((p) => p.path));
  const titles = new Set(PUBLIC_PAGES.map((p) => p.title));
  const descs = new Set(PUBLIC_PAGES.map((p) => p.description));

  assert.equal(paths.size, 29, 'All 29 paths must be unique');
  assert.equal(titles.size, 29, 'All 29 titles must be unique');
  assert.equal(descs.size, 29, 'All 29 descriptions must be unique');

  for (const page of PUBLIC_PAGES) {
    assert.ok(page.title.length >= 30 && page.title.length <= 65, `Title length out of bounds for ${page.path}: ${page.title.length}`);
    assert.ok(page.description.length >= 115 && page.description.length <= 165, `Description length out of bounds for ${page.path}: ${page.description.length}`);
    assert.ok(page.directAnswer.length >= 60, `Direct AEO answer missing on ${page.path}`);
  }
});

test('schemaBuilder emits grounded JSON-LD without fabricated ratings or reviews', () => {
  const settings = buildDefaultSeoSettings('https://ajkcodedoctor.example');
  const home = PUBLIC_PAGES.find((p) => p.path === '/')!;
  const faq = PUBLIC_PAGES.find((p) => p.path === '/faq')!;

  const homeDoc = buildJsonLdDocument(home, 'https://ajkcodedoctor.example', settings);
  const homeStr = JSON.stringify(homeDoc);
  assert.ok(homeStr.includes('AJK CodeDoctor AI'));
  assert.ok(homeStr.includes('Ehtisham Ali Qadri'));
  assert.ok(!homeStr.includes('aggregateRating'), 'Never fabricate aggregateRating');
  assert.ok(!homeStr.includes('"FAQPage"'), 'FAQPage belongs only on /faq');

  const faqDoc = buildJsonLdDocument(faq, 'https://ajkcodedoctor.example', settings);
  const faqStr = JSON.stringify(faqDoc);
  assert.ok(faqStr.includes('"FAQPage"'));
  assert.equal(faq.faqs?.length, 16);
});

test('robots.txt disallows /workbench and sitemap.xml lists all 27 indexable public URLs without /workbench', () => {
  const settings = buildDefaultSeoSettings('https://ajkcodedoctor.example');
  const robots = buildRobotsTxt('https://ajkcodedoctor.example', settings);
  assert.ok(robots.includes('Disallow: /workbench'));
  assert.ok(robots.includes('Disallow: /api/'));
  assert.ok(robots.includes('Sitemap: https://ajkcodedoctor.example/sitemap.xml'));

  const sitemap = buildSitemapXml('https://ajkcodedoctor.example', settings, []);
  const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 27);
  assert.ok(!locs.some((u) => u.includes('/workbench')), 'Private workbench must never appear in sitemap.xml');
});

test('ssrHtml injects route-specific head tags, noindex on /workbench, and 404 on unknown routes', () => {
  const template = '<!doctype html><html lang="en"><head><title>Old</title><meta name="description" content="old" /></head><body><div id="root"></div></body></html>';
  const settings = buildDefaultSeoSettings('https://ajkcodedoctor.example');

  const founderRes = injectRouteSeoIntoHtml(template, '/founder-ehtisham-ali-qadri', 'https://ajkcodedoctor.example', settings, []);
  assert.equal(founderRes.statusCode, 200);
  assert.equal(founderRes.isPrivate, false);
  assert.ok(founderRes.html.includes('<title>Ehtisham Ali Qadri — Founder of AJK CodeDoctor AI</title>'));
  assert.ok(founderRes.html.includes('<link rel="canonical" href="https://ajkcodedoctor.example/founder-ehtisham-ali-qadri" />'));
  assert.ok(founderRes.html.includes('id="ssr-seo-shell"'));

  const workbenchRes = injectRouteSeoIntoHtml(template, '/workbench', 'https://ajkcodedoctor.example', settings, []);
  assert.equal(workbenchRes.statusCode, 200);
  assert.equal(workbenchRes.isPrivate, true);
  assert.ok(workbenchRes.html.includes('<meta name="robots" content="noindex, nofollow" />'));

  const missingRes = injectRouteSeoIntoHtml(template, '/non-existent-route-xyz', 'https://ajkcodedoctor.example', settings, []);
  assert.equal(missingRes.statusCode, 404);
  assert.ok(missingRes.html.includes('noindex'));
});

test('SeoSqliteStore enforces auth hashing, homepage noindex guard, and redirect cycle checks', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-seo-test-'));
  const dbPath = path.join(tmpDir, 'seo.sqlite');
  const store = new SeoSqliteStore(dbPath);
  await store.ensureReady();

  try {
    const auth0 = store.getAuthStatus();
    assert.equal(auth0.passcode_claimed, false);

    assert.throws(() => store.claimInitialPasscode('short'), /at least 8 characters/);
    const token = store.claimInitialPasscode('StrongAdminPass!2026');
    assert.ok(store.isTokenValid(`Bearer ${token}`));
    assert.equal(store.verifyAndLogin('wrongpass'), null);

    // Block accidental noindex on /
    assert.throws(
      () => store.upsertPageOverride({ path: '/', robots_directive: 'noindex, nofollow' }),
      /Safety validation blocked/
    );

    // Allow with explicit confirmation
    const saved = store.upsertPageOverride({ path: '/about', custom_title: 'About — Custom', robots_directive: 'index, follow' });
    assert.equal(saved.custom_title, 'About — Custom');

    // Redirect cycle guard
    const rule = store.addRedirect('/old-php', '/php-code-analysis', 301);
    assert.equal(rule.status_code, 301);
    assert.throws(() => store.addRedirect('/php-code-analysis', '/old-php', 301), /cycle detected/i);
    assert.throws(() => store.addRedirect('/features', '/features', 301), /loop blocked/i);
  } finally {
    store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('analyzeHtmlDocument extracts title, canonical, JSON-LD types, and entity attribution cleanly', () => {
  const sampleHtml = `<!doctype html>
  <html lang="en">
  <head>
    <title>AJK CodeDoctor AI — Local PHP &amp; Code Security Analyzer</title>
    <meta name="description" content="Sample description for audit parser validation." />
    <meta property="og:title" content="AJK CodeDoctor AI" />
    <meta property="og:description" content="Sample OG" />
    <meta property="og:url" content="http://127.0.0.1:3000/" />
    <meta property="og:type" content="website" />
    <link rel="canonical" href="http://127.0.0.1:3000/" />
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":"Person"}]}</script>
  </head>
  <body>
    <h1>AJK CodeDoctor AI</h1>
    <p>Created by Ehtisham Ali Qadri.</p>
    <a href="/about">About</a>
  </body>
  </html>`;

  const parsed = analyzeHtmlDocument('/', 'http://127.0.0.1:3000/', 200, new Headers(), sampleHtml, 12, 'http://127.0.0.1:3000');
  assert.equal(parsed.page.status, 200);
  assert.equal(parsed.page.h1_count, 1);
  assert.equal(parsed.page.canonical_matches, true);
  assert.equal(parsed.page.og_complete, true);
  assert.equal(parsed.page.jsonld_valid, true);
  assert.deepEqual(parsed.page.jsonld_types, ['Organization', 'Person']);
  assert.equal(parsed.page.founder_attributed, true);
  assert.equal(parsed.page.product_attributed, true);
  assert.deepEqual(parsed.internalPaths, ['/about']);
  assert.equal(normalizePublicPath('/about/'), '/about');
  assert.equal(isPrivateWorkbenchPath('/workbench/seo'), true);
  assert.equal(resolveCanonicalUrl('https://ajk.test', '/about'), 'https://ajk.test/about');
});
