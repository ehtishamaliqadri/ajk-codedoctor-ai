<?php
/**
 * AJK CodeDoctor AI — Shared Hosting Entry Point (index.php)
 * Serves compiled React SPA assets with route-specific SEO meta tags,
 * clean 404 detection for retired admin paths, and automatic redirect to /installation/
 * if the database is not yet configured.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

$configFile = __DIR__ . '/config/app.php';
$reqPath = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';

if (!is_file($configFile) && !str_starts_with($reqPath, '/installation')) {
    header('Location: /installation/');
    exit;
}

$distHtml = __DIR__ . '/index.html';
if (!is_file($distHtml)) {
    http_response_code(503);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html><head><title>AJK CodeDoctor AI — Setup Required</title></head><body style="font-family:sans-serif;padding:2rem"><h1>AJK CodeDoctor AI</h1><p>Compiled frontend bundle (<code>index.html</code>) is missing. Please extract the complete cPanel hosting ZIP into <code>public_html</code>.</p></body></html>';
    exit;
}

$html = (string) file_get_contents($distHtml);

// Inject dynamic SEO description when MySQL is configured
if (is_file($configFile)) {
    try {
        require_once __DIR__ . '/api/bootstrap.php';
        $row = ajk_query_one('SELECT payload_json FROM seo_settings WHERE id = 1 LIMIT 1');
        if ($row && !empty($row['payload_json'])) {
            $seo = json_decode((string) $row['payload_json'], true);
            if (is_array($seo)) {
                $desc = htmlspecialchars((string) ($seo['default_description'] ?? ''), ENT_QUOTES, 'UTF-8');
                if ($desc !== '') {
                    $html = preg_replace('/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i', '<meta name="description" content="' . $desc . '" />', $html) ?? $html;
                }
            }
        }
    } catch (Throwable) {
        // Fallback cleanly to compiled index.html
    }
}

$robotsMeta = null;
if (str_starts_with($reqPath, '/workbench') || str_starts_with($reqPath, '/admin-control-center')) {
    $robotsMeta = 'noindex, nofollow';
} elseif ($reqPath === '/login' || $reqPath === '/register') {
    $robotsMeta = 'noindex, follow';
}

if ($robotsMeta !== null) {
    $html = preg_replace('/<meta\s+name=["\']robots["\'][^>]*>\s*/i', '', $html) ?? $html;
    $html = str_replace('</head>', '<meta name="robots" content="' . $robotsMeta . '" /></head>', $html);
}

header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
echo $html;
