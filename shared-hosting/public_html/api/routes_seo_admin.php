<?php
/**
 * AJK CodeDoctor AI — Shared Hosting PHP 8.2+ SEO Admin & SEO-Intel Admin Extension Routes
 * Implements all 11 /api/seo/admin/* routes and all 6 remaining /api/v1/admin/seo-intel/* routes
 * against MySQL/MariaDB with strict admin authentication, encrypted secrets, and SSRF protection.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

// ---------------------------------------------------------------------------
// A. /api/seo/admin/* Routes (11 endpoints)
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/seo/admin/auth-status') {
    $row = ajk_query_one('SELECT id FROM admin_auth WHERE id = 1 LIMIT 1');
    $admin = ajk_resolve_scoped_session('admin', false);
    ajk_json([
        'configured' => $row !== null,
        'authenticated' => $admin !== null && ($admin['role'] ?? '') === 'admin',
    ]);
}

if ($method === 'POST' && $path === '/api/seo/admin/claim') {
    $existing = ajk_query_one('SELECT id FROM admin_auth WHERE id = 1 LIMIT 1');
    if ($existing) ajk_json(['error' => 'SEO admin passcode is already configured.'], 409);
    $b = ajk_json_body();
    $passcode = (string) ($b['passcode'] ?? $b['password'] ?? '');
    if (strlen($passcode) < 8) ajk_json(['error' => 'Passcode must be at least 8 characters.'], 400);
    $salt = bin2hex(random_bytes(16));
    $hash = password_hash($passcode, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT);
    ajk_exec('INSERT INTO admin_auth (id, passcode_hash, salt, updated_at) VALUES (1, ?, ?, ?)', [$hash, $salt, ajk_now()]);
    ajk_json(['ok' => true, 'configured' => true], 201);
}

if ($method === 'POST' && $path === '/api/seo/admin/login') {
    $b = ajk_json_body();
    $passcode = (string) ($b['passcode'] ?? $b['password'] ?? '');
    $row = ajk_query_one('SELECT * FROM admin_auth WHERE id = 1 LIMIT 1');
    $adminUser = ajk_query_one("SELECT id, email, password_hash FROM users WHERE role = 'admin' AND deleted_at IS NULL LIMIT 1");
    $ok = false;
    if ($row && password_verify($passcode, (string) $row['passcode_hash'])) {
        $ok = true;
    } elseif ($adminUser && ajk_verify_password($passcode, (string) $adminUser['password_hash'])) {
        $ok = true;
    }
    if (!$ok) ajk_json(['error' => 'Invalid SEO admin passcode.'], 401);
    if ($adminUser) {
        ajk_issue_session((string) $adminUser['id'], 'web', 'admin');
    }
    ajk_json(['ok' => true, 'authenticated' => true, 'csrf_token' => ajk_ensure_csrf_cookie()]);
}

if ($method === 'POST' && $path === '/api/seo/admin/logout') {
    $cookieTok = trim((string) ($_COOKIE[AJK_ADMIN_COOKIE] ?? ''));
    if ($cookieTok !== '') {
        ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ?', [ajk_now(), hash('sha256', $cookieTok)]);
    }
    ajk_clear_scoped_session_cookie('admin');
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && $path === '/api/seo/admin/state') {
    ajk_require_admin();
    $settingsRow = ajk_query_one('SELECT payload_json, updated_at FROM seo_settings WHERE id = 1 LIMIT 1');
    $settings = $settingsRow ? (json_decode((string) $settingsRow['payload_json'], true) ?: []) : [];
    $pages = ajk_query_all('SELECT * FROM seo_page_overrides ORDER BY path ASC');
    $redirects = ajk_query_all('SELECT * FROM seo_redirects ORDER BY created_at DESC');
    $audits = ajk_query_all('SELECT id, target_origin, pages_crawled, created_at FROM seo_audits ORDER BY created_at DESC LIMIT 20');
    $automation = ajk_query_one('SELECT * FROM seo_automation_config WHERE id = 1 LIMIT 1');
    ajk_json([
        'settings' => $settings,
        'pages' => $pages,
        'redirects' => $redirects,
        'audits' => $audits,
        'automation' => $automation,
    ]);
}

if ($method === 'PUT' && $path === '/api/seo/admin/settings') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $now = ajk_now();
    $existing = ajk_query_one('SELECT id, payload_json FROM seo_settings WHERE id = 1 LIMIT 1');
    $cur = $existing ? (json_decode((string) $existing['payload_json'], true) ?: []) : [];
    $merged = array_merge($cur, $b);
    if ($existing) {
        ajk_exec('UPDATE seo_settings SET payload_json = ?, updated_at = ? WHERE id = 1', [json_encode($merged, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $now]);
    } else {
        ajk_exec('INSERT INTO seo_settings (id, payload_json, updated_at) VALUES (1, ?, ?)', [json_encode($merged, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $now]);
    }
    ajk_audit_log((string) $admin['id'], 'seo_settings_update', 'seo_settings', '1', array_keys($b));
    ajk_json(['settings' => $merged, 'updated_at' => $now]);
}

if ($method === 'PUT' && $path === '/api/seo/admin/page') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $pagePath = '/' . trim((string) ($b['path'] ?? ''), '/');
    if ($pagePath === '//') $pagePath = '/';
    $robots = trim((string) ($b['robots_directive'] ?? 'index,follow'));
    if ($pagePath === '/' && str_contains(strtolower($robots), 'noindex')) {
        ajk_json(['error' => 'Homepage cannot be set to noindex by safety policy.'], 400);
    }
    $now = ajk_now();
    $title = substr((string) ($b['custom_title'] ?? ''), 0, 200);
    $desc = substr((string) ($b['custom_description'] ?? ''), 0, 500);
    $canon = substr((string) ($b['canonical_override'] ?? ''), 0, 300);
    $ogT = substr((string) ($b['og_title'] ?? ''), 0, 200);
    $ogD = substr((string) ($b['og_description'] ?? ''), 0, 500);
    $pub = isset($b['published']) ? (!empty($b['published']) ? 1 : 0) : 1;
    ajk_exec(
        'INSERT INTO seo_page_overrides (`path`, custom_title, custom_description, canonical_override, og_title, og_description, robots_directive, published, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE custom_title = VALUES(custom_title), custom_description = VALUES(custom_description), canonical_override = VALUES(canonical_override), og_title = VALUES(og_title), og_description = VALUES(og_description), robots_directive = VALUES(robots_directive), published = VALUES(published), updated_at = VALUES(updated_at)',
        [$pagePath, $title, $desc, $canon, $ogT, $ogD, $robots, $pub, $now]
    );
    ajk_audit_log((string) $admin['id'], 'seo_page_override', 'seo_page_override', $pagePath, ['published' => $pub]);
    ajk_json(['page' => ajk_query_one('SELECT * FROM seo_page_overrides WHERE `path` = ? LIMIT 1', [$pagePath])]);
}

if ($method === 'POST' && $path === '/api/seo/admin/redirects') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $src = '/' . trim((string) ($b['source_path'] ?? ''), '/');
    $tgt = trim((string) ($b['target_path'] ?? ''));
    $code = in_array((int) ($b['status_code'] ?? 301), [301, 302, 307, 308], true) ? (int) ($b['status_code'] ?? 301) : 301;
    if ($src === '/' || $tgt === '') ajk_json(['error' => 'Non-root source_path and target_path are required.'], 400);
    if ($src === $tgt) ajk_json(['error' => 'Redirect loop detected: source_path equals target_path.'], 400);
    $id = ajk_id('rdr');
    ajk_exec(
        'INSERT INTO seo_redirects (id, source_path, target_path, status_code, enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE target_path = VALUES(target_path), status_code = VALUES(status_code), enabled = 1',
        [$id, $src, substr($tgt, 0, 500), $code, ajk_now()]
    );
    ajk_audit_log((string) $admin['id'], 'seo_redirect_upsert', 'seo_redirect', $src, ['target_path' => $tgt, 'status_code' => $code]);
    ajk_json(['redirect' => ajk_query_one('SELECT * FROM seo_redirects WHERE source_path = ? LIMIT 1', [$src])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/seo/admin/redirects/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec('DELETE FROM seo_redirects WHERE id = ?', [$m[1]]);
    if ($n === 0) ajk_json(['error' => 'Redirect not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'seo_redirect_delete', 'seo_redirect', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && $path === '/api/seo/admin/audit') {
    $admin = ajk_require_admin();
    $origin = ajk_resolve_origin();
    $pages = ['/','/pricing','/features','/downloads','/about','/contact'];
    $results = [];
    foreach ($pages as $p) {
        $resp = ajk_safe_http_request('GET', $origin . $p, [], null, 5, 131072, 1);
        $hasTitle = !empty($resp['body']) && preg_match('/<title>(.*?)<\/title>/is', (string) $resp['body'], $tm);
        $results[] = ['path' => $p, 'status' => $resp['status'], 'ok' => $resp['ok'], 'title' => $hasTitle ? trim(strip_tags($tm[1])) : null];
    }
    $id = ajk_id('saud');
    $now = ajk_now();
    ajk_exec('INSERT INTO seo_audits (id, target_origin, pages_crawled, report_json, created_at) VALUES (?, ?, ?, ?, ?)',
        [$id, $origin, count($results), json_encode(['results' => $results], JSON_UNESCAPED_SLASHES), $now]);
    ajk_audit_log((string) $admin['id'], 'seo_site_audit', 'seo_audit', $id, ['pages_crawled' => count($results)]);
    ajk_json(['audit' => ['id' => $id, 'target_origin' => $origin, 'pages_crawled' => count($results), 'results' => $results, 'created_at' => $now]]);
}

if ($method === 'GET' && $path === '/api/seo/admin/audit/export') {
    ajk_require_admin();
    $row = ajk_query_one('SELECT * FROM seo_audits ORDER BY created_at DESC LIMIT 1');
    if (!$row) ajk_json(['error' => 'No SEO audit record found yet.'], 404);
    header('Content-Disposition: attachment; filename="seo-site-audit-' . preg_replace('/[^a-zA-Z0-9_\-]/', '_', (string) $row['id']) . '.json"');
    ajk_json(['audit' => $row, 'report' => json_decode((string) ($row['report_json'] ?? '{}'), true)]);
}

// ---------------------------------------------------------------------------
// B. Remaining /api/v1/admin/seo-intel/* Routes (6 endpoints)
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/authority-providers') {
    ajk_require_admin();
    $defs = ajk_ext_authority_defaults();
    $rows = ajk_query_all('SELECT * FROM seo_authority_providers ORDER BY provider_key ASC');
    $byKey = [];
    foreach ($rows as $r) $byKey[(string) $r['provider_key']] = $r;
    $out = [];
    foreach (['moz', 'ahrefs', 'majestic'] as $k) {
        $def = $defs[$k];
        $r = $byKey[$k] ?? null;
        $dec = $r ? ajk_decrypt((string) ($r['api_key_enc'] ?? '')) : '';
        $masked = $dec !== '' ? (strlen($dec) > 8 ? substr($dec, 0, 4) . '****' . substr($dec, -4) : '********') : '';
        $out[] = [
            'provider_key' => $k,
            'display_name' => $def['display_name'],
            'enabled' => $r ? !empty($r['enabled']) : false,
            'has_api_key' => $dec !== '',
            'api_key_masked' => $masked,
            'base_url' => $r && !empty($r['base_url']) ? (string) $r['base_url'] : $def['base_url'],
            'use_free_endpoint' => $r ? !empty($r['use_free_endpoint']) : !empty($def['use_free_endpoint']),
            'cache_ttl_hours' => $r ? (int) $r['cache_ttl_hours'] : (int) $def['cache_ttl_hours'],
            'daily_limit' => $r ? (int) $r['daily_limit'] : (int) $def['daily_limit'],
            'pricing_note' => $def['pricing_note'],
            'docs_url' => $def['docs_url'],
            'attribution_note' => $def['attribution_note'],
            'last_tested_at' => $r['last_tested_at'] ?? null,
            'last_status' => $r ? (string) $r['last_status'] : 'not_configured',
            'last_error' => $r ? (string) $r['last_error'] : '',
            'updated_at' => $r ? (string) $r['updated_at'] : '',
        ];
    }
    ajk_json(['providers' => $out]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/admin/seo-intel/authority-providers/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $k = strtolower($m[1]);
    $defs = ajk_ext_authority_defaults();
    if (!isset($defs[$k])) {
        ajk_json(['error' => 'Authority provider not found.'], 404);
    }
    $def = $defs[$k];
    $b = ajk_json_body();
    if (!empty($b['base_url']) && !ajk_ext_safe_provider_url((string) $b['base_url'])) {
        ajk_json(['error' => 'Provider base_url must be a public http(s) URL.'], 400);
    }
    $existing = ajk_query_one('SELECT * FROM seo_authority_providers WHERE provider_key = ? LIMIT 1', [$k]);
    $enc = $existing ? (string) ($existing['api_key_enc'] ?? '') : '';
    if (!empty($b['clear_api_key'])) {
        $enc = '';
    } elseif (isset($b['api_key']) && trim((string) $b['api_key']) !== '') {
        $enc = ajk_encrypt(trim((string) $b['api_key']));
    }
    $enabled = isset($b['enabled']) ? (!empty($b['enabled']) ? 1 : 0) : ($existing ? (int) $existing['enabled'] : 0);
    $useFree = isset($b['use_free_endpoint']) ? (!empty($b['use_free_endpoint']) ? 1 : 0) : ($existing ? (int) $existing['use_free_endpoint'] : (!empty($def['use_free_endpoint']) ? 1 : 0));
    $baseUrl = !empty($b['base_url']) ? trim((string) $b['base_url']) : ($existing ? (string) $existing['base_url'] : $def['base_url']);
    $ttl = max(1, min(720, (int) ($b['cache_ttl_hours'] ?? ($existing['cache_ttl_hours'] ?? 72))));
    $limit = max(1, min(10000, (int) ($b['daily_limit'] ?? ($existing['daily_limit'] ?? 50))));
    $status = $enc !== '' ? (($existing && ($existing['last_status'] ?? '') === 'available') ? 'available' : 'configured') : 'not_configured';
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO seo_authority_providers (provider_key, enabled, api_key_enc, base_url, use_free_endpoint, cache_ttl_hours, daily_limit, last_status, last_error, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), api_key_enc = VALUES(api_key_enc), base_url = VALUES(base_url), use_free_endpoint = VALUES(use_free_endpoint), cache_ttl_hours = VALUES(cache_ttl_hours), daily_limit = VALUES(daily_limit), last_status = VALUES(last_status), updated_at = VALUES(updated_at)',
        [$k, $enabled, $enc, $baseUrl, $useFree, $ttl, $limit, $status, '', $now]
    );
    ajk_audit_log((string) $admin['id'], 'update_authority_provider', 'seo_authority_providers', $k, ['enabled' => $enabled, 'has_key' => $enc !== '']);
    ajk_json(['ok' => true, 'provider_key' => $k, 'status' => $status, 'has_api_key' => $enc !== '']);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/seo-intel/authority-providers/([a-zA-Z0-9_\-]+)/test$#', $path, $m)) {
    $admin = ajk_require_admin();
    $k = strtolower($m[1]);
    $defs = ajk_ext_authority_defaults();
    if (!isset($defs[$k])) {
        ajk_json(['error' => 'Authority provider not found.'], 404);
    }
    $def = $defs[$k];
    $row = ajk_query_one('SELECT * FROM seo_authority_providers WHERE provider_key = ? LIMIT 1', [$k]);
    $cfg = array_merge($def, [
        'enabled' => true,
        'api_key' => $row ? ajk_decrypt((string) ($row['api_key_enc'] ?? '')) : '',
        'base_url' => $row && !empty($row['base_url']) ? (string) $row['base_url'] : $def['base_url'],
        'use_free_endpoint' => $row ? !empty($row['use_free_endpoint']) : !empty($def['use_free_endpoint']),
    ]);
    $snap = ajk_ext_fetch_authority_provider($cfg, 'example.com');
    ajk_exec('UPDATE seo_authority_providers SET last_tested_at = ?, last_status = ?, last_error = ?, updated_at = ? WHERE provider_key = ?',
        [ajk_now(), (string) $snap['status'], substr((string) ($snap['error_message'] ?? ''), 0, 400), ajk_now(), $k]);
    ajk_audit_log((string) $admin['id'], 'test_authority_provider', 'seo_authority_providers', $k, ['status' => $snap['status']]);
    ajk_json(['result' => $snap]);
}

if ($method === 'POST' && $path === '/api/v1/admin/seo-intel/pagespeed-test') {
    ajk_require_admin();
    $b = ajk_json_body();
    $target = trim((string) ($b['url'] ?? 'https://example.com/'));
    $check = ajk_validate_public_url($target);
    if (!$check['ok']) ajk_json(['error' => $check['error']], 400);
    $row = ajk_query_one("SELECT pagespeed_api_key_enc FROM seo_intel_settings WHERE id = 'default' LIMIT 1");
    $key = $row ? ajk_decrypt((string) ($row['pagespeed_api_key_enc'] ?? '')) : '';
    if ($key === '') {
        ajk_json(['available' => false, 'status' => 'not_configured', 'error' => 'Google PageSpeed Insights API key is not configured.'], 400);
    }
    $apiUrl = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=' . rawurlencode($target) . '&strategy=' . rawurlencode((string) ($b['strategy'] ?? 'mobile')) . '&key=' . rawurlencode($key);
    $resp = ajk_safe_http_request('GET', $apiUrl, ['Accept' => 'application/json'], null, 20, 1048576);
    if (!$resp['ok'] || $resp['status'] >= 400) {
        ajk_json(['available' => false, 'http_status' => $resp['status'], 'error' => $resp['error'] ?? 'PageSpeed Insights request failed.'], 502);
    }
    $json = json_decode((string) $resp['body'], true) ?: [];
    $perf = $json['lighthouseResult']['categories']['performance']['score'] ?? null;
    ajk_json(['available' => is_numeric($perf), 'performance_score' => is_numeric($perf) ? (int) round(((float) $perf) * 100) : null, 'strategy' => (string) ($b['strategy'] ?? 'mobile'), 'target' => $target]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/rules') {
    ajk_require_admin();
    ajk_json([
        'rules' => [
            ['rule_id' => 'TECH-001', 'discipline' => 'technical', 'severity' => 'high', 'title' => 'HTTPS & Canonical Consistency'],
            ['rule_id' => 'TECH-006', 'discipline' => 'technical', 'severity' => 'medium', 'title' => 'Missing Title or Meta Description'],
            ['rule_id' => 'TECH-015', 'discipline' => 'technical', 'severity' => 'medium', 'title' => 'Orphan Sitemap URL Candidate'],
            ['rule_id' => 'PERF-001', 'discipline' => 'performance', 'severity' => 'medium', 'title' => 'Slow Server Response (TTFB)'],
            ['rule_id' => 'SCHEMA-001', 'discipline' => 'schema', 'severity' => 'low', 'title' => 'Missing or Invalid JSON-LD Schema'],
            ['rule_id' => 'AEO-001', 'discipline' => 'aeo', 'severity' => 'low', 'title' => 'Answer-Ready Content Structure'],
            ['rule_id' => 'GEO-001', 'discipline' => 'geo', 'severity' => 'low', 'title' => 'Entity & Author E-E-A-T Attribution'],
        ],
    ]);
}

if ($method === 'POST' && $path === '/api/v1/admin/seo-intel/schedules/tick') {
    $admin = ajk_require_admin();
    $now = ajk_now();
    $due = ajk_query_all('SELECT * FROM website_monitor_schedules WHERE enabled = 1 AND next_run_at <= ? ORDER BY next_run_at ASC LIMIT 20', [$now]);
    $triggered = 0;
    foreach ($due as $sch) {
        $nextRun = gmdate('c', time() + max(15, (int) ($sch['interval_minutes'] ?? 1440)) * 60);
        ajk_exec('INSERT INTO website_monitor_runs (id, schedule_id, website_id, user_id, audit_run_id, status, attempt, idempotency_key, error_message, started_at, completed_at) VALUES (?, ?, ?, ?, NULL, ?, 1, ?, ?, ?, NULL)',
            [ajk_id('mrun'), (string) $sch['id'], (string) $sch['website_id'], (string) $sch['user_id'], 'queued', ajk_id('tick'), '', $now]);
        ajk_exec("UPDATE website_monitor_schedules SET last_run_at = ?, last_status = 'queued', next_run_at = ?, updated_at = ? WHERE id = ?", [$now, $nextRun, $now, (string) $sch['id']]);
        $triggered++;
    }
    ajk_audit_log((string) $admin['id'], 'seo_schedules_tick', 'website_monitor_schedules', 'batch', ['due' => count($due), 'triggered' => $triggered]);
    ajk_json(['ok' => true, 'due_found' => count($due), 'triggered' => $triggered, 'runtime_note' => 'Queued monitor runs recorded; execute scheduled scans via cPanel cron calling this endpoint or worker script.']);
}
