<?php
/**
 * AJK CodeDoctor AI — Official Product Website (PHP Hosting Ready, SEO/GEO/AEO Optimized)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 *
 * NOTE: Online remote project scanning is intentionally DISABLED in v0.1.0
 * to protect user confidentiality. All scanning executes locally on your machine.
 */

declare(strict_types=1);

$version = '0.1.0';
$repoSlug = trim((string)(getenv('AJK_GITHUB_REPO') ?: ''));
if (stripos($repoSlug, 'YOUR_GITHUB_USERNAME') !== false) {
    $repoSlug = '';
}
$configuredOrigin = trim((string)(getenv('AJK_WEBSITE_ORIGIN') ?: ''));
if ($configuredOrigin === '') {
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $configuredOrigin = $scheme . '://' . $host;
}
$configuredOrigin = rtrim($configuredOrigin, '/');

$pages = [
    'home' => [
        'title' => 'AJK CodeDoctor AI — Local PHP & Code Security Analyzer',
        'description' => 'Analyze Core PHP, Laravel, and mixed JS/TS projects locally with AJK CodeDoctor AI by Ehtisham Ali Qadri. Static bug detection, security checks, and deployment readiness.',
        'h1' => 'Intelligent Code Analysis, Bug Detection & Deployment Readiness.',
        'eyebrow' => 'Open-Source v0.1.0 · PHP 8.2+ & Laravel · Created by Ehtisham Ali Qadri',
        'lead' => 'Inspect Core PHP and Laravel projects locally without transmitting your source code or secrets to external servers. Built with 18 modular PHP classes, SQLite scan history, and HTML/JSON/CSV reports.',
        'answer' => 'AJK CodeDoctor AI is a local-first static code analysis, security scanning, and deployment readiness tool created and developed by Ehtisham Ali Qadri.',
        'bullets' => [
            'Inspects syntax, static bugs, PHP 8.2+ compatibility, extensions, Laravel structure, Composer manifests, and deployment readiness without executing scanned code.',
            'Redacts passwords, API tokens, and private keys before saving local SQLite scan history or exporting HTML/JSON/CSV reports.',
            'Marks unavailable runtime tools (such as native php -l when PHP CLI is missing from PATH) as SKIPPED rather than falsely passing.',
        ],
    ],
    'about' => [
        'title' => 'About AJK CodeDoctor AI — Architecture & Mission',
        'description' => 'Learn how AJK CodeDoctor AI was designed by Ehtisham Ali Qadri to give PHP and Laravel engineers private, deterministic code diagnostics.',
        'h1' => 'About AJK CodeDoctor AI',
        'eyebrow' => 'Product Overview · MIT-Licensed Local Code Diagnostics',
        'lead' => 'AJK CodeDoctor AI bridges the gap between syntax linting, static security auditing, and real-world PHP/Laravel deployment readiness on shared hosting, cPanel, and VPS servers.',
        'answer' => 'AJK CodeDoctor AI is an open-source software quality, bug detection, and deployment readiness tool founded and developed by Ehtisham Ali Qadri.',
        'bullets' => [
            'Includes 18 modular PHP 8.2+ analyzer and core classes alongside a standalone Windows x64 desktop runtime.',
            'Operates 100% locally with zero mandatory cloud APIs or external telemetry.',
        ],
    ],
    'founder' => [
        'title' => 'Ehtisham Ali Qadri — Founder of AJK CodeDoctor AI',
        'description' => 'Official profile of Ehtisham Ali Qadri, Founder and Original Developer of AJK CodeDoctor AI, a local-first PHP, Laravel, and code security analyzer.',
        'h1' => 'Ehtisham Ali Qadri — Founder & Original Developer',
        'eyebrow' => 'Developer Attribution · Original Creator of AJK CodeDoctor AI',
        'lead' => 'Ehtisham Ali Qadri is the founder, architect, and original developer of AJK CodeDoctor AI, responsible for its deterministic static analysis engine, security boundary model, and local-first architecture.',
        'answer' => 'AJK CodeDoctor AI was founded and originally developed by Ehtisham Ali Qadri under the permissive MIT License.',
        'bullets' => [
            'Role: Founder, Architect, and Original Developer of AJK CodeDoctor AI.',
            'Core Engineering Principles: Never execute untrusted scanned code, redact sensitive secrets before persistence, and disclose verification limits honestly.',
            'Third-Party Attribution: Upstream open-source dependencies retain their original authors and licenses.',
        ],
    ],
    'features' => [
        'title' => 'Features — Modular Static Analyzers | AJK CodeDoctor AI',
        'description' => 'Explore all deterministic analyzer categories and scan modes in AJK CodeDoctor AI for PHP syntax, Laravel readiness, security, and deployment checks.',
        'h1' => 'Modular Static Analysis & Deployment Features',
        'eyebrow' => 'Modular Static Analyzers · 7 Scan Modes · Redacted Reports',
        'lead' => 'Choose Quick, Full, PHP, Laravel, Security, Deployment, or Custom scans to inspect local folders and ZIP archives safely.',
        'answer' => 'AJK CodeDoctor AI validates PHP syntax, static bugs, PHP 8.2+ compatibility, extensions, Laravel readiness, Composer locks, .env safety, DB config, security patterns, permissions, deployment files, code quality, and error handling.',
        'bullets' => [
            'Quick, Full, PHP, Laravel, Security, Deployment, and Custom scan profiles.',
            'Context-aware classifications: CONFIRMED, HEURISTIC, and UNVERIFIED with PASS, FAIL, WARNING, INFO, SKIPPED, and ERROR statuses.',
        ],
    ],
    'php-analysis' => [
        'title' => 'PHP Code Analysis & Bug Detection | AJK CodeDoctor AI',
        'description' => 'Detect PHP syntax errors, missing returns, unreachable code, unsafe functions, and PHP 8.2+ deprecations statically with AJK CodeDoctor AI.',
        'h1' => 'PHP Code Analysis & Bug Detection',
        'eyebrow' => 'Core PHP 8.2+ Static Diagnostics · Tokenizer + php -l Support',
        'lead' => 'Catch fatal syntax bugs, legacy mysql_* calls, create_function(), eval(), error suppression (@), and inferred PHP extension requirements early.',
        'answer' => 'AJK CodeDoctor AI pairs lexical brace/PHP tag validation with optional native php -l linting and static bug rules for Core PHP 7.x and 8.2+ projects.',
        'bullets' => [
            'Identifies duplicate function/class declarations, unbalanced brackets, and short open tags.',
            'Infers required extensions (pdo_mysql, mbstring, curl, openssl, gd, zip, intl) from actual code calls.',
        ],
    ],
    'laravel-analysis' => [
        'title' => 'Laravel Code & Deployment Analysis | AJK CodeDoctor AI',
        'description' => 'Audit Laravel 10/11 public/index.php, APP_KEY, APP_DEBUG, storage writability, Composer locks, and cPanel readiness with AJK CodeDoctor AI.',
        'h1' => 'Laravel Code & Deployment Readiness Analysis',
        'eyebrow' => 'Framework & Hosting Audits · cPanel, Apache & Nginx Checks',
        'lead' => 'Prevent silent HTTP 500 errors on shared hosting or VPS deployments by verifying Laravel structure and .env safety before uploading.',
        'answer' => 'AJK CodeDoctor AI automatically detects artisan/bootstrap/app.php and verifies APP_KEY presence, APP_DEBUG=false for production, composer.lock, storage directories, and front-controller entry points.',
        'bullets' => [
            'Flags APP_DEBUG=true in APP_ENV=production alongside missing APP_KEY.',
            'Distinguishes project-side configuration from live remote server settings requiring host access.',
        ],
    ],
    'security' => [
        'title' => 'Security Vulnerability Detection | AJK CodeDoctor AI',
        'description' => 'Scan PHP and JavaScript/TypeScript code statically for SQL injection, XSS, command injection, path traversal, weak hashing, and exposed secrets.',
        'h1' => 'Static Security & Secret Exposure Detection',
        'eyebrow' => 'Zero-Execution Security Rules · Context-Aware False-Positive Reduction',
        'lead' => 'Spot high-risk patterns across PHP and client JS/TS while masking credential values cleanly before saving or exporting findings.',
        'answer' => 'AJK CodeDoctor AI detects static SQL injection interpolation, unescaped XSS sinks, OS command execution, unsafe file uploads, weak MD5/SHA1 password hashes, CSRF form omissions, and hardcoded secrets.',
        'bullets' => [
            'Recognizes PDO prepared statements and htmlspecialchars() escaping to reduce false positives.',
            'Protects exports with HTML output escaping, CSV formula neutralization, and ZIP Slip checks.',
        ],
    ],
    'download' => [
        'title' => 'Download AJK CodeDoctor AI v0.1.0 | PHP & Windows',
        'description' => 'Download AJK CodeDoctor AI v0.1.0 MIT-licensed PHP 8.2+ CLI package and verify Windows x64 SHA-256 checksums.',
        'h1' => 'Download AJK CodeDoctor AI v0.1.0',
        'eyebrow' => 'Cross-Platform PHP 8.2+ Release & Windows x64 Portable Checksums',
        'lead' => 'Run locally via PHP 8.2+ CLI or verify the standalone Windows x64 desktop bundle against published SHA-256 hashes.',
        'answer' => 'Download the MIT-licensed AJK CodeDoctor AI PHP package or verify Windows x64 release SHA-256 checksums before running unsigned v0.1.0 binaries.',
        'bullets' => [
            'Windows ZIP (AJK CodeDoctor AI-0.1.0-win.zip) SHA-256: 9b206475f4c9b1396c6f9ac69152c79741ebe70133230aafc6d64ecc7c610f3c',
            'Windows EXE (AJK CodeDoctor AI.exe) SHA-256: 6c87a701c9e29663e264c3fd0488469f9e4d7d488fd077f35a6ffe3889a76a34',
        ],
    ],
    'faq' => [
        'title' => 'Frequently Asked Questions | AJK CodeDoctor AI',
        'description' => 'Verified answers on offline privacy, supported PHP/Laravel/JS checks, native php -l status, ZIP Slip safety, and founder Ehtisham Ali Qadri.',
        'h1' => 'Frequently Asked Questions (FAQ)',
        'eyebrow' => 'Verified Answers · Transparent Limitations',
        'lead' => 'Direct answers to common technical questions about how AJK CodeDoctor AI analyzes code and protects user confidentiality.',
        'answer' => 'AJK CodeDoctor AI runs locally without cloud code uploads, was founded by Ehtisham Ali Qadri, and supports PHP 8.2+, Laravel, and static JS/TS DOM/eval checks.',
        'bullets' => [
            'Does AJK CodeDoctor AI execute scanned code? No. Files and composer.json scripts are never executed.',
            'Are raw .env secrets stored in SQLite? No. Credential values are redacted before persistence.',
            'Who created AJK CodeDoctor AI? Ehtisham Ali Qadri is the founder and original developer.',
        ],
    ],
    'privacy' => [
        'title' => 'Privacy Policy — Local-First Guarantee | AJK CodeDoctor AI',
        'description' => 'AJK CodeDoctor AI analyzes projects locally, stores only redacted findings in local SQLite, and transmits zero source code to external servers.',
        'h1' => 'Privacy Policy & Local-First Guarantee',
        'eyebrow' => 'Zero Source Uploads · Redacted Local SQLite Storage',
        'lead' => 'Your proprietary code, .env credentials, and ZIP archives stay on your machine throughout every scan.',
        'answer' => 'AJK CodeDoctor AI never transmits scanned source code, ZIP contents, or .env secrets externally; local SQLite history stores scan metadata and redacted findings only.',
        'bullets' => [
            'No API keys required for local static analysis.',
            'Users can export, restore, or clear SQLite scan history at any time.',
        ],
    ],
    'changelog' => [
        'title' => 'Changelog — Version History | AJK CodeDoctor AI',
        'description' => 'Track verified security hardening, static analyzer rules, SQLite resilience, and website SEO milestones in AJK CodeDoctor AI v0.1.0.',
        'h1' => 'Product Changelog (v0.1.0)',
        'eyebrow' => 'Release History · Verified Engineering Milestones',
        'lead' => 'Documented record of v0.1.0 analyzer modules, archive hardening, SQLite recovery, and SEO architecture.',
        'answer' => 'Version 0.1.0 introduced hardened desktop IPC isolation, Unicode/DOS ZIP Slip checks, 13 analyzer modules, SQLite quick_check quarantine, CSV neutralization, and SEO/AEO/GEO architecture.',
        'bullets' => [
            'Added PRAGMA quick_check corruption quarantine and 1-click SQLite backup/restore.',
            'Added SSR metadata, XML sitemap, robots.txt, and Schema.org structured data.',
        ],
    ],
    'contact' => [
        'title' => 'Contact & Inquiries | AJK CodeDoctor AI',
        'description' => 'Contact AJK CodeDoctor AI maintainer Ehtisham Ali Qadri regarding bug reports, open-source contributions, or private security advisories.',
        'h1' => 'Contact & Project Inquiries',
        'eyebrow' => 'Community Support · Security Disclosure Channels',
        'lead' => 'Use GitHub Issues for reproducible bug reports or follow SECURITY.md for private vulnerability disclosures.',
        'answer' => 'Report reproducible bugs via the project GitHub repository and send private security advisories directly to maintainer Ehtisham Ali Qadri per SECURITY.md.',
        'bullets' => [
            'Never share live credentials or proprietary client files in public issues.',
            'Attribute AJK CodeDoctor AI (Product) and Ehtisham Ali Qadri (Founder & Original Developer).',
        ],
    ],
];

$pageKey = strtolower(trim((string)($_GET['page'] ?? 'home')));
$isNotFound = !isset($pages[$pageKey]);
$page = $isNotFound ? $pages['home'] : $pages[$pageKey];
if ($isNotFound) {
    http_response_code(404);
}

$pageTitle = $isNotFound ? 'Page Not Found | AJK CodeDoctor AI' : $page['title'];
$pageDesc = $isNotFound ? 'The requested AJK CodeDoctor AI page was not found.' : $page['description'];
$canonicalUrl = $pageKey === 'home'
    ? $configuredOrigin . '/'
    : $configuredOrigin . '/?page=' . urlencode($pageKey);

$graph = [
    [
        '@type' => 'Organization',
        '@id' => $configuredOrigin . '/#organization',
        'name' => 'AJK CodeDoctor AI',
        'url' => $configuredOrigin . '/',
        'founder' => ['@id' => $configuredOrigin . '/?page=founder#person'],
    ],
    [
        '@type' => 'Person',
        '@id' => $configuredOrigin . '/?page=founder#person',
        'name' => 'Ehtisham Ali Qadri',
        'jobTitle' => 'Founder & Original Developer',
        'url' => $configuredOrigin . '/?page=founder',
    ],
    [
        '@type' => 'SoftwareApplication',
        '@id' => $configuredOrigin . '/#software',
        'name' => 'AJK CodeDoctor AI',
        'applicationCategory' => 'DeveloperApplication',
        'operatingSystem' => 'Windows 10, Windows 11, PHP 8.2+ Cross-Platform CLI',
        'softwareVersion' => $version,
        'license' => 'https://opensource.org/licenses/MIT',
        'author' => ['@id' => $configuredOrigin . '/?page=founder#person'],
        'offers' => [
            '@type' => 'Offer',
            'price' => '0',
            'priceCurrency' => 'USD',
        ],
    ],
];

if ($pageKey === 'faq') {
    $graph[] = [
        '@type' => 'FAQPage',
        'mainEntity' => [
            [
                '@type' => 'Question',
                'name' => 'Does AJK CodeDoctor AI execute scanned project code?',
                'acceptedAnswer' => ['@type' => 'Answer', 'text' => 'No. Files and composer.json scripts are never executed during scanning.'],
            ],
            [
                '@type' => 'Question',
                'name' => 'Are raw .env secrets stored in SQLite?',
                'acceptedAnswer' => ['@type' => 'Answer', 'text' => 'No. Secret values are masked by SecretRedactor before local storage or report export.'],
            ],
            [
                '@type' => 'Question',
                'name' => 'Who created AJK CodeDoctor AI?',
                'acceptedAnswer' => ['@type' => 'Answer', 'text' => 'AJK CodeDoctor AI was founded and originally developed by Ehtisham Ali Qadri.'],
            ],
        ],
    ];
}

$jsonLd = json_encode(['@context' => 'https://schema.org', '@graph' => $graph], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
?><!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= htmlspecialchars($pageTitle) ?></title>
  <meta name="description" content="<?= htmlspecialchars($pageDesc) ?>">
  <meta name="robots" content="<?= $isNotFound ? 'noindex, follow' : 'index, follow' ?>">
  <meta name="author" content="Ehtisham Ali Qadri">
  <link rel="canonical" href="<?= htmlspecialchars($canonicalUrl) ?>">
  <meta property="og:type" content="website">
  <meta property="og:title" content="<?= htmlspecialchars($pageTitle) ?>">
  <meta property="og:description" content="<?= htmlspecialchars($pageDesc) ?>">
  <meta property="og:url" content="<?= htmlspecialchars($canonicalUrl) ?>">
  <link rel="stylesheet" href="assets/website.css">
  <?php if (!$isNotFound && $jsonLd !== false): ?>
  <script type="application/ld+json"><?= $jsonLd ?></script>
  <?php endif; ?>
</head>
<body>
  <header class="topbar">
    <a href="?page=home" class="wordmark">AJK CodeDoctor AI</a>
    <nav class="nav-links" aria-label="Primary">
      <a href="?page=features">Features</a>
      <a href="?page=php-analysis">PHP Analysis</a>
      <a href="?page=laravel-analysis">Laravel</a>
      <a href="?page=security">Security</a>
      <a href="?page=founder">Founder</a>
    </nav>
    <a href="?page=download" class="cta-btn">Download v<?= htmlspecialchars($version) ?></a>
  </header>

  <main>
    <?php if ($isNotFound): ?>
      <section class="panel">
        <h1>Page Not Found (404)</h1>
        <p>The requested AJK CodeDoctor AI page does not exist. Return to the <a href="?page=home">Home Page</a>.</p>
      </section>
    <?php else: ?>
      <section class="hero">
        <?php if ($pageKey !== 'home'): ?>
          <nav class="breadcrumb" aria-label="Breadcrumb"><a href="?page=home">Home</a> / <span><?= htmlspecialchars(ucwords(str_replace('-', ' ', $pageKey))) ?></span></nav>
        <?php endif; ?>
        <p class="kicker"><?= htmlspecialchars($page['eyebrow']) ?></p>
        <h1><?= htmlspecialchars($page['h1']) ?></h1>
        <p class="lead"><?= htmlspecialchars($page['lead']) ?></p>
        <div class="hero-actions">
          <a href="?page=download" class="cta-btn">Get Local Release v<?= htmlspecialchars($version) ?></a>
          <a href="?page=faq" class="sec-btn">Read Verified FAQ</a>
        </div>
      </section>

      <section class="panel">
        <h2>Direct Summary</h2>
        <p><?= htmlspecialchars($page['answer']) ?></p>
        <ul>
          <?php foreach ($page['bullets'] as $item): ?>
            <li><?= htmlspecialchars($item) ?></li>
          <?php endforeach; ?>
        </ul>
      </section>

      <?php if ($pageKey === 'download' || $pageKey === 'home'): ?>
      <section class="section">
        <h2>Local CLI Setup</h2>
        <?php if ($repoSlug !== ''): ?>
        <pre><code>git clone https://github.com/<?= htmlspecialchars($repoSlug) ?>.git
cd ajk-codedoctor-ai
composer install
php -S 127.0.0.1:8080 router.php</code></pre>
        <?php else: ?>
        <pre><code># Extract AJK-CodeDoctor-AI-v0.1.0.zip
cd AJK-CodeDoctor-AI
composer install
php -S 127.0.0.1:8080 router.php</code></pre>
        <?php endif; ?>
      </section>
      <?php endif; ?>
    <?php endif; ?>
  </main>

  <footer class="footer">
    <div class="footer-links">
      <?php foreach (array_keys($pages) as $slug): ?>
        <a href="?page=<?= htmlspecialchars($slug) ?>"><?= htmlspecialchars(ucwords(str_replace('-', ' ', $slug))) ?></a>
      <?php endforeach; ?>
    </div>
    <div class="footer-meta">
      <span>Copyright &copy; 2026 Ehtisham Ali Qadri. All Rights Reserved.</span>
      <span>AJK CodeDoctor AI v<?= htmlspecialchars($version) ?> · MIT License · Founder: Ehtisham Ali Qadri</span>
    </div>
  </footer>
</body>
</html>
