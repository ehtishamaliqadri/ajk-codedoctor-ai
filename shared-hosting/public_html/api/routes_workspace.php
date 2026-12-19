<?php
/**
 * AJK CodeDoctor AI — Shared Hosting Workspace, Projects, Scanner, Affiliates, Finance & AI Assist Routes
 * Included by api/index.php with $method and $path already parsed.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

// ---------------------------------------------------------------------------
// Unified Dashboard Summary
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/v1/account/dashboard-summary') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $ent = ajk_user_entitlements($uid);

    $projects = ajk_query_all('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100', [$uid]);
    $websites = ajk_query_all('SELECT * FROM managed_websites WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100', [$uid]);
    $scanJobs = ajk_query_all('SELECT * FROM website_scan_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 40', [$uid]);
    $crawlJobs = ajk_query_all(
        'SELECT c.*, w.name AS website_name, w.domain FROM website_crawl_jobs c LEFT JOIN managed_websites w ON w.id = c.website_id WHERE c.user_id = ? ORDER BY c.created_at DESC LIMIT 40',
        [$uid]
    );
    $seoAudits = ajk_query_all(
        'SELECT r.id, r.website_id, w.name AS website_name, w.domain, r.scan_mode, r.scores_json, r.summary_json, r.created_at
         FROM website_audit_runs r LEFT JOIN managed_websites w ON w.id = r.website_id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 40',
        [$uid]
    );
    $seoReports = ajk_query_all(
        'SELECT r.id, r.website_id, w.name AS website_name, w.domain, r.run_id, r.format, r.title, r.extension, r.created_at
         FROM website_audit_reports r LEFT JOIN managed_websites w ON w.id = r.website_id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 40',
        [$uid]
    );
    $aiVisTests = ajk_query_all(
        'SELECT t.id, t.website_id, w.name AS website_name, w.domain, t.queries_count, t.metrics_json, t.providers_used_json, t.created_at
         FROM website_ai_visibility_tests t LEFT JOIN managed_websites w ON w.id = t.website_id WHERE t.user_id = ? ORDER BY t.created_at DESC LIMIT 40',
        [$uid]
    );
    $codeStats = ajk_query_one(
        "SELECT COUNT(*) AS c, COALESCE(SUM(files_examined), 0) AS f FROM scans WHERE user_id = ? AND status = 'COMPLETED'",
        [$uid]
    );
    $aiOps = (int) (ajk_query_one('SELECT COUNT(*) AS c FROM ai_usage_logs WHERE user_id = ?', [$uid])['c'] ?? 0);
    $completedCodeScans = (int) ($codeStats['c'] ?? 0);
    $totalFilesScanned = (int) ($codeStats['f'] ?? 0);
    $secScanCount = count($scanJobs);

    ajk_json([
        'entitlements' => $ent,
        'counts' => [
            'total_projects' => count($projects),
            'registered_websites' => count($websites),
            'files_scanned' => $totalFilesScanned,
            'websites_scanned' => count(array_filter($websites, static fn ($w) => !empty($w['last_scanned_at']))) + $secScanCount,
            'code_scans' => $completedCodeScans,
            'seo_audits' => count($seoAudits),
            'security_scans' => $secScanCount + $completedCodeScans,
            'website_security_scans' => $secScanCount,
            'ai_analysis_ops' => $aiOps,
        ],
        'projects' => $projects,
        'website_scans' => $scanJobs,
        'crawl_jobs' => $crawlJobs,
        'seo_audits' => $seoAudits,
        'seo_reports' => $seoReports,
        'ai_visibility_tests' => $aiVisTests,
        'ai_capabilities' => ajk_public_ai_capabilities(),
    ]);
}

// ---------------------------------------------------------------------------
// Projects CRUD (strict ownership + max_projects quota + URL validation)
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/v1/account/projects') {
    $u = ajk_require_auth();
    ajk_json(['projects' => ajk_query_all('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC', [(string) $u['id']])]);
}

if ($method === 'POST' && $path === '/api/v1/account/projects') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $ent = ajk_user_entitlements($uid);
    $b = ajk_json_body();
    $name = trim((string) ($b['name'] ?? ''));
    if ($name === '') ajk_json(['error' => 'Project name is required.'], 400);
    $sourceType = in_array((string) ($b['source_type'] ?? 'code'), ['code', 'website', 'mixed', 'zip'], true) ? (string) ($b['source_type'] ?? 'code') : 'code';
    $desc = substr(trim((string) ($b['description'] ?? '')), 0, 1000);
    $websiteUrl = trim((string) ($b['website_url'] ?? ''));
    if ($websiteUrl !== '' && !preg_match('/^https?:\/\//i', $websiteUrl)) {
        ajk_json(['error' => 'Website URL must start with http:// or https://.'], 400);
    }
    $maxProj = (int) ($ent['max_projects'] ?? -1);
    $existingCount = (int) (ajk_query_one('SELECT COUNT(*) AS c FROM projects WHERE user_id = ?', [$uid])['c'] ?? 0);
    if ($maxProj > 0 && $existingCount >= $maxProj) {
        ajk_json(['error' => "Your current plan allows up to {$maxProj} project(s). Upgrade to create more.", 'code' => 'QUOTA_EXCEEDED'], 403);
    }
    $id = ajk_id('prj');
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO projects (id, user_id, name, description, website_url, status, source_type, total_files, total_bytes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)',
        [$id, $uid, substr($name, 0, 120), $desc, substr($websiteUrl, 0, 500), 'active', $sourceType, $now, $now]
    );
    ajk_json(['project' => ajk_query_one('SELECT * FROM projects WHERE id = ?', [$id]), 'entitlements' => ajk_user_entitlements($uid)], 201);
}

if ($method === 'PUT' && preg_match('#^/api/v1/account/projects/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $proj = ajk_query_one('SELECT * FROM projects WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$proj) ajk_json(['error' => 'Project not found.'], 404);
    $b = ajk_json_body();
    $name = trim((string) ($b['name'] ?? $proj['name']));
    if ($name === '') ajk_json(['error' => 'Project name cannot be empty.'], 400);
    $websiteUrl = array_key_exists('website_url', $b) ? trim((string) $b['website_url']) : (string) ($proj['website_url'] ?? '');
    if ($websiteUrl !== '' && !preg_match('/^https?:\/\//i', $websiteUrl)) {
        ajk_json(['error' => 'Website URL must start with http:// or https://.'], 400);
    }
    $status = in_array((string) ($b['status'] ?? $proj['status'] ?? 'active'), ['active', 'archived'], true) ? (string) ($b['status'] ?? $proj['status'] ?? 'active') : 'active';
    $desc = array_key_exists('description', $b) ? substr(trim((string) $b['description']), 0, 1000) : (string) ($proj['description'] ?? '');
    $src = (string) ($b['source_type'] ?? $proj['source_type']);
    ajk_exec(
        'UPDATE projects SET name = ?, description = ?, website_url = ?, status = ?, source_type = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        [substr($name, 0, 120), $desc, substr($websiteUrl, 0, 500), $status, $src, ajk_now(), $m[1], $uid]
    );
    ajk_json(['project' => ajk_query_one('SELECT * FROM projects WHERE id = ?', [$m[1]])]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/account/projects/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $deleted = ajk_exec('DELETE FROM projects WHERE id = ? AND user_id = ?', [$m[1], $uid]);
    if ($deleted === 0) ajk_json(['error' => 'Project not found.'], 404);
    ajk_json(['ok' => true, 'entitlements' => ajk_user_entitlements($uid)]);
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
if ($method === 'POST' && preg_match('#^/api/v1/account/notifications/([a-zA-Z0-9_\-]+)/read$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_exec('UPDATE user_notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [$m[1], (string) $u['id']]);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && $path === '/api/v1/account/notifications/read-all') {
    $u = ajk_require_auth();
    ajk_exec('UPDATE user_notifications SET is_read = 1 WHERE user_id = ?', [(string) $u['id']]);
    ajk_json(['ok' => true]);
}

// ---------------------------------------------------------------------------
// Website Security Scanner (Domains & SSRF-Protected Jobs)
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/v1/scanner/domains') {
    $u = ajk_require_auth();
    ajk_json(['domains' => ajk_query_all('SELECT * FROM website_domains WHERE user_id = ? ORDER BY created_at DESC', [(string) $u['id']])]);
}

if ($method === 'POST' && $path === '/api/v1/scanner/domains') {
    $u = ajk_require_auth();
    $b = ajk_json_body();
    $raw = trim((string) ($b['domain'] ?? $b['url'] ?? ''));
    $rawHost = strtolower((string) (parse_url(preg_match('/^https?:\/\//i', $raw) ? $raw : 'https://' . $raw, PHP_URL_HOST) ?: ''));
    if ($rawHost === '' || $rawHost === 'localhost' || str_ends_with($rawHost, '.local')) {
        ajk_json(['error' => 'Please enter a valid public domain name.'], 400);
    }
    $id = ajk_id('dom');
    $now = ajk_now();
    $tok = 'ajk-verify-' . bin2hex(random_bytes(8));
    ajk_exec(
        'INSERT INTO website_domains (id, user_id, domain, verification_method, verification_token, status, last_error, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, (string) $u['id'], $rawHost, 'dns_txt', $tok, 'pending', '', $now, $now]
    );
    ajk_json(['domain' => ajk_query_one('SELECT * FROM website_domains WHERE id = ?', [$id])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/scanner/domains/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_exec('DELETE FROM website_domains WHERE id = ? AND user_id = ?', [$m[1], (string) $u['id']]);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && $path === '/api/v1/scanner/jobs') {
    $u = ajk_require_auth();
    $limit = max(1, min(100, (int) ($_GET['limit'] ?? 30)));
    $rows = ajk_query_all('SELECT * FROM website_scan_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ' . $limit, [(string) $u['id']]);
    ajk_json(['jobs' => $rows]);
}

if ($method === 'POST' && $path === '/api/v1/scanner/jobs') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $b = ajk_json_body();
    $targetUrl = trim((string) ($b['target_url'] ?? ''));
    $mode = (string) ($b['scan_mode'] ?? 'passive');
    $check = ajk_validate_public_url($targetUrl);
    if (!$check['ok']) ajk_json(['error' => $check['error']], 400);

    $res = ajk_safe_http_request('GET', $check['url'], [], null, 12, 1048576);
    if (!$res['ok']) ajk_json(['error' => $res['error'] ?? 'Website check failed.'], 502);

    $findings = [];
    $h = $res['headers'];
    $headerChecks = [
        'strict-transport-security' => ['HIGH', 'Missing Strict-Transport-Security (HSTS) header'],
        'content-security-policy' => ['MEDIUM', 'Missing Content-Security-Policy (CSP) header'],
        'x-content-type-options' => ['MEDIUM', 'Missing X-Content-Type-Options: nosniff header'],
        'x-frame-options' => ['MEDIUM', 'Missing X-Frame-Options header'],
        'referrer-policy' => ['LOW', 'Missing Referrer-Policy header'],
    ];
    foreach ($headerChecks as $hk => [$sev, $msg]) {
        if (empty($h[$hk])) {
            $findings[] = ['rule_id' => 'HDR-' . strtoupper(str_replace('-', '_', $hk)), 'severity' => $sev, 'title' => $msg, 'evidence' => 'Header absent on HTTP ' . $res['status']];
        }
    }
    if (!str_starts_with(strtolower($res['effective_url']), 'https://')) {
        $findings[] = ['rule_id' => 'TLS-NOT-HTTPS', 'severity' => 'HIGH', 'title' => 'Final URL is not served over HTTPS', 'evidence' => $res['effective_url']];
    }
    $high = count(array_filter($findings, static fn ($f) => $f['severity'] === 'HIGH'));
    $med = count(array_filter($findings, static fn ($f) => $f['severity'] === 'MEDIUM'));
    $low = count(array_filter($findings, static fn ($f) => $f['severity'] === 'LOW'));
    $risk = min(100, $high * 20 + $med * 10 + $low * 5);

    $jobId = ajk_id('wsj');
    $now = ajk_now();
    $result = [
        'http_status' => $res['status'],
        'effective_url' => $res['effective_url'],
        'headers' => $h,
        'findings' => $findings,
        'mode' => 'passive_php_http',
        'note' => 'Passive single-request SSRF-safe HTTP check on shared hosting (headless JS rendering unavailable).',
    ];
    ajk_exec(
        'INSERT INTO website_scan_jobs (id, user_id, target_url, hostname, scan_mode, domain_verified, status, progress_pct, current_stage, risk_score, findings_count, critical_count, high_count, medium_count, low_count, result_json, error_message, started_at, completed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, 100, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$jobId, $uid, $check['url'], $check['host'], $mode, 'completed', 'Completed', $risk, count($findings), $high, $med, $low, json_encode($result, JSON_UNESCAPED_SLASHES), '', $now, $now, $now, $now]
    );
    ajk_json(['job' => ajk_query_one('SELECT * FROM website_scan_jobs WHERE id = ?', [$jobId])], 201);
}

if ($method === 'GET' && preg_match('#^/api/v1/scanner/jobs/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $job = ajk_query_one('SELECT * FROM website_scan_jobs WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$job) ajk_json(['error' => 'Scan job not found.'], 404);
    ajk_json(['job' => $job]);
}

// ---------------------------------------------------------------------------
// Finance Calculate & Request Submission (Atomic + Idempotent)
// ---------------------------------------------------------------------------
if ($method === 'POST' && $path === '/api/v1/finance/calculate') {
    $b = ajk_json_body();
    $gwId = trim((string) ($b['gateway_id'] ?? ''));
    $amt = (float) ($b['amount_base'] ?? 0);
    if ($gwId === '' || $amt <= 0) ajk_json(['error' => 'Valid gateway_id and positive amount_base required.'], 400);
    $gw = ajk_query_one('SELECT * FROM finance_gateways WHERE id = ? AND is_enabled = 1 LIMIT 1', [$gwId]);
    if (!$gw) ajk_json(['error' => 'Enabled gateway not found.'], 404);
    ajk_json(['breakdown' => ajk_finance_calculate($gw, $amt)]);
}

if ($method === 'POST' && $path === '/api/v1/finance/requests') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $b = ajk_json_body();
    $type = ($b['request_type'] ?? '') === 'withdrawal' ? 'withdrawal' : 'deposit';
    $gwId = trim((string) ($b['gateway_id'] ?? ''));
    $amt = (float) ($b['amount_base'] ?? 0);
    $idem = substr(trim((string) ($b['idempotency_key'] ?? '')), 0, 120);
    if ($gwId === '' || $amt <= 0) ajk_json(['error' => 'Valid gateway and positive amount are required.'], 400);

    if ($idem !== '') {
        $existing = ajk_query_one('SELECT * FROM finance_requests WHERE idempotency_key = ? LIMIT 1', [$idem]);
        if ($existing) {
            if ((string) $existing['user_id'] !== $uid) {
                ajk_json(['error' => 'Idempotency key conflict.'], 409);
            }
            ajk_json(['request' => $existing, 'wallet' => ajk_get_wallet_summary($uid)]);
        }
    }

    $gw = ajk_query_one('SELECT * FROM finance_gateways WHERE id = ? AND kind = ? AND is_enabled = 1 LIMIT 1', [$gwId, $type]);
    if (!$gw) ajk_json(['error' => 'Selected gateway is unavailable.'], 404);
    if ($amt < (float) ($gw['min_amount'] ?? 0) || $amt > (float) ($gw['max_amount'] ?? 1000000)) {
        ajk_json(['error' => 'Requested amount is outside this gateway min/max range.'], 400);
    }

    $fields = ajk_query_all('SELECT * FROM finance_gateway_fields WHERE gateway_id = ? AND is_enabled = 1', [$gwId]);
    $formData = is_array($b['form_data'] ?? null) ? $b['form_data'] : [];
    foreach ($fields as $f) {
        $k = (string) $f['field_key'];
        if (!empty($f['is_required']) && !in_array((string) $f['field_type'], ['file', 'image', 'screenshot'], true)) {
            if (trim((string) ($formData[$k] ?? '')) === '') {
                ajk_json(['error' => 'Required field missing: ' . $f['field_label']], 400);
            }
        }
    }

    $calc = ajk_finance_calculate($gw, $amt);
    $reqId = ajk_id('freq');
    $now = ajk_now();
    $pdo = ajk_db();
    $pdo->beginTransaction();
    try {
        if ($type === 'withdrawal') {
            $cents = (int) round($amt * 100);
            $bal = ajk_get_wallet_summary($uid);
            if ($bal['available_cents'] < $cents) {
                $pdo->rollBack();
                ajk_json(['error' => 'Insufficient available wallet balance.'], 400);
            }
            ajk_exec(
                'INSERT INTO wallet_ledger (id, user_id, entry_type, amount_cents, currency, ref_id, idempotency_key, notes, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [ajk_id('wld'), $uid, 'withdrawal_hold', -$cents, (string) $gw['base_currency'], $reqId, $idem !== '' ? 'wd_hold_' . $idem : '', 'Reserved for withdrawal request', $now]
            );
        }
        ajk_exec(
            'INSERT INTO finance_requests (id, request_type, user_id, gateway_id, gateway_name, currency_code, base_currency, requested_amount_base, exchange_rate_snapshot, rate_direction_snapshot, converted_amount_gateway, fee_fixed_snapshot, fee_percent_snapshot, total_fee_amount, final_amount, form_data_json, attachments_json, status, tx_reference, admin_notes, idempotency_key, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $reqId, $type, $uid, $gwId, (string) $gw['name'], (string) $gw['currency_code'], (string) $gw['base_currency'],
                $amt, $calc['exchange_rate'], $calc['rate_direction'], $calc['converted_amount_gateway'],
                $calc['fee_fixed_amount'], $calc['fee_percent_rate'], $calc['total_fee_amount_gateway'], $calc['final_amount_gateway'],
                json_encode($formData, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
                json_encode(is_array($b['attachments'] ?? null) ? $b['attachments'] : [], JSON_UNESCAPED_SLASHES),
                'pending', '', '', $idem, $now, $now,
            ]
        );
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    ajk_json(['request' => ajk_query_one('SELECT * FROM finance_requests WHERE id = ?', [$reqId]), 'wallet' => ajk_get_wallet_summary($uid)], 201);
}

// ---------------------------------------------------------------------------
// Affiliates & Referrals (Track Click, Full Dashboard, Apply, Dynamic Withdrawals)
// ---------------------------------------------------------------------------
if (!function_exists('ajk_affiliate_settings')) {
    function ajk_affiliate_settings(): array
    {
        $row = ajk_query_one("SELECT * FROM affiliate_settings WHERE id = 'default' LIMIT 1");
        if (!$row) {
            return [
                'enabled' => true,
                'auto_approve_affiliates' => false,
                'commission_type' => 'percent',
                'default_first_rate' => 20.0,
                'default_renewal_rate' => 10.0,
                'recurring_enabled' => true,
                'min_payout_cents' => 2500,
                'max_payout_cents' => 0,
                'withdrawal_fee_cents' => 0,
                'hold_days' => 14,
                'cookie_days' => 30,
                'allow_self_referral' => false,
                'per_plan_rates' => new stdClass(),
            ];
        }
        $perPlan = json_decode((string) ($row['per_plan_rates_json'] ?? '{}'), true);
        if (!is_array($perPlan)) $perPlan = [];
        return [
            'enabled' => !empty($row['enabled']),
            'auto_approve_affiliates' => !empty($row['auto_approve_affiliates']),
            'commission_type' => ((string) ($row['commission_type'] ?? 'percent')) === 'fixed' ? 'fixed' : 'percent',
            'default_first_rate' => (float) ($row['default_first_rate'] ?? 20),
            'default_renewal_rate' => (float) ($row['default_renewal_rate'] ?? 10),
            'recurring_enabled' => !empty($row['recurring_enabled']),
            'min_payout_cents' => (int) ($row['min_payout_cents'] ?? 2500),
            'max_payout_cents' => (int) ($row['max_payout_cents'] ?? 0),
            'withdrawal_fee_cents' => (int) ($row['withdrawal_fee_cents'] ?? 0),
            'hold_days' => (int) ($row['hold_days'] ?? 14),
            'cookie_days' => (int) ($row['cookie_days'] ?? 30),
            'allow_self_referral' => !empty($row['allow_self_referral']),
            'per_plan_rates' => count($perPlan) > 0 ? $perPlan : new stdClass(),
            'updated_at' => (string) ($row['updated_at'] ?? ''),
        ];
    }
}

if (!function_exists('ajk_list_withdrawal_gateways')) {
    function ajk_list_withdrawal_gateways(): array
    {
        $rows = ajk_query_all("SELECT * FROM finance_gateways WHERE kind = 'withdrawal' AND is_enabled = 1 ORDER BY display_order ASC, name ASC");
        $out = [];
        foreach ($rows as $row) {
            $id = (string) $row['id'];
            $fRows = ajk_query_all('SELECT * FROM finance_gateway_fields WHERE gateway_id = ? AND is_enabled = 1 ORDER BY display_order ASC, field_key ASC', [$id]);
            $fields = [];
            foreach ($fRows as $f) {
                $opts = json_decode((string) ($f['options_json'] ?? '[]'), true);
                if (!is_array($opts)) $opts = [];
                $fields[] = [
                    'id' => (string) $f['id'],
                    'gateway_id' => (string) $f['gateway_id'],
                    'field_key' => (string) $f['field_key'],
                    'field_label' => (string) $f['field_label'],
                    'field_type' => (string) ($f['field_type'] ?? 'text'),
                    'placeholder' => (string) ($f['placeholder'] ?? ''),
                    'help_text' => (string) ($f['help_text'] ?? ''),
                    'default_value' => (string) ($f['default_value'] ?? ''),
                    'options' => array_values(array_map('strval', $opts)),
                    'is_required' => !empty($f['is_required']),
                    'min_length' => $f['min_length'] !== null ? (int) $f['min_length'] : null,
                    'max_length' => $f['max_length'] !== null ? (int) $f['max_length'] : null,
                    'min_value' => $f['min_value'] !== null ? (float) $f['min_value'] : null,
                    'max_value' => $f['max_value'] !== null ? (float) $f['max_value'] : null,
                    'accepted_formats' => (string) ($f['accepted_formats'] ?? ''),
                    'max_file_bytes' => (int) ($f['max_file_bytes'] ?? 5242880),
                    'display_order' => (int) ($f['display_order'] ?? 0),
                    'is_enabled' => !empty($f['is_enabled']),
                ];
            }
            $out[] = [
                'id' => $id,
                'kind' => 'withdrawal',
                'slug' => (string) ($row['slug'] ?? $id),
                'name' => (string) $row['name'],
                'logo_data_url' => (string) ($row['logo_data_url'] ?? ''),
                'country' => (string) ($row['country'] ?? 'Global'),
                'currency_name' => (string) ($row['currency_name'] ?? 'US Dollar'),
                'currency_code' => (string) ($row['currency_code'] ?? 'USD'),
                'base_currency' => (string) ($row['base_currency'] ?? 'USD'),
                'exchange_rate' => (float) ($row['exchange_rate'] ?? 1),
                'rate_direction' => ((string) ($row['rate_direction'] ?? 'base_to_gateway')) === 'gateway_to_base' ? 'gateway_to_base' : 'base_to_gateway',
                'decimal_precision' => (int) ($row['decimal_precision'] ?? 2),
                'rate_source' => ((string) ($row['rate_source'] ?? 'manual')) === 'api' ? 'api' : 'manual',
                'rate_updated_at' => (string) ($row['rate_updated_at'] ?? $row['updated_at'] ?? ''),
                'is_default_currency' => !empty($row['is_default_currency']),
                'min_amount' => (float) ($row['min_amount'] ?? 0),
                'max_amount' => (float) ($row['max_amount'] ?? 10000),
                'fee_fixed_enabled' => !empty($row['fee_fixed_enabled']),
                'fee_fixed_amount' => (float) ($row['fee_fixed_amount'] ?? 0),
                'fee_percent_enabled' => !empty($row['fee_percent_enabled']),
                'fee_percent_rate' => (float) ($row['fee_percent_rate'] ?? 0),
                'fee_direction' => ((string) ($row['fee_direction'] ?? 'add')) === 'deduct' ? 'deduct' : 'add',
                'instructions_html_safe' => (string) ($row['instructions_html_safe'] ?? ''),
                'display_order' => (int) ($row['display_order'] ?? 0),
                'is_enabled' => true,
                'fields' => $fields,
            ];
        }
        return $out;
    }
}

if (!function_exists('ajk_affiliate_dashboard')) {
    function ajk_affiliate_dashboard(string $uid): array
    {
        $settings = ajk_affiliate_settings();
        $withdrawalGateways = ajk_list_withdrawal_gateways();
        $aff = ajk_query_one(
            'SELECT a.*, u.email, u.full_name FROM affiliates a JOIN users u ON u.id = a.user_id WHERE a.user_id = ? LIMIT 1',
            [$uid]
        );
        $perPlanArr = is_array($settings['per_plan_rates']) ? $settings['per_plan_rates'] : [];
        $commType = (string) ($aff['commission_type'] ?? $settings['commission_type'] ?? 'percent') === 'fixed' ? 'fixed' : 'percent';
        $defFirst = (float) ($aff['first_commission_rate'] ?? $settings['default_first_rate'] ?? 20);
        $defRen = (float) ($aff['renewal_commission_rate'] ?? $settings['default_renewal_rate'] ?? 10);
        $plans = ajk_query_all('SELECT id, slug, name, is_free FROM plans WHERE is_active = 1 AND is_archived = 0 ORDER BY sort_order ASC, created_at ASC');
        $packageRates = [];
        foreach ($plans as $p) {
            if (!empty($p['is_free'])) continue;
            $slug = (string) ($p['slug'] ?? '');
            $hasOverride = isset($perPlanArr[$slug]) && is_numeric($perPlanArr[$slug]);
            $packageRates[] = [
                'plan_id' => (string) $p['id'],
                'plan_slug' => $slug,
                'plan_name' => (string) ($p['name'] ?? $slug),
                'commission_type' => $commType,
                'first_rate' => $hasOverride ? (float) $perPlanArr[$slug] : $defFirst,
                'renewal_rate' => !empty($settings['recurring_enabled']) ? $defRen : 0.0,
                'has_override' => $hasOverride,
            ];
        }

        if (!$aff) {
            $origin = function_exists('ajk_resolve_origin') ? ajk_resolve_origin() : 'http://localhost';
            return [
                'enrolled' => false,
                'settings' => $settings,
                'detected_base_url' => $origin,
                'referral_base_url' => $origin . '/?ref=',
                'package_rates' => $packageRates,
                'withdrawal_gateways' => $withdrawalGateways,
                'affiliate' => null,
                'stats' => null,
                'referrals' => [],
                'package_earnings' => [],
                'commissions' => [],
                'payouts' => [],
            ];
        }

        $affId = (string) $aff['id'];
        $now = ajk_now();
        ajk_exec(
            "UPDATE affiliate_commissions SET status = 'payable', updated_at = ? WHERE affiliate_id = ? AND status = 'pending' AND hold_until IS NOT NULL AND hold_until <= ?",
            [$now, $affId, $now]
        );

        $clicks = (int) (ajk_query_one('SELECT COUNT(*) AS c FROM affiliate_clicks WHERE affiliate_id = ?', [$affId])['c'] ?? 0);
        $signups = (int) (ajk_query_one('SELECT COUNT(*) AS c FROM affiliate_referrals WHERE affiliate_id = ? AND fraud_flag = 0', [$affId])['c'] ?? 0);
        $conversions = (int) (ajk_query_one("SELECT COUNT(DISTINCT referred_user_id) AS c FROM affiliate_commissions WHERE affiliate_id = ? AND status NOT IN ('reversed', 'rejected')", [$affId])['c'] ?? 0);
        $accountOnly = max(0, $signups - $conversions);

        $sums = ajk_query_one(
            "SELECT
                COALESCE(SUM(CASE WHEN status = 'pending' THEN commission_amount_cents ELSE 0 END), 0) AS pending_cents,
                COALESCE(SUM(CASE WHEN status IN ('approved', 'payable') THEN commission_amount_cents ELSE 0 END), 0) AS payable_cents,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN commission_amount_cents ELSE 0 END), 0) AS paid_cents,
                COALESCE(SUM(CASE WHEN status = 'reversed' THEN commission_amount_cents ELSE 0 END), 0) AS reversed_cents
             FROM affiliate_commissions WHERE affiliate_id = ?",
            [$affId]
        ) ?: [];

        $pendingPayoutReq = (int) (ajk_query_one(
            "SELECT COALESCE(SUM(amount_cents), 0) AS s FROM affiliate_payouts WHERE affiliate_id = ? AND status IN ('requested', 'approved')",
            [$affId]
        )['s'] ?? 0);

        $pendingCents = (int) ($sums['pending_cents'] ?? 0);
        $payableCents = (int) ($sums['payable_cents'] ?? 0);
        $paidCents = (int) ($sums['paid_cents'] ?? 0);
        $reversedCents = (int) ($sums['reversed_cents'] ?? 0);
        $availableCents = max(0, $payableCents - $pendingPayoutReq);

        $commissions = ajk_query_all(
            'SELECT c.*, u.email AS referred_user_email, u.full_name AS referred_user_name, pl.name AS plan_name, pl.slug AS plan_slug
             FROM affiliate_commissions c
             LEFT JOIN users u ON u.id = c.referred_user_id
             LEFT JOIN payments p ON p.id = c.payment_id
             LEFT JOIN plans pl ON pl.id = p.plan_id
             WHERE c.affiliate_id = ? ORDER BY c.created_at DESC LIMIT 100',
            [$affId]
        );

        $rawPayouts = ajk_query_all('SELECT * FROM affiliate_payouts WHERE affiliate_id = ? ORDER BY created_at DESC LIMIT 50', [$affId]);
        $payouts = [];
        foreach ($rawPayouts as $p) {
            $pd = json_decode((string) ($p['payout_details_json'] ?? '{}'), true);
            $p['fee_cents'] = (int) ($p['fee_cents'] ?? 0);
            $p['net_amount_cents'] = (int) ($p['net_amount_cents'] ?? $p['amount_cents'] ?? 0);
            $p['payout_details'] = is_array($pd) ? $pd : new stdClass();
            $payouts[] = $p;
        }

        $refRows = ajk_query_all(
            "SELECT r.id, r.referred_user_id, r.referral_code, r.fraud_flag, r.created_at,
                    u.email AS referred_email, u.full_name AS referred_name,
                    COALESCE(agg.orders_count, 0) AS orders_count,
                    COALESCE(agg.total_order_cents, 0) AS total_order_cents,
                    COALESCE(agg.total_earned_cents, 0) AS total_earned_cents,
                    COALESCE(agg.purchased_packages, '') AS purchased_packages
             FROM affiliate_referrals r
             JOIN users u ON u.id = r.referred_user_id
             LEFT JOIN (
                SELECT c.referred_user_id AS uid,
                       COUNT(*) AS orders_count,
                       COALESCE(SUM(c.order_amount_cents), 0) AS total_order_cents,
                       COALESCE(SUM(c.commission_amount_cents), 0) AS total_earned_cents,
                       GROUP_CONCAT(DISTINCT COALESCE(pl.name, 'Package')) AS purchased_packages
                FROM affiliate_commissions c
                LEFT JOIN payments p ON p.id = c.payment_id
                LEFT JOIN plans pl ON pl.id = p.plan_id
                WHERE c.affiliate_id = ? AND c.status NOT IN ('reversed', 'rejected')
                GROUP BY c.referred_user_id
             ) agg ON agg.uid = r.referred_user_id
             WHERE r.affiliate_id = ?
             ORDER BY r.created_at DESC LIMIT 100",
            [$affId, $affId]
        );
        $referrals = [];
        foreach ($refRows as $r) {
            $oc = (int) ($r['orders_count'] ?? 0);
            $referrals[] = [
                'id' => (string) $r['id'],
                'referred_user_id' => (string) $r['referred_user_id'],
                'referral_code' => (string) $r['referral_code'],
                'fraud_flag' => (int) ($r['fraud_flag'] ?? 0),
                'created_at' => (string) $r['created_at'],
                'referred_email' => (string) ($r['referred_email'] ?? ''),
                'referred_name' => (string) ($r['referred_name'] ?? ''),
                'stage' => $oc > 0 ? 'purchased' : 'account_created',
                'orders_count' => $oc,
                'purchased_packages' => (string) ($r['purchased_packages'] ?? ''),
                'total_order_cents' => (int) ($r['total_order_cents'] ?? 0),
                'total_earned_cents' => (int) ($r['total_earned_cents'] ?? 0),
            ];
        }

        $pkgEarnRows = ajk_query_all(
            "SELECT COALESCE(pl.id, 'unknown') AS plan_id,
                    COALESCE(pl.slug, 'unknown') AS plan_slug,
                    COALESCE(pl.name, 'Subscription Package') AS plan_name,
                    COUNT(*) AS sales_count,
                    COUNT(DISTINCT c.referred_user_id) AS buyers_count,
                    COALESCE(SUM(c.order_amount_cents), 0) AS gross_sales_cents,
                    COALESCE(SUM(c.commission_amount_cents), 0) AS earned_cents
             FROM affiliate_commissions c
             LEFT JOIN payments p ON p.id = c.payment_id
             LEFT JOIN plans pl ON pl.id = p.plan_id
             WHERE c.affiliate_id = ? AND c.status NOT IN ('reversed', 'rejected')
             GROUP BY COALESCE(pl.id, 'unknown'), COALESCE(pl.slug, 'unknown'), COALESCE(pl.name, 'Subscription Package')
             ORDER BY earned_cents DESC, sales_count DESC",
            [$affId]
        );
        $packageEarnings = [];
        foreach ($pkgEarnRows as $pe) {
            $packageEarnings[] = [
                'plan_id' => (string) $pe['plan_id'],
                'plan_slug' => (string) $pe['plan_slug'],
                'plan_name' => (string) $pe['plan_name'],
                'sales_count' => (int) ($pe['sales_count'] ?? 0),
                'buyers_count' => (int) ($pe['buyers_count'] ?? 0),
                'gross_sales_cents' => (int) ($pe['gross_sales_cents'] ?? 0),
                'earned_cents' => (int) ($pe['earned_cents'] ?? 0),
            ];
        }

        $affDetails = json_decode((string) ($aff['payout_details_json'] ?? '{}'), true);
        $aff['payout_details'] = is_array($affDetails) ? $affDetails : new stdClass();

        $origin = function_exists('ajk_resolve_origin') ? ajk_resolve_origin() : 'http://localhost';
        return [
            'enrolled' => true,
            'settings' => $settings,
            'detected_base_url' => $origin,
            'referral_base_url' => $origin . '/?ref=',
            'package_rates' => $packageRates,
            'withdrawal_gateways' => $withdrawalGateways,
            'affiliate' => $aff,
            'stats' => [
                'clicks' => $clicks,
                'signups' => $signups,
                'account_only_count' => $accountOnly,
                'conversions' => $conversions,
                'paid_conversions_count' => $conversions,
                'conversion_rate_pct' => $clicks > 0 ? round(($conversions / $clicks) * 100, 1) : 0.0,
                'pending_cents' => $pendingCents,
                'payable_cents' => $payableCents,
                'available_for_payout_cents' => $availableCents,
                'paid_cents' => $paidCents,
                'reversed_cents' => $reversedCents,
                'total_earned_cents' => $pendingCents + $payableCents + $paidCents,
            ],
            'referrals' => $referrals,
            'package_earnings' => $packageEarnings,
            'commissions' => $commissions,
            'payouts' => $payouts,
        ];
    }
}

if ($method === 'POST' && $path === '/api/v1/affiliates/track-click') {
    $b = ajk_json_body();
    $code = strtoupper(trim((string) ($b['referral_code'] ?? '')));
    $aff = $code !== '' ? ajk_query_one("SELECT id FROM affiliates WHERE referral_code = ? AND status = 'approved' LIMIT 1", [$code]) : null;
    if ($aff) {
        ajk_exec(
            'INSERT INTO affiliate_clicks (id, affiliate_id, referral_code, landing_path, ip_hash, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('acl'), (string) $aff['id'], $code, substr((string) ($b['landing_path'] ?? '/'), 0, 200), hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? '')), substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 200), ajk_now()]
        );
        ajk_json(['recorded' => true]);
    }
    ajk_json(['recorded' => false]);
}

if ($method === 'GET' && $path === '/api/v1/affiliates/me') {
    $u = ajk_require_auth();
    ajk_json(ajk_affiliate_dashboard((string) $u['id']));
}

if ($method === 'POST' && $path === '/api/v1/affiliates/apply') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $b = ajk_json_body();
    $settings = ajk_affiliate_settings();
    if (empty($settings['enabled'])) {
        ajk_json(['error' => 'Affiliate program is currently disabled by the administrator.'], 400);
    }
    $existing = ajk_query_one('SELECT * FROM affiliates WHERE user_id = ? LIMIT 1', [$uid]);
    $now = ajk_now();
    if ($existing) {
        $updatedCode = (string) $existing['referral_code'];
        $prefRaw = strtoupper(preg_replace('/[^A-Z0-9_-]/', '', (string) ($b['preferred_code'] ?? '')));
        if (strlen($prefRaw) >= 3 && $prefRaw !== $updatedCode) {
            $taken = ajk_query_one('SELECT id FROM affiliates WHERE UPPER(referral_code) = ? AND id != ? LIMIT 1', [$prefRaw, (string) $existing['id']]);
            if ($taken) {
                ajk_json(['error' => "Referral code '{$prefRaw}' is already taken by another affiliate."], 400);
            }
            ajk_exec('UPDATE affiliates SET referral_code = ?, updated_at = ? WHERE id = ?', [$prefRaw, $now, (string) $existing['id']]);
            $updatedCode = $prefRaw;
        }
        if (!empty($b['payout_method']) || isset($b['payout_details'])) {
            $pm = substr((string) ($b['payout_method'] ?? $existing['payout_method'] ?? 'bank_transfer'), 0, 60);
            $pd = is_array($b['payout_details'] ?? null) ? json_encode($b['payout_details'], JSON_UNESCAPED_SLASHES) : (string) ($existing['payout_details_json'] ?? '{}');
            ajk_exec('UPDATE affiliates SET payout_method = ?, payout_details_json = ?, updated_at = ? WHERE id = ?', [$pm, $pd, $now, (string) $existing['id']]);
        }
        $dash = ajk_affiliate_dashboard($uid);
        ajk_json(['affiliate' => $dash['affiliate'], 'dashboard' => $dash]);
    }

    $desired = strtoupper(preg_replace('/[^A-Z0-9_-]/', '', (string) ($b['preferred_code'] ?? '')));
    if (strlen($desired) < 3) {
        $nameClean = strtoupper(substr(preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($u['full_name'] ?? '')), 0, 24));
        $emailPrefix = strtoupper(substr(preg_replace('/[^a-zA-Z0-9_-]/', '', explode('@', (string) ($u['email'] ?? ''))[0]), 0, 24));
        $desired = strlen($nameClean) >= 3 ? $nameClean : (strlen($emailPrefix) >= 3 ? $emailPrefix : 'PARTNER');
    }

    $code = $desired;
    $counter = 1;
    while (ajk_query_one('SELECT id FROM affiliates WHERE UPPER(referral_code) = ? LIMIT 1', [$code])) {
        $counter++;
        $code = substr($desired, 0, 26) . '_' . $counter;
    }

    $status = !empty($settings['auto_approve_affiliates']) ? 'approved' : 'pending';
    $id = ajk_id('aff');
    $pm = substr((string) ($b['payout_method'] ?? 'bank_transfer'), 0, 60);
    $pd = is_array($b['payout_details'] ?? null) ? json_encode($b['payout_details'], JSON_UNESCAPED_SLASHES) : '{}';
    $notes = substr((string) ($b['notes'] ?? ''), 0, 400);
    ajk_exec(
        'INSERT INTO affiliates (id, user_id, referral_code, status, commission_type, first_commission_rate, renewal_commission_rate, payout_method, payout_details_json, notes, approved_by, approved_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $id, $uid, $code, $status,
            (string) ($settings['commission_type'] ?? 'percent'),
            (float) ($settings['default_first_rate'] ?? 20),
            (float) ($settings['default_renewal_rate'] ?? 10),
            $pm, $pd, $notes,
            $status === 'approved' ? 'auto' : null,
            $status === 'approved' ? $now : null,
            $now, $now,
        ]
    );
    ajk_notify_user($uid, $status === 'approved' ? 'Affiliate Account Approved' : 'Affiliate Application Submitted', $status === 'approved' ? "Your referral code {$code} is now active." : "Your referral application ({$code}) is pending review.", 'affiliate');
    $dash = ajk_affiliate_dashboard($uid);
    ajk_json(['affiliate' => $dash['affiliate'], 'dashboard' => $dash], 201);
}

if ($method === 'PUT' && $path === '/api/v1/affiliates/referral-code') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $b = ajk_json_body();
    $aff = ajk_query_one('SELECT * FROM affiliates WHERE user_id = ? LIMIT 1', [$uid]);
    if (!$aff) {
        ajk_json(['error' => 'Affiliate profile not found.'], 404);
    }
    $newCode = strtoupper(substr(preg_replace('/[^A-Z0-9_-]/', '', (string) ($b['referral_code'] ?? '')), 0, 32));
    if (strlen($newCode) < 3) {
        ajk_json(['error' => 'Referral code must be at least 3 alphanumeric characters.'], 400);
    }
    $taken = ajk_query_one('SELECT id FROM affiliates WHERE UPPER(referral_code) = ? AND id != ? LIMIT 1', [$newCode, (string) $aff['id']]);
    if ($taken) {
        ajk_json(['error' => "Referral code '{$newCode}' is already taken by another affiliate."], 400);
    }
    $oldCode = (string) $aff['referral_code'];
    $now = ajk_now();
    ajk_exec('UPDATE affiliates SET referral_code = ?, updated_at = ? WHERE id = ?', [$newCode, $now, (string) $aff['id']]);
    ajk_exec('UPDATE affiliate_clicks SET referral_code = ? WHERE affiliate_id = ? AND referral_code = ?', [$newCode, (string) $aff['id'], $oldCode]);
    ajk_exec('UPDATE affiliate_referrals SET referral_code = ? WHERE affiliate_id = ? AND referral_code = ?', [$newCode, (string) $aff['id'], $oldCode]);
    $dash = ajk_affiliate_dashboard($uid);
    ajk_json(['ok' => true, 'referral_code' => $newCode, 'dashboard' => $dash]);
}

if ($method === 'POST' && $path === '/api/v1/affiliates/payouts') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $b = ajk_json_body();
    $dash = ajk_affiliate_dashboard($uid);
    if (empty($dash['enrolled']) || empty($dash['affiliate'])) {
        ajk_json(['error' => 'Affiliate profile not found.'], 400);
    }
    $aff = $dash['affiliate'];
    if ((string) ($aff['status'] ?? '') !== 'approved') {
        ajk_json(['error' => 'Affiliate account must be approved before requesting payouts.'], 400);
    }
    $affId = (string) $aff['id'];
    $idem = substr(trim((string) ($b['idempotency_key'] ?? '')), 0, 120);
    if ($idem !== '') {
        $dup = ajk_query_one('SELECT * FROM affiliate_payouts WHERE idempotency_key = ? LIMIT 1', [$idem]);
        if ($dup) {
            if ((string) $dup['affiliate_id'] !== $affId) ajk_json(['error' => 'Idempotency key belongs to another account.'], 409);
            ajk_json(['payout' => $dup, 'dashboard' => $dash]);
        }
    }

    $stats = $dash['stats'];
    $settings = $dash['settings'];
    $availCents = (int) ($stats['available_for_payout_cents'] ?? 0);
    $minCents = (int) ($settings['min_payout_cents'] ?? 2500);
    $maxCents = (int) ($settings['max_payout_cents'] ?? 0);
    $feeCents = max(0, (int) ($settings['withdrawal_fee_cents'] ?? 0));
    if ($availCents <= 0) ajk_json(['error' => 'No payable commission balance available.'], 400);

    $reqCents = isset($b['amount_cents']) && is_numeric($b['amount_cents']) ? (int) round((float) $b['amount_cents']) : $availCents;
    if ($reqCents <= 0) ajk_json(['error' => 'Withdrawal amount must be greater than zero.'], 400);
    if ($reqCents > $availCents) ajk_json(['error' => 'Requested amount exceeds available affiliate balance.'], 400);
    if ($reqCents < $minCents) ajk_json(['error' => 'Minimum payout threshold is $' . number_format($minCents / 100, 2) . '.'], 400);
    if ($maxCents > 0 && $reqCents > $maxCents) ajk_json(['error' => 'Maximum single payout limit is $' . number_format($maxCents / 100, 2) . '.'], 400);

    $resolvedMethod = substr((string) ($b['payout_method'] ?? $aff['payout_method'] ?? 'bank_transfer'), 0, 60);
    $rawDetails = is_array($b['payout_details'] ?? null) ? $b['payout_details'] : [];
    $resolvedDetails = $rawDetails;

    $gwId = trim((string) ($b['gateway_id'] ?? ''));
    if ($gwId !== '') {
        $selectedGw = null;
        foreach ($dash['withdrawal_gateways'] as $gw) {
            if ((string) $gw['id'] === $gwId) {
                $selectedGw = $gw;
                break;
            }
        }
        if (!$selectedGw) ajk_json(['error' => 'Selected withdrawal gateway is unavailable.'], 400);

        $reqUsd = $reqCents / 100.0;
        if ($selectedGw['min_amount'] > 0 && $reqUsd < $selectedGw['min_amount']) {
            ajk_json(['error' => 'Minimum withdrawal for ' . $selectedGw['name'] . ' is $' . number_format($selectedGw['min_amount'], 2) . '.'], 400);
        }
        if ($selectedGw['max_amount'] > 0 && $reqUsd > $selectedGw['max_amount']) {
            ajk_json(['error' => 'Maximum withdrawal for ' . $selectedGw['name'] . ' is $' . number_format($selectedGw['max_amount'], 2) . '.'], 400);
        }

        $cleanFields = [];
        foreach ($selectedGw['fields'] as $f) {
            if (empty($f['is_enabled']) || $f['field_type'] === 'hidden') continue;
            $val = trim((string) ($rawDetails[$f['field_key']] ?? ''));
            if ($val === '') {
                if (!empty($f['is_required'])) {
                    ajk_json(['error' => 'Required withdrawal detail missing: "' . $f['field_label'] . '".'], 400);
                }
                continue;
            }
            if ($f['min_length'] !== null && strlen($val) < $f['min_length']) {
                ajk_json(['error' => '"' . $f['field_label'] . '" must be at least ' . $f['min_length'] . ' characters.'], 400);
            }
            if ($f['max_length'] !== null && strlen($val) > $f['max_length']) {
                ajk_json(['error' => '"' . $f['field_label'] . '" must be at most ' . $f['max_length'] . ' characters.'], 400);
            }
            if ($f['field_type'] === 'email' && !filter_var($val, FILTER_VALIDATE_EMAIL)) {
                ajk_json(['error' => '"' . $f['field_label'] . '" must be a valid email address.'], 400);
            }
            $cleanFields[$f['field_key']] = substr($val, 0, 2000);
        }

        $rate = $selectedGw['exchange_rate'] > 0 ? $selectedGw['exchange_rate'] : 1.0;
        $conv = $selectedGw['rate_direction'] === 'gateway_to_base' ? $reqUsd / $rate : $reqUsd * $rate;
        $gwFixed = !empty($selectedGw['fee_fixed_enabled']) ? max(0.0, (float) $selectedGw['fee_fixed_amount']) : 0.0;
        $gwPct = !empty($selectedGw['fee_percent_enabled']) ? max(0.0, ($conv * (float) $selectedGw['fee_percent_rate']) / 100.0) : 0.0;
        $totGwFee = $gwFixed + $gwPct;
        $gwFeeUsd = $selectedGw['rate_direction'] === 'gateway_to_base' ? $totGwFee * $rate : $totGwFee / $rate;
        $feeCents += max(0, (int) round($gwFeeUsd * 100));
        $resolvedMethod = substr((string) $selectedGw['name'], 0, 60);
        $resolvedDetails = array_merge([
            '_gateway_id' => $selectedGw['id'],
            '_gateway_name' => $selectedGw['name'],
            '_currency_code' => $selectedGw['currency_code'],
        ], $cleanFields);
    }

    if ($feeCents >= $reqCents) ajk_json(['error' => 'Withdrawal amount must exceed configured payout fee.'], 400);
    $netCents = $reqCents - $feeCents;
    $open = ajk_query_one("SELECT id FROM affiliate_payouts WHERE affiliate_id = ? AND status IN ('requested', 'approved') LIMIT 1", [$affId]);
    if ($open) ajk_json(['error' => 'You already have a pending payout request awaiting review.'], 400);

    $payId = ajk_id('apay');
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO affiliate_payouts (id, affiliate_id, amount_cents, fee_cents, net_amount_cents, currency, payout_method, payout_details_json, status, transaction_reference, admin_notes, reviewed_by, reviewed_at, idempotency_key, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)',
        [$payId, $affId, $reqCents, $feeCents, $netCents, 'USD', $resolvedMethod, json_encode($resolvedDetails, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'requested', '', '', $idem, $now, $now]
    );
    ajk_notify_user($uid, 'Payout Request Submitted', 'Your payout request for $' . number_format($reqCents / 100, 2) . " via {$resolvedMethod} is awaiting review.", 'affiliate');
    ajk_json(['payout' => ajk_query_one('SELECT * FROM affiliate_payouts WHERE id = ?', [$payId]), 'dashboard' => ajk_affiliate_dashboard($uid)], 201);
}

// ---------------------------------------------------------------------------
// Multi-Provider DB-Backed AI Assist Proxy
// ---------------------------------------------------------------------------
if ($method === 'POST' && $path === '/api/v1/ai/assist') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $ent = ajk_user_entitlements($uid);
    if (empty($ent['ai_allowed'])) {
        ajk_json(['error' => 'AI assistance is not enabled for your current plan.', 'code' => 'AI_PLAN_REQUIRED'], 403);
    }
    $provider = ajk_get_active_ai_provider();
    if (!$provider) {
        ajk_json([
            'status' => 'BLOCKED',
            'code' => 'AI_NOT_CONFIGURED',
            'error' => 'No AI provider is enabled with a valid API key. Configure one in Admin Panel -> AI Providers or config/app.php.',
        ], 503);
    }
    $b = ajk_json_body();
    $userPrompt = trim((string) ($b['prompt'] ?? $b['finding_description'] ?? $b['finding_title'] ?? ''));
    if ($userPrompt === '') ajk_json(['error' => 'Prompt or finding context is required.'], 400);
    $sysPrompt = 'You are the code quality assistant for AJK CodeDoctor AI. Analyze ONLY the redacted static finding context provided. Respond concisely.';
    $res = ajk_invoke_ai_provider($provider, $sysPrompt, substr($userPrompt, 0, 8000));
    ajk_exec(
        'INSERT INTO ai_usage_logs (id, user_id, provider_id, model, action_type, status, prompt_tokens, completion_tokens, latency_ms, error_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('aiu'), $uid, (string) $provider['id'], (string) ($provider['default_model'] ?? ''), substr((string) ($b['action'] ?? 'explain_issue'), 0, 40), $res['ok'] ? 'success' : 'error', (int) ($res['prompt_tokens'] ?? 0), (int) ($res['completion_tokens'] ?? 0), $res['latency_ms'], substr((string) ($res['error'] ?? ''), 0, 260), ajk_now()]
    );
    if (!$res['ok']) {
        ajk_json(['ok' => false, 'error' => $res['error'] ?? 'AI provider request failed.', 'http_status' => $res['http_status']], 502);
    }
    ajk_json([
        'ok' => true,
        'provider_name' => (string) ($provider['display_name'] ?? $provider['provider_key']),
        'model_used' => (string) ($provider['default_model'] ?? ''),
        'response_markdown' => $res['text'],
        'response' => $res['text'],
        'usage' => ['prompt_tokens' => (int) ($res['prompt_tokens'] ?? 0), 'completion_tokens' => (int) ($res['completion_tokens'] ?? 0), 'latency_ms' => $res['latency_ms']],
    ]);
}

// ---------------------------------------------------------------------------
// User API Keys Management (hashed at rest with SHA-256)
// ---------------------------------------------------------------------------
if ($method === 'GET' && $path === '/api/v1/account/api-keys') {
    $u = ajk_require_auth();
    $rows = ajk_query_all(
        'SELECT id, name, key_prefix, scopes_json, last_used_at, expires_at, revoked_at, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC',
        [(string) $u['id']]
    );
    ajk_json(['api_keys' => $rows]);
}

if ($method === 'POST' && $path === '/api/v1/account/api-keys') {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $b = ajk_json_body();
    $name = trim((string) ($b['name'] ?? 'API Key'));
    if ($name === '') ajk_json(['error' => 'Key name is required.'], 400);
    $rawSecret = 'ajk_' . bin2hex(random_bytes(24));
    $prefix = substr($rawSecret, 0, 12);
    $hash = hash('sha256', $rawSecret);
    $id = ajk_id('apk');
    $now = ajk_now();
    $scopes = is_array($b['scopes'] ?? null) ? array_values($b['scopes']) : ['read'];
    ajk_exec(
        'INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, scopes_json, last_used_at, expires_at, revoked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)',
        [$id, $uid, substr($name, 0, 100), $prefix, $hash, json_encode($scopes, JSON_UNESCAPED_SLASHES), $now]
    );
    ajk_json(['api_key' => $rawSecret, 'record' => ['id' => $id, 'name' => substr($name, 0, 100), 'key_prefix' => $prefix, 'scopes' => $scopes, 'created_at' => $now]], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/account/api-keys/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $deleted = ajk_exec('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ?', [ajk_now(), $m[1], (string) $u['id']]);
    if ($deleted === 0) ajk_json(['error' => 'API key not found.'], 404);
    ajk_json(['ok' => true]);
}

// ---------------------------------------------------------------------------
// Scanner Domain DNS Verification, Job Cancel & Report Export
// ---------------------------------------------------------------------------
if ($method === 'POST' && preg_match('#^/api/v1/scanner/domains/([a-zA-Z0-9_\-]+)/verify$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $dom = ajk_query_one('SELECT * FROM website_domains WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$dom) ajk_json(['error' => 'Domain not found.'], 404);
    $host = (string) $dom['domain'];
    $token = (string) $dom['verification_token'];
    $matched = false;
    $errMsg = '';
    if (function_exists('dns_get_record')) {
        $records = @dns_get_record($host, DNS_TXT);
        if (is_array($records)) {
            foreach ($records as $rec) {
                $txt = (string) ($rec['txt'] ?? '');
                if ($txt !== '' && str_contains($txt, $token)) {
                    $matched = true;
                    break;
                }
            }
        }
        if (!$matched) {
            $errMsg = "DNS TXT record containing token \"{$token}\" not found for {$host}.";
        }
    } else {
        $errMsg = 'PHP dns_get_record() is unavailable on this hosting environment.';
    }
    $now = ajk_now();
    ajk_exec(
        'UPDATE website_domains SET status = ?, verified_at = ?, last_error = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        [$matched ? 'verified' : 'failed', $matched ? $now : null, $errMsg, $now, $m[1], $uid]
    );
    ajk_json(['verified' => $matched, 'domain' => ajk_query_one('SELECT * FROM website_domains WHERE id = ?', [$m[1]]), 'message' => $matched ? 'Domain ownership verified via DNS TXT.' : $errMsg]);
}

if ($method === 'POST' && preg_match('#^/api/v1/scanner/jobs/([a-zA-Z0-9_\-]+)/cancel$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $job = ajk_query_one('SELECT id, status FROM website_scan_jobs WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$job) ajk_json(['error' => 'Scan job not found.'], 404);
    if (in_array((string) $job['status'], ['pending', 'queued', 'running'], true)) {
        ajk_exec("UPDATE website_scan_jobs SET status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ?", [ajk_now(), $m[1], $uid]);
    }
    ajk_json(['ok' => true, 'job' => ajk_query_one('SELECT * FROM website_scan_jobs WHERE id = ?', [$m[1]])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/scanner/jobs/([a-zA-Z0-9_\-]+)/export$#', $path, $m)) {
    $u = ajk_require_auth();
    $job = ajk_query_one('SELECT * FROM website_scan_jobs WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$job) ajk_json(['error' => 'Scan job not found.'], 404);
    header('Content-Disposition: attachment; filename="security_scan_' . preg_replace('/[^a-zA-Z0-9_-]/', '_', $m[1]) . '.json"');
    header('X-Content-Type-Options: nosniff');
    ajk_json(['job' => $job, 'result' => json_decode((string) ($job['result_json'] ?? '{}'), true)]);
}

// ---------------------------------------------------------------------------
// Managed Websites & SEO Intelligence Routes (MySQL, strict user_id ownership)
// ---------------------------------------------------------------------------
if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $w = ajk_query_one('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $prof = ajk_query_one('SELECT profile_json FROM website_business_profiles WHERE website_id = ? LIMIT 1', [$m[1]]);
    $w['latest_scores'] = json_decode((string) ($w['latest_scores_json'] ?? '{}'), true) ?: [];
    $w['profile'] = $prof ? (json_decode((string) $prof['profile_json'], true) ?: []) : [];
    ajk_json(['website' => $w]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $w = ajk_query_one('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $b = ajk_json_body();
    $name = substr(trim((string) ($b['name'] ?? $w['name'])), 0, 120);
    $category = substr(trim((string) ($b['category'] ?? $w['category'])), 0, 60);
    $bizType = substr(trim((string) ($b['business_type'] ?? $w['business_type'])), 0, 60);
    $status = in_array((string) ($b['status'] ?? $w['status']), ['active', 'archived'], true) ? (string) ($b['status'] ?? $w['status']) : (string) $w['status'];
    ajk_exec('UPDATE managed_websites SET name = ?, category = ?, business_type = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?', [$name, $category, $bizType, $status, ajk_now(), $m[1], $uid]);
    ajk_json(['website' => ajk_query_one('SELECT * FROM managed_websites WHERE id = ?', [$m[1]])]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    $deleted = ajk_exec('DELETE FROM managed_websites WHERE id = ? AND user_id = ?', [$m[1], (string) $u['id']]);
    if ($deleted === 0) ajk_json(['error' => 'Website not found.'], 404);
    ajk_json(['ok' => true]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/profile$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $w = ajk_query_one('SELECT id FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $b = ajk_json_body();
    $now = ajk_now();
    $ex = ajk_query_one('SELECT website_id FROM website_business_profiles WHERE website_id = ? LIMIT 1', [$m[1]]);
    if ($ex) {
        ajk_exec('UPDATE website_business_profiles SET profile_json = ?, updated_at = ? WHERE website_id = ?', [json_encode($b, JSON_UNESCAPED_SLASHES), $now, $m[1]]);
    } else {
        ajk_exec('INSERT INTO website_business_profiles (website_id, profile_json, updated_at) VALUES (?, ?, ?)', [$m[1], json_encode($b, JSON_UNESCAPED_SLASHES), $now]);
    }
    ajk_json(['website' => ajk_query_one('SELECT * FROM managed_websites WHERE id = ?', [$m[1]])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/dashboard$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $w = ajk_query_one('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $prof = ajk_query_one('SELECT profile_json FROM website_business_profiles WHERE website_id = ? LIMIT 1', [$m[1]]);
    $w['latest_scores'] = json_decode((string) ($w['latest_scores_json'] ?? '{}'), true) ?: [];
    $w['profile'] = $prof ? (json_decode((string) $prof['profile_json'], true) ?: []) : [];
    $audits = ajk_query_all('SELECT * FROM website_audit_runs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20', [$m[1], $uid]);
    $crawls = ajk_query_all('SELECT * FROM website_crawl_jobs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 10', [$m[1], $uid]);
    $verDom = ajk_query_one("SELECT * FROM website_domains WHERE user_id = ? AND domain = ? AND status = 'verified' LIMIT 1", [$uid, (string) $w['domain']]);
    ajk_json([
        'website' => $w,
        'domain_verified' => (bool) $verDom,
        'latest_audit' => $audits[0] ?? null,
        'recent_audits' => $audits,
        'latest_crawl' => $crawls[0] ?? null,
        'findings_summary' => ['total' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM website_audit_findings WHERE website_id = ? AND user_id = ?', [$m[1], $uid])['c'] ?? 0)],
        'counts' => [
            'keywords' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM website_keywords WHERE website_id = ? AND user_id = ?', [$m[1], $uid])['c'] ?? 0),
            'competitors' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM website_competitors WHERE website_id = ? AND user_id = ?', [$m[1], $uid])['c'] ?? 0),
            'backlinks' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM website_backlink_observations WHERE website_id = ? AND user_id = ?', [$m[1], $uid])['c'] ?? 0),
            'reports' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM website_audit_reports WHERE website_id = ? AND user_id = ?', [$m[1], $uid])['c'] ?? 0),
        ],
    ]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/crawls$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['crawls' => ajk_query_all('SELECT * FROM website_crawl_jobs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 50', [$m[1], (string) $u['id']])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/audits$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['audits' => ajk_query_all('SELECT * FROM website_audit_runs WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 50', [$m[1], (string) $u['id']])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/findings$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['findings' => ajk_query_all('SELECT * FROM website_audit_findings WHERE website_id = ? AND user_id = ? ORDER BY priority_score DESC LIMIT 200', [$m[1], (string) $u['id']])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/recommendations$#', $path, $m)) {
    $u = ajk_require_auth();
    $w = ajk_query_one('SELECT id FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    ajk_json(['recommendations' => ajk_query_all('SELECT * FROM website_recommendations WHERE website_id = ? ORDER BY priority DESC LIMIT 100', [$m[1]])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/reports$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['reports' => ajk_query_all('SELECT id, run_id, format, title, extension, created_at FROM website_audit_reports WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 50', [$m[1], (string) $u['id']])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/ai-visibility$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['tests' => ajk_query_all('SELECT * FROM website_ai_visibility_tests WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30', [$m[1], (string) $u['id']])]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/keywords$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['keywords' => ajk_query_all('SELECT * FROM website_keywords WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC', [$m[1], (string) $u['id']])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/keywords$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    if (!ajk_query_one('SELECT id FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid])) ajk_json(['error' => 'Website not found.'], 404);
    $b = ajk_json_body();
    $kw = trim((string) ($b['keyword'] ?? ''));
    if ($kw === '') ajk_json(['error' => 'keyword is required.'], 400);
    $id = ajk_id('kw');
    ajk_exec(
        'INSERT INTO website_keywords (id, website_id, user_id, keyword, category, intent, target_url, country, language, search_volume, difficulty, current_position, ranking_url, data_source, confidence, observed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, NULL, ?)',
        [$id, $m[1], $uid, substr($kw, 0, 120), substr((string) ($b['category'] ?? 'primary'), 0, 40), substr((string) ($b['intent'] ?? 'informational'), 0, 40), substr((string) ($b['target_url'] ?? ''), 0, 300), substr((string) ($b['country'] ?? ''), 0, 20), substr((string) ($b['language'] ?? 'en'), 0, 12), '', 'manual', 'unmeasured', ajk_now()]
    );
    ajk_json(['keyword' => ajk_query_one('SELECT * FROM website_keywords WHERE id = ?', [$id])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/keywords/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_exec('DELETE FROM website_keywords WHERE id = ? AND website_id = ? AND user_id = ?', [$m[2], $m[1], (string) $u['id']]);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/competitors$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['competitors' => ajk_query_all('SELECT * FROM website_competitors WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC', [$m[1], (string) $u['id']])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/competitors$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    if (!ajk_query_one('SELECT id FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid])) ajk_json(['error' => 'Website not found.'], 404);
    $b = ajk_json_body();
    $check = ajk_validate_public_url((string) ($b['url'] ?? ''));
    if (!$check['ok']) ajk_json(['error' => $check['error']], 400);
    $id = ajk_id('cmp');
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO website_competitors (id, website_id, user_id, name, domain, url, selection_reason, notes, last_audit_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)',
        [$id, $m[1], $uid, substr(trim((string) ($b['name'] ?? $check['host'])), 0, 120), $check['host'], $check['url'], substr((string) ($b['selection_reason'] ?? ''), 0, 200), substr((string) ($b['notes'] ?? ''), 0, 500), $now, $now]
    );
    ajk_json(['competitor' => ajk_query_one('SELECT * FROM website_competitors WHERE id = ?', [$id])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/competitors/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_exec('DELETE FROM website_competitors WHERE id = ? AND website_id = ? AND user_id = ?', [$m[2], $m[1], (string) $u['id']]);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/backlinks$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_json(['backlinks' => ajk_query_all('SELECT * FROM website_backlink_observations WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC', [$m[1], (string) $u['id']])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/backlinks$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    $w = ajk_query_one('SELECT id, primary_url FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $b = ajk_json_body();
    $src = trim((string) ($b['source_url'] ?? ''));
    if ($src === '') ajk_json(['error' => 'source_url is required.'], 400);
    $id = ajk_id('bl');
    ajk_exec(
        'INSERT INTO website_backlink_observations (id, website_id, user_id, source_url, target_url, anchor_text, rel_attr, status_code, link_status, source_type, independence_score, notes, evidence, verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0.7, ?, ?, NULL, ?)',
        [$id, $m[1], $uid, substr($src, 0, 500), substr((string) ($b['target_url'] ?? $w['primary_url']), 0, 500), substr((string) ($b['anchor_text'] ?? ''), 0, 200), substr((string) ($b['rel_attr'] ?? ''), 0, 80), 'prospect', substr((string) ($b['source_type'] ?? 'manual'), 0, 40), substr((string) ($b['notes'] ?? ''), 0, 500), '', ajk_now()]
    );
    ajk_json(['backlink' => ajk_query_one('SELECT * FROM website_backlink_observations WHERE id = ?', [$id])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/backlinks/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $u = ajk_require_auth();
    ajk_exec('DELETE FROM website_backlink_observations WHERE id = ? AND website_id = ? AND user_id = ?', [$m[2], $m[1], (string) $u['id']]);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/schedules$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    ajk_json([
        'schedules' => ajk_query_all('SELECT * FROM website_monitor_schedules WHERE website_id = ? AND user_id = ? ORDER BY created_at DESC', [$m[1], $uid]),
        'runs' => ajk_query_all('SELECT * FROM website_monitor_runs WHERE website_id = ? AND user_id = ? ORDER BY started_at DESC LIMIT 30', [$m[1], $uid]),
    ]);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/schedules$#', $path, $m)) {
    $u = ajk_require_auth();
    $uid = (string) $u['id'];
    if (!ajk_query_one('SELECT id FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid])) ajk_json(['error' => 'Website not found.'], 404);
    $b = ajk_json_body();
    $interval = max(15, min(43200, (int) ($b['interval_minutes'] ?? 1440)));
    $now = ajk_now();
    $nextRun = gmdate('c', time() + $interval * 60);
    $id = ajk_id('msch');
    ajk_exec(
        'INSERT INTO website_monitor_schedules (id, website_id, user_id, scan_mode, interval_minutes, timezone, enabled, next_run_at, last_run_at, last_status, last_error, locked_by, locked_until, retry_count, max_retries, failure_count, notify_on_failure, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL, ?, ?, NULL, NULL, 0, 2, 0, 1, ?, ?)',
        [$id, $m[1], $uid, substr((string) ($b['scan_mode'] ?? 'standard_seo'), 0, 40), $interval, substr((string) ($b['timezone'] ?? 'UTC'), 0, 60), $nextRun, 'idle', '', $now, $now]
    );
    ajk_json(['schedule' => ajk_query_one('SELECT * FROM website_monitor_schedules WHERE id = ?', [$id])], 201);
}

if ($method === 'GET' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/infrastructure$#', $path, $m)) {
    $u = ajk_require_auth();
    $w = ajk_query_one('SELECT id, domain FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    ajk_json(['domain' => $w['domain'], 'snapshot' => null, 'note' => 'Click Refresh to run live DNS/HTTP checks on shared hosting.']);
}

if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/infrastructure/refresh$#', $path, $m)) {
    $u = ajk_require_auth();
    $w = ajk_query_one('SELECT id, domain, primary_url FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
    if (!$w) ajk_json(['error' => 'Website not found.'], 404);
    $domain = (string) $w['domain'];
    $dnsA = function_exists('dns_get_record') ? array_values(array_filter(array_map(static fn ($r) => $r['ip'] ?? '', @dns_get_record($domain, DNS_A) ?: []))) : [];
    $dnsAAAA = function_exists('dns_get_record') ? array_values(array_filter(array_map(static fn ($r) => $r['ipv6'] ?? '', @dns_get_record($domain, DNS_AAAA) ?: []))) : [];
    $dnsNS = function_exists('dns_get_record') ? array_values(array_filter(array_map(static fn ($r) => $r['target'] ?? '', @dns_get_record($domain, DNS_NS) ?: []))) : [];
    $dnsMX = function_exists('dns_get_record') ? array_values(array_map(static fn ($r) => ['exchange' => $r['target'] ?? '', 'priority' => (int) ($r['pri'] ?? 0)], @dns_get_record($domain, DNS_MX) ?: [])) : [];
    $httpProbe = ajk_safe_http_request('GET', 'http://' . $domain . '/', [], null, 8, 65536);
    $snapshot = [
        'target_url' => (string) $w['primary_url'],
        'domain' => $domain,
        'observed_at' => ajk_now(),
        'dns' => ['domain' => $domain, 'resolved' => count($dnsA) > 0 || count($dnsAAAA) > 0 || count($dnsNS) > 0, 'a' => $dnsA, 'aaaa' => $dnsAAAA, 'cname' => [], 'mx' => $dnsMX, 'ns' => $dnsNS, 'txt' => [], 'errors' => [], 'source' => 'PHP dns_get_record', 'limitation' => 'Server resolver view only.'],
        'tls' => ['host' => $domain, 'port' => 443, 'available' => false, 'valid' => false, 'hostname_match' => false, 'protocol' => null, 'issuer' => null, 'subject' => null, 'valid_from' => null, 'valid_to' => null, 'days_remaining' => null, 'expired' => false, 'error' => 'Deep TLS socket inspection requires Node.js runtime or stream_socket_client TLS access.'],
        'canonical_checks' => ['http_redirects_to_https' => !empty($httpProbe['ok']) ? str_starts_with(strtolower((string) ($httpProbe['effective_url'] ?? '')), 'https://') : null, 'http_status' => $httpProbe['status'] ?? null, 'http_final_url' => $httpProbe['effective_url'] ?? null, 'www_consistent' => null, 'www_final_url' => null, 'apex_final_url' => null, 'response_ms' => null],
        'rdap' => ['available' => false, 'status' => 'unavailable', 'registrar' => null, 'registered_at' => null, 'expires_at' => null, 'estimated_age_years' => null, 'domain_statuses' => [], 'note' => 'RDAP lookup not executed in shared hosting mode.'],
        'limitations' => ['Shared hosting PHP runtime provides live DNS & HTTP redirect checks; full TLS handshake & RDAP require Node.js runtime.'],
    ];
    ajk_json(['snapshot' => $snapshot]);
}

