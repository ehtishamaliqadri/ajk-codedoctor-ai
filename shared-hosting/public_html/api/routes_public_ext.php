<?php
/**
 * AJK CodeDoctor AI — Shared Hosting PHP 8.2+ Extended Public, Account, Scan & Website SEO Routes
 * Implements real MySQL/PDO operations, HMAC webhook verification, official Moz/Ahrefs/Majestic
 * authority API calls with TTL caching, live backlink verification, report generation,
 * pricing/coupon checkout math, and strict ownership/entitlement enforcement.
 * Zero placeholder 501 stubs. Zero fabricated metrics.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

// ---------------------------------------------------------------------------
// Shared Helpers (guarded with function_exists for safe re-inclusion)
// ---------------------------------------------------------------------------
if (!function_exists('ajk_ext_safe_provider_url')) {
    function ajk_ext_safe_provider_url(string $url): bool
    {
        $parts = parse_url(trim($url));
        if (!$parts || empty($parts['scheme']) || empty($parts['host'])) return false;
        $scheme = strtolower((string) $parts['scheme']);
        if ($scheme !== 'https' && $scheme !== 'http') return false;
        $host = strtolower((string) $parts['host']);
        if ($host === 'localhost' || $host === '127.0.0.1' || $host === '::1' || $host === '0.0.0.0' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) return false;
        if (preg_match('/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/', $host)) return false;
        return true;
    }
}

if (!function_exists('ajk_ext_authority_defaults')) {
    /** @return array<string, array<string, mixed>> */
    function ajk_ext_authority_defaults(): array
    {
        return [
            'moz' => [
                'provider_key' => 'moz',
                'display_name' => 'Moz Links API v2',
                'base_url' => 'https://lsapi.seomoz.com/v2/url_metrics',
                'use_free_endpoint' => false,
                'cache_ttl_hours' => 72,
                'daily_limit' => 50,
                'pricing_note' => 'Requires a Moz API token (paid/quota-metered plan).',
                'docs_url' => 'https://moz.com/help/links-api/making-calls/url-metrics',
                'attribution_note' => 'DA, PA, and Spam Score are proprietary Moz metrics (not Google metrics).',
            ],
            'ahrefs' => [
                'provider_key' => 'ahrefs',
                'display_name' => 'Ahrefs API v3',
                'base_url' => 'https://api.ahrefs.com/v3/public/domain-rating-free',
                'use_free_endpoint' => true,
                'cache_ttl_hours' => 72,
                'daily_limit' => 100,
                'pricing_note' => 'Free public DR endpoint requires a free Ahrefs API v3 key & attribution. Paid Site Explorer requires Lite+ plan.',
                'docs_url' => 'https://docs.ahrefs.com/docs/api/reference/introduction',
                'attribution_note' => 'Domain Rating by Ahrefs (https://ahrefs.com/).',
            ],
            'majestic' => [
                'provider_key' => 'majestic',
                'display_name' => 'Majestic API',
                'base_url' => 'https://api.majestic.com/api/json',
                'use_free_endpoint' => false,
                'cache_ttl_hours' => 72,
                'daily_limit' => 50,
                'pricing_note' => 'Requires a paid Majestic API key; GetIndexItemInfo consumes Index Item Units.',
                'docs_url' => 'https://developer-support.majestic.com/',
                'attribution_note' => 'Trust Flow (TF) and Citation Flow (CF) are proprietary Majestic metrics (not Google metrics).',
            ],
        ];
    }
}

if (!function_exists('ajk_ext_fetch_authority_provider')) {
    /** @return array<string, mixed> */
    function ajk_ext_fetch_authority_provider(array $cfg, string $domain): array
    {
        $key = (string) $cfg['provider_key'];
        $name = (string) $cfg['display_name'];
        $attr = (string) $cfg['attribution_note'];
        $endpoint = trim((string) $cfg['base_url']);
        $apiKey = trim((string) ($cfg['api_key'] ?? ''));
        $now = ajk_now();

        $specMap = [
            'moz' => [
                ['key' => 'moz_domain_authority', 'label' => 'Domain Authority (DA)'],
                ['key' => 'moz_page_authority', 'label' => 'Page Authority (PA)'],
                ['key' => 'moz_spam_score', 'label' => 'Spam Score'],
                ['key' => 'moz_linking_root_domains', 'label' => 'Linking Root Domains'],
                ['key' => 'moz_external_links', 'label' => 'External Links'],
            ],
            'ahrefs' => !empty($cfg['use_free_endpoint'])
                ? [['key' => 'ahrefs_domain_rating', 'label' => 'Domain Rating (DR)']]
                : [['key' => 'ahrefs_domain_rating', 'label' => 'Domain Rating (DR)'], ['key' => 'ahrefs_rank', 'label' => 'Ahrefs Rank']],
            'majestic' => [
                ['key' => 'majestic_trust_flow', 'label' => 'Trust Flow (TF)'],
                ['key' => 'majestic_citation_flow', 'label' => 'Citation Flow (CF)'],
                ['key' => 'majestic_ref_domains', 'label' => 'Referring Domains'],
                ['key' => 'majestic_ext_backlinks', 'label' => 'External Backlinks'],
                ['key' => 'majestic_topical_trust', 'label' => 'Topical Trust Flow'],
            ],
        ];
        $specs = $specMap[$key] ?? [];
        $makeEmpty = static function (string $status, string $msg, ?int $http = null) use ($key, $name, $domain, $endpoint, $now, $attr, $specs): array {
            $metrics = array_map(static fn (array $m) => [
                'provider' => $key, 'provider_name' => $name, 'metric_key' => $m['key'], 'metric_label' => $m['label'],
                'value' => null, 'status' => $status, 'target' => $domain, 'retrieved_at' => $now, 'attribution' => $attr, 'limitation' => $msg,
            ], $specs);
            return [
                'provider' => $key, 'provider_name' => $name, 'status' => $status, 'target' => $domain,
                'endpoint_used' => $endpoint, 'retrieved_at' => $now, 'cached' => false, 'http_status' => $http,
                'error_message' => $msg, 'attribution' => $attr, 'metrics' => $metrics,
            ];
        };

        if (empty($cfg['enabled'])) return $makeEmpty('disabled', "{$name} is disabled by the administrator.");
        if ($apiKey === '') return $makeEmpty('not_configured', "No API key configured for {$name}.");
        if (!ajk_ext_safe_provider_url($endpoint)) return $makeEmpty('error', 'Provider endpoint blocked by URL safety policy.');

        if ($key === 'moz') {
            $resp = ajk_safe_http_request('POST', $endpoint, ['Content-Type' => 'application/json', 'x-moz-token' => $apiKey], json_encode(['targets' => [$domain]]), 10, 262144);
        } elseif ($key === 'ahrefs') {
            $sep = str_contains($endpoint, '?') ? '&' : '?';
            $url = $endpoint . $sep . 'target=' . rawurlencode($domain);
            if (empty($cfg['use_free_endpoint']) && !str_contains($url, 'date=')) {
                $url .= '&date=' . gmdate('Y-m-d');
            }
            $resp = ajk_safe_http_request('GET', $url, ['Accept' => 'application/json', 'Authorization' => 'Bearer ' . $apiKey], null, 10, 262144);
        } else {
            $sep = str_contains($endpoint, '?') ? '&' : '?';
            $url = $endpoint . $sep . http_build_query(['app_api_key' => $apiKey, 'cmd' => 'GetIndexItemInfo', 'items' => '1', 'item0' => $domain, 'datasource' => 'fresh']);
            $resp = ajk_safe_http_request('GET', $url, ['Accept' => 'application/json'], null, 10, 262144);
        }

        if (!$resp['ok']) return $makeEmpty('error', (string) ($resp['error'] ?? 'HTTP request failed.'), $resp['status'] ?: null);
        if ($resp['status'] === 401 || $resp['status'] === 403) return $makeEmpty('auth_error', "HTTP {$resp['status']} authentication error from {$name}.", $resp['status']);
        if ($resp['status'] === 429) return $makeEmpty('rate_limited', "HTTP 429 rate limit reached for {$name}.", 429);
        if ($resp['status'] >= 400) return $makeEmpty('error', "HTTP {$resp['status']} error from {$name}.", $resp['status']);

        $json = json_decode((string) $resp['body'], true);
        if (!is_array($json)) return $makeEmpty('error', "Invalid JSON returned by {$name}.", $resp['status']);

        $metrics = [];
        if ($key === 'moz') {
            $row = $json['results'][0] ?? null;
            if (!is_array($row)) return $makeEmpty('error', 'Moz returned no url_metrics row.', $resp['status']);
            $map = [
                ['moz_domain_authority', 'Domain Authority (DA)', $row['domain_authority'] ?? null],
                ['moz_page_authority', 'Page Authority (PA)', $row['page_authority'] ?? null],
                ['moz_spam_score', 'Spam Score', $row['spam_score'] ?? null],
                ['moz_linking_root_domains', 'Linking Root Domains', $row['root_domains_to_root_domain'] ?? null],
                ['moz_external_links', 'External Links', $row['external_pages_to_root_domain'] ?? null],
            ];
            foreach ($map as [$mk, $ml, $val]) {
                $metrics[] = ['provider' => 'moz', 'provider_name' => $name, 'metric_key' => $mk, 'metric_label' => $ml, 'value' => is_numeric($val) ? (float) $val : null, 'status' => is_numeric($val) ? 'available' : 'error', 'target' => $domain, 'retrieved_at' => $now, 'attribution' => $attr, 'limitation' => 'Official Moz Links API v2 metric.'];
            }
        } elseif ($key === 'ahrefs') {
            $dr = is_numeric($json['domain_rating'] ?? null) ? (float) $json['domain_rating'] : (is_array($json['domain_rating'] ?? null) && is_numeric($json['domain_rating']['domain_rating'] ?? null) ? (float) $json['domain_rating']['domain_rating'] : null);
            $metrics[] = ['provider' => 'ahrefs', 'provider_name' => $name, 'metric_key' => 'ahrefs_domain_rating', 'metric_label' => 'Domain Rating (DR)', 'value' => $dr, 'status' => $dr !== null ? 'available' : 'error', 'target' => $domain, 'retrieved_at' => $now, 'attribution' => $attr, 'limitation' => !empty($cfg['use_free_endpoint']) ? 'Ahrefs free public endpoint (attribution required).' : 'Ahrefs paid Site Explorer API v3.'];
            if (empty($cfg['use_free_endpoint'])) {
                $rk = is_array($json['domain_rating'] ?? null) && is_numeric($json['domain_rating']['ahrefs_rank'] ?? null) ? (int) $json['domain_rating']['ahrefs_rank'] : null;
                $metrics[] = ['provider' => 'ahrefs', 'provider_name' => $name, 'metric_key' => 'ahrefs_rank', 'metric_label' => 'Ahrefs Rank', 'value' => $rk, 'status' => $rk !== null ? 'available' : 'error', 'target' => $domain, 'retrieved_at' => $now, 'attribution' => $attr, 'limitation' => 'Paid Site Explorer API v3 metric.'];
            }
        } else {
            if (($json['Code'] ?? 'OK') !== 'OK') {
                $code = (string) ($json['Code'] ?? 'ERROR');
                $st = preg_match('/key|auth|denied/i', $code) ? 'auth_error' : 'error';
                return $makeEmpty($st, "Majestic API {$code}: " . (string) ($json['ErrorMessage'] ?? ''), $resp['status']);
            }
            $row = $json['DataTables']['Results']['Data'][0] ?? null;
            if (!is_array($row)) return $makeEmpty('error', 'Majestic returned no data row.', $resp['status']);
            $topic = !empty($row['TopicalTrustFlow_Topic_0']) ? ((string) $row['TopicalTrustFlow_Topic_0'] . ' (' . (string) ($row['TopicalTrustFlow_Value_0'] ?? 0) . ')') : null;
            $map = [
                ['majestic_trust_flow', 'Trust Flow (TF)', is_numeric($row['TrustFlow'] ?? null) ? (float) $row['TrustFlow'] : null],
                ['majestic_citation_flow', 'Citation Flow (CF)', is_numeric($row['CitationFlow'] ?? null) ? (float) $row['CitationFlow'] : null],
                ['majestic_ref_domains', 'Referring Domains', is_numeric($row['RefDomains'] ?? null) ? (int) $row['RefDomains'] : null],
                ['majestic_ext_backlinks', 'External Backlinks', is_numeric($row['ExtBackLinks'] ?? null) ? (int) $row['ExtBackLinks'] : null],
                ['majestic_topical_trust', 'Topical Trust Flow', $topic],
            ];
            foreach ($map as [$mk, $ml, $val]) {
                $metrics[] = ['provider' => 'majestic', 'provider_name' => $name, 'metric_key' => $mk, 'metric_label' => $ml, 'value' => $val, 'status' => $val !== null ? 'available' : 'error', 'target' => $domain, 'retrieved_at' => $now, 'attribution' => $attr, 'limitation' => 'Official Majestic API GetIndexItemInfo metric.'];
            }
        }

        return [
            'provider' => $key, 'provider_name' => $name, 'status' => 'available', 'target' => $domain,
            'endpoint_used' => $endpoint, 'retrieved_at' => $now, 'cached' => false, 'http_status' => $resp['status'],
            'attribution' => $attr, 'metrics' => $metrics,
        ];
    }
}

if (!function_exists('ajk_ext_compute_pricing')) {
    /** @return array<string, mixed> */
    function ajk_ext_compute_pricing(string $planId, string $durationId, ?string $couponCode, ?string $userId = null): array
    {
        $row = ajk_query_one('SELECT * FROM plan_duration_pricing WHERE plan_id = ? AND duration_id = ? LIMIT 1', [$planId, $durationId]);
        if (!$row || empty($row['is_available'])) {
            return ['ok' => false, 'error' => 'Selected plan duration is not available.'];
        }
        $baseCents = max(0, (int) ($row['base_price_cents'] ?? 0));
        $planDiscCents = 0;
        $dType = (string) ($row['discount_type'] ?? 'none');
        $dVal = (float) ($row['discount_value'] ?? 0);
        if ($dType === 'percent' && $dVal > 0) $planDiscCents = (int) round($baseCents * min(100.0, $dVal) / 100.0);
        elseif ($dType === 'fixed' && $dVal > 0) $planDiscCents = (int) round($dVal * 100);
        $afterPlan = max(0, $baseCents - $planDiscCents);

        $couponDiscCents = 0;
        $appliedCoupon = null;
        $code = strtoupper(trim((string) $couponCode));
        if ($code !== '') {
            $cpn = ajk_query_one('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1 LIMIT 1', [$code]);
            if (!$cpn) return ['ok' => false, 'error' => 'Invalid or inactive coupon code.'];
            if (!empty($cpn['expires_at']) && strtotime((string) $cpn['expires_at']) < time()) return ['ok' => false, 'error' => 'Coupon has expired.'];
            if ($cpn['max_redemptions'] !== null && (int) $cpn['redemptions_count'] >= (int) $cpn['max_redemptions']) return ['ok' => false, 'error' => 'Coupon redemption limit reached.'];
            if ((int) ($cpn['min_purchase_cents'] ?? 0) > $afterPlan) return ['ok' => false, 'error' => 'Order does not meet minimum purchase for this coupon.'];
            if ($userId && $cpn['per_user_limit'] !== null) {
                $used = (int) (ajk_query_one('SELECT COUNT(*) AS c FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?', [(string) $cpn['id'], $userId])['c'] ?? 0);
                if ($used >= (int) $cpn['per_user_limit']) return ['ok' => false, 'error' => 'You have already reached the usage limit for this coupon.'];
            }
            $ct = (string) ($cpn['discount_type'] ?? 'percent');
            $cv = (float) ($cpn['discount_value'] ?? 0);
            if ($ct === 'percent') $couponDiscCents = (int) round($afterPlan * min(100.0, $cv) / 100.0);
            else $couponDiscCents = (int) round($cv * 100);
            if ($cpn['max_discount_cents'] !== null) $couponDiscCents = min($couponDiscCents, (int) $cpn['max_discount_cents']);
            $couponDiscCents = min($afterPlan, max(0, $couponDiscCents));
            $appliedCoupon = ['id' => $cpn['id'], 'code' => $cpn['code'], 'discount_type' => $ct, 'discount_value' => $cv];
        }
        $finalCents = max(0, $afterPlan - $couponDiscCents);
        return [
            'ok' => true,
            'base_amount_cents' => $baseCents,
            'plan_discount_cents' => $planDiscCents,
            'coupon_discount_cents' => $couponDiscCents,
            'discount_amount_cents' => $planDiscCents + $couponDiscCents,
            'final_amount_cents' => $finalCents,
            'coupon' => $appliedCoupon,
        ];
    }
}

// ---------------------------------------------------------------------------
// 1. Public Branding, Desktop Update Check, Standards, Pricing Preview, Releases
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/branding/public') {
    $meta = ajk_query_one("SELECT * FROM branding_meta WHERE id = 'default' LIMIT 1") ?: [];
    $slotRows = ajk_query_all('SELECT slot_key, mime_type, data_url FROM branding_settings');
    $slots = [];
    foreach ($slotRows as $sr) {
        $slots[(string) $sr['slot_key']] = ['mime_type' => (string) $sr['mime_type'], 'data_url' => (string) $sr['data_url']];
    }
    ajk_json([
        'brand_name' => (string) ($meta['brand_name'] ?? 'AJK CodeDoctor AI'),
        'tagline' => (string) ($meta['tagline'] ?? 'Intelligent Code Analysis & SEO Platform'),
        'footer_copyright' => (string) ($meta['footer_copyright'] ?? '© 2026 AJK CodeDoctor AI. All Rights Reserved.'),
        'primary_accent_hex' => (string) ($meta['primary_accent_hex'] ?? '#2563EB'),
        'slots' => empty($slots) ? new stdClass() : $slots,
    ]);
}

if ($method === 'GET' && preg_match('#^/api/branding/asset/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $row = ajk_query_one('SELECT mime_type, data_url FROM branding_settings WHERE slot_key = ? LIMIT 1', [$m[1]]);
    if (!$row || empty($row['data_url'])) ajk_json(['error' => 'Branding asset not found.'], 404);
    $dataUrl = (string) $row['data_url'];
    if (preg_match('#^data:([^;]+);base64,(.+)$#s', $dataUrl, $dm)) {
        $mime = preg_match('/^image\/(png|jpeg|jpg|webp|x-icon|gif)$/i', $dm[1]) ? $dm[1] : 'application/octet-stream';
        $bin = base64_decode($dm[2], true);
        if ($bin !== false) {
            header('Content-Type: ' . $mime);
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: public, max-age=3600');
            echo $bin;
            exit;
        }
    }
    ajk_json(['error' => 'Invalid branding asset format.'], 404);
}

if ($method === 'GET' && $path === '/api/v1/desktop/update-check') {
    $sys = ajk_system_settings();
    $currentVer = trim((string) ($_GET['version'] ?? '0.0.0'));
    $channel = trim((string) ($_GET['channel'] ?? 'stable'));
    $rel = !empty($sys['downloads_enabled'])
        ? ajk_query_one('SELECT * FROM software_releases WHERE published = 1 AND archived = 0 AND channel = ? ORDER BY is_latest DESC, created_at DESC LIMIT 1', [$channel])
        : null;
    $formatted = $rel ? ajk_format_release_row($rel) : null;
    $hasUpdate = $formatted && version_compare((string) $formatted['version'], $currentVer, '>');
    ajk_json([
        'desktop_auth_enabled' => !empty($sys['desktop_auth_enabled']),
        'downloads_enabled' => !empty($sys['downloads_enabled']),
        'current_version' => $currentVer,
        'latest_version' => $formatted ? (string) $formatted['version'] : $currentVer,
        'update_available' => (bool) $hasUpdate,
        'latest_release' => $formatted,
        'release' => $formatted,
        'authenticated' => ajk_current_user() !== null,
    ]);
}

if ($method === 'GET' && $path === '/api/v1/seo-intel/standards') {
    ajk_json([
        'standards' => [
            ['id' => 'TECH-001', 'discipline' => 'technical', 'title' => 'HTTPS & Canonical Consistency', 'reference' => 'Google Search Central'],
            ['id' => 'TECH-006', 'discipline' => 'technical', 'title' => 'Title & Meta Description Presence', 'reference' => 'Google Search Central'],
            ['id' => 'TECH-015', 'discipline' => 'technical', 'title' => 'Orphan Sitemap Page Indicator', 'reference' => 'XML Sitemaps Protocol'],
            ['id' => 'SCHEMA-001', 'discipline' => 'schema', 'title' => 'JSON-LD Structured Data Validation', 'reference' => 'Schema.org'],
            ['id' => 'PERF-001', 'discipline' => 'performance', 'title' => 'Server Response Time (TTFB)', 'reference' => 'Web.dev Core Web Vitals'],
            ['id' => 'AEO-001', 'discipline' => 'aeo', 'title' => 'Answer-Ready Heading & Summary Structure', 'reference' => 'Google AI Features Guidance'],
            ['id' => 'GEO-001', 'discipline' => 'geo', 'title' => 'Entity Identity & E-E-A-T Signals', 'reference' => 'Google Search Quality Rater Guidelines'],
        ],
        'attribution' => 'Developer By: Ehtisham Ali Qadri — © 2026 AJK CodeDoctor AI. All Rights Reserved.',
    ]);
}

if ($method === 'POST' && $path === '/api/v1/pricing/preview') {
    $b = ajk_json_body();
    $planId = trim((string) ($b['plan_id'] ?? ''));
    $durId = trim((string) ($b['duration_id'] ?? ''));
    $u = ajk_current_user();
    $res = ajk_ext_compute_pricing($planId, $durId, isset($b['coupon_code']) ? (string) $b['coupon_code'] : null, $u ? (string) $u['id'] : null);
    if (!$res['ok']) ajk_json(['error' => $res['error']], 400);
    ajk_json($res);
}

if (in_array($method, ['GET', 'HEAD'], true) && $path === '/api/download-release') {
    ajk_release_download_rate_check();
    $sys = ajk_system_settings();
    if (empty($sys['downloads_enabled'])) ajk_json(['error' => 'Downloads are currently disabled by the administrator.'], 403);
    $archiveName = 'AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip';
    $fullPath = AJK_STORAGE_DIR . '/downloads/' . $archiveName;
    if (!is_file($fullPath) || (int) @filesize($fullPath) <= 0) {
        ajk_json(['error' => 'PHP CLI source archive file not found on server storage.'], 404);
    }
    $u = ajk_current_user();
    $rel = ajk_query_one('SELECT id FROM software_releases WHERE published = 1 AND archived = 0 ORDER BY is_latest DESC, created_at DESC LIMIT 1');
    $size = (int) filesize($fullPath);
    $sha = hash_file('sha256', $fullPath) ?: '';
    header('Content-Type: application/zip');
    header('Content-Length: ' . $size);
    header('Content-Disposition: attachment; filename="' . $archiveName . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header('Accept-Ranges: bytes');
    header('X-Artifact-Kind: php-cli-source');
    header('X-Artifact-SHA256: ' . $sha);
    if ($method === 'HEAD') {
        http_response_code(200);
        exit;
    }
    ajk_exec(
        'INSERT INTO software_download_logs (id, release_id, artifact_type, user_id, ip_address, client_type, os_platform, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('dlog'), $rel ? (string) $rel['id'] : 'php_cli_source_v0_1_0', 'php_cli_source', $u ? (string) $u['id'] : null, substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64), 'web', 'cross-platform', 'success', '', ajk_now()]
    );
    readfile($fullPath);
    exit;
}

if (in_array($method, ['GET', 'HEAD'], true) && $path === '/api/download/php-cli') {
    ajk_release_download_rate_check();
    $sys = ajk_system_settings();
    if (empty($sys['downloads_enabled'])) ajk_json(['error' => 'Downloads are currently disabled by the administrator.'], 403);
    $archiveName = 'AJK-CodeDoctor-AI-PHP-CLI-0.1.0.zip';
    $fullPath = AJK_STORAGE_DIR . '/downloads/' . $archiveName;
    if (!is_file($fullPath) || (int) @filesize($fullPath) <= 0) {
        $fallback = AJK_STORAGE_DIR . '/downloads/AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip';
        if (is_file($fallback) && (int) @filesize($fallback) > 0) $fullPath = $fallback;
        else ajk_json(['error' => 'PHP CLI package archive not found on server storage.'], 404);
    }
    $u = ajk_current_user();
    $rel = ajk_query_one('SELECT id FROM software_releases WHERE published = 1 AND archived = 0 ORDER BY is_latest DESC, created_at DESC LIMIT 1');
    $size = (int) filesize($fullPath);
    $sha = hash_file('sha256', $fullPath) ?: '';
    header('Content-Type: application/zip');
    header('Content-Length: ' . $size);
    header('Content-Disposition: attachment; filename="' . $archiveName . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header('Accept-Ranges: bytes');
    header('X-Artifact-Kind: php-cli');
    header('X-Artifact-SHA256: ' . $sha);
    if ($method === 'HEAD') {
        http_response_code(200);
        exit;
    }
    ajk_exec(
        'INSERT INTO software_download_logs (id, release_id, artifact_type, user_id, ip_address, client_type, os_platform, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('dlog'), $rel ? (string) $rel['id'] : 'php_cli_v0_1_0', 'php_cli', $u ? (string) $u['id'] : null, substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64), 'web', 'php_cli', 'success', '', ajk_now()]
    );
    readfile($fullPath);
    exit;
}

if (in_array($method, ['GET', 'HEAD'], true) && $path === '/api/download/source-code') {
    ajk_release_download_rate_check();
    $sys = ajk_system_settings();
    if (empty($sys['downloads_enabled'])) ajk_json(['error' => 'Downloads are currently disabled by the administrator.'], 403);
    $archiveName = 'AJK-CodeDoctor-AI-Developer-Source-0.1.0.zip';
    $fullPath = AJK_STORAGE_DIR . '/downloads/' . $archiveName;
    if (!is_file($fullPath) || (int) @filesize($fullPath) <= 0) {
        ajk_json(['error' => 'Developer source archive not found on server storage.'], 404);
    }
    $u = ajk_current_user();
    $rel = ajk_query_one('SELECT id FROM software_releases WHERE published = 1 AND archived = 0 ORDER BY is_latest DESC, created_at DESC LIMIT 1');
    $size = (int) filesize($fullPath);
    $sha = hash_file('sha256', $fullPath) ?: '';
    header('Content-Type: application/zip');
    header('Content-Length: ' . $size);
    header('Content-Disposition: attachment; filename="' . $archiveName . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header('Accept-Ranges: bytes');
    header('X-Artifact-Kind: developer-source');
    header('X-Artifact-SHA256: ' . $sha);
    if ($method === 'HEAD') {
        http_response_code(200);
        exit;
    }
    ajk_exec(
        'INSERT INTO software_download_logs (id, release_id, artifact_type, user_id, ip_address, client_type, os_platform, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('dlog'), $rel ? (string) $rel['id'] : 'developer_source_v0_1_0', 'developer_source', $u ? (string) $u['id'] : null, substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64), 'web', 'source_code', 'success', '', ajk_now()]
    );
    readfile($fullPath);
    exit;
}

if (in_array($method, ['GET', 'HEAD'], true) && preg_match('#^/api/v1/releases/([a-zA-Z0-9_\-]+)/download-os/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    ajk_release_download_rate_check();
    $sys = ajk_system_settings();
    if (empty($sys['downloads_enabled'])) ajk_json(['error' => 'Software downloads are disabled by the administrator.'], 403);
    $slot = strtolower(trim($m[2]));
    $rel = ajk_query_one('SELECT * FROM software_releases WHERE id = ? AND published = 1 AND archived = 0 LIMIT 1', [$m[1]]);
    if (!$rel) ajk_json(['error' => 'Release is not published.'], 404);
    $artifacts = json_decode((string) ($rel['artifacts_json'] ?? '{}'), true) ?: [];
    $entry = $artifacts[$slot] ?? null;
    $storageName = is_array($entry) ? (string) ($entry['storage_name'] ?? '') : '';
    $origName = is_array($entry) ? (string) ($entry['file_name'] ?? '') : '';
    $sha = is_array($entry) ? (string) ($entry['sha256'] ?? '') : '';
    $enabled = is_array($entry) ? (!array_key_exists('enabled', $entry) || $entry['enabled'] !== false) : false;

    if ((!$entry || !$enabled || $storageName === '') && ($slot === 'windows_setup' || $slot === 'windows_portable')) {
        $legacyStorage = $slot === 'windows_setup' ? (string) ($rel['setup_storage_name'] ?? '') : (string) ($rel['portable_storage_name'] ?? '');
        if ($legacyStorage !== '') {
            $storageName = $legacyStorage;
            $origName = $slot === 'windows_setup' ? (string) ($rel['setup_file_name'] ?? '') : (string) ($rel['portable_file_name'] ?? '');
            $sha = $slot === 'windows_setup' ? (string) ($rel['setup_sha256'] ?? '') : (string) ($rel['portable_sha256'] ?? '');
            $enabled = true;
        }
    }
    if (!$enabled || $storageName === '') ajk_json(['error' => 'Requested desktop installer is temporarily unavailable or has not been published.'], 404);
    $fullPath = AJK_STORAGE_DIR . '/releases/' . basename($storageName);
    if (!is_file($fullPath) || (int) @filesize($fullPath) <= 0) ajk_json(['error' => 'Requested desktop installer file is missing on server storage.'], 404);

    $u = ajk_current_user();
    ajk_enforce_release_access($rel, $u, $slot, $slot);
    $safeName = ajk_sanitize_download_name($origName ?: basename($storageName));
    $size = (int) filesize($fullPath);
    if ($sha === '') $sha = hash_file('sha256', $fullPath) ?: '';
    $osPlatform = ajk_release_slot_platform($slot);

    header('Content-Type: ' . ajk_installer_mime_type($safeName));
    header('Content-Length: ' . $size);
    header('Content-Disposition: attachment; filename="' . $safeName . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header('Accept-Ranges: bytes');
    header('X-Artifact-SHA256: ' . $sha);
    if ($method === 'HEAD') {
        http_response_code(200);
        exit;
    }
    ajk_exec(
        'INSERT INTO software_download_logs (id, release_id, artifact_type, user_id, ip_address, client_type, os_platform, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('dlog'), (string) $rel['id'], $slot, $u ? (string) $u['id'] : null, substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64), 'web', $osPlatform, 'success', '', ajk_now()]
    );
    readfile($fullPath);
    exit;
}

if (in_array($method, ['GET', 'HEAD'], true) && preg_match('#^/api/v1/releases/([a-zA-Z0-9_\-]+)/download/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    ajk_release_download_rate_check();
    $sys = ajk_system_settings();
    if (empty($sys['downloads_enabled'])) ajk_json(['error' => 'Software downloads are disabled by the administrator.'], 403);
    if ($m[2] !== 'setup' && $m[2] !== 'portable') ajk_json(['error' => 'Invalid artifact type. Use "setup" or "portable".'], 400);
    $rel = ajk_query_one('SELECT * FROM software_releases WHERE id = ? AND published = 1 AND archived = 0 LIMIT 1', [$m[1]]);
    if (!$rel) ajk_json(['error' => 'Release binary file has not been uploaded or published yet.'], 404);
    $isPortable = $m[2] === 'portable';
    $storage = $isPortable ? (string) ($rel['portable_storage_name'] ?? '') : (string) ($rel['setup_storage_name'] ?? '');
    $origName = $isPortable ? (string) ($rel['portable_file_name'] ?? '') : (string) ($rel['setup_file_name'] ?? '');
    $sha = $isPortable ? (string) ($rel['portable_sha256'] ?? '') : (string) ($rel['setup_sha256'] ?? '');
    if ($storage === '') ajk_json(['error' => 'Artifact not uploaded for this release.'], 404);
    $fullPath = AJK_STORAGE_DIR . '/releases/' . basename($storage);
    if (!is_file($fullPath) || (int) @filesize($fullPath) <= 0) ajk_json(['error' => 'Artifact file missing on server.'], 404);

    $u = ajk_current_user();
    $mappedSlot = $isPortable ? 'windows_portable' : 'windows_setup';
    ajk_enforce_release_access($rel, $u, $m[2], $mappedSlot);
    $safeName = ajk_sanitize_download_name($origName ?: basename($storage));
    $size = (int) filesize($fullPath);
    if ($sha === '') $sha = hash_file('sha256', $fullPath) ?: '';
    header('Content-Type: ' . ajk_installer_mime_type($safeName));
    header('Content-Length: ' . $size);
    header('Content-Disposition: attachment; filename="' . $safeName . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header('Accept-Ranges: bytes');
    header('X-Artifact-SHA256: ' . $sha);
    if ($method === 'HEAD') {
        http_response_code(200);
        exit;
    }
    ajk_exec(
        'INSERT INTO software_download_logs (id, release_id, artifact_type, user_id, ip_address, client_type, os_platform, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('dlog'), (string) $rel['id'], $m[2], $u ? (string) $u['id'] : null, substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64), 'web', 'windows', 'success', '', ajk_now()]
    );
    readfile($fullPath);
    exit;
}

// ---------------------------------------------------------------------------
// 2. Scan History Backup/Restore & /api/scan/fixture + /api/scan/git
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/history/backup') {
    ajk_require_admin();
    $scans = ajk_query_all('SELECT * FROM scans ORDER BY created_at DESC LIMIT 500');
    $findings = ajk_query_all('SELECT * FROM scan_findings LIMIT 10000');
    header('Content-Disposition: attachment; filename="ajk_scan_history_backup.json"');
    ajk_json(['exported_at' => ajk_now(), 'scans' => $scans, 'findings' => $findings]);
}

if ($method === 'POST' && $path === '/api/history/restore') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $scans = is_array($b['scans'] ?? null) ? $b['scans'] : [];
    $findings = is_array($b['findings'] ?? null) ? $b['findings'] : [];
    $restoredScans = 0;
    foreach ($scans as $s) {
        if (!is_array($s) || empty($s['id'])) continue;
        $cnt = ajk_exec(
            'INSERT IGNORE INTO scans (id, user_id, project_label, scan_mode, status, app_version, is_laravel, files_examined, files_skipped, total_checks, passed_count, failed_count, warning_count, info_count, skipped_count, error_count, critical_count, duration_ms, limitations_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [(string) $s['id'], $s['user_id'] ?? null, (string) ($s['project_label'] ?? 'Restored'), (string) ($s['scan_mode'] ?? 'full'), (string) ($s['status'] ?? 'COMPLETED'), (string) ($s['app_version'] ?? '0.1.0'), (int) ($s['is_laravel'] ?? 0), (int) ($s['files_examined'] ?? 0), (int) ($s['files_skipped'] ?? 0), (int) ($s['total_checks'] ?? 0), (int) ($s['passed_count'] ?? 0), (int) ($s['failed_count'] ?? 0), (int) ($s['warning_count'] ?? 0), (int) ($s['info_count'] ?? 0), (int) ($s['skipped_count'] ?? 0), (int) ($s['error_count'] ?? 0), (int) ($s['critical_count'] ?? 0), (int) ($s['duration_ms'] ?? 0), (string) ($s['limitations_json'] ?? '[]'), (string) ($s['created_at'] ?? ajk_now())]
        );
        $restoredScans += $cnt;
    }
    $restoredFindings = 0;
    foreach ($findings as $f) {
        if (!is_array($f) || empty($f['scan_id'])) continue;
        $restoredFindings += ajk_exec(
            'INSERT INTO scan_findings (scan_id, check_id, check_name, category, status, severity, file_path, line_number, error_description, technical_explanation, suggested_fix, verification_status, scanner_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [(string) $f['scan_id'], (string) ($f['check_id'] ?? ''), (string) ($f['check_name'] ?? ''), (string) ($f['category'] ?? ''), (string) ($f['status'] ?? ''), (string) ($f['severity'] ?? ''), (string) ($f['file_path'] ?? ''), isset($f['line_number']) ? (int) $f['line_number'] : null, (string) ($f['error_description'] ?? ''), (string) ($f['technical_explanation'] ?? ''), (string) ($f['suggested_fix'] ?? ''), (string) ($f['verification_status'] ?? 'VERIFIED'), (string) ($f['scanner_name'] ?? 'restore')]
        );
    }
    ajk_audit_log((string) $admin['id'], 'restore_scan_history', 'scans', 'backup', ['restored_scans' => $restoredScans, 'restored_findings' => $restoredFindings]);
    ajk_json(['ok' => true, 'restored_scans' => $restoredScans, 'restored_findings' => $restoredFindings]);
}

if ($method === 'POST' && $path === '/api/scan/fixture') {
    ajk_require_auth();
    ajk_json(['error' => 'Sample fixture bundles are not packaged on shared hosting. Please upload a project ZIP archive or source files instead.'], 404);
}

if ($method === 'POST' && $path === '/api/scan/git') {
    ajk_require_auth();
    $b = ajk_json_body();
    $repoUrl = trim((string) ($b['repo_url'] ?? $b['url'] ?? ''));
    if ($repoUrl === '' || !preg_match('/^https:\/\/[a-zA-Z0-9.\-]+\/[a-zA-Z0-9._\-\/]+$/', $repoUrl)) {
        ajk_json(['error' => 'Only valid public https:// Git repository URLs are accepted.'], 400);
    }
    $check = ajk_validate_public_url($repoUrl);
    if (!$check['ok']) ajk_json(['error' => $check['error']], 400);
    ajk_json([
        'error' => 'Direct shell git clone is disabled on shared hosting for security isolation. Download the repository ZIP from your Git host and upload it via /api/scan/zip.',
        'code' => 'GIT_CLONE_DISABLED_ON_SHARED_HOSTING',
    ], 422);
}

// ---------------------------------------------------------------------------
// 3. Payment Webhooks (Binance Pay HMAC-SHA512 & Generic HMAC-SHA256)
// ---------------------------------------------------------------------------
if ($method === 'POST' && $path === '/api/v1/webhooks/binance-pay') {
    $rawBody = file_get_contents('php://input') ?: '';
    $ts = (string) ($_SERVER['HTTP_BINANCEPAY_TIMESTAMP'] ?? '');
    $nonce = (string) ($_SERVER['HTTP_BINANCEPAY_NONCE'] ?? '');
    $sig = strtoupper(trim((string) ($_SERVER['HTTP_BINANCEPAY_SIGNATURE'] ?? '')));
    $prov = ajk_query_one("SELECT encrypted_secrets_json FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    $secrets = $prov && !empty($prov['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $prov['encrypted_secrets_json']), true) ?: []) : [];
    $secretKey = (string) ($secrets['secret_key'] ?? '');
    $valid = false;
    if ($secretKey !== '' && $ts !== '' && $nonce !== '' && $sig !== '') {
        $expected = strtoupper(hash_hmac('sha512', "{$ts}\n{$nonce}\n{$rawBody}\n", $secretKey));
        $valid = hash_equals($expected, $sig);
    }
    $payload = json_decode($rawBody, true) ?: [];
    $eventId = (string) ($payload['bizId'] ?? $payload['bizIdStr'] ?? ajk_id('wh'));
    $dataObj = is_string($payload['data'] ?? null) ? (json_decode($payload['data'], true) ?: []) : (is_array($payload['data'] ?? null) ? $payload['data'] : []);
    $tradeNo = (string) ($dataObj['merchantTradeNo'] ?? '');
    ajk_exec(
        'INSERT IGNORE INTO payment_webhooks (id, provider_key, event_id, event_type, payment_id, merchant_trade_no, signature_valid, payload_json, processed_at, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)',
        [ajk_id('pwh'), 'binance_pay', $eventId, (string) ($payload['bizType'] ?? 'PAY'), $tradeNo, $valid ? 1 : 0, $rawBody, ajk_now(), ajk_now()]
    );
    if (!$valid) ajk_json(['returnCode' => 'FAIL', 'returnMessage' => 'Invalid webhook signature.'], 401);
    if (($payload['bizStatus'] ?? '') === 'PAY_SUCCESS' && $tradeNo !== '') {
        $pay = ajk_query_one('SELECT * FROM payments WHERE merchant_trade_no = ? LIMIT 1', [$tradeNo]);
        if ($pay && ($pay['status'] ?? '') !== 'succeeded') {
            ajk_ext_confirm_payment_and_activate((string) $pay['id'], 'binance_webhook', (string) ($dataObj['transactionId'] ?? $tradeNo));
        }
    }
    ajk_json(['returnCode' => 'SUCCESS', 'returnMessage' => null]);
}

if ($method === 'POST' && preg_match('#^/api/v1/webhooks/payment/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $provKey = $m[1];
    $rawBody = file_get_contents('php://input') ?: '';
    $sig = trim((string) ($_SERVER['HTTP_X_WEBHOOK_SIGNATURE'] ?? $_SERVER['HTTP_X_SIGNATURE'] ?? ''));
    $prov = ajk_query_one('SELECT encrypted_secrets_json FROM payment_providers WHERE provider_key = ? LIMIT 1', [$provKey]);
    $secrets = $prov && !empty($prov['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $prov['encrypted_secrets_json']), true) ?: []) : [];
    $whSecret = (string) ($secrets['webhook_secret'] ?? '');
    $valid = false;
    if ($whSecret !== '' && $sig !== '') {
        $expected = hash_hmac('sha256', $rawBody, $whSecret);
        $valid = hash_equals(strtolower($expected), strtolower($sig));
    }
    $payload = json_decode($rawBody, true) ?: [];
    $eventId = (string) ($payload['event_id'] ?? $payload['id'] ?? ajk_id('wh'));
    ajk_exec(
        'INSERT IGNORE INTO payment_webhooks (id, provider_key, event_id, event_type, payment_id, merchant_trade_no, signature_valid, payload_json, processed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('pwh'), $provKey, $eventId, (string) ($payload['event_type'] ?? 'payment'), $payload['payment_id'] ?? null, $payload['merchant_trade_no'] ?? null, $valid ? 1 : 0, $rawBody, ajk_now(), ajk_now()]
    );
    if (!$valid) ajk_json(['error' => 'Invalid or unconfigured webhook signature.'], 401);
    ajk_json(['ok' => true, 'received' => true]);
}

// ---------------------------------------------------------------------------
// 4. Account Lifecycle, Subscription Checkout/Cancel & Binance Reconcile
// ---------------------------------------------------------------------------
if ($method === 'POST' && $path === '/api/v1/account/delete') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $b = ajk_json_body();
    $pass = (string) ($b['password'] ?? '');
    $full = ajk_query_one('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [$uid]);
    if (!$full || !ajk_verify_password($pass, (string) $full['password_hash'])) {
        ajk_json(['error' => 'Current password confirmation is required to delete your account.'], 401);
    }
    $now = ajk_now();
    ajk_exec("UPDATE users SET status = 'deleted', deleted_at = ?, updated_at = ? WHERE id = ?", [$now, $now, $uid]);
    ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [$now, $uid]);
    ajk_clear_scoped_session_cookie('user');
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && $path === '/api/v1/account/subscriptions/cancel') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $sub = ajk_query_one("SELECT * FROM subscriptions WHERE user_id = ? AND status IN ('active','trialing') ORDER BY created_at DESC LIMIT 1", [$uid]);
    if (!$sub) ajk_json(['error' => 'No active subscription found.'], 404);
    $now = ajk_now();
    ajk_exec('UPDATE subscriptions SET cancel_at_period_end = 1, auto_renew = 0, cancelled_at = ?, updated_at = ? WHERE id = ?', [$now, $now, (string) $sub['id']]);
    ajk_exec('INSERT INTO subscription_history (id, subscription_id, user_id, action, previous_status, new_status, actor_user_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('sh'), (string) $sub['id'], $uid, 'cancel_requested', (string) $sub['status'], (string) $sub['status'], $uid, json_encode(['cancel_at_period_end' => true]), $now]);
    ajk_json(['ok' => true, 'subscription' => ajk_query_one('SELECT * FROM subscriptions WHERE id = ?', [(string) $sub['id']])]);
}

if ($method === 'GET' && $path === '/api/v1/account/downloads') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $sys = ajk_system_settings();
    $ent = ajk_user_entitlements($uid);
    $sub = $ent['subscription'] ?? null;
    $latestPay = $sub ? ajk_query_one('SELECT status FROM payments WHERE subscription_id = ? ORDER BY created_at DESC LIMIT 1', [(string) $sub['id']]) : null;
    $paymentVerified = !empty($ent['plan']['is_free']) || ($sub && in_array((string) ($sub['status'] ?? ''), ['active', 'trial', 'trialing'], true) && (!$latestPay || ($latestPay['status'] ?? '') === 'succeeded'));

    $relRows = ajk_query_all('SELECT * FROM software_releases WHERE published = 1 AND archived = 0 ORDER BY is_latest DESC, created_at DESC LIMIT 20');
    $releases = [];
    foreach ($relRows as $r) {
        $fmt = ajk_format_release_row($r);
        $artMap = (array) ($fmt['artifacts'] ?? []);
        $slots = [];
        foreach (ajk_release_slot_specs() as $spec) {
            $slotName = (string) $spec['slot'];
            $art = isset($artMap[$slotName]) ? (array) $artMap[$slotName] : null;
            $available = $art ? !empty($art['available']) : false;
            $fileName = $art ? (string) ($art['file_name'] ?? '') : '';
            $sha256 = $art ? (string) ($art['sha256'] ?? '') : '';
            $sizeBytes = $art ? (int) ($art['size_bytes'] ?? 0) : 0;
            if (!$available && $slotName === 'windows_setup' && !empty($fmt['setup_available'])) {
                $available = true;
                $fileName = (string) $fmt['setup_file_name'];
                $sha256 = (string) $fmt['setup_sha256'];
                $sizeBytes = (int) $fmt['setup_size_bytes'];
            } elseif (!$available && $slotName === 'windows_portable' && !empty($fmt['portable_available'])) {
                $available = true;
                $fileName = (string) $fmt['portable_file_name'];
                $sha256 = (string) $fmt['portable_sha256'];
                $sizeBytes = (int) $fmt['portable_size_bytes'];
            }
            $evalRes = ajk_evaluate_release_access($r, $uid, $slotName);
            $slots[] = [
                'slot' => $slotName,
                'label' => $spec['label'],
                'category' => $spec['category'],
                'os' => $spec['os'],
                'arch' => $spec['arch'],
                'format' => $spec['format'],
                'file_name' => $fileName,
                'sha256' => $sha256,
                'size_bytes' => $sizeBytes,
                'available' => $available,
                'allowed' => $available && $evalRes['allowed'],
                'reason' => !$available ? 'Build not yet published for this platform' : $evalRes['error'],
                'download_url' => '/api/v1/releases/' . rawurlencode((string) $r['id']) . '/download-os/' . rawurlencode($slotName),
            ];
        }
        $releases[] = [
            'id' => $fmt['id'],
            'version' => $fmt['version'],
            'title' => $fmt['title'],
            'channel' => $fmt['channel'],
            'access_level' => $fmt['access_level'],
            'min_plan_slug' => $fmt['min_plan_slug'],
            'is_latest' => $fmt['is_latest'],
            'release_date' => $fmt['release_date'],
            'slots' => $slots,
        ];
    }

    ajk_json([
        'downloads_enabled' => !empty($sys['downloads_enabled']),
        'account_active' => !empty($ent['account_active']),
        'download_access_override' => $ent['download_access_override'] ?? 'default',
        'subscription_status' => $sub ? (string) ($sub['status'] ?? 'none') : 'none',
        'payment_verified' => (bool) $paymentVerified,
        'plan' => [
            'id' => $ent['plan']['id'],
            'slug' => $ent['plan']['slug'],
            'name' => $ent['plan']['name'],
            'is_free' => $ent['plan']['is_free'],
            'purchase_kind' => $ent['plan']['purchase_kind'],
            'download_access_enabled' => $ent['plan']['download_access_enabled'],
            'allowed_platforms' => $ent['plan']['allowed_platforms'],
            'max_release_version' => $ent['plan']['max_release_version'],
        ],
        'releases' => $releases,
    ]);
}

if ($method === 'POST' && $path === '/api/v1/account/subscriptions/checkout') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $sys = ajk_system_settings();
    if (empty($sys['subscriptions_enabled'])) {
        ajk_json(['error' => 'Subscriptions and package checkouts are currently disabled by the administrator.'], 403);
    }
    $b = ajk_json_body();
    $planId = trim((string) ($b['plan_id'] ?? ''));
    $durId = trim((string) ($b['duration_id'] ?? ''));
    $provKey = trim((string) ($b['provider_key'] ?? 'manual_bank'));
    $plan = ajk_query_one('SELECT * FROM plans WHERE id = ? AND is_active = 1 AND is_archived = 0 LIMIT 1', [$planId]);
    if (!$plan) ajk_json(['error' => 'Selected package not found or inactive.'], 404);
    $calc = ajk_ext_compute_pricing($planId, $durId, isset($b['coupon_code']) ? (string) $b['coupon_code'] : null, $uid);
    if (!$calc['ok']) ajk_json(['error' => $calc['error']], 400);

    $subtotalCents = (int) $calc['final_amount_cents'];
    if ($subtotalCents > 0 && empty($sys['payments_enabled'])) {
        ajk_json(['error' => 'Payments are currently disabled by the administrator.'], 403);
    }
    $prov = ajk_query_one('SELECT * FROM payment_providers WHERE provider_key = ? LIMIT 1', [$provKey]);
    if ($subtotalCents > 0 && (!$prov || empty($prov['is_enabled']))) {
        ajk_json(['error' => "Payment method \"{$provKey}\" is disabled or unavailable."], 400);
    }

    $customFields = is_array($b['custom_fields'] ?? null) ? $b['custom_fields'] : [];
    if ($prov && !empty($prov['required_fields_json'])) {
        $reqFields = json_decode((string) $prov['required_fields_json'], true);
        if (is_array($reqFields)) {
            foreach ($reqFields as $rf) {
                $rfKey = is_array($rf) ? (string) ($rf['key'] ?? '') : '';
                if ($rfKey !== '' && !empty($rf['required']) && trim((string) ($customFields[$rfKey] ?? '')) === '') {
                    ajk_json(['error' => 'Required payment field missing: ' . (string) ($rf['label'] ?? $rfKey)], 400);
                }
            }
        }
    }

    $feeCents = 0;
    if ($subtotalCents > 0 && $prov) {
        $fType = (string) ($prov['fee_type'] ?? 'none');
        $fVal = (float) ($prov['fee_value'] ?? 0);
        if ($fType === 'percent' && $fVal > 0) $feeCents = (int) round(($subtotalCents * $fVal) / 100.0);
        elseif ($fType === 'fixed' && $fVal > 0) $feeCents = (int) round($fVal * 100.0);
    }
    $totalCents = $subtotalCents + $feeCents;
    if ($subtotalCents > 0 && $prov) {
        $minCents = (int) ($prov['min_amount_cents'] ?? 0);
        $maxCents = (int) ($prov['max_amount_cents'] ?? 0);
        if ($minCents > 0 && $totalCents < $minCents) ajk_json(['error' => 'Total amount is below the minimum allowed for this payment method.'], 400);
        if ($maxCents > 0 && $totalCents > $maxCents) ajk_json(['error' => 'Total amount exceeds the maximum allowed for this payment method.'], 400);
    }

    $payId = ajk_id('pay');
    $tradeNo = 'AJK' . strtoupper(bin2hex(random_bytes(8)));
    $now = ajk_now();
    $checkoutUrl = '';
    $qrContent = '';
    $prepayId = '';

    if ($provKey === 'binance_pay' && $totalCents > 0 && $prov) {
        $secrets = !empty($prov['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $prov['encrypted_secrets_json']), true) ?: []) : [];
        if (empty($secrets['api_key']) || empty($secrets['secret_key'])) {
            ajk_json(['error' => 'Binance Pay API credentials are not configured by the administrator.'], 503);
        }
        $pCfg = json_decode((string) ($prov['config_json'] ?? '{}'), true) ?: [];
        $baseUrl = rtrim((string) ($pCfg['api_base_url'] ?? 'https://bpay.binanceapi.com'), '/');
        $orderAmt = number_format($totalCents / 100.0, 2, '.', '');
        $currencyPay = strtoupper((string) ($pCfg['default_pay_currency'] ?? 'USDT'));
        $origin = ajk_resolve_origin();
        $reqBody = json_encode([
            'env' => ['terminalType' => 'WEB'],
            'merchantTradeNo' => $tradeNo,
            'orderAmount' => $orderAmt,
            'currency' => $currencyPay,
            'description' => substr((string) $plan['name'] . ' — AJK CodeDoctor AI', 0, 120),
            'goodsDetails' => [['goodsType' => '02', 'goodsCategory' => 'Z000', 'referenceGoodsId' => $planId, 'goodsName' => substr((string) $plan['name'], 0, 120)]],
            'returnUrl' => $origin . '/dashboard',
            'cancelUrl' => $origin . '/dashboard',
        ], JSON_UNESCAPED_SLASHES);
        $ts = (string) round(microtime(true) * 1000);
        $nonce = bin2hex(random_bytes(16));
        $sig = strtoupper(hash_hmac('sha512', "{$ts}\n{$nonce}\n{$reqBody}\n", (string) $secrets['secret_key']));
        $resp = ajk_safe_http_request('POST', $baseUrl . '/binancepay/openapi/v3/order', [
            'Content-Type' => 'application/json', 'BinancePay-Timestamp' => $ts, 'BinancePay-Nonce' => $nonce,
            'BinancePay-Certificate-SN' => (string) $secrets['api_key'], 'BinancePay-Signature' => $sig,
        ], $reqBody, 12, 65536);
        $bData = json_decode((string) ($resp['body'] ?? ''), true) ?: [];
        if (!$resp['ok'] || ($bData['status'] ?? '') !== 'SUCCESS') {
            ajk_json(['error' => (string) ($bData['errorMessage'] ?? $resp['error'] ?? 'Failed to initialize Binance Pay order.')], 502);
        }
        $checkoutUrl = (string) ($bData['data']['checkoutUrl'] ?? '');
        $qrContent = (string) ($bData['data']['qrcodeLink'] ?? $bData['data']['qrContent'] ?? '');
        $prepayId = (string) ($bData['data']['prepayId'] ?? '');
    }

    ajk_exec(
        'INSERT INTO payments (id, user_id, subscription_id, plan_id, duration_id, provider_key, coupon_code, base_amount_cents, discount_amount_cents, final_amount_cents, fee_cents, net_amount_cents, currency, status, external_ref, bank_reference, payer_note, custom_fields_json, checkout_url, qr_content, binance_prepay_id, merchant_trade_no, refunded_cents, reviewed_by, reviewed_at, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?)',
        [
            $payId, $uid, $planId, $durId, $provKey, $calc['coupon']['code'] ?? null,
            $calc['base_amount_cents'], $calc['discount_amount_cents'], $totalCents, $feeCents, $subtotalCents,
            (string) ($sys['currency'] ?? 'USD'), 'pending', substr((string) ($b['bank_reference'] ?? ''), 0, 120),
            substr((string) ($b['payer_note'] ?? ''), 0, 500), json_encode($customFields, JSON_UNESCAPED_SLASHES),
            $checkoutUrl, $qrContent, $prepayId, $tradeNo, $now,
        ]
    );
    if ($calc['coupon']) {
        ajk_exec('INSERT INTO coupon_redemptions (id, coupon_id, coupon_code, user_id, payment_id, plan_id, duration_id, discount_cents, order_total_cents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('crd'), (string) $calc['coupon']['id'], (string) $calc['coupon']['code'], $uid, $payId, $planId, $durId, $calc['coupon_discount_cents'], $totalCents, $now]);
        ajk_exec('UPDATE coupons SET redemptions_count = redemptions_count + 1 WHERE id = ?', [(string) $calc['coupon']['id']]);
    }
    if ($totalCents === 0) {
        ajk_ext_confirm_payment_and_activate($payId, $uid, 'zero_total_auto');
    }
    ajk_json(['payment' => ajk_query_one('SELECT * FROM payments WHERE id = ?', [$payId]), 'pricing' => $calc], 201);
}

if ($method === 'POST' && preg_match('#^/api/v1/account/payments/([a-zA-Z0-9_\-]+)/reconcile-binance$#', $path, $m)) {
    $u = ajk_require_auth();
    $pay = ajk_query_one('SELECT * FROM payments WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$pay) ajk_json(['error' => 'Payment not found.'], 404);
    $prov = ajk_query_one("SELECT encrypted_secrets_json, is_enabled FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    $secrets = $prov && !empty($prov['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $prov['encrypted_secrets_json']), true) ?: []) : [];
    if (empty($secrets['api_key']) || empty($secrets['secret_key'])) {
        ajk_json(['reconciled' => false, 'error' => 'Binance Pay API credentials are not configured on this server.'], 503);
    }
    $bodyStr = json_encode(['merchantTradeNo' => (string) $pay['merchant_trade_no']]);
    $ts = (string) round(microtime(true) * 1000);
    $nonce = bin2hex(random_bytes(16));
    $sig = strtoupper(hash_hmac('sha512', "{$ts}\n{$nonce}\n{$bodyStr}\n", (string) $secrets['secret_key']));
    $resp = ajk_safe_http_request('POST', 'https://bpay.binanceapi.com/binancepay/openapi/v2/order/query', [
        'Content-Type' => 'application/json',
        'BinancePay-Timestamp' => $ts,
        'BinancePay-Nonce' => $nonce,
        'BinancePay-Certificate-SN' => (string) $secrets['api_key'],
        'BinancePay-Signature' => $sig,
    ], $bodyStr, 10, 65536);
    if (!$resp['ok']) ajk_json(['reconciled' => false, 'error' => $resp['error'] ?? 'Binance Pay query failed.'], 502);
    $data = json_decode((string) $resp['body'], true) ?: [];
    $orderStatus = (string) ($data['data']['status'] ?? 'UNKNOWN');
    if ($orderStatus === 'PAID' && ($pay['status'] ?? '') !== 'succeeded') {
        ajk_ext_confirm_payment_and_activate((string) $pay['id'], (string) $u['id'], (string) ($data['data']['transactionId'] ?? (string) $pay['merchant_trade_no']));
    }
    ajk_json(['reconciled' => $orderStatus === 'PAID', 'binance_status' => $orderStatus, 'payment' => ajk_query_one('SELECT * FROM payments WHERE id = ?', [(string) $pay['id']])]);
}

// ---------------------------------------------------------------------------
// 5. Crawl Queue, Crawl Details/Cancel/Resume, Findings, Recommendations, Schedules, Reports
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/v1/crawl-queue/status') {
    $u = ajk_require_auth();
    $jobs = ajk_query_all("SELECT id, website_id, status, pages_inspected, page_limit, created_at FROM website_crawl_jobs WHERE user_id = ? AND status IN ('pending','queued','running') ORDER BY created_at ASC LIMIT 30", [(string) $u['id']]);
    ajk_json([
        'global_concurrency' => 1,
        'per_user_concurrency' => 1,
        'running_count' => count(array_filter($jobs, static fn ($j) => $j['status'] === 'running')),
        'queued_count' => count(array_filter($jobs, static fn ($j) => in_array($j['status'], ['pending', 'queued'], true))),
        'jobs' => $jobs,
        'runtime_note' => 'Shared hosting PHP runtime executes HTTP checks synchronously without a persistent worker daemon.',
    ]);
}

if ($method === 'GET' && preg_match('#^/api/v1/crawls/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $job = ajk_query_one('SELECT * FROM website_crawl_jobs WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$job) ajk_json(['error' => 'Crawl job not found.'], 404);
    $pages = ajk_query_all('SELECT id, url, canonical_url, status_code, crawl_depth, fetched_at FROM website_crawl_pages WHERE job_id = ? ORDER BY crawl_depth ASC LIMIT 200', [$m[1]]);
    ajk_json(['job' => $job, 'pages' => $pages]);
}

if ($method === 'POST' && preg_match('#^/api/v1/crawls/([a-zA-Z0-9_\-]+)/cancel$#', $path, $m)) {
    $u = ajk_require_auth();
    $n = ajk_exec("UPDATE website_crawl_jobs SET cancel_requested = 1, status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ? AND status IN ('pending','queued','running')", [ajk_now(), $m[1], (string) $u['id']]);
    if ($n === 0 && !ajk_query_one('SELECT id FROM website_crawl_jobs WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']])) ajk_json(['error' => 'Crawl job not found.'], 404);
    ajk_json(['ok' => true, 'job' => ajk_query_one('SELECT * FROM website_crawl_jobs WHERE id = ?', [$m[1]])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/crawls/([a-zA-Z0-9_\-]+)/resume$#', $path, $m)) {
    $u = ajk_require_auth();
    $job = ajk_query_one('SELECT * FROM website_crawl_jobs WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$job) ajk_json(['error' => 'Crawl job not found.'], 404);
    ajk_exec("UPDATE website_crawl_jobs SET cancel_requested = 0, status = 'pending', updated_at = ? WHERE id = ? AND user_id = ?", [ajk_now(), $m[1], (string) $u['id']]);
    ajk_json(['ok' => true, 'job' => ajk_query_one('SELECT * FROM website_crawl_jobs WHERE id = ?', [$m[1]])]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/findings/([a-zA-Z0-9_\-]+)/status$#', $path, $m)) {
    $u = ajk_require_auth();
    $b = ajk_json_body();
    $status = (string) ($b['status'] ?? '');
    if (!in_array($status, ['open', 'in_progress', 'resolved', 'ignored', 'wont_fix'], true)) ajk_json(['error' => 'Invalid finding status.'], 400);
    $n = ajk_exec('UPDATE website_audit_findings SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?', [$status, ajk_now(), $m[1], (string) $u['id']]);
    if ($n === 0) ajk_json(['error' => 'Finding not found.'], 404);
    ajk_json(['ok' => true, 'status' => $status]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/recommendations/([a-zA-Z0-9_\-]+)/status$#', $path, $m)) {
    $u = ajk_require_auth();
    $b = ajk_json_body();
    $status = (string) ($b['status'] ?? '');
    if (!in_array($status, ['open', 'planned', 'in_progress', 'completed', 'dismissed'], true)) ajk_json(['error' => 'Invalid recommendation status.'], 400);
    $rec = ajk_query_one('SELECT r.id FROM website_recommendations r JOIN managed_websites w ON w.id = r.website_id WHERE r.id = ? AND w.user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$rec) ajk_json(['error' => 'Recommendation not found.'], 404);
    ajk_exec('UPDATE website_recommendations SET status = ?, updated_at = ? WHERE id = ?', [$status, ajk_now(), $m[1]]);
    ajk_json(['ok' => true, 'status' => $status]);
}

if ($method === 'GET' && preg_match('#^/api/v1/reports/([a-zA-Z0-9_\-]+)/download$#', $path, $m)) {
    $u = ajk_require_auth();
    $rpt = ajk_query_one('SELECT * FROM website_audit_reports WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$rpt) ajk_json(['error' => 'Report not found.'], 404);
    $ext = preg_replace('/[^a-z0-9]/i', '', (string) ($rpt['extension'] ?? 'json')) ?: 'json';
    header('Content-Type: ' . ((string) ($rpt['mime_type'] ?? 'application/octet-stream')));
    header('Content-Disposition: attachment; filename="seo-report-' . preg_replace('/[^a-zA-Z0-9_\-]/', '_', $m[1]) . '.' . $ext . '"');
    header('X-Content-Type-Options: nosniff');
    echo (string) ($rpt['content_text'] ?? '');
    exit;
}

if ($method === 'PUT' && preg_match('#^/api/v1/schedules/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $sch = ajk_query_one('SELECT * FROM website_monitor_schedules WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$sch) ajk_json(['error' => 'Schedule not found.'], 404);
    $b = ajk_json_body();
    $interval = isset($b['interval_minutes']) ? max(15, min(43200, (int) $b['interval_minutes'])) : (int) $sch['interval_minutes'];
    $enabled = isset($b['enabled']) ? (!empty($b['enabled']) ? 1 : 0) : (int) $sch['enabled'];
    $tz = substr((string) ($b['timezone'] ?? $sch['timezone']), 0, 60);
    ajk_exec('UPDATE website_monitor_schedules SET interval_minutes = ?, enabled = ?, timezone = ?, updated_at = ? WHERE id = ? AND user_id = ?', [$interval, $enabled, $tz, ajk_now(), $m[1], (string) $u['id']]);
    ajk_json(['schedule' => ajk_query_one('SELECT * FROM website_monitor_schedules WHERE id = ?', [$m[1]])]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/schedules/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $n = ajk_exec('DELETE FROM website_monitor_schedules WHERE id = ? AND user_id = ?', [$m[1], (string) $u['id']]);
    if ($n === 0) ajk_json(['error' => 'Schedule not found.'], 404);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/v1/schedules/([a-zA-Z0-9_\-]+)/run-now$#', $path, $m)) {
    $u = ajk_require_auth();
    $sch = ajk_query_one('SELECT * FROM website_monitor_schedules WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$sch) ajk_json(['error' => 'Schedule not found.'], 404);
    $now = ajk_now();
    $runId = ajk_id('mrun');
    ajk_exec('INSERT INTO website_monitor_runs (id, schedule_id, website_id, user_id, audit_run_id, status, attempt, idempotency_key, error_message, started_at, completed_at) VALUES (?, ?, ?, ?, NULL, ?, 1, ?, ?, ?, NULL)',
        [$runId, $m[1], (string) $sch['website_id'], (string) $u['id'], 'queued', ajk_id('idem'), '', $now]);
    ajk_exec("UPDATE website_monitor_schedules SET last_run_at = ?, last_status = 'queued', updated_at = ? WHERE id = ?", [$now, $now, $m[1]]);
    ajk_json(['ok' => true, 'run' => ajk_query_one('SELECT * FROM website_monitor_runs WHERE id = ?', [$runId])]);
}

if ($method === 'POST' && $path === '/api/v1/research/query') {
    $u = ajk_require_auth();
    $b = ajk_json_body();
    $query = trim((string) ($b['query'] ?? ''));
    if ($query === '') ajk_json(['error' => 'query is required.'], 400);
    $prov = ajk_query_one('SELECT * FROM research_providers WHERE is_enabled = 1 AND is_archived = 0 ORDER BY is_default DESC, priority ASC LIMIT 1');
    if (!$prov) {
        ajk_json(['status' => 'unavailable', 'error' => 'No research provider is enabled. Configure one in Admin Panel -> Research Providers.'], 503);
    }
    $apiKey = ajk_decrypt((string) ($prov['encrypted_api_key'] ?? ''));
    $baseUrl = (string) ($prov['base_url'] ?? '');
    if ($apiKey === '' || !ajk_ext_safe_provider_url($baseUrl)) {
        ajk_json(['status' => 'unavailable', 'error' => 'Active research provider is missing credentials or has a blocked URL.'], 503);
    }
    $t0 = microtime(true);
    $resp = ajk_safe_http_request('POST', $baseUrl, ['Content-Type' => 'application/json', 'Authorization' => 'Bearer ' . $apiKey], json_encode(['query' => substr($query, 0, 500), 'max_results' => (int) ($prov['max_results'] ?? 5)]), 12, 262144);
    $ms = (int) round((microtime(true) - $t0) * 1000);
    ajk_exec('INSERT INTO research_usage_logs (id, user_id, provider_id, query_text, status, result_count, latency_ms, error_message, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)',
        [ajk_id('rlog'), (string) $u['id'], (string) $prov['id'], substr($query, 0, 240), $resp['ok'] && $resp['status'] < 400 ? 'ok' : 'error', $ms, substr((string) ($resp['error'] ?? ''), 0, 240), ajk_now()]);
    if (!$resp['ok'] || $resp['status'] >= 400) {
        ajk_json(['ok' => false, 'status' => $resp['status'], 'error' => $resp['error'] ?? 'Research provider request failed.'], 502);
    }
    ajk_json(['ok' => true, 'provider' => (string) $prov['display_name'], 'latency_ms' => $ms, 'data' => json_decode((string) $resp['body'], true) ?: []]);
}

// ---------------------------------------------------------------------------
// 6. Remaining /api/v1/websites/* Endpoints (7 routes)
// ---------------------------------------------------------------------------
if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/ai-assist$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $w = ajk_query_one('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $ent = ajk_user_entitlements($uid);
    if (empty($ent['ai_allowed'])) ajk_json(['error' => 'AI SEO assistance requires an entitled plan.'], 403);
    $provider = ajk_get_active_ai_provider();
    if (!$provider) ajk_json(['status' => 'unavailable', 'error' => 'No AI provider is configured by the administrator.'], 503);
    $b = ajk_json_body();
    $prompt = 'Website: ' . (string) $w['primary_url'] . "\nTask: " . substr((string) ($b['prompt'] ?? $b['task'] ?? 'Suggest technical SEO improvements based strictly on verified site data.'), 0, 4000);
    $res = ajk_invoke_ai_provider($provider, 'You are an SEO advisor for AJK CodeDoctor AI. Never invent metrics, rankings, or backlinks.', $prompt);
    if (!$res['ok']) ajk_json(['ok' => false, 'error' => $res['error'] ?? 'AI request failed.'], 502);
    ajk_json(['ok' => true, 'provider' => (string) $provider['display_name'], 'model' => (string) ($provider['default_model'] ?? ''), 'response' => $res['text'], 'is_ai_generated' => true]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/ai-visibility/run$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $w = ajk_query_one('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $provider = ajk_get_active_ai_provider();
    if (!$provider) {
        ajk_json(['status' => 'unavailable', 'error' => 'No AI provider configured. Live AI visibility observations require an enabled provider key.'], 503);
    }
    $b = ajk_json_body();
    $queries = is_array($b['queries'] ?? null) ? array_slice($b['queries'], 0, 5) : ['What does ' . (string) $w['name'] . ' offer?'];
    $domain = strtolower((string) $w['domain']);
    $brand = strtolower((string) $w['name']);
    $testId = ajk_id('aiv');
    $now = ajk_now();
    $mentioned = 0;
    $cited = 0;
    $obsList = [];
    foreach ($queries as $q) {
        $qText = trim((string) $q);
        if ($qText === '') continue;
        $res = ajk_invoke_ai_provider($provider, 'Answer the user query concisely and cite official domains when relevant.', $qText, 400);
        $txt = (string) ($res['text'] ?? '');
        $low = strtolower($txt);
        $isMention = $brand !== '' && str_contains($low, $brand);
        $isCite = $domain !== '' && str_contains($low, $domain);
        if ($isMention) $mentioned++;
        if ($isCite) $cited++;
        $obsList[] = ['query' => $qText, 'brand_mentioned' => $isMention, 'website_cited' => $isCite, 'observation_type' => $res['ok'] ? 'actual_observed' : 'unavailable', 'excerpt' => substr($txt, 0, 400)];
        ajk_exec('INSERT INTO website_ai_visibility_observations (id, test_id, website_id, user_id, query_text, topic, intent, observation_type, platform, model, brand_mentioned, website_cited, cited_urls_json, competitors_mentioned_json, response_excerpt, missing_info, recommendation, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('obs'), $testId, $m[1], $uid, $qText, 'general', 'informational', $res['ok'] ? 'actual_observed' : 'unavailable', (string) $provider['provider_key'], (string) ($provider['default_model'] ?? ''), $isMention ? 1 : 0, $isCite ? 1 : 0, json_encode($isCite ? [(string) $w['primary_url']] : []), '[]', substr($txt, 0, 600), '', '', substr((string) ($res['error'] ?? ''), 0, 240), $now]);
    }
    $total = max(1, count($obsList));
    $metrics = ['total_queries' => count($obsList), 'actual_observed_count' => count($obsList), 'brand_mention_rate' => round(($mentioned / $total) * 100, 1), 'website_citation_rate' => round(($cited / $total) * 100, 1)];
    ajk_exec('INSERT INTO website_ai_visibility_tests (id, website_id, user_id, metrics_json, providers_used_json, queries_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$testId, $m[1], $uid, json_encode($metrics), json_encode([(string) $provider['display_name']]), count($obsList), $now]);
    ajk_json(['test_id' => $testId, 'metrics' => $metrics, 'observations' => $obsList], 201);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/audits/compare$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $runs = ajk_query_all('SELECT * FROM website_audit_runs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 2', [$m[1], $uid]);
    if (count($runs) < 2) ajk_json(['error' => 'At least two audit runs are required for comparison.', 'available_runs' => count($runs)], 400);
    $curScores = json_decode((string) ($runs[0]['scores_json'] ?? '{}'), true) ?: [];
    $prevScores = json_decode((string) ($runs[1]['scores_json'] ?? '{}'), true) ?: [];
    $deltas = [];
    foreach ($curScores as $k => $v) {
        if (is_numeric($v) && is_numeric($prevScores[$k] ?? null)) {
            $deltas[$k] = round((float) $v - (float) $prevScores[$k], 2);
        }
    }
    ajk_json(['latest_run_id' => $runs[0]['id'], 'previous_run_id' => $runs[1]['id'], 'score_deltas' => $deltas, 'latest_scores' => $curScores, 'previous_scores' => $prevScores]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/authority-metrics$#', $path, $m)) {
    $u = ajk_require_auth();
    $w = ajk_query_one('SELECT id, domain FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $domain = strtolower((string) $w['domain']);
    $defs = ajk_ext_authority_defaults();
    $providers = [];
    foreach (['moz', 'ahrefs', 'majestic'] as $pk) {
        $def = $defs[$pk];
        $row = ajk_query_one('SELECT * FROM seo_authority_providers WHERE provider_key = ? LIMIT 1', [$pk]);
        $hasKey = $row && trim(ajk_decrypt((string) ($row['api_key_enc'] ?? ''))) !== '';
        $enabled = $row && !empty($row['enabled']);
        $cacheRow = ajk_query_one('SELECT payload_json, expires_at FROM domain_intel_cache WHERE domain = ? AND provider = ? LIMIT 1', [$domain, $pk]);
        if ($cacheRow && (string) $cacheRow['expires_at'] > ajk_now()) {
            $cached = json_decode((string) $cacheRow['payload_json'], true);
            if (is_array($cached)) {
                $cached['cached'] = true;
                $providers[] = $cached;
                continue;
            }
        }
        $st = !$enabled ? 'disabled' : (!$hasKey ? 'not_configured' : 'not_fetched');
        $providers[] = [
            'provider' => $pk, 'provider_name' => $def['display_name'], 'status' => $st, 'target' => $domain,
            'endpoint_used' => (string) ($row['base_url'] ?? $def['base_url']), 'retrieved_at' => ajk_now(),
            'cached' => false, 'http_status' => null, 'attribution' => $def['attribution_note'], 'metrics' => [],
            'error_message' => $st === 'not_configured' ? "No API key configured for {$def['display_name']}." : ($st === 'disabled' ? "{$def['display_name']} is disabled." : 'Click Refresh to query provider.'),
        ];
    }
    ajk_json(['domain' => $domain, 'providers' => $providers]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/authority-metrics/refresh$#', $path, $m)) {
    $u = ajk_require_auth();
    $w = ajk_query_one('SELECT id, domain FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $domain = strtolower((string) $w['domain']);
    $defs = ajk_ext_authority_defaults();
    $providers = [];
    foreach (['moz', 'ahrefs', 'majestic'] as $pk) {
        $def = $defs[$pk];
        $row = ajk_query_one('SELECT * FROM seo_authority_providers WHERE provider_key = ? LIMIT 1', [$pk]);
        $cfg = array_merge($def, [
            'enabled' => $row && !empty($row['enabled']),
            'api_key' => $row ? ajk_decrypt((string) ($row['api_key_enc'] ?? '')) : '',
            'base_url' => $row && !empty($row['base_url']) ? (string) $row['base_url'] : $def['base_url'],
            'use_free_endpoint' => $row ? !empty($row['use_free_endpoint']) : !empty($def['use_free_endpoint']),
            'cache_ttl_hours' => $row ? max(1, min(720, (int) $row['cache_ttl_hours'])) : 72,
        ]);
        $snap = ajk_ext_fetch_authority_provider($cfg, $domain);
        if (($snap['status'] ?? '') === 'available') {
            $cacheKey = "{$domain}:{$pk}";
            $exp = gmdate('Y-m-d\TH:i:s.000\Z', time() + $cfg['cache_ttl_hours'] * 3600);
            ajk_exec(
                'INSERT INTO domain_intel_cache (cache_key, domain, provider, payload_json, retrieved_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), retrieved_at = VALUES(retrieved_at), expires_at = VALUES(expires_at)',
                [$cacheKey, $domain, $pk, json_encode($snap, JSON_UNESCAPED_SLASHES), ajk_now(), $exp]
            );
        }
        $providers[] = $snap;
    }
    ajk_json(['domain' => $domain, 'providers' => $providers]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/backlinks/([a-zA-Z0-9_\-]+)/verify$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $bl = ajk_query_one('SELECT * FROM website_backlink_observations WHERE id = ? AND website_id = ? AND user_id = ? LIMIT 1', [$m[2], $m[1], $uid]);
    if (!$bl) ajk_json(['error' => 'Backlink observation not found.'], 404);
    $w = ajk_query_one('SELECT domain FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $resp = ajk_safe_http_request('GET', (string) $bl['source_url'], ['Accept' => 'text/html'], null, 8, 524288);
    $status = 'inaccessible';
    $evidence = '';
    if ($resp['ok']) {
        if ($resp['status'] >= 400) {
            $status = 'broken';
            $evidence = "Source returned HTTP {$resp['status']}.";
        } else {
            $targetDom = strtolower((string) $w['domain']);
            $bodyLow = strtolower((string) $resp['body']);
            if (preg_match('/<a\b[^>]*href=["\'][^"\']*' . preg_quote($targetDom, '/') . '[^"\']*["\'][^>]*>/i', (string) $resp['body'])) {
                $status = 'verified_backlink';
                $evidence = "Verified anchor href linking to {$targetDom} (HTTP {$resp['status']}).";
            } elseif (str_contains($bodyLow, $targetDom)) {
                $status = 'verified_mention';
                $evidence = "Domain {$targetDom} mentioned in HTML text without hyperlink (HTTP {$resp['status']}).";
            } else {
                $status = 'unverified';
                $evidence = "HTTP {$resp['status']} fetched, but {$targetDom} was not found in page HTML.";
            }
        }
    } else {
        $evidence = (string) ($resp['error'] ?? 'Could not fetch source URL.');
    }
    $now = ajk_now();
    ajk_exec('UPDATE website_backlink_observations SET status_code = ?, link_status = ?, evidence = ?, verified_at = ? WHERE id = ? AND user_id = ?',
        [$resp['status'] ?: null, $status, substr($evidence, 0, 500), $now, $m[2], $uid]);
    ajk_json(['backlink' => ajk_query_one('SELECT * FROM website_backlink_observations WHERE id = ?', [$m[2]])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/reports/generate$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $w = ajk_query_one('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $b = ajk_json_body();
    $fmt = strtolower((string) ($b['format'] ?? 'json'));
    if (!in_array($fmt, ['json', 'html', 'csv', 'pdf_html'], true)) $fmt = 'json';
    $run = ajk_query_one('SELECT * FROM website_audit_runs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1', [$m[1], $uid]);
    $findings = $run ? ajk_query_all('SELECT rule_id, severity, title, affected_url, recommended_fix FROM website_audit_findings WHERE run_id = ? ORDER BY priority_score DESC', [(string) $run['id']]) : [];
    $title = (string) $w['name'] . ' — SEO Audit Report (' . strtoupper($fmt) . ')';
    $mime = $fmt === 'csv' ? 'text/csv' : ($fmt === 'json' ? 'application/json' : 'text/html');
    $ext = $fmt === 'pdf_html' ? 'html' : $fmt;
    if ($fmt === 'json') {
        $content = json_encode(['website' => $w, 'audit_run' => $run, 'findings' => $findings, 'generated_at' => ajk_now(), 'attribution' => '© 2026 AJK CodeDoctor AI. All Rights Reserved.'], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    } elseif ($fmt === 'csv') {
        $buf = fopen('php://temp', 'r+');
        fputcsv($buf, ['rule_id', 'severity', 'title', 'affected_url', 'recommended_fix']);
        foreach ($findings as $f) {
            $safe = static fn (string $v): string => preg_match('/^[=+\-@\t\r]/', $v) ? "'" . $v : $v;
            fputcsv($buf, [$safe((string) $f['rule_id']), $safe((string) $f['severity']), $safe((string) $f['title']), $safe((string) $f['affected_url']), $safe((string) $f['recommended_fix'])]);
        }
        rewind($buf);
        $content = stream_get_contents($buf) ?: '';
        fclose($buf);
    } else {
        $rowsHtml = '';
        foreach ($findings as $f) {
            $rowsHtml .= '<tr><td>' . htmlspecialchars((string) $f['rule_id']) . '</td><td>' . htmlspecialchars((string) $f['severity']) . '</td><td>' . htmlspecialchars((string) $f['title']) . '</td><td>' . htmlspecialchars((string) $f['affected_url']) . '</td><td>' . htmlspecialchars((string) $f['recommended_fix']) . '</td></tr>';
        }
        $content = '<!doctype html><html><head><meta charset="utf-8"><title>' . htmlspecialchars($title) . '</title></head><body><h1>' . htmlspecialchars($title) . '</h1><p>Domain: ' . htmlspecialchars((string) $w['domain']) . '</p><table border="1" cellpadding="6"><tr><th>Rule</th><th>Severity</th><th>Title</th><th>URL</th><th>Fix</th></tr>' . $rowsHtml . '</table><footer>© 2026 AJK CodeDoctor AI. Developer By: Ehtisham Ali Qadri.</footer></body></html>';
    }
    $id = ajk_id('rpt');
    $now = ajk_now();
    ajk_exec('INSERT INTO website_audit_reports (id, website_id, run_id, user_id, format, title, mime_type, extension, content_text, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, $m[1], $run ? (string) $run['id'] : '', $uid, $fmt, $title, $mime, $ext, $content, json_encode(['findings_count' => count($findings)]), $now]);
    ajk_json(['report' => ['id' => $id, 'website_id' => $m[1], 'format' => $fmt, 'title' => $title, 'extension' => $ext, 'created_at' => $now]], 201);
}
