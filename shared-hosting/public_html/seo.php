<?php
/**
 * AJK CodeDoctor AI — Shared Hosting SEO File Renderer (sitemap.xml, robots.txt, llm.xml, llms.txt)
 * Generates canonical public outputs directly from MySQL without Node.js.
 * Public route catalog mirrors all 27 indexable routes from src/seo/siteCatalog.ts
 * (strictly excluding /login, /register, /workbench, /admin-control-center, and private paths).
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

require_once __DIR__ . '/api/bootstrap.php';

$file = (string) ($_GET['file'] ?? '');
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
$scheme = $isHttps ? 'https' : 'http';
$rawHost = (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
$host = preg_match('/^[a-zA-Z0-9.\-:\[\]]+$/', $rawHost) === 1 ? $rawHost : 'localhost';
$origin = $scheme . '://' . $host;

$seoSettings = [
    'site_name' => 'AJK CodeDoctor AI',
    'canonical_base_url' => $origin,
    'sitemap_enabled' => true,
    'sitemap_changefreq' => 'weekly',
    'robots_disallow_paths' => ['/workbench', '/workbench/', '/api/', '/storage/', '/config/', '/installation/', '/admin-control-center'],
];

$noindexOverrides = [];
try {
    if (ajk_is_configured()) {
        $row = ajk_query_one('SELECT payload_json FROM seo_settings WHERE id = 1 LIMIT 1');
        if ($row && !empty($row['payload_json'])) {
            $parsed = json_decode((string) $row['payload_json'], true);
            if (is_array($parsed)) {
                $seoSettings = array_merge($seoSettings, $parsed);
            }
        }
        $overrides = ajk_query_all('SELECT path, robots_directive, published FROM seo_page_overrides');
        foreach ($overrides as $ov) {
            $ovPath = '/' . ltrim(trim((string) ($ov['path'] ?? '')), '/');
            if ($ovPath !== '/') {
                $ovPath = rtrim($ovPath, '/');
            }
            $robots = strtolower((string) ($ov['robots_directive'] ?? ''));
            $published = isset($ov['published']) ? (int) $ov['published'] : 1;
            if ($ovPath !== '/' && ($published === 0 || str_contains($robots, 'noindex'))) {
                $noindexOverrides[$ovPath] = true;
            }
        }
    }
} catch (Throwable) {
    // Use safe defaults when database is not yet initialized
}

$configuredBase = trim((string) ($seoSettings['canonical_base_url'] ?? ''));
$base = ($configuredBase !== '' && preg_match('#^https?://#i', $configuredBase) === 1)
    ? rtrim($configuredBase, '/')
    : $origin;

// Exact parity with the 27 indexable public routes in src/seo/siteCatalog.ts
// Tuple: [path, navLabel, title, description, changefreq, priority]
$allPublicRoutes = [
    ['/', 'Home', 'AJK CodeDoctor AI — Local PHP & Code Security Analyzer', 'Analyze Core PHP, Laravel, and JS/TS projects locally with AJK CodeDoctor AI by Ehtisham Ali Qadri. Static bug, security, and deploy checks.', 'weekly', '1.0'],
    ['/about', 'About', 'About AJK CodeDoctor AI — Architecture & Mission', 'Learn how AJK CodeDoctor AI was designed by Ehtisham Ali Qadri to give PHP and Laravel engineers private, deterministic code diagnostics and hosting checks.', 'monthly', '0.8'],
    ['/founder-ehtisham-ali-qadri', 'Founder', 'Ehtisham Ali Qadri — Founder of AJK CodeDoctor AI', 'Official profile of Ehtisham Ali Qadri, Founder and Original Developer of AJK CodeDoctor AI, a local-first PHP, Laravel, and code security analyzer.', 'monthly', '0.9'],
    ['/features', 'Features', 'Features — 13 Static Analyzers | AJK CodeDoctor AI', 'Explore all 13 deterministic analyzer categories and 7 scan modes in AJK CodeDoctor AI for PHP syntax, Laravel structure, security, and deployment checks.', 'weekly', '0.9'],
    ['/php-code-analysis', 'PHP Analysis', 'PHP Code Analysis & Bug Detection | AJK CodeDoctor AI', 'Detect PHP syntax errors, deprecated PHP 8.2+ calls, eval(), loose comparisons, missing includes, and leftover debug dumps locally with AJK CodeDoctor AI.', 'monthly', '0.9'],
    ['/laravel-code-analysis', 'Laravel Analysis', 'Laravel Code Analysis & Deployment | AJK CodeDoctor AI', 'Audit Laravel projects for missing APP_KEY, APP_DEBUG=true in production, missing composer.lock, storage directories, and public/index.php readiness.', 'monthly', '0.9'],
    ['/javascript-typescript-analysis', 'JS & TS Analysis', 'JavaScript & TypeScript Analysis | AJK CodeDoctor AI', 'Scan mixed PHP and Laravel frontends (.js, .ts, .tsx, .jsx) for dynamic eval(), new Function(), and raw innerHTML or dangerouslySetInnerHTML DOM sinks.', 'monthly', '0.7'],
    ['/security-vulnerability-detection', 'Security Analysis', 'Code Security Vulnerability Detection | AJK CodeDoctor AI', 'Static code security scanner for SQL injection, XSS, command injection, path traversal, unsafe unserialize(), weak hashing, and exposed credentials.', 'monthly', '0.9'],
    ['/sql-injection-detection', 'SQLi Detection', 'SQL Injection Detection Tool for PHP | AJK CodeDoctor AI', 'Find unsafe SQL variable interpolation and string concatenation in PHP and Laravel queries while avoiding false positives on PDO prepared statements.', 'monthly', '0.8'],
    ['/xss-detection', 'XSS Detection', 'XSS Detection Tool for PHP & Blade | AJK CodeDoctor AI', 'Detect unescaped PHP superglobal echoes, 1-hop tainted variables, raw Blade {!! !!} output, and raw JS DOM sinks locally with AJK CodeDoctor AI.', 'monthly', '0.8'],
    ['/zip-project-scanning', 'ZIP Scanning', 'ZIP Project Security Scanner | AJK CodeDoctor AI', 'Scan zipped PHP and Laravel projects safely with ZIP Slip blocking, symlink rejection, Windows reserved filename checks, and compression bomb limits.', 'monthly', '0.8'],
    ['/windows-desktop-application', 'Windows App', 'Windows Desktop Code Analyzer | AJK CodeDoctor AI', 'Offline Windows 10/11 x64 desktop application for AJK CodeDoctor AI with zero open ports, strict CSP, native file pickers, and %APPDATA% SQLite history.', 'monthly', '0.9'],
    ['/download', 'Download', 'Download AJK CodeDoctor AI v0.1.0 — Windows & PHP CLI', 'Download AJK CodeDoctor AI v0.1.0 PHP CLI package directly or review Windows x64 portable release details, SHA-256 checksums, and system requirements.', 'weekly', '1.0'],
    ['/installation-guide', 'Install Guide', 'Installation Guide — Windows & PHP CLI | AJK CodeDoctor AI', 'Step-by-step instructions to install AJK CodeDoctor AI on Windows 10/11 (x64) or run the offline PHP 8.2+ CLI and local web dashboard.', 'monthly', '0.8'],
    ['/documentation', 'Docs', 'Documentation & CLI Reference | AJK CodeDoctor AI', 'Complete CLI commands, scan modes, SQLite backup/restore workflows, and static analysis boundaries for AJK CodeDoctor AI.', 'monthly', '0.9'],
    ['/faq', 'FAQ', 'Frequently Asked Questions (FAQ) | AJK CodeDoctor AI', 'Direct answers on AJK CodeDoctor AI privacy, Ehtisham Ali Qadri authorship, PHP/Laravel support, ZIP scanning, SQLi/XSS detection, and Windows requirements.', 'monthly', '0.9'],
    ['/security', 'Security', 'Security Policy & Architecture | AJK CodeDoctor AI', 'Review AJK CodeDoctor AI defense-in-depth security architecture, Electron isolation, ZIP Slip protection, secret redaction, and vulnerability disclosure.', 'monthly', '0.8'],
    ['/privacy-policy', 'Privacy', 'Privacy Policy — Local-First Guarantee | AJK CodeDoctor AI', 'AJK CodeDoctor AI privacy policy: zero source code uploads, zero scan telemetry, automatic secret redaction, and user-controlled local SQLite history.', 'monthly', '0.7'],
    ['/changelog', 'Changelog', 'Changelog — Version History | AJK CodeDoctor AI', 'Track verified changes, security hardening updates, analyzer improvements, and SQLite resilience milestones in AJK CodeDoctor AI.', 'monthly', '0.7'],
    ['/release-notes', 'Release Notes', 'v0.1.0 Release Notes | AJK CodeDoctor AI', 'Detailed Windows x64 Desktop and PHP 8.2+ CLI release notes for AJK CodeDoctor AI v0.1.0, including packaging status, SHA-256 hashes, and known limits.', 'monthly', '0.8'],
    ['/troubleshooting', 'Troubleshooting', 'Troubleshooting & Known Limits | AJK CodeDoctor AI', 'Resolve Windows SmartScreen prompts, ZIP Slip security rejections, SKIPPED php -l status, and SQLite recovery notices in AJK CodeDoctor AI.', 'monthly', '0.7'],
    ['/contact', 'Contact', 'Contact & Project Inquiries | AJK CodeDoctor AI', 'Contact AJK CodeDoctor AI maintainer Ehtisham Ali Qadri regarding bug reports, open-source contributions, or private security vulnerability disclosures.', 'monthly', '0.6'],
    ['/pricing', 'Pricing', 'Pricing & Subscription Plans | AJK CodeDoctor AI', 'Compare Free Local Core, Starter Pro, Professional Studio, and Business plans with monthly and multi-year savings in AJK CodeDoctor AI.', 'weekly', '0.9'],
    ['/how-it-works', 'How It Works', 'How It Works — Code Scan Workflow | AJK CodeDoctor AI', 'See how AJK CodeDoctor AI scans Core PHP, Laravel, and JS/TS projects locally, enforces safe upload quotas, and generates redacted diagnostic reports.', 'monthly', '0.8'],
    ['/ai-features', 'AI Features', 'AI Code Explanation & Fix Guidance | AJK CodeDoctor AI', 'Learn how optional server-managed AI assistance explains static findings and suggests secure PHP/Laravel fixes only on eligible plans with secret redaction.', 'monthly', '0.8'],
    ['/terms-of-service', 'Terms', 'Terms of Service | AJK CodeDoctor AI', 'Terms of Service governing AJK CodeDoctor AI software usage, subscription billing, fair upload limits, acceptable code scanning, and MIT core licensing.', 'monthly', '0.5'],
    ['/refund-policy', 'Refund Policy', 'Subscription & Refund Policy | AJK CodeDoctor AI', 'Clear policy for subscription cancellations, multi-year billing renewals, manual bank transfer verifications, and admin-reviewed refunds on AJK CodeDoctor AI.', 'monthly', '0.5'],
];

// Exclude any route overridden to noindex or unpublished in seo_page_overrides
$publicRoutes = [];
foreach ($allPublicRoutes as $entry) {
    if (!isset($noindexOverrides[$entry[0]])) {
        $publicRoutes[] = $entry;
    }
}

header('X-Content-Type-Options: nosniff');

if ($file === 'robots.txt') {
    header('Content-Type: text/plain; charset=utf-8');
    echo "User-agent: *\nAllow: /\nAllow: /assets/\n";
    foreach ((array) $seoSettings['robots_disallow_paths'] as $p) {
        $clean = trim((string) $p);
        if ($clean !== '' && !str_contains($clean, "\n") && !str_contains($clean, "\r")) {
            echo "Disallow: {$clean}\n";
        }
    }
    echo "Sitemap: {$base}/sitemap.xml\n";
    exit;
}

if ($file === 'sitemap.xml') {
    if (empty($seoSettings['sitemap_enabled'])) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Sitemap disabled.';
        exit;
    }
    header('Content-Type: application/xml; charset=utf-8');
    echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
    echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
    $today = gmdate('Y-m-d');
    foreach ($publicRoutes as [$path, $navLabel, $title, $desc, $changefreq, $priority]) {
        $loc = htmlspecialchars($base . $path, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $cf = htmlspecialchars($changefreq !== '' ? $changefreq : 'weekly', ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $pri = htmlspecialchars($priority !== '' ? $priority : '0.8', ENT_XML1 | ENT_QUOTES, 'UTF-8');
        echo "  <url>\n    <loc>{$loc}</loc>\n    <lastmod>{$today}</lastmod>\n    <changefreq>{$cf}</changefreq>\n    <priority>{$pri}</priority>\n  </url>\n";
    }
    echo "</urlset>\n";
    exit;
}

if ($file === 'llm.xml') {
    header('Content-Type: application/xml; charset=utf-8');
    echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
    echo '<ai-discovery version="1.0">' . "\n";
    echo '  <site>' . "\n";
    echo '    <name>' . htmlspecialchars((string) $seoSettings['site_name'], ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</name>\n";
    echo '    <url>' . htmlspecialchars($base . '/', ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</url>\n";
    echo "    <creator>Ehtisham Ali Qadri</creator>\n";
    echo '    <note>Site-specific AI discovery manifest mirroring canonical public routes only. Note: llm.xml is not a universal search ranking standard.</note>' . "\n";
    echo "  </site>\n  <resources>\n";
    foreach ($publicRoutes as [$path, $navLabel, $title, $desc]) {
        echo "    <resource>\n";
        echo '      <url>' . htmlspecialchars($base . $path, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</url>\n";
        echo '      <title>' . htmlspecialchars($title, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</title>\n";
        echo '      <description>' . htmlspecialchars($desc, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</description>\n";
        echo "    </resource>\n";
    }
    echo "  </resources>\n</ai-discovery>\n";
    exit;
}

if ($file === 'llms.txt') {
    header('Content-Type: text/plain; charset=utf-8');
    echo '# ' . (string) $seoSettings['site_name'] . "\n\n";
    echo "> Developer By: Ehtisham Ali Qadri. Deterministic source code auditing, website security scanning, SEO/AEO/GEO intelligence, and AI visibility diagnostics.\n\n";
    echo "## Note\nThis summary mirrors real public canonical pages only. No private routes, admin paths, or unverified claims are included.\n\n";
    echo "## Public Pages\n";
    foreach ($publicRoutes as [$path, $navLabel, $title, $desc]) {
        echo "- [{$navLabel}]({$base}{$path}): {$desc}\n";
    }
    exit;
}

http_response_code(404);
header('Content-Type: text/plain; charset=utf-8');
echo 'Not found';
