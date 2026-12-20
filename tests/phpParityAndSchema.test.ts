/**
 * AJK CodeDoctor AI — Shared-Hosting PHP Parity, MySQL Schema, Security & External JS/PSI Adapter Tests
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
import { probeJsRendererCapability, renderPageWithJsIfAvailable } from '../server/seo-intel/jsRenderer.ts';
import { fetchPageSpeedInsights } from '../server/seo-intel/auditEngine.ts';
import { PUBLIC_PAGES } from '../src/seo/siteCatalog.ts';

function checkPhpBalance(src: string) {
  let inS = false;
  let inD = false;
  let inLC = false;
  let inBC = false;
  let esc = false;
  let braces = 0;
  let parens = 0;
  let brackets = 0;

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (inLC) {
      if (c === '\n') inLC = false;
      continue;
    }
    if (inBC) {
      if (c === '*' && n === '/') {
        inBC = false;
        i++;
      }
      continue;
    }
    if (inS) {
      if (esc) {
        esc = false;
        continue;
      }
      if (c === '\\') {
        esc = true;
        continue;
      }
      if (c === "'") inS = false;
      continue;
    }
    if (inD) {
      if (esc) {
        esc = false;
        continue;
      }
      if (c === '\\') {
        esc = true;
        continue;
      }
      if (c === '"') inD = false;
      continue;
    }
    if (c === '/' && n === '/') {
      inLC = true;
      i++;
      continue;
    }
    if (c === '/' && n === '*') {
      inBC = true;
      i++;
      continue;
    }
    if (c === '#' && n !== '[') {
      inLC = true;
      continue;
    }
    if (c === "'") {
      inS = true;
      continue;
    }
    if (c === '"') {
      inD = true;
      continue;
    }
    if (c === '{') braces++;
    else if (c === '}') braces--;
    else if (c === '(') parens++;
    else if (c === ')') parens--;
    else if (c === '[') brackets++;
    else if (c === ']') brackets--;
  }

  return { braces, parens, brackets, inS, inD, inBC };
}

test('PHP parity report achieves 100% strict method+path coverage with zero 501 stubs', () => {
  execFileSync('node', ['scripts/generate-php-parity-report.mjs'], { stdio: 'pipe' });
  const report = JSON.parse(fs.readFileSync('docs/php-api-parity.json', 'utf8')) as {
    totals: {
      express_routes: number;
      matched_express_routes: number;
      missing_express_routes: number;
      parity_percent: number;
    };
    missing_routes: Array<{ method: string; path: string }>;
  };

  assert.ok(report.totals.express_routes >= 248, 'Expected at least 248 Express API routes');
  assert.equal(report.totals.missing_express_routes, 0, `Unexpected missing routes: ${JSON.stringify(report.missing_routes)}`);
  assert.equal(report.totals.matched_express_routes, report.totals.express_routes);
  assert.equal(report.totals.parity_percent, 100);
});

test('PHP API source files pass static structural balance, SQL INSERT arity, and security checks', () => {
  const apiDir = 'shared-hosting/public_html/api';
  const files = fs.readdirSync(apiDir).filter((f) => f.endsWith('.php')).sort();
  assert.ok(files.length >= 6, 'Expected core PHP API route files');

  const forbidden = [
    /\beval\s*\(/i,
    /\bshell_exec\s*\(/i,
    /\bpassthru\s*\(/i,
    /\bDROP\s+TABLE\b/i,
    /\bTRUNCATE\s+TABLE\b/i,
    /http_response_code\s*\(\s*501\s*\)/i,
  ];

  for (const file of files) {
    const src = fs.readFileSync(path.join(apiDir, file), 'utf8');
    assert.ok(src.trimStart().startsWith('<?php'), `${file} must start with <?php`);

    const bal = checkPhpBalance(src);
    assert.equal(bal.braces, 0, `${file}: unbalanced braces (${bal.braces})`);
    assert.equal(bal.parens, 0, `${file}: unbalanced parens (${bal.parens})`);
    assert.equal(bal.brackets, 0, `${file}: unbalanced brackets (${bal.brackets})`);
    assert.equal(bal.inS, false, `${file}: unclosed single-quoted string`);
    assert.equal(bal.inD, false, `${file}: unclosed double-quoted string`);
    assert.equal(bal.inBC, false, `${file}: unclosed block comment`);

    for (const pat of forbidden) {
      assert.equal(pat.test(src), false, `${file}: contains forbidden pattern ${pat}`);
    }

    // Verify literal SQL INSERT column count matches VALUES item count
    const insertRe = /INSERT\s+(?:IGNORE\s+)?INTO\s+([a-z_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([\s\S]*?)\)\s*(?:ON\s+DUPLICATE|'|")/gi;
    let m: RegExpExecArray | null;
    while ((m = insertRe.exec(src)) !== null) {
      const tbl = m[1];
      const cols = m[2].split(',').map((s) => s.trim()).filter(Boolean);
      const rawVals = m[3];
      const vals: string[] = [];
      let cur = '';
      let depth = 0;
      let inQ = false;
      for (let i = 0; i < rawVals.length; i++) {
        const c = rawVals[i];
        if (c === "'" && rawVals[i - 1] !== '\\') inQ = !inQ;
        else if (!inQ) {
          if (c === '(') depth++;
          else if (c === ')') depth--;
          else if (c === ',' && depth === 0) {
            vals.push(cur.trim());
            cur = '';
            continue;
          }
        }
        cur += c;
      }
      if (cur.trim()) vals.push(cur.trim());
      assert.equal(cols.length, vals.length, `${file} INSERT INTO ${tbl}: ${cols.length} columns vs ${vals.length} values`);
    }
  }
});

test('MySQL installation schema is additive and includes seo_authority_providers, domain_intel_cache, and domain_infra_snapshots', () => {
  const sql = fs.readFileSync('shared-hosting/public_html/installation/install_schema_mysql.sql', 'utf8');

  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false, 'Schema must never contain DROP TABLE');
  assert.equal(/\bTRUNCATE\s+TABLE\b/i.test(sql), false, 'Schema must never contain TRUNCATE TABLE');

  for (const tbl of ['seo_authority_providers', 'domain_intel_cache', 'domain_infra_snapshots']) {
    const re = new RegExp(`CREATE TABLE IF NOT EXISTS\\s+\`${tbl}\`\\s*\\(([\\s\\S]*?)\\)\\s*ENGINE=InnoDB`, 'i');
    const match = sql.match(re);
    assert.ok(match, `Missing MySQL table definition for ${tbl}`);
    const body = match[1];
    assert.match(body, /PRIMARY KEY/i, `${tbl} must define PRIMARY KEY`);
  }

  // Verify specific keys, FK, and default provider seeds
  assert.match(sql, /CONSTRAINT\s+`?fk_domain_infra_website`?\s+FOREIGN KEY\s*\(`?website_id`?\)\s+REFERENCES\s+`?managed_websites`?\s*\(`?id`?\)\s+ON DELETE CASCADE/i);
  assert.match(sql, /UNIQUE KEY.*`domain`.*`provider`/i);
  assert.match(sql, /INSERT IGNORE INTO `seo_authority_providers`[\s\S]*?'moz'[\s\S]*?'ahrefs'[\s\S]*?'majestic'/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS `research_providers`/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS `plans`/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS `software_releases`/i);

  // Verify balanced parentheses in every CREATE TABLE block
  const createRe = /CREATE TABLE IF NOT EXISTS\s+`([a-z_]+)`\s*\(([\s\S]*?)\)\s*ENGINE=InnoDB/gi;
  let cm: RegExpExecArray | null;
  let tableCount = 0;
  while ((cm = createRe.exec(sql)) !== null) {
    tableCount++;
    let depth = 1;
    for (const ch of cm[2]) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }
    assert.equal(depth, 1, `Unbalanced parentheses inside CREATE TABLE ${cm[1]}`);
  }
  assert.ok(tableCount >= 80, `Expected >= 80 MySQL tables, found ${tableCount}`);
});

test('MySQL upgrade migrations are MySQL 8.0+/MariaDB 10.6+ compatible and match install_schema_mysql.sql exactly', () => {
  const freshSql = fs.readFileSync('shared-hosting/public_html/installation/install_schema_mysql.sql', 'utf8');
  const upgradeSql = fs.readFileSync('shared-hosting/public_html/installation/upgrade_migrations_mysql.sql', 'utf8');

  // Strip SQL comments before checking executable DDL for forbidden syntax
  const upgradeNoComments = upgradeSql.replace(/--[^\n]*/g, '');
  assert.equal(/\bDROP\s+TABLE\b/i.test(upgradeNoComments), false, 'Upgrade migration must never contain DROP TABLE');
  assert.equal(/\bTRUNCATE\s+TABLE\b/i.test(upgradeNoComments), false, 'Upgrade migration must never contain TRUNCATE TABLE');
  assert.equal(/\bADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\b/i.test(upgradeNoComments), false, 'Upgrade migration must not use MariaDB-only ADD COLUMN IF NOT EXISTS');
  assert.equal(/\bDELIMITER\b/i.test(upgradeNoComments), false, 'Upgrade migration must not require DELIMITER blocks');

  // Standard information_schema + PREPARE/EXECUTE guards
  assert.match(upgradeSql, /information_schema\.TABLES/i);
  assert.match(upgradeSql, /information_schema\.COLUMNS/i);
  assert.equal((upgradeSql.match(/\bPREPARE\s+stmt\s+FROM\s+@sql;/gi) || []).length, 9);
  assert.equal((upgradeSql.match(/\bEXECUTE\s+stmt;/gi) || []).length, 9);
  assert.equal((upgradeSql.match(/\bDEALLOCATE\s+PREPARE\s+stmt;/gi) || []).length, 9);

  // Verify exact normalized CREATE TABLE equivalence across fresh and upgrade paths
  const normalizeDdl = (s: string) => s.replace(/\s+/g, ' ').trim();
  for (const tbl of [
    'seo_automation_config',
    'seo_sitemap_history',
    'seo_authority_providers',
    'domain_intel_cache',
    'domain_infra_snapshots',
  ]) {
    const re = new RegExp(`CREATE TABLE IF NOT EXISTS\\s+\`${tbl}\`\\s*\\([\\s\\S]*?\\)\\s*ENGINE=InnoDB[^;]*;`, 'i');
    const freshMatch = freshSql.match(re);
    const upgradeMatch = upgradeSql.match(re);
    assert.ok(freshMatch, `Missing ${tbl} in install_schema_mysql.sql`);
    assert.ok(upgradeMatch, `Missing ${tbl} in upgrade_migrations_mysql.sql`);
    assert.equal(normalizeDdl(upgradeMatch[0]), normalizeDdl(freshMatch[0]), `Schema mismatch between fresh and upgrade DDL for ${tbl}`);
  }

  // Verify default authority seeds match verbatim and remain non-destructive (INSERT IGNORE)
  const seedRe = /INSERT IGNORE INTO `seo_authority_providers`[\s\S]*?;/i;
  const freshSeed = freshSql.match(seedRe);
  const upgradeSeed = upgradeSql.match(seedRe);
  assert.ok(freshSeed && upgradeSeed, 'Missing INSERT IGNORE seeds for seo_authority_providers');
  assert.equal(normalizeDdl(upgradeSeed[0]), normalizeDdl(freshSeed[0]), 'Authority provider seed mismatch between fresh and upgrade paths');

  // Verify aligned affiliate_settings & affiliate_payouts column definitions
  assert.match(freshSql, /`idempotency_key`\s+VARCHAR\(191\)\s+NOT NULL\s+DEFAULT\s+''/i);
  assert.match(upgradeSql, /ADD COLUMN `idempotency_key` VARCHAR\(191\) NOT NULL DEFAULT '''''/i);
  for (const col of ['max_payout_cents', 'withdrawal_fee_cents', 'fee_cents', 'net_amount_cents']) {
    assert.match(freshSql, new RegExp(`\`${col}\`\\s+BIGINT\\s+NOT NULL\\s+DEFAULT\\s+0`, 'i'));
    assert.match(upgradeSql, new RegExp(`ADD COLUMN \`${col}\` BIGINT NOT NULL DEFAULT 0`, 'i'));
  }

  // Verify quote balance across upgrade SQL statements (compatible with installation/index.php splitter)
  let inSingle = false;
  for (let i = 0; i < upgradeSql.length; i++) {
    const ch = upgradeSql[i];
    if (ch === '\\' && inSingle) {
      i++;
      continue;
    }
    if (ch === "'") inSingle = !inSingle;
  }
  assert.equal(inSingle, false, 'Unbalanced single quotes in upgrade_migrations_mysql.sql');
});

test('Apache .htaccess files deny direct web access to private directories and sensitive files', () => {
  const rootHtaccess = fs.readFileSync('shared-hosting/public_html/.htaccess', 'utf8');
  assert.match(rootHtaccess, /Options\s+-Indexes\s+-ExecCGI/i);
  assert.match(rootHtaccess, /RewriteRule\s+\^\(config\|storage\|uploads\|reports\|api\/scanner-engine\)/i);
  assert.match(rootHtaccess, /Require all denied/i);
  assert.match(rootHtaccess, /<IfModule\s+mod_filter\.c>[\s\S]*?AddOutputFilterByType/i);

  for (const dir of ['config', 'uploads', 'reports', 'storage']) {
    const content = fs.readFileSync(`shared-hosting/public_html/${dir}/.htaccess`, 'utf8');
    assert.match(content, /Require all denied/i, `${dir}/.htaccess must deny access (Apache 2.4)`);
    assert.match(content, /Deny from all/i, `${dir}/.htaccess must deny access (Apache 2.2)`);
    assert.match(content, /Options\s+-Indexes/i, `${dir}/.htaccess must disable directory listing`);
  }
  for (const execDir of ['uploads', 'reports', 'storage']) {
    const content = fs.readFileSync(`shared-hosting/public_html/${execDir}/.htaccess`, 'utf8');
    assert.match(content, /-ExecCGI/i, `${execDir}/.htaccess must disable CGI execution`);
  }
});

test('External JS renderer API adapter parses rendered HTML, blocks SSRF by default, and reports HTTP failures honestly', async () => {
  const prevUrl = process.env.JS_RENDER_API_URL;
  const prevKey = process.env.JS_RENDER_API_KEY;
  const prevEnabled = process.env.JS_RENDERING_ENABLED;

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const parsed = JSON.parse(body || '{}') as { url?: string };
      if (req.url === '/render-json') {
        assert.equal(req.headers.authorization, 'Bearer test-render-token');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          html: '<html><head><title>SPA Rendered</title></head><body><h1>Hydrated Content</h1><p>Real rendered text from external API.</p></body></html>',
          final_url: parsed.url || 'http://127.0.0.1/page',
        }));
      } else if (req.url === '/render-html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body><main>Raw HTML rendered payload</main></body></html>');
      } else {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Upstream unavailable' }));
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    process.env.JS_RENDERING_ENABLED = 'true';
    process.env.JS_RENDER_API_URL = `${baseUrl}/render-json`;
    process.env.JS_RENDER_API_KEY = 'test-render-token';

    const cap = await probeJsRendererCapability(true);
    assert.equal(cap.available, true);
    assert.equal(cap.engine, 'external_api');

    // SSRF guard blocks loopback target URL when allowLocalForTests is false
    const blocked = await renderPageWithJsIfAvailable(`${baseUrl}/target`, { forceRefreshCapability: true });
    assert.equal(blocked.status, 'blocked');
    assert.equal(blocked.html, '');

    // JSON external renderer response succeeds in local test mode
    const renderedJson = await renderPageWithJsIfAvailable(`${baseUrl}/spa`, {
      allowLocalForTests: true,
      forceRefreshCapability: true,
    });
    assert.equal(renderedJson.status, 'rendered');
    assert.match(renderedJson.html, /Hydrated Content/);
    assert.ok(renderedJson.rendered_text_length > 20);

    // Raw HTML response succeeds
    process.env.JS_RENDER_API_URL = `${baseUrl}/render-html`;
    const renderedHtml = await renderPageWithJsIfAvailable(`${baseUrl}/spa`, {
      allowLocalForTests: true,
      forceRefreshCapability: true,
    });
    assert.equal(renderedHtml.status, 'rendered');
    assert.match(renderedHtml.html, /Raw HTML rendered payload/);

    // HTTP 502 error is reported honestly without fabricated HTML
    process.env.JS_RENDER_API_URL = `${baseUrl}/render-fail`;
    const failed = await renderPageWithJsIfAvailable(`${baseUrl}/spa`, {
      allowLocalForTests: true,
      forceRefreshCapability: true,
    });
    assert.equal(failed.status, 'failed');
    assert.equal(failed.status_code, 502);
    assert.equal(failed.html, '');
  } finally {
    if (prevUrl === undefined) delete process.env.JS_RENDER_API_URL;
    else process.env.JS_RENDER_API_URL = prevUrl;
    if (prevKey === undefined) delete process.env.JS_RENDER_API_KEY;
    else process.env.JS_RENDER_API_KEY = prevKey;
    if (prevEnabled === undefined) delete process.env.JS_RENDERING_ENABLED;
    else process.env.JS_RENDERING_ENABLED = prevEnabled;
    await probeJsRendererCapability(true);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('PageSpeed Insights adapter returns honest unavailable without key and parses Lighthouse/CrUX metrics from API response', async () => {
  const unavailable = await fetchPageSpeedInsights('https://example.com', '', 'mobile');
  assert.equal(unavailable.available, false);
  assert.equal(unavailable.source, 'unavailable');
  assert.equal(unavailable.performance_score, null);
  assert.equal(unavailable.lcp_ms, null);

  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        lighthouseResult: {
          categories: { performance: { score: 0.91 } },
          audits: {
            'largest-contentful-paint': { numericValue: 1850 },
            'cumulative-layout-shift': { numericValue: 0.04 },
            'first-contentful-paint': { numericValue: 920 },
            'server-response-time': { numericValue: 210 },
          },
        },
        loadingExperience: {
          metrics: {
            LARGEST_CONTENTFUL_PAINT_MS: { percentile: 1700 },
            CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 3 },
            INTERACTION_TO_NEXT_PAINT: { percentile: 110 },
            EXPERIMENTAL_TIME_TO_FIRST_BYTE: { percentile: 180 },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  const parsed = await fetchPageSpeedInsights('https://example.com', 'test-psi-key', 'mobile', mockFetch);
  assert.equal(parsed.available, true);
  assert.equal(parsed.source, 'pagespeed_insights_api');
  assert.equal(parsed.performance_score, 91);
  assert.equal(parsed.lcp_ms, 1700);
  assert.equal(parsed.cls, 0.03);
  assert.equal(parsed.inp_ms, 110);
  assert.equal(parsed.fcp_ms, 920);
  assert.equal(parsed.ttfb_ms, 180);
  assert.equal(parsed.field_data_present, true);

  const errorFetch = (async () => new Response('Quota exceeded', { status: 429 })) as typeof fetch;
  const errored = await fetchPageSpeedInsights('https://example.com', 'test-psi-key', 'desktop', errorFetch);
  assert.equal(errored.available, false);
  assert.equal(errored.performance_score, null);
  assert.match(errored.note, /429/);
});

test('PHP seo.php matches all 27 indexable Node siteCatalog routes across sitemap.xml, llm.xml, and llms.txt', () => {
  const seoPhp = fs.readFileSync('shared-hosting/public_html/seo.php', 'utf8');
  const bal = checkPhpBalance(seoPhp);
  assert.equal(bal.braces, 0, `seo.php unbalanced braces (${bal.braces})`);
  assert.equal(bal.parens, 0, `seo.php unbalanced parens (${bal.parens})`);
  assert.equal(bal.brackets, 0, `seo.php unbalanced brackets (${bal.brackets})`);
  assert.equal(bal.inS, false, 'seo.php unclosed single-quoted string');
  assert.equal(bal.inD, false, 'seo.php unclosed double-quoted string');

  const blockMatch = seoPhp.match(/\$allPublicRoutes\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(blockMatch, 'Missing $allPublicRoutes array in seo.php');

  const tupleRe = /\['([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)'\]/g;
  const phpRoutes: Array<{ path: string; navLabel: string; title: string; description: string; changefreq: string; priority: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = tupleRe.exec(blockMatch[1])) !== null) {
    phpRoutes.push({
      path: m[1],
      navLabel: m[2],
      title: m[3],
      description: m[4],
      changefreq: m[5],
      priority: m[6],
    });
  }

  const expectedNodeRoutes = PUBLIC_PAGES.filter((p) => p.path !== '/login' && p.path !== '/register');
  assert.equal(expectedNodeRoutes.length, 27, 'Expected 27 indexable routes in Node siteCatalog.ts');
  assert.equal(phpRoutes.length, 27, `Expected 27 routes in PHP seo.php, found ${phpRoutes.length}`);

  const phpPaths = phpRoutes.map((r) => r.path);
  const nodePaths = expectedNodeRoutes.map((p) => p.path);
  assert.equal(new Set(phpPaths).size, 27, 'PHP seo.php contains duplicate paths');
  assert.deepEqual([...phpPaths].sort(), [...nodePaths].sort(), 'PHP seo.php paths must match Node indexable routes exactly');

  // Verify priorities & changefreq match Node catalog
  const phpByPath = new Map(phpRoutes.map((r) => [r.path, r]));
  for (const nodePage of expectedNodeRoutes) {
    const phpPage = phpByPath.get(nodePage.path);
    assert.ok(phpPage, `Missing PHP route for ${nodePage.path}`);
    assert.equal(phpPage.priority, String(nodePage.sitemapPriority), `Priority mismatch for ${nodePage.path}`);
    assert.equal(phpPage.changefreq, String(nodePage.changefreq || 'weekly'), `Changefreq mismatch for ${nodePage.path}`);
  }

  // Strictly exclude private, auth, admin, and non-indexable paths
  for (const forbiddenPath of ['/login', '/register', '/workbench', '/admin-control-center', '/api/', '/storage/', '/config/', '/uploads/', '/reports/']) {
    assert.equal(phpPaths.includes(forbiddenPath), false, `Forbidden non-indexable path in seo.php: ${forbiddenPath}`);
  }

  // Verify sitemap.xml, llm.xml, and llms.txt all iterate over the same filtered $publicRoutes array
  assert.equal((seoPhp.match(/foreach\s*\(\$publicRoutes\s+as/g) || []).length, 3, 'sitemap.xml, llm.xml, and llms.txt must all share $publicRoutes');
  assert.match(seoPhp, /ENT_XML1\s*\|\s*ENT_QUOTES/);
  assert.match(seoPhp, /seo_page_overrides/);
  assert.match(seoPhp, /X-Content-Type-Options:\s*nosniff/);
  assert.match(seoPhp, /preg_match\('\/\^\[a-zA-Z0-9\.\\-:\\\[\\\]\]\+\$\/'/);
});

function walkPhpFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkPhpFiles(full));
    else if (entry.name.endsWith('.php')) out.push(full);
  }
  return out.sort();
}

function extractPhpCodeOnly(src: string): string {
  // Concatenate <?php ... ?> (or EOF) segments so inline HTML/CSS in templates does not skew brace counts
  const blocks: string[] = [];
  let idx = 0;
  while (idx < src.length) {
    const open = src.indexOf('<?php', idx);
    if (open < 0) break;
    let close = -1;
    let inS = false;
    let inD = false;
    let inLC = false;
    let inBC = false;
    for (let i = open + 5; i < src.length; i++) {
      const c = src[i];
      const n = src[i + 1];
      if (inLC) {
        if (c === '\n') inLC = false;
        continue;
      }
      if (inBC) {
        if (c === '*' && n === '/') {
          inBC = false;
          i++;
        }
        continue;
      }
      if (inS) {
        if (c === '\\') { i++; continue; }
        if (c === "'") inS = false;
        continue;
      }
      if (inD) {
        if (c === '\\') { i++; continue; }
        if (c === '"') inD = false;
        continue;
      }
      if (c === '/' && n === '/') { inLC = true; i++; continue; }
      if (c === '/' && n === '*') { inBC = true; i++; continue; }
      if (c === '#' && n !== '[') { inLC = true; continue; }
      if (c === "'") { inS = true; continue; }
      if (c === '"') { inD = true; continue; }
      if (c === '?' && n === '>') {
        close = i;
        break;
      }
    }
    if (close < 0) {
      blocks.push(src.slice(open + 5));
      break;
    }
    blocks.push(src.slice(open + 5, close));
    idx = close + 2;
  }
  return blocks.join('\n');
}

function findBalancedSpan(src: string, start: number, openCh: string, closeCh: string): number {
  let depth = 0;
  let inS = false;
  let inD = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inS) {
      if (c === '\\') { i++; continue; }
      if (c === "'") inS = false;
      continue;
    }
    if (inD) {
      if (c === '\\') { i++; continue; }
      if (c === '"') inD = false;
      continue;
    }
    if (c === "'") inS = true;
    else if (c === '"') inD = true;
    else if (c === openCh) depth++;
    else if (c === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

test('All 51 PHP files pass PHP-block structural balance and PHP 8.2+ runtime deprecation checks', () => {
  const phpFiles = walkPhpFiles('shared-hosting/public_html');
  assert.equal(phpFiles.length, 51, `Expected 51 PHP files, found ${phpFiles.length}`);

  const depPatterns: Array<[string, RegExp]> = [
    ['brace_string_interp', /\$\{[a-zA-Z_]/],
    ['utf8_encode', /\butf8_encode\s*\(/i],
    ['utf8_decode', /\butf8_decode\s*\(/i],
    ['strftime', /\bstrftime\s*\(/i],
    ['create_function', /\bcreate_function\s*\(/i],
  ];

  for (const file of phpFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const phpOnly = extractPhpCodeOnly(src);
    assert.ok(phpOnly.length > 0, `${file}: missing <?php block`);
    const bal = checkPhpBalance(phpOnly);
    assert.equal(bal.braces, 0, `${file}: unbalanced PHP braces (${bal.braces})`);
    assert.equal(bal.parens, 0, `${file}: unbalanced PHP parens (${bal.parens})`);
    assert.equal(bal.brackets, 0, `${file}: unbalanced PHP brackets (${bal.brackets})`);
    assert.equal(bal.inS, false, `${file}: unclosed single-quoted PHP string`);
    assert.equal(bal.inD, false, `${file}: unclosed double-quoted PHP string`);
    assert.equal(bal.inBC, false, `${file}: unclosed PHP block comment`);

    if (!file.replace(/\\/g, '/').includes('/api/scanner-engine/')) {
      for (const [name, re] of depPatterns) {
        assert.equal(re.test(phpOnly), false, `${file}: deprecated PHP 8.2+ pattern ${name}`);
      }
    }
  }
});

test('All shared-hosting PHP SQL queries match MySQL schema columns and bind exact PDO parameter counts', () => {
  const schemaSql = fs.readFileSync('shared-hosting/public_html/installation/install_schema_mysql.sql', 'utf8');
  const tableCols = new Map<string, Set<string>>();
  const tblRe = /CREATE TABLE IF NOT EXISTS\s+`([a-z0-9_]+)`\s*\(([\s\S]*?)\)\s*ENGINE=InnoDB/gi;
  let m: RegExpExecArray | null;
  while ((m = tblRe.exec(schemaSql)) !== null) {
    const cols = new Set<string>();
    for (const line of m[2].split('\n')) {
      const cm = line.match(/^\s*`([a-z0-9_]+)`\s+/i);
      if (cm) cols.add(cm[1].toLowerCase());
    }
    tableCols.set(m[1].toLowerCase(), cols);
  }
  assert.equal(tableCols.size, 87, `Expected 87 tables in install_schema_mysql.sql, found ${tableCols.size}`);

  const phpFiles = walkPhpFiles('shared-hosting/public_html')
    .filter((f) => !f.replace(/\\/g, '/').includes('/api/scanner-engine/'));

  for (const file of phpFiles) {
    const src = fs.readFileSync(file, 'utf8');

    // Regression guard: security_events uses user_id, never user_email
    assert.equal(/INSERT\s+INTO\s+security_events\b[^;]*\buser_email\b/i.test(src), false, `${file}: security_events must use user_id, not user_email`);

    const insRe = /INSERT\s+(?:IGNORE\s+)?INTO\s+`?([a-z0-9_]+)`?\s*\(([^)]+)\)\s*VALUES/gi;
    while ((m = insRe.exec(src)) !== null) {
      const tbl = m[1].toLowerCase();
      const known = tableCols.get(tbl);
      assert.ok(known, `${file}: INSERT references unknown table ${tbl}`);
      for (const rawCol of m[2].split(',')) {
        const col = rawCol.trim().replace(/`/g, '').toLowerCase();
        if (col) assert.ok(known.has(col), `${file}: INSERT INTO ${tbl} references unknown column ${col}`);
      }
    }

    const updRe = /UPDATE\s+`?([a-z0-9_]+)`?\s+SET\s+([\s\S]*?)(?:\s+WHERE\s+|\s*['"])/gi;
    while ((m = updRe.exec(src)) !== null) {
      const tbl = m[1].toLowerCase();
      const known = tableCols.get(tbl);
      assert.ok(known, `${file}: UPDATE references unknown table ${tbl}`);
      const assignRe = /`?([a-z0-9_]+)`?\s*=/gi;
      let am: RegExpExecArray | null;
      while ((am = assignRe.exec(m[2])) !== null) {
        const col = am[1].toLowerCase();
        assert.ok(known.has(col), `${file}: UPDATE ${tbl} references unknown column ${col}`);
      }
    }

    const delRe = /DELETE\s+FROM\s+`?([a-z0-9_]+)`?/gi;
    while ((m = delRe.exec(src)) !== null) {
      const tbl = m[1].toLowerCase();
      assert.ok(tableCols.has(tbl), `${file}: DELETE references unknown table ${tbl}`);
    }

    const fnRe = /ajk_(?:exec|query_one|query_all)\s*\(/g;
    while ((m = fnRe.exec(src)) !== null) {
      const openParen = m.index + m[0].length - 1;
      const closeParen = findBalancedSpan(src, openParen, '(', ')');
      if (closeParen < 0) continue;
      const inner = src.slice(openParen + 1, closeParen).trim();
      if (!inner.startsWith("'") && !inner.startsWith('"')) continue;
      const qChar = inner[0];
      let sqlEnd = -1;
      for (let i = 1; i < inner.length; i++) {
        if (inner[i] === '\\') { i++; continue; }
        if (inner[i] === qChar) { sqlEnd = i; break; }
      }
      if (sqlEnd < 0) continue;
      const sql = inner.slice(1, sqlEnd);
      const rest = inner.slice(sqlEnd + 1).trim();
      if (!rest.startsWith(',')) continue;
      const afterComma = rest.slice(1).trim();
      if (!afterComma.startsWith('[')) continue;
      const arrEnd = findBalancedSpan(afterComma, 0, '[', ']');
      if (arrEnd < 0) continue;
      const arrBody = afterComma.slice(1, arrEnd).trim();
      let count = 0;
      if (arrBody.length > 0) {
        count = 1;
        let d = 0;
        let inS = false;
        let inD = false;
        for (let i = 0; i < arrBody.length; i++) {
          const c = arrBody[i];
          if (inS) { if (c === '\\') { i++; continue; } if (c === "'") inS = false; continue; }
          if (inD) { if (c === '\\') { i++; continue; } if (c === '"') inD = false; continue; }
          if (c === "'") inS = true;
          else if (c === '"') inD = true;
          else if (c === '(' || c === '[') d++;
          else if (c === ')' || c === ']') d--;
          else if (c === ',' && d === 0) count++;
        }
        if (arrBody.endsWith(',')) count--;
      }
      let qCount = 0;
      let sq = false;
      for (let i = 0; i < sql.length; i++) {
        if (sql[i] === "'") sq = !sq;
        else if (!sq && sql[i] === '?') qCount++;
      }
      assert.equal(qCount, count, `${file}: SQL ? count (${qCount}) != bound args (${count}) in ${sql.slice(0, 70)}`);
    }
  }
});

test('Shared-hosting frontend bundle is in sync and index.php enforces noindex on private/auth routes', () => {
  const sharedHtml = fs.readFileSync('shared-hosting/public_html/index.html', 'utf8').replace(/\r\n/g, '\n');
  const distHtml = fs.readFileSync('dist/index.html', 'utf8').replace(/\r\n/g, '\n');
  assert.equal(sharedHtml, distHtml, 'shared-hosting/public_html/index.html must match built dist/index.html');

  const assetRefs = [...sharedHtml.matchAll(/\/assets\/([a-zA-Z0-9_.\-]+\.(?:js|css))/g)].map((m) => m[1]);
  assert.ok(assetRefs.length >= 2, 'Expected built JS and CSS assets in shared-hosting/public_html/index.html');
  for (const asset of assetRefs) {
    assert.equal(fs.existsSync(path.join('shared-hosting/public_html/assets', asset)), true, `Missing shared-hosting asset: ${asset}`);
  }

  const indexPhp = fs.readFileSync('shared-hosting/public_html/index.php', 'utf8');
  assert.match(indexPhp, /\/workbench/);
  assert.match(indexPhp, /\/admin-control-center/);
  assert.match(indexPhp, /\/login/);
  assert.match(indexPhp, /\/register/);
  assert.match(indexPhp, /noindex,\s*nofollow/);
  assert.match(indexPhp, /noindex,\s*follow/);
});

test('Shared-hosting download system bundles PHP CLI source ZIP, protects storage/, and mirrors Windows upload slots', async () => {
  assert.equal(fs.existsSync('shared-hosting/public_html/storage/.htaccess'), true);

  const phpZipPath = 'shared-hosting/public_html/storage/downloads/AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip';
  assert.equal(fs.existsSync(phpZipPath), true, 'Missing bundled PHP CLI source archive for shared hosting');
  const loadedPhp = await JSZip.loadAsync(fs.readFileSync(phpZipPath));
  assert.ok(loadedPhp.file('AJK-CodeDoctor-AI/cli.php'));
  assert.ok(loadedPhp.file('AJK-CodeDoctor-AI/bootstrap.php'));

  const cpanelZipPath = 'shared-hosting/AJK-CodeDoctor-AI-cPanel-public_html-0.1.0.zip';
  assert.equal(fs.existsSync(cpanelZipPath), true, 'Missing cPanel upload archive');
  const loadedCpanel = await JSZip.loadAsync(fs.readFileSync(cpanelZipPath));
  assert.ok(loadedCpanel.file('.htaccess'));
  assert.ok(loadedCpanel.file('index.php'));
  assert.ok(loadedCpanel.file('api/index.php'));
  assert.ok(loadedCpanel.file('storage/downloads/AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip'));
  assert.equal(loadedCpanel.file('config/app.php'), null, 'Live config/app.php must never be pre-baked in hosting ZIP');
  assert.equal(loadedCpanel.file('storage/installed.lock'), null, 'Install lock must never be pre-baked in hosting ZIP');

  const routesPub = fs.readFileSync('shared-hosting/public_html/api/routes_public_ext.php', 'utf8');
  assert.match(routesPub, /AJK-CodeDoctor-AI-PHP-CLI-Source-0\.1\.0\.zip/);
  assert.match(routesPub, /X-Artifact-Kind:\s*php-cli-source/);

  const routesAdmin = fs.readFileSync('shared-hosting/public_html/api/routes_admin_ext.php', 'utf8');
  assert.match(routesAdmin, /\$slot === 'windows_setup'/);
  assert.match(routesAdmin, /setup_storage_name/);
  assert.match(routesAdmin, /\$slot === 'windows_portable'/);
  assert.match(routesAdmin, /portable_storage_name/);
});

function hasPhpCli(): boolean {
  try {
    execFileSync('php', ['-v'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

test('All 51 PHP files pass live php -l syntax validation when PHP CLI is available', (t) => {
  if (!hasPhpCli()) {
    t.skip('PHP CLI binary unavailable in this runner');
    return;
  }
  const phpFiles = walkPhpFiles('shared-hosting/public_html');
  assert.equal(phpFiles.length, 51, `Expected 51 PHP files, found ${phpFiles.length}`);
  for (const file of phpFiles) {
    const out = execFileSync('php', ['-l', file], { encoding: 'utf8' });
    assert.match(out, /No syntax errors detected/i, `${file}: ${out}`);
  }
});

test('PHP authority provider adapter handles disabled, unconfigured, SSRF, mocked 200 responses, and HTTP 401/429 errors', (t) => {
  if (!hasPhpCli()) {
    t.skip('PHP CLI binary unavailable in this runner');
    return;
  }

  // 1. Default safety checks (disabled, not_configured, loopback SSRF block)
  const ssrfScript = `
    $method = ''; $path = '';
    function ajk_now(): string { return '2026-01-01T00:00:00Z'; }
    function ajk_safe_http_request($m, $u, $h = [], $b = null, $t = 5, $max = 1024): array {
      return ['ok' => false, 'status' => 0, 'error' => 'should not be called'];
    }
    require 'shared-hosting/public_html/api/routes_public_ext.php';
    $defs = ajk_ext_authority_defaults();
    echo json_encode([
      'disabled' => ajk_ext_fetch_authority_provider(array_merge($defs['moz'], ['enabled' => false, 'api_key' => 'k']), 'example.com')['status'],
      'no_key' => ajk_ext_fetch_authority_provider(array_merge($defs['ahrefs'], ['enabled' => true, 'api_key' => '']), 'example.com')['status'],
      'ssrf' => ajk_ext_fetch_authority_provider(array_merge($defs['majestic'], ['enabled' => true, 'api_key' => 'k', 'base_url' => 'http://127.0.0.1:8080/api']), 'example.com')['status'],
    ]);
  `;
  const ssrfRes = JSON.parse(execFileSync('php', ['-r', ssrfScript], { encoding: 'utf8' })) as Record<string, string>;
  assert.equal(ssrfRes.disabled, 'disabled');
  assert.equal(ssrfRes.no_key, 'not_configured');
  assert.equal(ssrfRes.ssrf, 'error');

  // 2. Mocked HTTP 200 JSON responses & 401/429 error states for Moz / Ahrefs / Majestic
  const mockScript = `
    $method = ''; $path = '';
    function ajk_now(): string { return '2026-01-01T00:00:00Z'; }
    function ajk_safe_http_request($m, $u, $h = [], $b = null, $t = 5, $max = 1024): array {
      if (str_contains($u, 'seomoz.com')) {
        return ['ok' => true, 'status' => 200, 'body' => json_encode(['results' => [[
          'domain_authority' => 62, 'page_authority' => 48, 'spam_score' => 2,
          'root_domains_to_root_domain' => 1450, 'external_pages_to_root_domain' => 9800
        ]]])];
      }
      if (str_contains($u, 'ahrefs.com')) {
        return ['ok' => true, 'status' => 200, 'body' => json_encode(['domain_rating' => 71])];
      }
      if (str_contains($u, 'rate-limit.example')) {
        return ['ok' => true, 'status' => 429, 'body' => '{"error":"Too many requests"}'];
      }
      return ['ok' => true, 'status' => 401, 'body' => '{"error":"Unauthorized"}'];
    }
    require 'shared-hosting/public_html/api/routes_public_ext.php';
    $defs = ajk_ext_authority_defaults();
    $moz = ajk_ext_fetch_authority_provider(array_merge($defs['moz'], ['enabled' => true, 'api_key' => 'm_key']), 'example.com');
    $ahrefs = ajk_ext_fetch_authority_provider(array_merge($defs['ahrefs'], ['enabled' => true, 'api_key' => 'a_key']), 'example.com');
    $rateLimited = ajk_ext_fetch_authority_provider(array_merge($defs['majestic'], ['enabled' => true, 'api_key' => 'j_key', 'base_url' => 'https://rate-limit.example/api']), 'example.com');
    $authErr = ajk_ext_fetch_authority_provider(array_merge($defs['majestic'], ['enabled' => true, 'api_key' => 'j_key']), 'example.com');
    echo json_encode([
      'moz_status' => $moz['status'],
      'moz_da' => $moz['metrics'][0]['value'] ?? null,
      'ahrefs_status' => $ahrefs['status'],
      'ahrefs_dr' => $ahrefs['metrics'][0]['value'] ?? null,
      'rate_limited_status' => $rateLimited['status'],
      'auth_error_status' => $authErr['status'],
    ]);
  `;
  const mockRes = JSON.parse(execFileSync('php', ['-r', mockScript], { encoding: 'utf8' })) as Record<string, unknown>;
  assert.equal(mockRes.moz_status, 'available');
  assert.equal(mockRes.moz_da, 62);
  assert.equal(mockRes.ahrefs_status, 'available');
  assert.equal(mockRes.ahrefs_dr, 71);
  assert.equal(mockRes.rate_limited_status, 'rate_limited');
  assert.equal(mockRes.auth_error_status, 'auth_error');
});


