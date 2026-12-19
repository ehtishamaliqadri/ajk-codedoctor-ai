/**
 * AJK CodeDoctor AI — Express-to-PHP Shared-Hosting API Parity Report Generator
 * Scans Express route registrations across server.ts, server/saas/*.ts, and server/seo-intel/*.ts
 * and compares them against PHP route handlers in shared-hosting/public_html/api/*.php.
 * Writes a machine-readable JSON report to docs/php-api-parity.json.
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';

const EXPRESS_SOURCES = [
  { file: 'server.ts', prefix: '' },
  { file: 'server/saas/apiV1Router.ts', prefix: '/api/v1' },
  { file: 'server/saas/financeRouter.ts', prefix: '/api/v1' },
  { file: 'server/seo-intel/seoIntelRouter.ts', prefix: '/api/v1' },
];

function getPhpRouteFiles() {
  const dir = 'shared-hosting/public_html/api';
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.php') && f !== 'bootstrap.php')
    .sort()
    .map((f) => path.join(dir, f));
}

function normalizePath(p) {
  return p
    .replace(/\?.*$/, '')
    .replace(/\/+$/, '')
    .replace(/\$m\[\d+\]/g, ':param')
    .replace(/\(\[a-zA-Z0-9_\\-\]\+\)/g, ':param')
    .replace(/\(\[a-z0-9\\-_\]\+\)/g, ':param')
    .replace(/\(\[^\/\]\+\)/g, ':param')
    .replace(/\([^)]+\)/g, ':param')
    .replace(/:[a-zA-Z_][a-zA-Z0-9_]*/g, ':param');
}

function collectExpressRoutes() {
  const routes = [];
  const seen = new Set();
  const re = /\b(?:app|router)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/gi;

  for (const src of EXPRESS_SOURCES) {
    if (!fs.existsSync(src.file)) continue;
    const content = fs.readFileSync(src.file, 'utf8');
    let m;
    while ((m = re.exec(content)) !== null) {
      const method = m[1].toUpperCase();
      let routePath = m[2];
      if (!routePath.startsWith('/api')) {
        routePath = src.prefix + (routePath.startsWith('/') ? routePath : '/' + routePath);
      }
      if (!routePath.startsWith('/api/')) continue;
      const norm = normalizePath(routePath);
      const key = `${method} ${norm}`;
      if (seen.has(key)) continue;
      seen.add(key);
      routes.push({
        method,
        path: routePath,
        normalized: norm,
        source: src.file,
      });
    }
  }
  return routes.sort((a, b) => a.normalized.localeCompare(b.normalized) || a.method.localeCompare(b.method));
}

function collectPhpRoutes() {
  const phpMatches = new Set();
  const pathsOnly = new Set();
  const files = getPhpRouteFiles();

  // Match method-guarded exact paths (handles ($method === 'GET' && ($path === '/a' || $path === '/b')))
  const methodExactSingle = /\$method\s*===\s*['"]([A-Z]+)['"][\s\S]{0,160}?\$path\s*===\s*['"](\/api\/[^'"]+)['"]/g;
  const methodExactOr = /\$method\s*===\s*['"]([A-Z]+)['"]\s*&&\s*\(([^)]*\$path\s*===[^)]*)\)/g;
  const pathLit = /\$path\s*===\s*['"](\/api\/[^'"]+)['"]/g;
  const methodRegex = /\$method\s*===\s*['"]([A-Z]+)['"][\s\S]{0,160}?preg_match\(\s*['"]#\^(\/api\/[^$#]+)\$#[i]*['"]/g;
  const multiActionRe = /\$method\s*===\s*['"]([A-Z]+)['"][\s\S]{0,160}?preg_match\(\s*['"]#\^(\/api\/[^#]+?)\/\(([a-z_|]+)\)\$#[i]*['"]/g;
  const anyMethodMulti = /in_array\(\$method,\s*\[([^\]]+)\],\s*true\)\s*&&\s*preg_match\(\s*['"]#\^(\/api\/[^$#]+)\$#[i]*['"]/g;
  const anyMethodExactArr = /in_array\(\$method,\s*\[([^\]]+)\],\s*true\)\s*&&\s*\$path\s*===\s*['"](\/api\/[^'"]+)['"]/g;
  const orMethodMulti = /\(\$method\s*===\s*['"]([A-Z]+)['"]\s*\|\|\s*\$method\s*===\s*['"]([A-Z]+)['"]\)\s*&&\s*preg_match\(\s*['"]#\^(\/api\/[^$#]+)\$#[i]*['"]/g;
  const anyMethodExact = /\$path\s*===\s*['"](\/api\/[^'"]+)['"]/g;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    let m;
    while ((m = anyMethodExact.exec(content)) !== null) {
      pathsOnly.add(normalizePath(m[1]));
    }
    while ((m = methodExactSingle.exec(content)) !== null) {
      const norm = normalizePath(m[2]);
      phpMatches.add(`${m[1]} ${norm}`);
      pathsOnly.add(norm);
    }
    while ((m = methodExactOr.exec(content)) !== null) {
      const method = m[1];
      let pm;
      pathLit.lastIndex = 0;
      while ((pm = pathLit.exec(m[2])) !== null) {
        const norm = normalizePath(pm[1]);
        phpMatches.add(`${method} ${norm}`);
        pathsOnly.add(norm);
      }
    }
    while ((m = methodRegex.exec(content)) !== null) {
      const norm = normalizePath(m[2]);
      phpMatches.add(`${m[1]} ${norm}`);
      pathsOnly.add(norm);
    }
    while ((m = multiActionRe.exec(content)) !== null) {
      const method = m[1];
      const base = normalizePath(m[2]);
      for (const act of m[3].split('|')) {
        phpMatches.add(`${method} ${base}/${act}`);
        pathsOnly.add(`${base}/${act}`);
      }
    }
    while ((m = anyMethodMulti.exec(content)) !== null) {
      const methods = m[1].match(/[A-Z]+/g) || [];
      const norm = normalizePath(m[2]);
      for (const meth of methods) {
        phpMatches.add(`${meth} ${norm}`);
      }
      pathsOnly.add(norm);
    }
    while ((m = anyMethodExactArr.exec(content)) !== null) {
      const methods = m[1].match(/[A-Z]+/g) || [];
      const norm = normalizePath(m[2]);
      for (const meth of methods) {
        phpMatches.add(`${meth} ${norm}`);
      }
      pathsOnly.add(norm);
    }
    while ((m = orMethodMulti.exec(content)) !== null) {
      const norm = normalizePath(m[3]);
      phpMatches.add(`${m[1]} ${norm}`);
      phpMatches.add(`${m[2]} ${norm}`);
      pathsOnly.add(norm);
    }
  }

  return { phpMatches, pathsOnly, files };
}

function classifyGroup(normPath) {
  if (normPath.startsWith('/api/v1/admin/seo-intel')) return '/api/v1/admin/seo-intel/*';
  if (normPath.startsWith('/api/v1/admin/')) return '/api/v1/admin/*';
  if (normPath.startsWith('/api/v1/websites/')) return '/api/v1/websites/*';
  if (normPath.startsWith('/api/v1/account/')) return '/api/v1/account/*';
  if (normPath.startsWith('/api/v1/scanner/')) return '/api/v1/scanner/*';
  if (normPath.startsWith('/api/v1/finance/')) return '/api/v1/finance/*';
  if (normPath.startsWith('/api/v1/affiliates/')) return '/api/v1/affiliates/*';
  if (normPath.startsWith('/api/seo/admin/')) return '/api/seo/admin/*';
  if (normPath.startsWith('/api/scan/')) return '/api/scan/*';
  return '/api/* (other)';
}

const expressRoutes = collectExpressRoutes();
const { phpMatches, pathsOnly } = collectPhpRoutes();

const matched = [];
const missing = [];

for (const r of expressRoutes) {
  const key = `${r.method} ${r.normalized}`;
  if (phpMatches.has(key)) {
    matched.push(r);
  } else {
    missing.push({
      ...r,
      group: classifyGroup(r.normalized),
      shared_hosting_note: /js-render|chromium/i.test(r.path)
        ? 'Headless Chromium unavailable on shared hosting; returns explicit unavailable capability'
        : undefined,
    });
  }
}

const missingByGroup = {};
for (const r of missing) {
  missingByGroup[r.group] = (missingByGroup[r.group] ?? 0) + 1;
}

const report = {
  generated_at: new Date().toISOString(),
  totals: {
    express_routes: expressRoutes.length,
    php_normalized_paths: pathsOnly.size,
    matched_express_routes: matched.length,
    missing_express_routes: missing.length,
    parity_percent: Number(((matched.length / Math.max(1, expressRoutes.length)) * 100).toFixed(1)),
  },
  missing_by_group: Object.fromEntries(
    Object.entries(missingByGroup).sort((a, b) => b[1] - a[1])
  ),
  matched_routes: matched.map((r) => `${r.method} ${r.normalized}`),
  missing_routes: missing.map((r) => ({
    method: r.method,
    path: r.normalized,
    source: r.source,
    group: r.group,
    ...(r.shared_hosting_note ? { shared_hosting_note: r.shared_hosting_note } : {}),
  })),
  note: 'Static route parity report only. PHP runtime execution requires PHP 8.2+ and MySQL/MariaDB.',
};

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/php-api-parity.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ totals: report.totals, missing_by_group: report.missing_by_group }, null, 2));
