/**
 * AJK CodeDoctor AI — Official Public Website Page Catalog & Keyword Map
 * Single source of truth shared between Express SSR/SEO endpoints and React SPA.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

export type PublicPageCategory = 'Product' | 'Capabilities' | 'Downloads' | 'Documentation' | 'Company';

export interface PageFaqItem {
  question: string;
  answer: string;
}

export interface PageContentSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  codeBlock?: string;
}

export interface PublicPageLink {
  label: string;
  path: string;
  description?: string;
}

export interface PublicPageSpec {
  id: string;
  path: string;
  navLabel: string;
  category: PublicPageCategory;
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  lead: string;
  directAnswer: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  searchIntent: 'Navigational / Branded' | 'Informational' | 'Commercial Investigation' | 'Transactional / Download';
  schemaTypes: ('WebSite' | 'Organization' | 'Person' | 'SoftwareApplication' | 'TechArticle' | 'FAQPage' | 'WebPage' | 'BreadcrumbList')[];
  sitemapPriority: string;
  changefreq: 'weekly' | 'monthly';
  excludeFromSitemap?: boolean;
  sections: PageContentSection[];
  faqs?: PageFaqItem[];
  relatedLinks: PublicPageLink[];
  ctaLabel: string;
  ctaPath: string;
}

export const PRODUCT_FACTS = {
  productName: 'AJK CodeDoctor AI',
  tagline: 'Intelligent Code Analysis, Bug Detection & Deployment Readiness',
  version: '0.1.0',
  founderName: 'Ehtisham Ali Qadri',
  founderRole: 'Founder & Original Developer',
  license: 'MIT License',
  category: 'AI-Assisted Code Analysis, Bug Detection, Security Analysis and Software Quality Tool',
  supportedOs: 'Windows 10 / Windows 11 (x64 Desktop) and PHP 8.2+ (Cross-Platform CLI)',
  defaultGithubRepo: '',
  phpArchiveFilename: 'AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip',
  windowsZipFilename: 'AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip',
  windowsSetupFilename: 'AJK-CodeDoctor-AI-Setup-0.1.0.exe',
} as const;

export const PUBLIC_PAGES: PublicPageSpec[] = [
  {
    id: 'home',
    path: '/',
    navLabel: 'Home',
    category: 'Product',
    title: 'AJK CodeDoctor AI — Local PHP & Code Security Analyzer',
    description:
      'Analyze Core PHP, Laravel, and JS/TS projects locally with AJK CodeDoctor AI by Ehtisham Ali Qadri. Static bug, security, and deploy checks.',
    h1: 'Intelligent Code Analysis, Bug Detection & Deployment Readiness.',
    eyebrow: 'Open-Source v0.1.0 · PHP 8.2+ & Laravel · Developer By: Ehtisham Ali Qadri',
    lead: 'Inspect Core PHP, Laravel, and project configuration files locally without transmitting your source code or secrets to external servers. Built with 13 analyzer modules, SQLite scan history, and HTML/JSON/CSV reports.',
    directAnswer:
      'AJK CodeDoctor AI is a local-first static code analysis, security scanning, and deployment readiness application created and developed by Ehtisham Ali Qadri. It inspects Core PHP, Laravel, and mixed JavaScript/TypeScript files without executing untrusted project code or uploading private source files to cloud APIs.',
    primaryKeyword: 'AI Code Analyzer',
    secondaryKeywords: ['PHP Code Analyzer', 'Laravel Code Analyzer', 'Local Code Security Scanner'],
    searchIntent: 'Navigational / Branded',
    schemaTypes: ['WebSite', 'Organization', 'Person', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '1.0',
    changefreq: 'weekly',
    sections: [
      {
        heading: '01. Modular Static Analysis Without Code Execution',
        paragraphs: [
          'AJK CodeDoctor AI inspects project folders, ZIP archives, and code snippets passively as text and tokens. Scanned PHP files and composer.json lifecycle scripts are never executed during analysis.',
          'The scanner covers 13 deterministic categories across syntax structure, static bug patterns, PHP 8.2+ compatibility, extension inference, Laravel directory readiness, Composer lock verification, .env safety, database config, static security rules, permissions, deployment checks, code quality, and error handling.',
        ],
        bullets: [
          'Context-aware security checks distinguish prepared PDO statements and htmlspecialchars() escaping from unsafe patterns.',
          'Automatic secret redaction masks passwords, PEM private keys, Bearer tokens, and API keys before persistence or export.',
          'Honest reporting: when native php -l or PHPStan is absent from the runtime environment, those checks are marked SKIPPED rather than falsely passed.',
        ],
      },
      {
        heading: '02. Built for Windows Desktop, PHP CLI, and Local Web Workbench',
        paragraphs: [
          'Run AJK CodeDoctor AI as a self-contained Windows x64 Electron desktop application with zero open TCP ports and strict outbound network blocking, or deploy the MIT-licensed PHP 8.2+ CLI and local web package.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Explore All Features', path: '/features', description: 'Review all 13 analyzer categories and scan modes.' },
      { label: 'Download AJK CodeDoctor AI', path: '/download', description: 'Get the Windows x64 bundle or PHP CLI release with SHA-256 checksums.' },
      { label: 'Meet Founder Ehtisham Ali Qadri', path: '/founder-ehtisham-ali-qadri', description: 'Learn about the creator and original developer.' },
      { label: 'Read Documentation', path: '/documentation', description: 'CLI commands, local setup, and architecture boundaries.' },
    ],
    ctaLabel: 'Download Release v0.1.0',
    ctaPath: '/download',
  },
  {
    id: 'about',
    path: '/about',
    navLabel: 'About',
    category: 'Company',
    title: 'About AJK CodeDoctor AI — Architecture & Mission',
    description:
      'Learn how AJK CodeDoctor AI was designed by Ehtisham Ali Qadri to give PHP and Laravel engineers private, deterministic code diagnostics and hosting checks.',
    h1: 'About AJK CodeDoctor AI',
    eyebrow: 'Product Overview · MIT-Licensed Local Code Diagnostics',
    lead: 'AJK CodeDoctor AI bridges the gap between syntax linting, static security auditing, and real-world PHP/Laravel deployment readiness on shared hosting, cPanel, and VPS servers.',
    directAnswer:
      'AJK CodeDoctor AI is an open-source software quality, bug detection, and deployment readiness tool founded and developed by Ehtisham Ali Qadri. Version 0.1.0 focuses on deterministic, zero-telemetry static analysis for PHP, Laravel, and mixed web projects.',
    primaryKeyword: 'AI Code Analysis Tool',
    secondaryKeywords: ['Software Quality Analysis', 'Automated Code Review Software'],
    searchIntent: 'Informational',
    schemaTypes: ['WebPage', 'Organization', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Why AJK CodeDoctor AI Exists',
        paragraphs: [
          'PHP and Laravel developers frequently hit silent HTTP 500 failures, missing APP_KEY values, exposed .env files, missing composer.lock files, or preventable SQL injection and XSS patterns only after uploading code to staging or cPanel hosts.',
          'Cloud code-review platforms often require uploading proprietary client repositories and paying recurring API fees. AJK CodeDoctor AI solves this by running 100% locally with deterministic static rules, local SQLite scan history, and redacted exports.',
        ],
      },
      {
        heading: 'Dual Engine & Honest Boundaries',
        paragraphs: [
          'The codebase includes both a standalone PHP 8.2+ CLI/web engine (AJK-CodeDoctor-AI/) with 18 modular PHP classes and a unified TypeScript/Electron desktop engine that powers the interactive Windows application and local workbench.',
          'Every analyzer clearly marks heuristic pattern matches as HEURISTIC and marks unavailable runtime dependencies (such as native php -l when PHP is not on PATH, or remote server settings) as SKIPPED.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Founder: Ehtisham Ali Qadri', path: '/founder-ehtisham-ali-qadri' },
      { label: 'Security Architecture', path: '/security' },
      { label: 'Privacy Policy', path: '/privacy-policy' },
      { label: 'Product Changelog', path: '/changelog' },
    ],
    ctaLabel: 'Meet the Founder',
    ctaPath: '/founder-ehtisham-ali-qadri',
  },
  {
    id: 'founder',
    path: '/founder-ehtisham-ali-qadri',
    navLabel: 'Founder',
    category: 'Company',
    title: 'Ehtisham Ali Qadri — Founder of AJK CodeDoctor AI',
    description:
      'Official profile of Ehtisham Ali Qadri, Founder and Original Developer of AJK CodeDoctor AI, a local-first PHP, Laravel, and code security analyzer.',
    h1: 'Ehtisham Ali Qadri — Founder & Original Developer',
    eyebrow: 'Developer Attribution · Original Creator of AJK CodeDoctor AI',
    lead: 'Ehtisham Ali Qadri is the founder, architect, and original developer of AJK CodeDoctor AI, responsible for its deterministic static analysis architecture, security boundary model, and local-first design.',
    directAnswer:
      'AJK CodeDoctor AI was founded and originally developed by Ehtisham Ali Qadri. He designed the project to provide Core PHP and Laravel developers with a free, privacy-preserving static code analyzer, security pattern scanner, and deployment readiness tool.',
    primaryKeyword: 'Ehtisham Ali Qadri AJK CodeDoctor AI',
    secondaryKeywords: ['AJK CodeDoctor AI founder', 'Ehtisham Ali Qadri developer'],
    searchIntent: 'Navigational / Branded',
    schemaTypes: ['WebPage', 'Person', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Authorship & Engineering Principles',
        paragraphs: [
          'Across both the PHP 8.2+ core package and the TypeScript/Electron Windows desktop runtime, Ehtisham Ali Qadri established strict engineering invariants: never execute untrusted scanned code, never transmit private source files or .env secrets externally, and never fabricate passed checks when a runtime tool like php -l is absent.',
          'The core scanner is released under the permissive MIT License with transparent documentation, automated security tests, and SHA-256 checksums for verifiable distribution.',
        ],
        bullets: [
          'Role: Founder, Architect, and Original Developer of AJK CodeDoctor AI.',
          'Core Focus: PHP 8.2+ static diagnostics, Laravel deployment readiness, ZIP Slip hardening, and offline desktop security.',
          'Ownership Distinction: All third-party dependencies (such as Electron, React, sql.js, JSZip, and Express) retain their respective upstream authors and open-source licenses.',
        ],
      },
      {
        heading: 'Verified Project Resources',
        paragraphs: [
          'Documentation, security advisories, and release packages maintained for AJK CodeDoctor AI are published directly within the project repository and official website sections.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'About AJK CodeDoctor AI', path: '/about' },
      { label: 'Release Notes v0.1.0', path: '/release-notes' },
      { label: 'Security Policy', path: '/security' },
      { label: 'Contact & Inquiries', path: '/contact' },
    ],
    ctaLabel: 'Explore AJK CodeDoctor AI',
    ctaPath: '/features',
  },
  {
    id: 'features',
    path: '/features',
    navLabel: 'Features',
    category: 'Capabilities',
    title: 'Features — 13 Static Analyzers | AJK CodeDoctor AI',
    description:
      'Explore all 13 deterministic analyzer categories and 7 scan modes in AJK CodeDoctor AI for PHP syntax, Laravel structure, security, and deployment checks.',
    h1: 'Modular Static Analysis & Deployment Features',
    eyebrow: '13 Analyzer Categories · 7 Scan Modes · HTML, JSON & CSV Reports',
    lead: 'Choose Quick, Full, PHP, Laravel, Security, Deployment, or Custom scans to inspect local folders, ZIP archives, or inline code snippets with deterministic rules.',
    directAnswer:
      'AJK CodeDoctor AI includes 13 deterministic analyzer categories covering PHP syntax, static bugs, PHP 8.2+ compatibility, inferred extensions, Laravel readiness, Composer manifests, .env configuration, database setup, static security vulnerabilities, file permissions, deployment checks, code quality, and error handling.',
    primaryKeyword: 'Static Code Analysis Tool',
    secondaryKeywords: ['Code Bug Detection Software', 'Software Quality Analysis'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['WebPage', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'weekly',
    sections: [
      {
        heading: 'Seven Targeted Scan Modes',
        paragraphs: [
          'Run only the checks relevant to your immediate workflow or execute the full 13-module suite prior to a release.',
        ],
        bullets: [
          'Quick Scan: Fast check of syntax, .env safety, and high-risk security rules.',
          'Full Scan: Executes all 13 analyzer modules across the entire project context.',
          'PHP Scan: Focuses on syntax, static bugs, PHP 8.2+ compatibility, extensions, code quality, and error handling.',
          'Laravel Scan: Audits public/index.php, bootstrap/app.php, storage/, APP_KEY, Composer, .env, DB, permissions, and deployment.',
          'Security Scan: Runs static security rules, .env secret exposure checks, and file permission checks.',
          'Deployment Scan: Checks front controller entry points, .htaccess, vendor/ presence, Composer lock, and DB config.',
          'Custom Scan: Select any subset of the 13 analyzer categories interactively.',
        ],
      },
      {
        heading: 'Context-Aware Accuracy & Reporting',
        paragraphs: [
          'Results classify every finding by status (PASS, FAIL, WARNING, INFO, SKIPPED, ERROR), severity (CRITICAL, HIGH, MEDIUM, LOW, INFO), and verification basis (CONFIRMED, HEURISTIC, UNVERIFIED).',
          'Export redacted reports in HTML, JSON, or formula-safe CSV formats, and back up or restore your local SQLite history database anytime.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'PHP Code Analysis', path: '/php-code-analysis' },
      { label: 'Laravel Code Analysis', path: '/laravel-code-analysis' },
      { label: 'Security Vulnerability Detection', path: '/security-vulnerability-detection' },
      { label: 'ZIP and Project Scanning', path: '/zip-project-scanning' },
    ],
    ctaLabel: 'Download AJK CodeDoctor AI',
    ctaPath: '/download',
  },
  {
    id: 'php-analysis',
    path: '/php-code-analysis',
    navLabel: 'PHP Analysis',
    category: 'Capabilities',
    title: 'PHP Code Analysis & Bug Detection | AJK CodeDoctor AI',
    description:
      'Detect PHP syntax errors, deprecated PHP 8.2+ calls, eval(), loose comparisons, missing includes, and leftover debug dumps locally with AJK CodeDoctor AI.',
    h1: 'PHP Code Analysis & Bug Detection',
    eyebrow: 'Core PHP 8.2+ · Lexical Syntax & Static Bug Detection',
    lead: 'Catch unbalanced delimiters, missing semicolons, deprecated legacy functions, loose equality risks, and leftover debug statements before shipping PHP applications.',
    directAnswer:
      'AJK CodeDoctor AI analyzes Core PHP files (.php, .phtml, .inc) using lexical delimiter/semicolon scanning, static bug rules, PHP 8.2+ deprecation checks, extension inference, code quality checks, and optional local php -l / PHPStan integration in the CLI package.',
    primaryKeyword: 'PHP Code Analyzer',
    secondaryKeywords: ['PHP Bug Detection', 'PHP 8.2 Compatibility Checker'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['TechArticle', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'What the PHP Analyzers Inspect',
        paragraphs: [
          'AJK CodeDoctor AI inspects Core PHP projects even when no framework or Composer manifest is present.',
        ],
        bullets: [
          'PhpSyntaxAnalyzer: Verifies balanced braces, parentheses, brackets, string termination, missing semicolons before return/closing brace, and runs native php -l when a local PHP CLI binary exists.',
          'PhpStaticAnalyzer: Flags eval(), error suppression (@) on critical I/O, suspicious loose == comparisons on auth/token variables, missing literal include/require targets, and duplicate global function declarations.',
          'PhpVersionAnalyzer: Detects removed or deprecated features including mysql_connect(), mysql_query(), ereg(), create_function(), mcrypt_encrypt(), and deprecated ${var} interpolation.',
          'PhpExtensionAnalyzer & CodeQualityAnalyzer: Infers required ext-* modules (pdo, mysqli, mbstring, openssl, zip) and flags leftover var_dump(), print_r(), dd(), or dump() calls.',
        ],
      },
      {
        heading: 'Error Handling & Strict Types',
        paragraphs: [
          'ErrorAnalyzer flags empty catch blocks that swallow exceptions silently as well as runtime ini_set("display_errors", "1") calls that leak stack traces to end users.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Laravel Code Analysis', path: '/laravel-code-analysis' },
      { label: 'Security Vulnerability Detection', path: '/security-vulnerability-detection' },
      { label: 'Documentation & CLI Usage', path: '/documentation' },
    ],
    ctaLabel: 'Download PHP CLI & Desktop',
    ctaPath: '/download',
  },
  {
    id: 'laravel-analysis',
    path: '/laravel-code-analysis',
    navLabel: 'Laravel Analysis',
    category: 'Capabilities',
    title: 'Laravel Code Analysis & Deployment | AJK CodeDoctor AI',
    description:
      'Audit Laravel projects for missing APP_KEY, APP_DEBUG=true in production, missing composer.lock, storage directories, and public/index.php readiness.',
    h1: 'Laravel Code Analysis & Deployment Readiness',
    eyebrow: 'Laravel Framework · Composer, .env & Hosting Pre-Flight Checks',
    lead: 'Prevent common Laravel HTTP 500 errors and misconfigurations before deploying to cPanel, Apache, Nginx, or VPS environments.',
    directAnswer:
      'AJK CodeDoctor AI automatically detects Laravel projects via artisan or composer.json (laravel/framework) and audits public/index.php, bootstrap/app.php, storage/, bootstrap/cache/, APP_KEY, APP_DEBUG production safety, composer.lock presence, and raw Blade {!! !!} XSS sinks.',
    primaryKeyword: 'Laravel Code Analyzer',
    secondaryKeywords: ['Laravel Deployment Checker', 'Laravel Security Scanner'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['TechArticle', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Automated Laravel Pre-Deployment Checks',
        paragraphs: [
          'Deploying a Laravel codebase to shared hosting or a fresh VPS often fails due to missing framework directories, ungenerated keys, or exposed environment files. LaravelAnalyzer, EnvironmentAnalyzer, ComposerAnalyzer, and DeploymentAnalyzer catch these issues locally:',
        ],
        bullets: [
          'Verifies public/index.php and bootstrap/app.php front controller integrity.',
          'Checks for required storage/ and bootstrap/cache/ directories.',
          'Detects missing or empty APP_KEY in .env (a primary cause of HTTP 500 RuntimeExceptions).',
          'Flags APP_DEBUG=true when APP_ENV=production and alerts if public/.env exists inside the public web root.',
          'Flags missing composer.lock, broad * or dev- constraints, and missing vendor/ directory for shared hosting.',
          'Detects unescaped Blade {!! $var !!} output and POST forms lacking @csrf tokens.',
        ],
      },
      {
        heading: 'Honest Server-Boundary Distinction',
        paragraphs: [
          'Local file inspection cannot verify live hosting control panel settings such as Nginx try_files rules, PHP-FPM pool limits, TLS certificates, or database firewalls. AJK CodeDoctor AI reports live host verification transparently as SKIPPED (DEP-SERVER-SCOPE) with actionable instructions.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'PHP Code Analysis', path: '/php-code-analysis' },
      { label: 'SQL Injection Detection', path: '/sql-injection-detection' },
      { label: 'XSS Detection', path: '/xss-detection' },
    ],
    ctaLabel: 'Download AJK CodeDoctor AI',
    ctaPath: '/download',
  },
  {
    id: 'js-ts-analysis',
    path: '/javascript-typescript-analysis',
    navLabel: 'JS & TS Analysis',
    category: 'Capabilities',
    title: 'JavaScript & TypeScript Analysis | AJK CodeDoctor AI',
    description:
      'Scan mixed PHP and Laravel frontends (.js, .ts, .tsx, .jsx) for dynamic eval(), new Function(), and raw innerHTML or dangerouslySetInnerHTML DOM sinks.',
    h1: 'JavaScript and TypeScript Security Checks',
    eyebrow: 'Mixed-Stack Projects · Static Sink Detection',
    lead: 'Modern PHP and Laravel repositories frequently ship Vite, React, or vanilla JavaScript bundles. AJK CodeDoctor AI inspects mixed JS/TS files alongside PHP source code.',
    directAnswer:
      'In mixed PHP/Laravel projects, AJK CodeDoctor AI scans .js, .mjs, .cjs, .ts, .tsx, and .jsx files in the SecurityAnalyzer module to flag dynamic eval(), new Function(), and raw DOM HTML sinks (innerHTML and dangerouslySetInnerHTML).',
    primaryKeyword: 'JavaScript TypeScript Security Scanner',
    secondaryKeywords: ['DOM XSS Sink Detection', 'eval static analysis'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.7',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Implemented JS/TS Rules (Verified Scope)',
        paragraphs: [
          'AJK CodeDoctor AI is primarily built for PHP and Laravel projects, and extends its static security pass to companion frontend files inside the same project folder or ZIP archive:',
        ],
        bullets: [
          'JS-SEC-EVAL (CONFIRMED): Flags eval(...) and new Function(...) dynamic code execution in .js, .mjs, .cjs, .ts, .tsx, and .jsx files.',
          'JS-SEC-XSS (HEURISTIC): Flags .innerHTML = assignments and React dangerouslySetInnerHTML usage so developers can verify sanitization or switch to safe text bindings.',
        ],
      },
      {
        heading: 'Scope Transparency',
        paragraphs: [
          'AJK CodeDoctor AI does not replace full TypeScript compilers (tsc --noEmit) or dedicated JavaScript AST linters like ESLint. It surfaces high-risk JS/TS security sinks discovered during full or security project scans.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'XSS Detection Tool', path: '/xss-detection' },
      { label: 'Security Vulnerability Detection', path: '/security-vulnerability-detection' },
      { label: 'Known Limitations', path: '/troubleshooting' },
    ],
    ctaLabel: 'Review All Security Checks',
    ctaPath: '/security-vulnerability-detection',
  },
  {
    id: 'security-detection',
    path: '/security-vulnerability-detection',
    navLabel: 'Security Analysis',
    category: 'Capabilities',
    title: 'Code Security Vulnerability Detection | AJK CodeDoctor AI',
    description:
      'Static code security scanner for SQL injection, XSS, command injection, path traversal, unsafe unserialize(), weak hashing, and exposed credentials.',
    h1: 'Security Vulnerability Detection',
    eyebrow: 'Static Security Rules · Context-Aware False-Positive Suppression',
    lead: 'Identify high-risk PHP, Laravel, and JS/TS security anti-patterns locally before code reaches production, with automatic secret redaction across all reports.',
    directAnswer:
      'AJK CodeDoctor AI detects static security vulnerabilities including SQL injection concatenation/interpolation, reflected and DOM XSS, OS command injection, path traversal, unsafe unserialize(), unsafe file uploads, weak MD5/SHA1 password hashing, hardcoded secrets, open redirects, permissive CORS, missing POST CSRF tokens, and public web-root exposure of .env or phpinfo.php.',
    primaryKeyword: 'Code Security Scanner',
    secondaryKeywords: ['Source Code Security Analysis', 'PHP Security Scanner', 'Code Vulnerability Detection'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['TechArticle', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Vulnerability Classes Detected',
        paragraphs: [
          'SecurityAnalyzer evaluates PHP source files, Blade templates, configuration files, and companion JS/TS files without executing any project code.',
        ],
        bullets: [
          'Injection Risks: SEC-SQLI (raw SQL interpolation/concatenation), SEC-CMDI (dynamic shell execution), SEC-XSS (unescaped output and 1-hop superglobal taint), JS-SEC-EVAL & JS-SEC-XSS.',
          'File & Serialization Risks: SEC-TRAV (superglobal or tainted variable passed to file_get_contents/include/unlink), SEC-UPLOAD (unvalidated $_FILES[][name]), SEC-UNSER (unserialize without allowed_classes => false).',
          'Authentication & Config Risks: SEC-WEAK-PWD (md5/sha1 on password variables), SEC-SECRET (hardcoded credentials/API keys, redacted), SEC-CSRF (POST forms missing CSRF tokens), SEC-REDIR (open redirects), SEC-CORS (Access-Control-Allow-Origin: *), and SEC-PUB-SENS (public/.env, public/phpinfo.php).',
        ],
      },
      {
        heading: 'Reducing Noise via Context Awareness',
        paragraphs: [
          'Pattern scanners frequently overwhelm developers with false alarms. SecurityAnalyzer actively tracks 1-hop variable sanitization (htmlspecialchars, htmlentities, intval, floatval, escapeshellarg, escapeshellcmd) and excludes parameterized $pdo->prepare() queries.',
          'All heuristic findings are labeled HEURISTIC alongside exact file paths, line numbers, and remediation guidance.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'SQL Injection Detection', path: '/sql-injection-detection' },
      { label: 'XSS Detection', path: '/xss-detection' },
      { label: 'Security Architecture & Disclosure', path: '/security' },
    ],
    ctaLabel: 'Download Security Scanner',
    ctaPath: '/download',
  },
  {
    id: 'sqli-detection',
    path: '/sql-injection-detection',
    navLabel: 'SQLi Detection',
    category: 'Capabilities',
    title: 'SQL Injection Detection Tool for PHP | AJK CodeDoctor AI',
    description:
      'Find unsafe SQL variable interpolation and string concatenation in PHP and Laravel queries while avoiding false positives on PDO prepared statements.',
    h1: 'SQL Injection (SQLi) Detection in PHP & Laravel',
    eyebrow: 'SEC-SQLI Rule · Prepared Statement Aware',
    lead: 'Catch direct $_GET, $_POST, $_REQUEST, and variable concatenation inside ->query(), mysqli_query(), DB::raw(), and whereRaw() calls locally.',
    directAnswer:
      'AJK CodeDoctor AI detects potential SQL injection (SEC-SQLI) by matching variable interpolation or string concatenation inside ->query(), mysqli_query(), mysql_query(), DB::raw(), and whereRaw() calls, while excluding parameterized $pdo->prepare() statements.',
    primaryKeyword: 'SQL Injection Detection Tool',
    secondaryKeywords: ['PHP SQL Injection Scanner', 'Laravel DB::raw security check'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'How SEC-SQLI Evaluates Queries',
        paragraphs: [
          'Unparameterized SQL queries remain one of the highest-impact vulnerabilities in PHP applications. AJK CodeDoctor AI inspects raw query sinks without connecting to or modifying your database.',
        ],
        codeBlock: `// Flagged (SEC-SQLI, CRITICAL · HEURISTIC)
$pdo->query("SELECT * FROM items WHERE slug = " . $_POST["slug"]);

// Suppressed (Safe Parameterized Query)
$stmt = $pdo->prepare("SELECT * FROM users WHERE id = :id");
$stmt->execute([":id" => $id]);`,
      },
      {
        heading: 'Recommended Remediation',
        paragraphs: [
          'Migrate raw concatenated queries to PDO prepared statements with bound parameters, or use Laravel query builder bindings instead of concatenating user input into DB::raw() or whereRaw().',
        ],
      },
    ],
    relatedLinks: [
      { label: 'XSS Detection Tool', path: '/xss-detection' },
      { label: 'Security Vulnerability Detection', path: '/security-vulnerability-detection' },
      { label: 'PHP Code Analysis', path: '/php-code-analysis' },
    ],
    ctaLabel: 'Download Local Scanner',
    ctaPath: '/download',
  },
  {
    id: 'xss-detection',
    path: '/xss-detection',
    navLabel: 'XSS Detection',
    category: 'Capabilities',
    title: 'XSS Detection Tool for PHP & Blade | AJK CodeDoctor AI',
    description:
      'Detect unescaped PHP superglobal echoes, 1-hop tainted variables, raw Blade {!! !!} output, and raw JS DOM sinks locally with AJK CodeDoctor AI.',
    h1: 'Cross-Site Scripting (XSS) Detection',
    eyebrow: 'SEC-XSS & JS-SEC-XSS · 1-Hop Taint & Sanitization Tracking',
    lead: 'Locate unescaped user input flowing into echo, print, Blade raw blocks, or JavaScript innerHTML sinks while respecting htmlspecialchars() and type casts.',
    directAnswer:
      'AJK CodeDoctor AI detects potential XSS vulnerabilities across PHP (echo/print of superglobals and 1-hop tainted variables), Laravel Blade ({!! $var !!}), and JavaScript/TypeScript (innerHTML and dangerouslySetInnerHTML), while suppressing output wrapped in htmlspecialchars(), htmlentities(), or numeric casts.',
    primaryKeyword: 'XSS Detection Tool',
    secondaryKeywords: ['PHP XSS Scanner', 'Laravel Blade XSS check', 'DOM XSS detection'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: '1-Hop Taint & Context-Aware Suppression',
        paragraphs: [
          'Instead of matching only direct echo $_GET[...] calls, SecurityAnalyzer tracks single-hop assignments (such as $q = $_GET["q"]; echo $q;) while clearing taint when htmlspecialchars(), htmlentities(), intval(), floatval(), urlencode(), or (int)/(float) casts are applied.',
        ],
        codeBlock: `// Flagged (SEC-XSS, HIGH · HEURISTIC)
$q = $_GET["q"] ?? "";
echo $q;

// Suppressed (Properly Escaped)
echo htmlspecialchars($_GET["name"] ?? "", ENT_QUOTES, "UTF-8");`,
      },
      {
        heading: 'Blade & Mixed JS/TS Templates',
        paragraphs: [
          'Unescaped Laravel Blade {!! $var !!} expressions and frontend .innerHTML / dangerouslySetInnerHTML sinks are flagged for review so developers can switch to {{ $var }} or safe React JSX text bindings.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'SQL Injection Detection', path: '/sql-injection-detection' },
      { label: 'JS & TS Security Checks', path: '/javascript-typescript-analysis' },
      { label: 'Security Vulnerability Detection', path: '/security-vulnerability-detection' },
    ],
    ctaLabel: 'Download Local Scanner',
    ctaPath: '/download',
  },
  {
    id: 'zip-scanning',
    path: '/zip-project-scanning',
    navLabel: 'ZIP Scanning',
    category: 'Capabilities',
    title: 'ZIP Project Security Scanner | AJK CodeDoctor AI',
    description:
      'Scan zipped PHP and Laravel projects safely with ZIP Slip blocking, symlink rejection, Windows reserved filename checks, and compression bomb limits.',
    h1: 'Hardened ZIP & Local Project Scanning',
    eyebrow: 'Plan-Configured Archive Caps · ZIP Slip, Symlink & Bomb Hardened',
    lead: 'Inspect packaged PHP or Laravel ZIP archives without writing untrusted archive entries blindly to disk or triggering path traversal vulnerabilities.',
    directAnswer:
      'AJK CodeDoctor AI scans project folders and ZIP archives up to your active plan limit (subject to the hosting server upload ceiling) while blocking ZIP Slip ../ traversal, symlinks, Windows DOS device filenames (CON..LPT9), case-colliding entries, and compression bombs above 100:1.',
    primaryKeyword: 'ZIP Project Security Scanner',
    secondaryKeywords: ['Safe ZIP code scanner', 'ZIP Slip protected code analyzer'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['TechArticle', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Defense-in-Depth Archive Guardrails',
        paragraphs: [
          'Scanning untrusted ZIP archives can itself become an attack vector if archive tools extract symlinks or relative traversal paths. AJK CodeDoctor AI enforces strict pre-extraction validation:',
        ],
        bullets: [
          'Blocks ../ path traversal, absolute paths, drive prefixes, UNC paths, NUL/control bytes, and trailing dots or spaces.',
          'Rejects Windows DOS reserved device names (CON, PRN, AUX, NUL, COM1-9, LPT1-9) and case-colliding paths (e.g., App.php alongside app.php).',
          'Blocks UNIX symlink entries (0120000), skips nested archives/executables, and enforces your active plan archive/per-file limits alongside server upload ceilings and 100:1 compression ratio caps above 1 MB.',
          'Automatically skips vendor/, node_modules/, and .git/ directories.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Windows Desktop Application', path: '/windows-desktop-application' },
      { label: 'Security Architecture', path: '/security' },
      { label: 'Troubleshooting ZIP Errors', path: '/troubleshooting' },
    ],
    ctaLabel: 'Download AJK CodeDoctor AI',
    ctaPath: '/download',
  },
  {
    id: 'windows-desktop',
    path: '/windows-desktop-application',
    navLabel: 'Windows App',
    category: 'Downloads',
    title: 'Windows Desktop Code Analyzer | AJK CodeDoctor AI',
    description:
      'Offline Windows 10/11 x64 desktop application for AJK CodeDoctor AI with zero open ports, strict CSP, native file pickers, and %APPDATA% SQLite history.',
    h1: 'AJK CodeDoctor AI for Windows Desktop (x64)',
    eyebrow: 'Windows 10 & Windows 11 (x64) · Zero Listening Ports · 100% Offline',
    lead: 'Launch directly into a dedicated native Windows application built on hardened Electron 45, React, and pure-WASM SQLite without requiring Node.js or Composer.',
    directAnswer:
      'The Windows Desktop Edition of AJK CodeDoctor AI runs on Windows 10 and Windows 11 (64-bit) as an offline Electron 45 application. It binds zero HTTP ports, blocks outbound network requests from the renderer, provides native Windows Explorer folder and ZIP dialogs, and stores redacted scan history in %APPDATA%\\AJK CodeDoctor AI\\history\\codedoctor.sqlite.',
    primaryKeyword: 'Windows Code Analysis Software',
    secondaryKeywords: ['Desktop Code Analysis Application', 'Offline PHP analyzer Windows'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['SoftwareApplication', 'WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Desktop Security & Architecture Highlights',
        paragraphs: [
          'Unlike web wrappers that spin up unauthenticated localhost servers, the Windows Desktop build communicates exclusively over verified Electron IPC channels (contextIsolation: true, nodeIntegration: false, sandbox: true).',
        ],
        bullets: [
          'Zero open TCP ports in desktop runtime.',
          'Chromium webRequest.onBeforeRequest blocks external HTTP/HTTPS calls from the desktop renderer.',
          'Stores SQLite scan history safely in %APPDATA%\\AJK CodeDoctor AI\\history\\codedoctor.sqlite so upgrades and uninstalls preserve your scan history.',
          'Includes 1-click export for HTML, JSON, CSV reports, SQLite database backup/restore, and the bundled PHP CLI package.',
        ],
      },
      {
        heading: 'Build & Code-Signing Transparency',
        paragraphs: [
          'Current v0.1.0 Windows portable ZIP artifacts are unsigned test releases distributed with SHA-256 checksums. NSIS and Inno Setup installers are configured for Windows build hosts and GitHub Actions (windows-release.yml).',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Download Windows & PHP Packages', path: '/download' },
      { label: 'Installation Guide', path: '/installation-guide' },
      { label: 'Release Notes v0.1.0', path: '/release-notes' },
    ],
    ctaLabel: 'Go to Download Page',
    ctaPath: '/download',
  },
  {
    id: 'download',
    path: '/download',
    navLabel: 'Download',
    category: 'Downloads',
    title: 'Download AJK CodeDoctor AI v0.1.0 — Windows & PHP CLI',
    description:
      'Download AJK CodeDoctor AI v0.1.0 PHP CLI package directly or review Windows x64 portable release details, SHA-256 checksums, and system requirements.',
    h1: 'Download AJK CodeDoctor AI v0.1.0',
    eyebrow: 'Official Release · MIT License · SHA-256 Verified Artifacts',
    lead: 'Choose between the cross-platform PHP 8.2+ CLI & local dashboard package (available as an immediate ZIP download) and the Windows 10/11 x64 Desktop builds.',
    directAnswer:
      'You can download the AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip PHP CLI source-code archive directly from this page (not a Windows installer), or download verified Windows 10/11 x64 Desktop packages (AJK-CodeDoctor-AI-Setup-0.1.0.exe and AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip) once uploaded by an administrator.',
    primaryKeyword: 'Download AJK CodeDoctor AI',
    secondaryKeywords: ['PHP code analyzer download', 'Windows code scanner download'],
    searchIntent: 'Transactional / Download',
    schemaTypes: ['SoftwareApplication', 'WebPage', 'BreadcrumbList'],
    sitemapPriority: '1.0',
    changefreq: 'weekly',
    sections: [
      {
        heading: 'System Requirements & Integrity Checksums',
        paragraphs: [
          'Always verify downloaded desktop artifacts against the live SHA-256 checksums displayed on this page and in SHA256SUMS.windows.txt before execution.',
        ],
        bullets: [
          'PHP CLI Source Archive (AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip): Source code only — not a Windows installer. Requires PHP 8.2+ with ext-json, ext-pdo_sqlite, ext-tokenizer, and ext-zip.',
          'Windows Desktop Installer (AJK-CodeDoctor-AI-Setup-0.1.0.exe): Windows 10 / 11 (x64) NSIS Setup wizard built via electron-builder on a Windows runner.',
          'Windows Desktop Archive (AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip): Windows 10 / 11 (x64) portable desktop ZIP containing the packaged Electron app.',
          'NSIS Installer & Inno Setup Targets: Configured in electron-builder.yml, installer/ajk-codedoctor-ai.iss, and .github/workflows/windows-release.yml for Windows runners.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Step-by-Step Installation Guide', path: '/installation-guide' },
      { label: 'Windows Desktop Edition Details', path: '/windows-desktop-application' },
      { label: 'v0.1.0 Release Notes', path: '/release-notes' },
      { label: 'Troubleshooting & SmartScreen FAQ', path: '/troubleshooting' },
    ],
    ctaLabel: 'Read Installation Guide',
    ctaPath: '/installation-guide',
  },
  {
    id: 'installation',
    path: '/installation-guide',
    navLabel: 'Install Guide',
    category: 'Downloads',
    title: 'Installation Guide — Windows & PHP CLI | AJK CodeDoctor AI',
    description:
      'Step-by-step instructions to install AJK CodeDoctor AI on Windows 10/11 (x64) or run the offline PHP 8.2+ CLI and local web dashboard.',
    h1: 'Installation Guide (Windows Desktop & PHP 8.2+ CLI)',
    eyebrow: 'Offline Setup · Zero External API Keys Required',
    lead: 'Install AJK CodeDoctor AI locally on Windows 10/11 or launch the standalone PHP 8.2+ package in minutes—even in air-gapped environments without Composer internet access.',
    directAnswer:
      'To install on Windows, verify the live SHA-256 digest shown on /download (or SHA256SUMS.windows.txt) and run AJK-CodeDoctor-AI-Setup-0.1.0.exe or extract AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip. To run the PHP CLI source edition, ensure PHP 8.2+ is installed, extract AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip, and run php cli.php or php -S 127.0.0.1:8080 router.php.',
    primaryKeyword: 'Install AJK CodeDoctor AI',
    secondaryKeywords: ['PHP local static analyzer setup', 'Windows code scanner install'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: '1. Windows 10 / 11 (x64) Desktop Setup & Archive',
        paragraphs: [
          'Verify the installer or desktop archive checksum in PowerShell against the published digest on /download or SHA256SUMS.windows.txt before running:',
        ],
        codeBlock: `Get-FileHash "AJK-CodeDoctor-AI-Setup-0.1.0.exe" -Algorithm SHA256
Get-FileHash "AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip" -Algorithm SHA256
# Compare against the live checksum on /download or SHA256SUMS.windows.txt`,
      },
      {
        heading: '2. PHP 8.2+ CLI & Local Web Dashboard Setup',
        paragraphs: [
          'The PHP edition includes a native PSR-4 fallback autoloader in bootstrap.php so both CLI and local UI work completely offline without running composer install.',
        ],
        codeBlock: `cd AJK-CodeDoctor-AI
composer install   # Optional; needed only for PHPUnit / PHPStan dev tools
php cli.php scan /path/to/your-project --mode=full
php -S 127.0.0.1:8080 router.php`,
      },
    ],
    relatedLinks: [
      { label: 'Download Packages', path: '/download' },
      { label: 'CLI & Architecture Documentation', path: '/documentation' },
      { label: 'Troubleshooting Guide', path: '/troubleshooting' },
    ],
    ctaLabel: 'Open CLI Documentation',
    ctaPath: '/documentation',
  },
  {
    id: 'documentation',
    path: '/documentation',
    navLabel: 'Docs',
    category: 'Documentation',
    title: 'Documentation & CLI Reference | AJK CodeDoctor AI',
    description:
      'Complete CLI commands, scan modes, SQLite backup/restore workflows, and static analysis boundaries for AJK CodeDoctor AI.',
    h1: 'Technical Documentation & CLI Reference',
    eyebrow: 'CLI Reference · Report Formats · SQLite Persistence',
    lead: 'Reference documentation for running local scans from the command line, exporting redacted diagnostic reports, and understanding static analysis scope.',
    directAnswer:
      'AJK CodeDoctor AI supports CLI scanning via php cli.php scan <path> --mode=<mode> --format=<json|html|csv> --out=<file>, history management via php cli.php history, and browser/desktop workbench scanning with SQLite backup and restore.',
    primaryKeyword: 'AJK CodeDoctor AI Documentation',
    secondaryKeywords: ['PHP static analysis CLI', 'CodeDoctor CLI usage'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'CLI Scan & Export Commands',
        paragraphs: [
          'Use cli.php inside the AJK-CodeDoctor-AI package to integrate deterministic checks into local developer workflows or CI pipelines.',
        ],
        codeBlock: `php cli.php scan /path/to/project --mode=full
php cli.php scan /path/to/project --mode=security --format=json --out=security-report.json
php cli.php scan /path/to/laravel-app --mode=laravel --format=html --out=laravel-report.html
php cli.php scan /path/to/project --mode=deployment --format=csv --out=deployment.csv
php cli.php history
php cli.php clear-history`,
      },
      {
        heading: 'SQLite History Backup & Restore',
        paragraphs: [
          'Every completed scan stores summary counts and redacted findings in codedoctor.sqlite (never raw source files or secret values). On startup, PRAGMA quick_check validates database integrity and automatically quarantines any damaged database file to a timestamped .corrupt.*.bak copy instead of overwriting user history.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Frequently Asked Questions', path: '/faq' },
      { label: 'Installation Guide', path: '/installation-guide' },
      { label: 'Troubleshooting', path: '/troubleshooting' },
    ],
    ctaLabel: 'Browse FAQ',
    ctaPath: '/faq',
  },
  {
    id: 'faq',
    path: '/faq',
    navLabel: 'FAQ',
    category: 'Documentation',
    title: 'Frequently Asked Questions (FAQ) | AJK CodeDoctor AI',
    description:
      'Direct answers on AJK CodeDoctor AI privacy, Ehtisham Ali Qadri authorship, PHP/Laravel support, ZIP scanning, SQLi/XSS detection, and Windows requirements.',
    h1: 'Frequently Asked Questions',
    eyebrow: 'Verified Product Answers · AJK CodeDoctor AI v0.1.0',
    lead: 'Clear, evidence-backed answers to common technical, privacy, installation, and capability questions about AJK CodeDoctor AI.',
    directAnswer:
      'AJK CodeDoctor AI is a local-first, MIT-licensed PHP, Laravel, and mixed JS/TS static code analyzer created by Ehtisham Ali Qadri. It runs locally without requiring external AI APIs, hosting, or uploading source code.',
    primaryKeyword: 'AJK CodeDoctor AI FAQ',
    secondaryKeywords: ['Local PHP code scanner questions', 'Does AJK CodeDoctor AI send code to cloud'],
    searchIntent: 'Informational',
    schemaTypes: ['FAQPage', 'WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Product, Authorship, Capabilities & Limitations',
        paragraphs: [
          'All answers below reflect verified functionality implemented and tested in v0.1.0.',
        ],
      },
    ],
    faqs: [
      {
        question: 'What is AJK CodeDoctor AI?',
        answer:
          'AJK CodeDoctor AI is an offline-first static code analysis, security pattern auditing, and deployment readiness tool for Core PHP, Laravel, and mixed PHP/JavaScript/TypeScript projects.',
      },
      {
        question: 'Who developed AJK CodeDoctor AI?',
        answer:
          'AJK CodeDoctor AI was founded, architected, and originally developed by Ehtisham Ali Qadri.',
      },
      {
        question: 'What problems does AJK CodeDoctor AI solve?',
        answer:
          'It catches PHP syntax and compatibility errors, static bug patterns, SQL injection and XSS risks, missing Laravel APP_KEY or storage folders, production APP_DEBUG exposure, missing composer.lock files, and hosting deployment blockers before you upload code.',
      },
      {
        question: 'How does the software work without executing my code?',
        answer:
          'All analyzers inspect files passively as UTF-8 text, tokens, and JSON manifests. Scanned PHP scripts and composer.json lifecycle hooks are never executed.',
      },
      {
        question: 'Does AJK CodeDoctor AI run locally?',
        answer:
          'Yes. Both the Windows Desktop Edition (Electron + WASM SQLite) and the PHP 8.2+ CLI/local web edition execute locally on your machine with zero source-code transmission.',
      },
      {
        question: 'Does it require web hosting or paid AI API keys?',
        answer:
          'No. You do not need remote web hosting or any paid AI API key to run local scans in v0.1.0. Optional future AI integrations remain disabled by default via AiAdvisorInterface.',
      },
      {
        question: 'Does it support ordinary Core PHP projects?',
        answer:
          'Yes. Core PHP projects without Laravel or Composer are supported natively; Laravel-specific checks skip automatically when no artisan file or laravel/framework dependency is detected.',
      },
      {
        question: 'Does it support Laravel projects?',
        answer:
          'Yes. LaravelAnalyzer checks public/index.php, bootstrap/app.php, storage/, bootstrap/cache/, APP_KEY, APP_DEBUG safety, Blade {!! !!} output, and @csrf form markers.',
      },
      {
        question: 'Does it scan ZIP files safely?',
        answer:
          'Yes. The ZIP scanner enforces your active plan archive size limit (within hosting server ceilings) and blocks ../ ZIP Slip traversal, symlinks, Windows DOS reserved names (CON..LPT9), case-colliding entries, and compression bombs above 100:1.',
      },
      {
        question: 'Does it detect SQL injection?',
        answer:
          'Yes. SecurityAnalyzer flags SQL variable interpolation and concatenation inside ->query(), mysqli_query(), mysql_query(), DB::raw(), and whereRaw() as HEURISTIC findings while excluding parameterized $pdo->prepare() calls.',
      },
      {
        question: 'Does it detect XSS?',
        answer:
          'Yes. SecurityAnalyzer detects unescaped PHP superglobal echoes, 1-hop tainted variables, raw Blade {!! !!} output, and JavaScript innerHTML / dangerouslySetInnerHTML sinks, while suppressing htmlspecialchars()-escaped output.',
      },
      {
        question: 'How does it handle user privacy and secrets?',
        answer:
          'Source code is never uploaded externally or persisted in SQLite. Passwords, PEM private keys, Bearer tokens, DB URLs, and API keys are masked by redactSecrets() before persistence or HTML/JSON/CSV report export.',
      },
      {
        question: 'How can users install it?',
        answer:
          'Run AJK-CodeDoctor-AI-Setup-0.1.0.exe or extract AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip on Windows x64, or download the separate PHP CLI source archive (AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip) and run php cli.php or php -S 127.0.0.1:8080 router.php on PHP 8.2+.',
      },
      {
        question: 'What Windows versions are supported?',
        answer:
          'The Electron desktop build supports Windows 10 and Windows 11 (64-bit x64). The PHP CLI package works cross-platform wherever PHP 8.2+ is installed.',
      },
      {
        question: 'How can users download AJK CodeDoctor AI?',
        answer:
          'Visit the official Download page (/download) to download the PHP CLI release ZIP directly or review Windows x64 package details and SHA-256 checksums.',
      },
      {
        question: 'What are its current limitations?',
        answer:
          'Static rules cannot prove runtime exploitability or replace manual security review; native php -l requires a local php binary on PATH (otherwise marked SKIPPED); local file scans cannot inspect live hosting server settings; and current Windows test bundles are unsigned until signed with an OV/EV certificate.',
      },
    ],
    relatedLinks: [
      { label: 'Download Release v0.1.0', path: '/download' },
      { label: 'Known Limitations & Troubleshooting', path: '/troubleshooting' },
      { label: 'Privacy Policy', path: '/privacy-policy' },
    ],
    ctaLabel: 'Download AJK CodeDoctor AI',
    ctaPath: '/download',
  },
  {
    id: 'security',
    path: '/security',
    navLabel: 'Security',
    category: 'Documentation',
    title: 'Security Policy & Architecture | AJK CodeDoctor AI',
    description:
      'Review AJK CodeDoctor AI defense-in-depth security architecture, Electron isolation, ZIP Slip protection, secret redaction, and vulnerability disclosure.',
    h1: 'Security Architecture & Vulnerability Disclosure',
    eyebrow: 'Defense-in-Depth · Responsible Security Policy',
    lead: 'AJK CodeDoctor AI is engineered to analyze untrusted code safely without exposing your workstation, browser, or exported reports to execution or credential leaks.',
    directAnswer:
      'AJK CodeDoctor AI enforces non-executing text analysis, hardened Electron IPC (contextIsolation, sandbox, zero open ports, blocked outbound requests), ZIP Slip and Windows reserved-name validation, automatic secret redaction, and CSV formula neutralization.',
    primaryKeyword: 'AJK CodeDoctor AI Security Policy',
    secondaryKeywords: ['Offline code analyzer security', 'Responsible vulnerability disclosure'],
    searchIntent: 'Informational',
    schemaTypes: ['WebPage', 'TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Five Security Layers Built Into v0.1.0',
        paragraphs: [
          'Every component of AJK CodeDoctor AI enforces strict input and execution boundaries:',
        ],
        bullets: [
          'Electron Isolation: contextIsolation: true, nodeIntegration: false, sandbox: true, custom app://codedoctor/ protocol, IPC sender verification, and blocked outbound requests.',
          'Non-Executing Engine: Scanned PHP, JS/TS, and composer.json files are never executed or evaluated.',
          'Path & Archive Confinement: Blocks ../ traversal, symlinks, NUL bytes, Windows DOS device names, case collisions, and >100:1 compression ratios.',
          'Secret Redaction & Export Safety: Redacts .env passwords, PEM keys, Bearer tokens, and DB URLs; neutralizes CSV spreadsheet formula prefixes (=, +, -, @).',
          'PHP Router Hardening: AJK-CodeDoctor-AI/router.php enforces realpath() confinement inside assets/ and X-Content-Type-Options: nosniff.',
        ],
      },
      {
        heading: 'Reporting a Vulnerability Privately',
        paragraphs: [
          'Do not disclose suspected security vulnerabilities in public issue trackers. Report vulnerabilities privately to Founder & Maintainer Ehtisham Ali Qadri via repository security advisories or the Contact page with reproduction steps.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Privacy Policy', path: '/privacy-policy' },
      { label: 'ZIP Scanning Hardening', path: '/zip-project-scanning' },
      { label: 'Contact Maintainer', path: '/contact' },
    ],
    ctaLabel: 'Read Privacy Policy',
    ctaPath: '/privacy-policy',
  },
  {
    id: 'privacy',
    path: '/privacy-policy',
    navLabel: 'Privacy',
    category: 'Documentation',
    title: 'Privacy Policy — Local-First Guarantee | AJK CodeDoctor AI',
    description:
      'AJK CodeDoctor AI privacy policy: zero source code uploads, zero scan telemetry, automatic secret redaction, and user-controlled local SQLite history.',
    h1: 'Privacy Policy & Data Handling',
    eyebrow: 'Zero Telemetry · Local SQLite Storage · Secret Redaction',
    lead: 'Your proprietary source code, client repositories, and .env secrets belong strictly on your machine.',
    directAnswer:
      'AJK CodeDoctor AI does not upload scanned source code, ZIP archives, or .env secrets to external servers or AI APIs. Local SQLite history stores only scan summaries and redacted diagnostic findings, and users can back up or clear history at any time.',
    primaryKeyword: 'AJK CodeDoctor AI Privacy Policy',
    secondaryKeywords: ['Offline code analysis privacy', 'Local SQLite scan history privacy'],
    searchIntent: 'Informational',
    schemaTypes: ['WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.7',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'What Is Stored vs. Never Stored',
        paragraphs: [
          'AJK CodeDoctor AI separates diagnostic metadata from sensitive project files:',
        ],
        bullets: [
          'Stored Locally: Scan ID, project label, scan mode, check counts, timestamps, and redacted findings (check ID, relative path, line number, explanation, suggested fix) in codedoctor.sqlite.',
          'Never Stored or Transmitted: Complete source files, ZIP archive buffers, raw .env secrets, passwords, private keys, or API credentials.',
          'User Control: Export backups, restore snapshots, delete individual scans, or clear all history at any time.',
          'Website Analytics Notice: Public documentation website analytics (when explicitly configured by a site administrator via environment variables) are strictly separate from the offline desktop and CLI code scanner.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Security Policy', path: '/security' },
      { label: 'Windows Desktop Edition', path: '/windows-desktop-application' },
      { label: 'FAQ', path: '/faq' },
    ],
    ctaLabel: 'Review Security Policy',
    ctaPath: '/security',
  },
  {
    id: 'changelog',
    path: '/changelog',
    navLabel: 'Changelog',
    category: 'Documentation',
    title: 'Changelog — Version History | AJK CodeDoctor AI',
    description:
      'Track verified changes, security hardening updates, analyzer improvements, and SQLite resilience milestones in AJK CodeDoctor AI.',
    h1: 'Product Changelog',
    eyebrow: 'Release History · v0.1.0 Hardened Release Candidate',
    lead: 'Transparent record of implemented engineering changes, security controls, and bug fixes in AJK CodeDoctor AI.',
    directAnswer:
      'AJK CodeDoctor AI v0.1.0 introduced hardened Electron desktop IPC isolation, Unicode/DOS filename ZIP protection, context-aware SQLi/XSS/CSRF/JS analyzers, SQLite PRAGMA quick_check corruption quarantine, CSV formula neutralization, and CycloneDX SBOM generation.',
    primaryKeyword: 'AJK CodeDoctor AI Changelog',
    secondaryKeywords: ['AJK CodeDoctor AI version history'],
    searchIntent: 'Informational',
    schemaTypes: ['WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.7',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'v0.1.0 — Hardened Release Candidate',
        paragraphs: [
          'Implemented across the PHP 8.2+ package, Node/Express workbench, and Electron 45 Windows desktop edition:',
        ],
        bullets: [
          'Electron Hardening: Enforced assertAuthorizedSender() on all IPC routes, denied browser permissions, tightened CSP, and blocked outbound renderer requests.',
          'Archive & Path Safety: Added Unicode NFC normalization, Windows reserved DOS filename rejection, case-colliding ZIP entry rejection, and CSV formula prefix neutralization.',
          'Analyzer Accuracy: Added SQL concatenation detection, 1-hop XSS taint propagation, escapeshellarg() tracking, SEC-CSRF form checks, and JS/TS eval/DOM sink checks.',
          'Database Resilience: Added PRAGMA quick_check startup validation, non-destructive .corrupt.*.bak quarantine, and 1-click SQLite backup/restore.',
          'Website & SEO Architecture: Added SSR metadata/canonicals, XML sitemap, robots.txt, Schema.org structured data, 22 dedicated pages, and native SEO self-audit tools.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'v0.1.0 Release Notes', path: '/release-notes' },
      { label: 'Download v0.1.0', path: '/download' },
      { label: 'Founder: Ehtisham Ali Qadri', path: '/founder-ehtisham-ali-qadri' },
    ],
    ctaLabel: 'Read Release Notes',
    ctaPath: '/release-notes',
  },
  {
    id: 'release-notes',
    path: '/release-notes',
    navLabel: 'Release Notes',
    category: 'Downloads',
    title: 'v0.1.0 Release Notes | AJK CodeDoctor AI',
    description:
      'Detailed Windows x64 Desktop and PHP 8.2+ CLI release notes for AJK CodeDoctor AI v0.1.0, including packaging status, SHA-256 hashes, and known limits.',
    h1: 'AJK CodeDoctor AI v0.1.0 Release Notes',
    eyebrow: 'Official Release Notes · Developer By: Ehtisham Ali Qadri',
    lead: 'Complete breakdown of what ships in v0.1.0, verified packaging status, code-signing disclosure, and documented platform limitations.',
    directAnswer:
      'AJK CodeDoctor AI v0.1.0 delivers the standalone Windows x64 Electron Desktop application alongside the MIT-licensed PHP 8.2+ CLI & local web package, complete with SHA-256 checksums, SQLite backup/restore, and 13 analyzer categories.',
    primaryKeyword: 'AJK CodeDoctor AI v0.1.0 Release Notes',
    secondaryKeywords: ['Windows Desktop Release Notes', 'PHP CLI Release'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Highlights & Packaging Status',
        paragraphs: [
          'Version 0.1.0 separates the Windows x64 desktop packages (AJK-CodeDoctor-AI-Setup-0.1.0.exe, AJK-CodeDoctor-AI-Portable-0.1.0.exe, and AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip) from the PHP 8.2+ CLI source-code archive (AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip).',
          'NSIS and Inno Setup .exe installers are fully configured in electron-builder.yml, installer/ajk-codedoctor-ai.iss, and .github/workflows/windows-release.yml for Windows runners; unsigned builds display standard Windows SmartScreen warnings until signed via Authenticode.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Download Page & Checksums', path: '/download' },
      { label: 'Installation Guide', path: '/installation-guide' },
      { label: 'Changelog', path: '/changelog' },
    ],
    ctaLabel: 'Download Release v0.1.0',
    ctaPath: '/download',
  },
  {
    id: 'troubleshooting',
    path: '/troubleshooting',
    navLabel: 'Troubleshooting',
    category: 'Documentation',
    title: 'Troubleshooting & Known Limits | AJK CodeDoctor AI',
    description:
      'Resolve Windows SmartScreen prompts, ZIP Slip security rejections, SKIPPED php -l status, and SQLite recovery notices in AJK CodeDoctor AI.',
    h1: 'Troubleshooting & Known Limitations',
    eyebrow: 'Diagnostics Help · Honest Boundary Explanations',
    lead: 'Clear solutions for expected security guardrails, missing PHP CLI notices, Windows SmartScreen dialogs, and SQLite database recovery.',
    directAnswer:
      'Common AJK CodeDoctor AI questions include verifying SHA256SUMS.txt for unsigned Windows SmartScreen prompts, removing vendor/ or DOS-reserved names from rejected ZIPs, installing local PHP on PATH if php -l shows SKIPPED, and restoring .bak files after SQLite corruption quarantine.',
    primaryKeyword: 'AJK CodeDoctor AI Troubleshooting',
    secondaryKeywords: ['PHP -l SKIPPED', 'Windows SmartScreen unsigned app', 'ZIP Slip error'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.7',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Common Scenarios & Verified Resolutions',
        paragraphs: [
          'AJK CodeDoctor AI enforces strict safety defaults rather than silently bypassing errors:',
        ],
        bullets: [
          'Windows SmartScreen Prompt: Unsigned v0.1.0 portable builds do not carry an OV/EV Authenticode certificate. Always verify SHA256SUMS.txt rather than disabling Microsoft Defender.',
          'ZIP Archive Rejected: Remove ../ traversal, symlinks, Windows DOS names (CON.php, NUL.txt), case-colliding entries, or files exceeding your plan limit / server ceiling / 100:1 compression ratio; exclude vendor/, node_modules/, and .git/.',
          'Native php -l Shows SKIPPED: Lexical PHP syntax checks always run, while native Zend Engine php -l only executes when a php binary is present on PATH.',
          'SQLite Recovery Banner: Damaged history databases are safely moved to codedoctor.sqlite.corrupt.<timestamp>.bak; restore a previous snapshot via Backup/Restore DB.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Frequently Asked Questions', path: '/faq' },
      { label: 'Installation Guide', path: '/installation-guide' },
      { label: 'Documentation', path: '/documentation' },
    ],
    ctaLabel: 'Check FAQ',
    ctaPath: '/faq',
  },
  {
    id: 'contact',
    path: '/contact',
    navLabel: 'Contact',
    category: 'Company',
    title: 'Contact & Project Inquiries | AJK CodeDoctor AI',
    description:
      'Contact AJK CodeDoctor AI maintainer Ehtisham Ali Qadri regarding bug reports, open-source contributions, or private security vulnerability disclosures.',
    h1: 'Contact & Project Inquiries',
    eyebrow: 'Community Support · Security Advisories · Open-Source Inquiries',
    lead: 'Reach out regarding integration questions, documentation improvements, or responsible security disclosures for AJK CodeDoctor AI.',
    directAnswer:
      'For AJK CodeDoctor AI bug reports, feature discussions, or private security disclosures to founder Ehtisham Ali Qadri, use the local inquiry form below or the configured GitHub repository issue and security advisory channels.',
    primaryKeyword: 'Contact AJK CodeDoctor AI',
    secondaryKeywords: ['Contact Ehtisham Ali Qadri', 'AJK CodeDoctor AI support'],
    searchIntent: 'Navigational / Branded',
    schemaTypes: ['WebPage', 'Organization', 'BreadcrumbList'],
    sitemapPriority: '0.6',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Preferred Channels by Topic',
        paragraphs: [
          'Choose the safest channel based on your inquiry type:',
        ],
        bullets: [
          'Security Vulnerabilities: Report privately via GitHub Security Advisories or private maintainer contact per SECURITY.md. Never post live credentials or proprietary source code publicly.',
          'Bugs & Feature Requests: Open a reproducible report in the configured GitHub repository with your OS, PHP version, and redacted steps.',
          'Attribution & Media: Credit AJK CodeDoctor AI (Product) and Ehtisham Ali Qadri (Founder & Original Developer) accurately.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Security Disclosure Policy', path: '/security' },
      { label: 'Founder: Ehtisham Ali Qadri', path: '/founder-ehtisham-ali-qadri' },
      { label: 'About AJK CodeDoctor AI', path: '/about' },
    ],
    ctaLabel: 'View Security Policy',
    ctaPath: '/security',
  },
  {
    id: 'pricing',
    path: '/pricing',
    navLabel: 'Pricing',
    category: 'Product',
    title: 'Pricing & Subscription Plans | AJK CodeDoctor AI',
    description:
      'Compare Free Local Core, Starter Pro, Professional Studio, and Business plans with monthly and multi-year savings in AJK CodeDoctor AI.',
    h1: 'Transparent Plans & Multi-Year Subscriptions',
    eyebrow: 'Admin-Configured Packages · Monthly, 1–10 Year & Custom Durations',
    lead: 'Start free with full offline deterministic PHP & Laravel static analysis, or unlock higher project quotas and optional AI assistance with flexible monthly or multi-year billing.',
    directAnswer:
      'AJK CodeDoctor AI offers an administrator-managed free local tier alongside flexible monthly and multi-year paid packages supporting custom project quotas, upload ceilings, and optional AI code assistance.',
    primaryKeyword: 'AJK CodeDoctor AI pricing',
    secondaryKeywords: ['PHP analyzer subscription plans', 'Multi-year code analysis plan'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['WebPage', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.9',
    changefreq: 'weekly',
    sections: [
      {
        heading: 'Dynamic Server-Verified Packages',
        paragraphs: [
          'Package limits, pricing tiers, multi-year discounts, and promo coupons displayed below load live from the central backend database configured by the platform administrator.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Explore AI Features', path: '/ai-features' },
      { label: 'Create an Account', path: '/register' },
      { label: 'Refund Policy', path: '/refund-policy' },
    ],
    ctaLabel: 'Compare AI Features',
    ctaPath: '/ai-features',
  },
  {
    id: 'how-it-works',
    path: '/how-it-works',
    navLabel: 'How It Works',
    category: 'Product',
    title: 'How It Works — Code Scan Workflow | AJK CodeDoctor AI',
    description:
      'See how AJK CodeDoctor AI scans Core PHP, Laravel, and JS/TS projects locally, enforces safe upload quotas, and generates redacted diagnostic reports.',
    h1: 'How AJK CodeDoctor AI Analyzes Your Code',
    eyebrow: 'Deterministic Pipeline · Passive AST & Token Rules · Redacted Context',
    lead: 'Upload a ZIP archive, select a project folder on Windows Desktop, or connect your account to scan repositories safely in three transparent steps.',
    directAnswer:
      'AJK CodeDoctor AI parses project source files passively without code execution, runs up to 13 deterministic analyzers, redacts secrets before storage, and optionally sends minimal redacted snippets for authorized AI remediation help.',
    primaryKeyword: 'How AJK CodeDoctor AI works',
    secondaryKeywords: ['Static PHP scan workflow', 'Safe ZIP project code scan'],
    searchIntent: 'Informational',
    schemaTypes: ['TechArticle', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Step 1: Non-Executing Safe Ingestion & Quota Verification',
        paragraphs: [
          'Incoming archives pass ZIP Slip, symlink, DOS filename, nested archive, and compression bomb checks while honoring your active package storage and file limits.',
        ],
      },
      {
        heading: 'Step 2: 13-Category Static Diagnostics',
        paragraphs: [
          'Every project passes syntax, static bug, compatibility, Laravel, Composer, environment, database, security, permissions, deployment, quality, and error-handling checks with clear CONFIRMED vs HEURISTIC classification.',
        ],
      },
      {
        heading: 'Step 3: Redacted Reports & Optional Eligible AI Explanation',
        paragraphs: [
          'Review findings in SQLite history, export HTML/JSON/CSV reports, and request optional AI fix guidance when enabled on eligible subscription tiers.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'View Features', path: '/features' },
      { label: 'AI Features', path: '/ai-features' },
      { label: 'Pricing Plans', path: '/pricing' },
    ],
    ctaLabel: 'View Pricing Plans',
    ctaPath: '/pricing',
  },
  {
    id: 'ai-features',
    path: '/ai-features',
    navLabel: 'AI Features',
    category: 'Capabilities',
    title: 'AI Code Explanation & Fix Guidance | AJK CodeDoctor AI',
    description:
      'Learn how optional server-managed AI assistance explains static findings and suggests secure PHP/Laravel fixes only on eligible plans with secret redaction.',
    h1: 'Modular AI Code Assistance (Eligible Plans)',
    eyebrow: 'Optional Add-On · Redacted Prompts · Strict Admin Key Isolation',
    lead: 'Core static scanning works 100% deterministically offline. When enabled by your administrator and active subscription tier, AI assistance helps developers understand findings and draft safer code fixes.',
    directAnswer:
      'AJK CodeDoctor AI isolates API keys strictly on the backend server, redacts secrets before any prompt leaves the host, and restricts AI issue explanation and fix guidance to eligible paid subscriptions when an AI provider is enabled.',
    primaryKeyword: 'AI code issue explanation',
    secondaryKeywords: ['PHP AI fix suggestion', 'Laravel AI debugging assistant'],
    searchIntent: 'Commercial Investigation',
    schemaTypes: ['WebPage', 'SoftwareApplication', 'BreadcrumbList'],
    sitemapPriority: '0.8',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Zero Secret Exposure & Truthful Fallbacks',
        paragraphs: [
          'Provider API keys remain encrypted at rest on the server and are never bundled into web JS or Electron Desktop binaries. When AI is disabled, unconfigured, or outside your plan quota, the application states so transparently without fabricating answers.',
        ],
        bullets: [
          'Issue Explanation: Clarifies runtime failure modes and false-positive verification steps.',
          'Fix Suggestion: Drafts parameterized SQL, escaped Blade/HTML, or safer PHP error-handling code.',
          'Refactoring Guidance: Highlights structural improvements without modifying source files automatically.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Pricing Plans', path: '/pricing' },
      { label: 'How It Works', path: '/how-it-works' },
      { label: 'Privacy Policy', path: '/privacy-policy' },
    ],
    ctaLabel: 'See Plans with AI Access',
    ctaPath: '/pricing',
  },
  {
    id: 'terms',
    path: '/terms-of-service',
    navLabel: 'Terms',
    category: 'Documentation',
    title: 'Terms of Service | AJK CodeDoctor AI',
    description:
      'Terms of Service governing AJK CodeDoctor AI software usage, subscription billing, fair upload limits, acceptable code scanning, and MIT core licensing.',
    h1: 'Terms of Service',
    eyebrow: 'Platform Terms · Accounts, Subscriptions & Acceptable Use',
    lead: 'These terms outline responsible use of the AJK CodeDoctor AI web platform, desktop client integration, subscription tiers, and open-source core scanner.',
    directAnswer:
      'AJK CodeDoctor AI open-source static analysis components remain licensed under MIT, while hosted workspace accounts, subscription quotas, and AI API access follow active plan limits and acceptable security conduct.',
    primaryKeyword: 'AJK CodeDoctor AI Terms of Service',
    secondaryKeywords: ['CodeDoctor SaaS terms', 'Subscription acceptable use policy'],
    searchIntent: 'Informational',
    schemaTypes: ['WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.5',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Account Responsibilities & Fair Quotas',
        paragraphs: [
          'Users agree to scan only codebases they own or have authorization to inspect, respect active package storage and daily scan limits, and avoid attempting archive bombs or unauthorized access to administrative APIs.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Privacy Policy', path: '/privacy-policy' },
      { label: 'Refund Policy', path: '/refund-policy' },
      { label: 'Contact', path: '/contact' },
    ],
    ctaLabel: 'Read Privacy Policy',
    ctaPath: '/privacy-policy',
  },
  {
    id: 'refund',
    path: '/refund-policy',
    navLabel: 'Refund Policy',
    category: 'Documentation',
    title: 'Subscription & Refund Policy | AJK CodeDoctor AI',
    description:
      'Clear policy for subscription cancellations, multi-year billing renewals, manual bank transfer verifications, and admin-reviewed refunds on AJK CodeDoctor AI.',
    h1: 'Subscription & Refund Policy',
    eyebrow: 'Billing Transparency · Cancellations, Bank Transfers & Refunds',
    lead: 'Understand how monthly and multi-year subscriptions renew, how scheduled cancellations preserve remaining term access, and how administrator refund requests are handled.',
    directAnswer:
      'Cancelled AJK CodeDoctor AI subscriptions remain active through the end of the paid period without further renewal charges, and verified refund requests are processed strictly by the platform administrator with recorded audit history.',
    primaryKeyword: 'AJK CodeDoctor AI Refund Policy',
    secondaryKeywords: ['SaaS subscription cancellation', 'Multi-year plan refund policy'],
    searchIntent: 'Informational',
    schemaTypes: ['WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.5',
    changefreq: 'monthly',
    sections: [
      {
        heading: 'Cancellation & Verification Principles',
        paragraphs: [
          'Paid subscriptions only activate upon server-verified webhook confirmation or administrator approval of manual bank transfer references. Cancelling stops future renewals while retaining plan entitlements until your current expiration timestamp.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Terms of Service', path: '/terms-of-service' },
      { label: 'Pricing & Plans', path: '/pricing' },
      { label: 'Contact Support', path: '/contact' },
    ],
    ctaLabel: 'View Pricing Plans',
    ctaPath: '/pricing',
  },
  {
    id: 'login',
    path: '/login',
    navLabel: 'Login',
    category: 'Company',
    title: 'Sign In — Account Portal | AJK CodeDoctor AI',
    description:
      'Sign in to your AJK CodeDoctor AI account to manage subscriptions, scan quotas, uploaded project history, billing invoices, and desktop app synchronization.',
    h1: 'Sign In to AJK CodeDoctor AI',
    eyebrow: 'Unified Account Access · Web & Desktop Ecosystem',
    lead: 'Access your diagnostic workspace, active subscription tier, download permissions, and usage metrics with your registered email and password.',
    directAnswer:
      'Sign in to AJK CodeDoctor AI to access your user dashboard, subscription management, uploaded project limits, invoices, and eligible AI code assistance.',
    primaryKeyword: 'AJK CodeDoctor AI Login',
    secondaryKeywords: ['CodeDoctor account sign in'],
    searchIntent: 'Navigational / Branded',
    schemaTypes: ['WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.3',
    changefreq: 'monthly',
    excludeFromSitemap: true,
    sections: [
      {
        heading: 'Account Security',
        paragraphs: [
          'Passwords are hashed server-side using salted scrypt and sessions honor administrator-configured expiration and lockout protections.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Create an Account', path: '/register' },
      { label: 'View Pricing', path: '/pricing' },
    ],
    ctaLabel: 'Create New Account',
    ctaPath: '/register',
  },
  {
    id: 'register',
    path: '/register',
    navLabel: 'Register',
    category: 'Company',
    title: 'Create Account | AJK CodeDoctor AI SaaS Platform',
    description:
      'Register a free AJK CodeDoctor AI account to track project scans, view quota usage, unlock desktop sync, and upgrade to multi-year or AI-enabled plans.',
    h1: 'Create Your AJK CodeDoctor AI Account',
    eyebrow: 'Free Starting Plan · Instant Dashboard & Quota Tracking',
    lead: 'Register in seconds when enabled by the administrator to access persistent workspace tracking, release downloads, and subscription upgrades.',
    directAnswer:
      'Registering on AJK CodeDoctor AI provisions a user account on the free starting tier with instant dashboard access, usage tracking, and optional upgrades.',
    primaryKeyword: 'Register AJK CodeDoctor AI',
    secondaryKeywords: ['Create CodeDoctor account'],
    searchIntent: 'Transactional / Download',
    schemaTypes: ['WebPage', 'BreadcrumbList'],
    sitemapPriority: '0.4',
    changefreq: 'monthly',
    excludeFromSitemap: true,
    sections: [
      {
        heading: 'What Your Account Unlocks',
        paragraphs: [
          'Track uploaded projects, monitor real storage and daily scan usage against active package limits, manage billing invoices, and link the Windows desktop client.',
        ],
      },
    ],
    relatedLinks: [
      { label: 'Already have an account? Sign In', path: '/login' },
      { label: 'Compare Plans', path: '/pricing' },
    ],
    ctaLabel: 'Sign In Instead',
    ctaPath: '/login',
  },
];

export const PUBLIC_PAGE_BY_PATH = new Map<string, PublicPageSpec>(
  PUBLIC_PAGES.map((p) => [p.path, p])
);

export const DEFAULT_SEO_REDIRECTS: { source_path: string; target_path: string; status_code: 301 | 302 }[] = [
  { source_path: '/founder', target_path: '/founder-ehtisham-ali-qadri', status_code: 301 },
  { source_path: '/ehtisham-ali-qadri', target_path: '/founder-ehtisham-ali-qadri', status_code: 301 },
  { source_path: '/php', target_path: '/php-code-analysis', status_code: 301 },
  { source_path: '/laravel', target_path: '/laravel-code-analysis', status_code: 301 },
  { source_path: '/docs', target_path: '/documentation', status_code: 301 },
  { source_path: '/install', target_path: '/installation-guide', status_code: 301 },
  { source_path: '/privacy', target_path: '/privacy-policy', status_code: 301 },
  { source_path: '/about-ajk-codedoctor-ai', target_path: '/about', status_code: 301 },
  { source_path: '/downloads', target_path: '/download', status_code: 301 },
];

export function normalizePublicPath(rawPath: string): string {
  const clean = (rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!clean || clean === '/') return '/';
  const collapsed = clean.replace(/\/+$/, '').replace(/\/{2,}/g, '/');
  return collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
}

export function isPrivateWorkbenchPath(rawPath: string): boolean {
  const p = normalizePublicPath(rawPath);
  return p === '/workbench' || p.startsWith('/workbench/') || p.startsWith('/api/');
}
