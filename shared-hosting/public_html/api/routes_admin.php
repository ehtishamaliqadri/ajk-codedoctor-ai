<?php
/**
 * AJK CodeDoctor AI — Shared Hosting Admin CRUD & Operations Routes
 * Covers Admin Settings, Users, Packages (with 50->500 MB alias cleanup), AI Providers + Test,
 * Research Providers, Finance Gateways + Atomic Approve/Paid/Reject, Ads, Affiliates, Branding & SEO Automation.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

// Admin Settings
if ($method === 'GET' && $path === '/api/v1/admin/settings') {
    ajk_require_admin();
    ajk_json(['settings' => ajk_system_settings()]);
}

if (($method === 'PUT' || $method === 'POST') && $path === '/api/v1/admin/settings') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    foreach ($b as $k => $v) {
        if (is_string($k) && preg_match('/^[a-z0-9_]{2,64}$/', $k)) {
            ajk_set_system_setting($k, $v);
        }
    }
    ajk_audit_log((string) $admin['id'], 'update_system_settings', 'system_settings', 'global', array_keys($b));
    ajk_json(['settings' => ajk_system_settings()]);
}

// Admin User Update / Status / Revoke Sessions
if (($method === 'PUT' || $method === 'PATCH') && preg_match('#^/api/v1/admin/users/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $target = ajk_query_one('SELECT * FROM users WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$target) ajk_json(['error' => 'User not found.'], 404);
    $status = in_array((string) ($b['status'] ?? $target['status']), ['active', 'suspended'], true) ? (string) ($b['status'] ?? $target['status']) : (string) $target['status'];
    $name = trim((string) ($b['full_name'] ?? $target['full_name']));
    ajk_exec('UPDATE users SET full_name = ?, status = ?, updated_at = ? WHERE id = ?', [substr($name, 0, 120), $status, ajk_now(), $m[1]]);
    ajk_audit_log((string) $admin['id'], 'update_user', 'user', $m[1], ['status' => $status]);
    $uRow = ajk_query_one('SELECT id, email, full_name, role, status, email_verified, quota_overrides_json, created_at, updated_at FROM users WHERE id = ?', [$m[1]]);
    if ($uRow) {
        $ov = json_decode((string) ($uRow['quota_overrides_json'] ?? '{}'), true);
        $ovr = is_array($ov) ? (string) ($ov['download_access_override'] ?? 'default') : 'default';
        $uRow['download_access_override'] = in_array($ovr, ['granted', 'revoked'], true) ? $ovr : 'default';
    }
    ajk_json(['user' => $uRow]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/users/([a-zA-Z0-9_\-]+)/revoke-sessions$#', $path, $m)) {
    $admin = ajk_require_admin();
    ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [ajk_now(), $m[1]]);
    ajk_audit_log((string) $admin['id'], 'revoke_user_sessions', 'user', $m[1], []);
    ajk_json(['ok' => true]);
}

// Admin Package Features Update (with canonical alias cleanup for 50 -> 500 MB ZIP sync!)
if (($method === 'POST' || $method === 'PUT') && preg_match('#^/api/v1/admin/packages/([a-zA-Z0-9_\-]+)/features$#', $path, $m)) {
    $admin = ajk_require_admin();
    $planId = $m[1];
    $plan = ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$planId]);
    if (!$plan) ajk_json(['error' => 'Plan not found.'], 404);
    $b = ajk_json_body();
    $items = is_array($b['features'] ?? null) ? $b['features'] : [$b];
    $aliasGroups = [
        'max_zip_size_mb' => ['max_zip_mb'],
        'max_file_size_kb' => ['max_file_kb'],
        'website_scans_daily_limit' => ['website_scans_daily'],
        'website_deep_scan_allowed' => ['website_deep_scan'],
        'exports_allowed' => ['exports_enabled'],
    ];
    foreach ($items as $it) {
        if (!is_array($it)) continue;
        $fk = trim((string) ($it['feature_key'] ?? ''));
        if ($fk === '') continue;
        // Clean legacy shadow alias rows so updated limits (e.g. 500 MB) always take effect
        if (isset($aliasGroups[$fk])) {
            foreach ($aliasGroups[$fk] as $legacyKey) {
                ajk_exec('DELETE FROM plan_features WHERE plan_id = ? AND feature_key = ?', [$planId, $legacyKey]);
            }
        }
        $existing = ajk_query_one('SELECT id FROM plan_features WHERE plan_id = ? AND feature_key = ? LIMIT 1', [$planId, $fk]);
        $label = trim((string) ($it['feature_label'] ?? $fk));
        $cat = trim((string) ($it['category'] ?? 'Limits'));
        $vt = trim((string) ($it['value_type'] ?? 'numeric'));
        $val = (string) ($it['value_text'] ?? '');
        $unit = trim((string) ($it['unit'] ?? ''));
        $order = (int) ($it['sort_order'] ?? 10);
        if ($existing) {
            ajk_exec(
                'UPDATE plan_features SET feature_label = ?, category = ?, value_type = ?, value_text = ?, unit = ?, sort_order = ? WHERE id = ?',
                [$label, $cat, $vt, $val, $unit, $order, (string) $existing['id']]
            );
        } else {
            ajk_exec(
                'INSERT INTO plan_features (id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [ajk_id('pf'), $planId, $fk, $label, $cat, $vt, $val, $unit, $order]
            );
        }
    }
    ajk_audit_log((string) $admin['id'], 'update_plan_features', 'plan', $planId, ['count' => count($items)]);
    ajk_json(['ok' => true, 'plan_id' => $planId, 'features' => ajk_query_all('SELECT * FROM plan_features WHERE plan_id = ? ORDER BY sort_order ASC', [$planId])]);
}

// Admin AI Providers (List, Save, Test, Test Draft, Delete)
if ($method === 'GET' && $path === '/api/v1/admin/ai-providers') {
    ajk_require_admin();
    $rows = ajk_query_all('SELECT * FROM ai_providers ORDER BY is_primary DESC, priority ASC, display_name ASC');
    $out = [];
    foreach ($rows as $r) {
        $hasKey = trim((string) ($r['encrypted_api_key'] ?? '')) !== '';
        unset($r['encrypted_api_key']);
        $r['api_key_configured'] = $hasKey;
        $r['is_enabled'] = (bool) $r['is_enabled'];
        $r['is_primary'] = (bool) $r['is_primary'];
        $r['is_archived'] = (bool) $r['is_archived'];
        $r['allow_local_endpoint'] = (bool) $r['allow_local_endpoint'];
        $out[] = $r;
    }
    ajk_json(['providers' => $out, 'ai_system_enabled' => !empty(ajk_system_settings()['ai_system_enabled'])]);
}

if (in_array($method, ['POST', 'PUT'], true) && $path === '/api/v1/admin/ai-providers') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $id = trim((string) ($b['id'] ?? ''));
    $reqProviderKey = trim((string) ($b['provider_key'] ?? ''));
    $existing = $id !== '' ? ajk_query_one('SELECT * FROM ai_providers WHERE id = ? LIMIT 1', [$id]) : null;
    if (!$existing && $reqProviderKey !== '') {
        $existing = ajk_query_one('SELECT * FROM ai_providers WHERE provider_key = ? LIMIT 1', [$reqProviderKey]);
    }
    if (!$existing && $reqProviderKey === '') {
        ajk_json(['error' => 'provider_key or valid id is required.'], 400);
    }
    $encKey = $existing ? (string) ($existing['encrypted_api_key'] ?? '') : '';
    if (!empty($b['api_key']) && trim((string) $b['api_key']) !== '') {
        $encKey = ajk_encrypt(trim((string) $b['api_key']));
    }
    $now = ajk_now();
    $providerKey = $reqProviderKey !== '' ? $reqProviderKey : (string) ($existing['provider_key'] ?? 'custom');
    $isPrimary = !empty($b['is_primary']) ? 1 : 0;
    if ($isPrimary === 1) {
        ajk_exec('UPDATE ai_providers SET is_primary = 0');
    }
    if ($existing) {
        $targetId = (string) $existing['id'];
        ajk_exec(
            'UPDATE ai_providers SET display_name = ?, api_format = ?, base_url = ?, encrypted_api_key = ?, default_model = ?, fallback_model = ?, timeout_ms = ?, max_input_tokens = ?, max_output_tokens = ?, allow_local_endpoint = ?, is_enabled = ?, is_primary = ?, priority = ?, org_id = ?, api_version = ?, updated_at = ? WHERE id = ?',
            [
                trim((string) ($b['display_name'] ?? $existing['display_name'])),
                trim((string) ($b['api_format'] ?? $existing['api_format'])),
                trim((string) ($b['base_url'] ?? $existing['base_url'])),
                $encKey,
                trim((string) ($b['default_model'] ?? $existing['default_model'])),
                trim((string) ($b['fallback_model'] ?? $existing['fallback_model'])),
                max(3000, (int) ($b['timeout_ms'] ?? $existing['timeout_ms'] ?? 20000)),
                max(256, (int) ($b['max_input_tokens'] ?? $existing['max_input_tokens'] ?? 8000)),
                max(64, (int) ($b['max_output_tokens'] ?? $existing['max_output_tokens'] ?? 1024)),
                !empty($b['allow_local_endpoint']) ? 1 : 0,
                !empty($b['is_enabled']) ? 1 : 0,
                $isPrimary,
                (int) ($b['priority'] ?? $existing['priority'] ?? 10),
                trim((string) ($b['org_id'] ?? $existing['org_id'] ?? '')),
                trim((string) ($b['api_version'] ?? $existing['api_version'] ?? '')),
                $now,
                $targetId,
            ]
        );
    } else {
        $targetId = ajk_id('aip');
        ajk_exec(
            'INSERT INTO ai_providers (id, provider_key, display_name, api_format, base_url, encrypted_api_key, default_model, fallback_model, timeout_ms, max_input_tokens, max_output_tokens, daily_budget_requests, monthly_budget_requests, allow_local_endpoint, is_enabled, is_primary, priority, is_archived, health_status, last_test_status, last_error_message, org_id, api_version, temperature, extra_params_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1000, 30000, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 0.2, ?, ?)',
            [
                $targetId, $providerKey, trim((string) ($b['display_name'] ?? $providerKey)),
                trim((string) ($b['api_format'] ?? 'openai_compatible')), trim((string) ($b['base_url'] ?? '')),
                $encKey, trim((string) ($b['default_model'] ?? '')), trim((string) ($b['fallback_model'] ?? '')),
                max(3000, (int) ($b['timeout_ms'] ?? 20000)), max(256, (int) ($b['max_input_tokens'] ?? 8000)), max(64, (int) ($b['max_output_tokens'] ?? 1024)),
                !empty($b['allow_local_endpoint']) ? 1 : 0, !empty($b['is_enabled']) ? 1 : 0, $isPrimary, (int) ($b['priority'] ?? 10),
                'not_tested', 'not_tested', '', trim((string) ($b['org_id'] ?? '')), trim((string) ($b['api_version'] ?? '')), '{}', $now,
            ]
        );
    }
    ajk_audit_log((string) $admin['id'], 'upsert_ai_provider', 'ai_provider', $targetId, ['provider_key' => $providerKey]);
    $saved = ajk_query_one('SELECT * FROM ai_providers WHERE id = ?', [$targetId]);
    $hasKey = trim((string) ($saved['encrypted_api_key'] ?? '')) !== '';
    unset($saved['encrypted_api_key']);
    $saved['api_key_configured'] = $hasKey;
    ajk_json(['provider' => $saved]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/ai-providers/([a-zA-Z0-9_\-]+)/test$#', $path, $m)) {
    ajk_require_admin();
    $row = ajk_query_one('SELECT * FROM ai_providers WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$row) ajk_json(['error' => 'AI provider not found.'], 404);
    $row['api_key'] = ajk_decrypt((string) ($row['encrypted_api_key'] ?? ''));
    $maxTok = ($row['api_format'] ?? '') === 'gemini_rest' ? 256 : 64;
    $res = ajk_invoke_ai_provider($row, 'Reply with OK.', 'Ping.', $maxTok);
    $now = ajk_now();
    ajk_exec(
        'UPDATE ai_providers SET health_status = ?, last_test_status = ?, last_test_http_status = ?, last_test_latency_ms = ?, last_test_at = ?, last_error_message = ? WHERE id = ?',
        [$res['ok'] ? 'connected' : 'error', $res['ok'] ? 'connected' : 'error', $res['http_status'] ?: null, $res['latency_ms'], $now, substr((string) ($res['error'] ?? ''), 0, 260), (string) $row['id']]
    );
    ajk_json([
        'ok' => $res['ok'],
        'provider' => (string) $row['display_name'],
        'model' => (string) $row['default_model'],
        'http_status' => $res['http_status'],
        'latency_ms' => $res['latency_ms'],
        'timestamp' => $now,
        'message' => $res['ok'] ? 'Connection succeeded.' : ($res['error'] ?? 'Connection failed.'),
        'sample_text' => $res['ok'] ? substr((string) ($res['text'] ?? ''), 0, 120) : null,
    ]);
}

if ($method === 'POST' && $path === '/api/v1/admin/ai-providers/test-draft') {
    ajk_require_admin();
    $b = ajk_json_body();
    $apiKey = trim((string) ($b['api_key'] ?? ''));
    if ($apiKey === '' && !empty($b['id'])) {
        $ex = ajk_query_one('SELECT encrypted_api_key FROM ai_providers WHERE id = ? LIMIT 1', [(string) $b['id']]);
        if ($ex) $apiKey = ajk_decrypt((string) ($ex['encrypted_api_key'] ?? ''));
    }
    $draft = [
        'api_format' => (string) ($b['api_format'] ?? 'openai_compatible'),
        'base_url' => (string) ($b['base_url'] ?? ''),
        'default_model' => (string) ($b['default_model'] ?? ''),
        'api_key' => $apiKey,
        'org_id' => (string) ($b['org_id'] ?? ''),
        'api_version' => (string) ($b['api_version'] ?? ''),
        'timeout_ms' => (int) ($b['timeout_ms'] ?? 20000),
        'allow_local_endpoint' => !empty($b['allow_local_endpoint']),
    ];
    $maxTok = $draft['api_format'] === 'gemini_rest' ? 256 : 64;
    $res = ajk_invoke_ai_provider($draft, 'Reply with OK.', 'Ping.', $maxTok);
    ajk_json([
        'ok' => $res['ok'],
        'http_status' => $res['http_status'],
        'latency_ms' => $res['latency_ms'],
        'timestamp' => ajk_now(),
        'message' => $res['ok'] ? 'Draft connection succeeded.' : ($res['error'] ?? 'Draft connection failed.'),
        'sample_text' => $res['ok'] ? substr((string) ($res['text'] ?? ''), 0, 120) : null,
    ]);
}

// Admin Research Providers Read
if ($method === 'GET' && $path === '/api/v1/admin/research-providers') {
    ajk_require_admin();
    $rows = ajk_query_all('SELECT * FROM research_providers ORDER BY is_default DESC, priority ASC');
    foreach ($rows as &$r) {
        $r['api_key_configured'] = trim((string) ($r['encrypted_api_key'] ?? '')) !== '';
        unset($r['encrypted_api_key']);
    }
    ajk_json(['providers' => $rows]);
}

// Admin Finance Gateways & Requests (Atomic Ledger)
if ($method === 'GET' && $path === '/api/v1/admin/finance/gateways') {
    ajk_require_admin();
    $kind = (string) ($_GET['kind'] ?? '');
    $sql = ($kind === 'deposit' || $kind === 'withdrawal')
        ? 'SELECT * FROM finance_gateways WHERE kind = ? ORDER BY display_order ASC'
        : 'SELECT * FROM finance_gateways ORDER BY kind ASC, display_order ASC';
    $gws = ajk_query_all($sql, ($kind === 'deposit' || $kind === 'withdrawal') ? [$kind] : []);
    foreach ($gws as &$g) {
        $g['fields'] = ajk_query_all('SELECT * FROM finance_gateway_fields WHERE gateway_id = ? ORDER BY display_order ASC', [(string) $g['id']]);
    }
    ajk_json(['gateways' => $gws]);
}

if ($method === 'GET' && $path === '/api/v1/admin/finance/requests') {
    ajk_require_admin();
    $kind = (string) ($_GET['kind'] ?? '');
    $status = (string) ($_GET['status'] ?? 'all');
    $where = [];
    $params = [];
    if ($kind === 'deposit' || $kind === 'withdrawal') {
        $where[] = 'r.request_type = ?';
        $params[] = $kind;
    }
    if ($status !== '' && $status !== 'all') {
        $where[] = 'r.status = ?';
        $params[] = $status;
    }
    $sql = 'SELECT r.*, u.email AS user_email, u.full_name AS user_name FROM finance_requests r LEFT JOIN users u ON u.id = r.user_id'
        . (!empty($where) ? ' WHERE ' . implode(' AND ', $where) : '')
        . ' ORDER BY r.created_at DESC LIMIT 200';
    ajk_json(['requests' => ajk_query_all($sql, $params)]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/finance/requests/([a-zA-Z0-9_\-]+)/(processing|approve|paid|reject)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $reqId = $m[1];
    $action = $m[2];
    $b = ajk_json_body();
    $now = ajk_now();
    $pdo = ajk_db();
    $pdo->beginTransaction();
    try {
        $row = ajk_query_one('SELECT * FROM finance_requests WHERE id = ? LIMIT 1', [$reqId]);
        if (!$row) {
            $pdo->rollBack();
            ajk_json(['error' => 'Finance request not found.'], 404);
        }
        $curStatus = (string) $row['status'];
        if (in_array($curStatus, ['rejected', 'paid'], true)) {
            $pdo->rollBack();
            ajk_json(['error' => 'This request is already finalized.'], 409);
        }
        $newStatus = match ($action) {
            'processing' => 'processing',
            'approve' => 'approved',
            'paid' => 'paid',
            'reject' => 'rejected',
        };
        $cents = (int) round(((float) $row['requested_amount_base']) * 100);
        if ($row['request_type'] === 'deposit' && $action === 'approve' && $curStatus !== 'approved') {
            ajk_exec(
                'INSERT INTO wallet_ledger (id, user_id, entry_type, amount_cents, currency, ref_id, idempotency_key, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [ajk_id('wld'), (string) $row['user_id'], 'deposit_credit', $cents, (string) $row['base_currency'], $reqId, 'dep_ok_' . $reqId, 'Approved deposit', $now]
            );
            ajk_notify_user((string) $row['user_id'], 'Deposit Approved', 'Your deposit request has been approved and credited.', 'billing');
        } elseif ($row['request_type'] === 'withdrawal' && $action === 'reject') {
            ajk_exec(
                'INSERT INTO wallet_ledger (id, user_id, entry_type, amount_cents, currency, ref_id, idempotency_key, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [ajk_id('wld'), (string) $row['user_id'], 'withdrawal_refund', $cents, (string) $row['base_currency'], $reqId, 'wd_ref_' . $reqId, 'Refunded rejected withdrawal', $now]
            );
            ajk_notify_user((string) $row['user_id'], 'Withdrawal Rejected', 'Your withdrawal was rejected and funds returned to your wallet.', 'billing');
        } elseif ($row['request_type'] === 'withdrawal' && $action === 'paid') {
            ajk_notify_user((string) $row['user_id'], 'Withdrawal Paid', 'Your withdrawal payout has been marked paid.', 'billing');
        }
        ajk_exec(
            'UPDATE finance_requests SET status = ?, tx_reference = ?, admin_notes = ?, processed_by = ?, processed_at = ?, updated_at = ? WHERE id = ?',
            [$newStatus, substr((string) ($b['tx_reference'] ?? $row['tx_reference']), 0, 120), substr((string) ($b['admin_notes'] ?? $row['admin_notes']), 0, 1000), (string) $admin['id'], $now, $now, $reqId]
        );
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    ajk_audit_log((string) $admin['id'], 'finance_request_' . $action, 'finance_request', $reqId, ['status' => $newStatus]);
    ajk_json(['request' => ajk_query_one('SELECT * FROM finance_requests WHERE id = ?', [$reqId])]);
}

// Admin Branding Meta & Slots
if ($method === 'GET' && $path === '/api/v1/admin/branding') {
    ajk_require_admin();
    $meta = ajk_query_one("SELECT * FROM branding_meta WHERE id = 'default' LIMIT 1") ?: [];
    $slots = ajk_query_all('SELECT slot_key, mime_type, data_url, updated_at FROM branding_settings');
    $slotMap = [];
    foreach ($slots as $s) $slotMap[(string) $s['slot_key']] = $s;
    ajk_json(['meta' => $meta, 'slots' => $slotMap]);
}

// Admin SEO Automation Status
if ($method === 'GET' && $path === '/api/v1/admin/seo-automation/status') {
    ajk_require_admin();
    $row = ajk_query_one('SELECT * FROM seo_automation_config WHERE id = 1 LIMIT 1') ?: [];
    $hist = ajk_query_all('SELECT * FROM seo_sitemap_history ORDER BY generated_at DESC LIMIT 20');
    ajk_json([
        'status' => $row,
        'history' => $hist,
        'robots_settings' => ['canonical_base_url' => (string) (ajk_config()['app']['url'] ?? ''), 'robots_disallow_paths' => ['/workbench', '/workbench/', '/api/', '/storage/', '/config/', '/installation/', '/admin-control-center']],
        'robots_preview' => '',
        'llm_xml_preview' => '',
        'llms_txt_preview' => '',
    ]);
}

// Admin Affiliates Settings, Partner Approval, Commission Release, and Payout Processing
if ($method === 'GET' && $path === '/api/v1/admin/affiliates') {
    ajk_require_admin();
    $affiliates = ajk_query_all(
        "SELECT a.*, u.email, u.full_name, u.status AS user_status,
                (SELECT COUNT(*) FROM affiliate_clicks c WHERE c.affiliate_id = a.id) AS clicks_count,
                (SELECT COUNT(*) FROM affiliate_referrals r WHERE r.affiliate_id = a.id) AS referrals_count,
                (SELECT COALESCE(SUM(commission_amount_cents), 0) FROM affiliate_commissions cm WHERE cm.affiliate_id = a.id AND cm.status IN ('pending','approved','payable','paid')) AS total_earned_cents
         FROM affiliates a JOIN users u ON u.id = a.user_id
         ORDER BY a.created_at DESC LIMIT 200"
    );
    $commissions = ajk_query_all(
        'SELECT cm.*, a.referral_code, u.email AS affiliate_email, ru.email AS referred_user_email
         FROM affiliate_commissions cm
         JOIN affiliates a ON a.id = cm.affiliate_id
         JOIN users u ON u.id = a.user_id
         LEFT JOIN users ru ON ru.id = cm.referred_user_id
         ORDER BY cm.created_at DESC LIMIT 250'
    );
    $payouts = ajk_query_all(
        'SELECT p.*, a.referral_code, u.email AS affiliate_email, u.full_name AS affiliate_name
         FROM affiliate_payouts p
         JOIN affiliates a ON a.id = p.affiliate_id
         JOIN users u ON u.id = a.user_id
         ORDER BY p.created_at DESC LIMIT 200'
    );
    ajk_json([
        'affiliates' => $affiliates,
        'settings' => ajk_affiliate_settings(),
        'commissions' => $commissions,
        'payouts' => $payouts,
    ]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/affiliates/settings') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $cur = ajk_affiliate_settings();
    $now = ajk_now();
    $nextType = (($b['commission_type'] ?? $cur['commission_type']) === 'fixed') ? 'fixed' : 'percent';
    $maxRate = $nextType === 'fixed' ? 10000.0 : 100.0;
    $nextFirst = isset($b['default_first_rate']) ? max(0.0, min($maxRate, (float) $b['default_first_rate'])) : (float) $cur['default_first_rate'];
    $nextRenewal = isset($b['default_renewal_rate']) ? max(0.0, min($maxRate, (float) $b['default_renewal_rate'])) : (float) $cur['default_renewal_rate'];
    $minPayout = isset($b['min_payout_cents']) ? max(0, (int) round((float) $b['min_payout_cents'])) : (int) $cur['min_payout_cents'];
    $maxPayout = isset($b['max_payout_cents']) ? max(0, (int) round((float) $b['max_payout_cents'])) : (int) ($cur['max_payout_cents'] ?? 0);
    $wdFee = isset($b['withdrawal_fee_cents']) ? max(0, (int) round((float) $b['withdrawal_fee_cents'])) : (int) ($cur['withdrawal_fee_cents'] ?? 0);
    $holdDays = isset($b['hold_days']) ? max(0, min(90, (int) $b['hold_days'])) : (int) $cur['hold_days'];
    $cookieDays = isset($b['cookie_days']) ? max(1, min(365, (int) $b['cookie_days'])) : (int) $cur['cookie_days'];
    $enabled = array_key_exists('enabled', $b) ? (!empty($b['enabled']) ? 1 : 0) : (!empty($cur['enabled']) ? 1 : 0);
    $autoApp = array_key_exists('auto_approve_affiliates', $b) ? (!empty($b['auto_approve_affiliates']) ? 1 : 0) : (!empty($cur['auto_approve_affiliates']) ? 1 : 0);
    $recEn = array_key_exists('recurring_enabled', $b) ? (!empty($b['recurring_enabled']) ? 1 : 0) : (!empty($cur['recurring_enabled']) ? 1 : 0);
    $selfRef = array_key_exists('allow_self_referral', $b) ? (!empty($b['allow_self_referral']) ? 1 : 0) : (!empty($cur['allow_self_referral']) ? 1 : 0);

    $rawPerPlan = is_array($b['per_plan_rates'] ?? null) ? $b['per_plan_rates'] : (is_array($cur['per_plan_rates']) ? $cur['per_plan_rates'] : []);
    $cleanPerPlan = [];
    foreach ($rawPerPlan as $slug => $rateVal) {
        $s = strtolower(trim((string) $slug));
        if (preg_match('/^[a-z0-9_-]{1,60}$/', $s) && is_numeric($rateVal) && (float) $rateVal >= 0) {
            $cleanPerPlan[$s] = min($maxRate, round((float) $rateVal, 2));
        }
    }
    $perPlanJson = json_encode(count($cleanPerPlan) > 0 ? $cleanPerPlan : new stdClass(), JSON_UNESCAPED_SLASHES);

    $exists = ajk_query_one("SELECT id FROM affiliate_settings WHERE id = 'default' LIMIT 1");
    if ($exists) {
        ajk_exec(
            "UPDATE affiliate_settings SET enabled = ?, auto_approve_affiliates = ?, commission_type = ?, default_first_rate = ?, default_renewal_rate = ?, recurring_enabled = ?, min_payout_cents = ?, max_payout_cents = ?, withdrawal_fee_cents = ?, hold_days = ?, cookie_days = ?, allow_self_referral = ?, per_plan_rates_json = ?, updated_at = ? WHERE id = 'default'",
            [$enabled, $autoApp, $nextType, $nextFirst, $nextRenewal, $recEn, $minPayout, $maxPayout, $wdFee, $holdDays, $cookieDays, $selfRef, $perPlanJson, $now]
        );
    } else {
        ajk_exec(
            'INSERT INTO affiliate_settings (id, enabled, auto_approve_affiliates, commission_type, default_first_rate, default_renewal_rate, recurring_enabled, min_payout_cents, max_payout_cents, withdrawal_fee_cents, hold_days, cookie_days, allow_self_referral, per_plan_rates_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ['default', $enabled, $autoApp, $nextType, $nextFirst, $nextRenewal, $recEn, $minPayout, $maxPayout, $wdFee, $holdDays, $cookieDays, $selfRef, $perPlanJson, $now]
        );
    }
    if ($nextFirst !== (float) $cur['default_first_rate']) {
        ajk_exec('UPDATE affiliates SET first_commission_rate = ?, updated_at = ? WHERE first_commission_rate = ?', [$nextFirst, $now, (float) $cur['default_first_rate']]);
    }
    if ($nextRenewal !== (float) $cur['default_renewal_rate']) {
        ajk_exec('UPDATE affiliates SET renewal_commission_rate = ?, updated_at = ? WHERE renewal_commission_rate = ?', [$nextRenewal, $now, (float) $cur['default_renewal_rate']]);
    }
    ajk_audit_log((string) $admin['id'], 'update_affiliate_settings', 'affiliate_settings', 'default', array_keys($b));
    ajk_json(['settings' => ajk_affiliate_settings()]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/admin/affiliates/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $affId = $m[1];
    $existing = ajk_query_one('SELECT * FROM affiliates WHERE id = ? LIMIT 1', [$affId]);
    if (!$existing) ajk_json(['error' => 'Affiliate partner not found.'], 404);
    $b = ajk_json_body();
    $nextStatus = in_array((string) ($b['status'] ?? $existing['status']), ['pending', 'approved', 'suspended', 'rejected'], true) ? (string) ($b['status'] ?? $existing['status']) : (string) $existing['status'];
    $now = ajk_now();
    ajk_exec(
        'UPDATE affiliates SET status = ?, commission_type = ?, first_commission_rate = ?, renewal_commission_rate = ?, notes = ?, approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?',
        [
            $nextStatus,
            (string) ($b['commission_type'] ?? $existing['commission_type']),
            isset($b['first_commission_rate']) ? (float) $b['first_commission_rate'] : (float) $existing['first_commission_rate'],
            isset($b['renewal_commission_rate']) ? (float) $b['renewal_commission_rate'] : (float) $existing['renewal_commission_rate'],
            substr((string) ($b['notes'] ?? $existing['notes']), 0, 400),
            $nextStatus === 'approved' ? (string) $admin['id'] : $existing['approved_by'],
            $nextStatus === 'approved' ? ($existing['approved_at'] ?: $now) : $existing['approved_at'],
            $now,
            $affId,
        ]
    );
    ajk_notify_user((string) $existing['user_id'], 'Affiliate Account Status Updated', "Your affiliate status is now: {$nextStatus}.", 'affiliate');
    ajk_audit_log((string) $admin['id'], 'update_affiliate', 'affiliate', $affId, ['status' => $nextStatus]);
    ajk_json(['affiliate' => ajk_query_one('SELECT * FROM affiliates WHERE id = ?', [$affId])]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/admin/commissions/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $cId = $m[1];
    $existing = ajk_query_one('SELECT * FROM affiliate_commissions WHERE id = ? LIMIT 1', [$cId]);
    if (!$existing) ajk_json(['error' => 'Commission record not found.'], 404);
    $b = ajk_json_body();
    $status = (string) ($b['status'] ?? '');
    if (!in_array($status, ['approved', 'payable', 'paid', 'reversed', 'rejected'], true)) {
        ajk_json(['error' => 'Invalid commission status.'], 400);
    }
    ajk_exec(
        'UPDATE affiliate_commissions SET status = ?, notes = ?, updated_at = ? WHERE id = ?',
        [$status, substr((string) ($b['notes'] ?? $existing['notes']), 0, 300), ajk_now(), $cId]
    );
    ajk_audit_log((string) $admin['id'], 'update_commission_status', 'affiliate_commission', $cId, ['status' => $status]);
    ajk_json(['commission' => ajk_query_one('SELECT * FROM affiliate_commissions WHERE id = ?', [$cId])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/payouts/([a-zA-Z0-9_\-]+)/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $payId = $m[1];
    $action = $m[2];
    if (!in_array($action, ['approve', 'mark_paid', 'reject'], true)) {
        ajk_json(['error' => 'Invalid payout action. Expected approve, mark_paid, or reject.'], 400);
    }
    $b = ajk_json_body();
    $now = ajk_now();
    $pdo = ajk_db();
    $pdo->beginTransaction();
    try {
        $payout = ajk_query_one('SELECT * FROM affiliate_payouts WHERE id = ? LIMIT 1', [$payId]);
        if (!$payout) {
            $pdo->rollBack();
            ajk_json(['error' => 'Payout request not found.'], 404);
        }
        $curStatus = (string) ($payout['status'] ?? '');
        if (in_array($curStatus, ['paid', 'rejected'], true)) {
            $pdo->rollBack();
            ajk_json(['error' => "Payout request is already finalized ({$curStatus})."], 409);
        }
        $nextStatus = $action === 'approve' ? 'approved' : ($action === 'mark_paid' ? 'paid' : 'rejected');
        ajk_exec(
            'UPDATE affiliate_payouts SET status = ?, transaction_reference = ?, admin_notes = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?',
            [
                $nextStatus,
                substr((string) ($b['transaction_reference'] ?? $payout['transaction_reference'] ?? ''), 0, 140),
                substr((string) ($b['admin_notes'] ?? $payout['admin_notes'] ?? ''), 0, 400),
                (string) $admin['id'],
                $now,
                $now,
                $payId,
            ]
        );
        if ($action === 'mark_paid') {
            $payables = ajk_query_all(
                "SELECT id, commission_amount_cents FROM affiliate_commissions WHERE affiliate_id = ? AND status IN ('approved', 'payable') ORDER BY created_at ASC",
                [(string) $payout['affiliate_id']]
            );
            $remaining = (int) ($payout['amount_cents'] ?? 0);
            foreach ($payables as $c) {
                if ($remaining <= 0) break;
                $amt = (int) ($c['commission_amount_cents'] ?? 0);
                if ($amt <= $remaining) {
                    ajk_exec("UPDATE affiliate_commissions SET status = 'paid', payout_id = ?, updated_at = ? WHERE id = ?", [$payId, $now, (string) $c['id']]);
                    $remaining -= $amt;
                }
            }
        }
        $affRow = ajk_query_one('SELECT user_id FROM affiliates WHERE id = ? LIMIT 1', [(string) $payout['affiliate_id']]);
        if ($affRow) {
            ajk_notify_user((string) $affRow['user_id'], 'Affiliate Payout Updated', 'Your payout of $' . number_format(((int) $payout['amount_cents']) / 100, 2) . " status is now {$nextStatus}.", 'affiliate');
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    ajk_audit_log((string) $admin['id'], 'affiliate_payout_' . $action, 'affiliate_payout', $payId, ['status' => $nextStatus]);
    ajk_json(['payout' => ajk_query_one('SELECT * FROM affiliate_payouts WHERE id = ?', [$payId])]);
}

// Admin Security Events Log
if ($method === 'GET' && $path === '/api/v1/admin/security-events') {
    ajk_require_admin();
    ajk_json(['events' => ajk_query_all('SELECT * FROM security_events ORDER BY created_at DESC LIMIT 200')]);
}

// Admin Package Full View (plan + all plan_features rows)
if ($method === 'GET' && preg_match('#^/api/v1/admin/packages/([a-zA-Z0-9_\-]+)/full$#', $path, $m)) {
    ajk_require_admin();
    $plan = ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$plan) ajk_json(['error' => 'Plan not found.'], 404);
    $plan['is_free'] = !empty($plan['is_free']);
    $plan['is_active'] = !empty($plan['is_active']);
    $plan['is_archived'] = !empty($plan['is_archived']);
    $plan['purchase_kind'] = (($plan['purchase_kind'] ?? 'subscription') === 'one_time') ? 'one_time' : 'subscription';
    $allowedRaw = json_decode((string) ($plan['allowed_platforms_json'] ?? '["*"]'), true);
    $plan['allowed_platforms'] = (is_array($allowedRaw) && count($allowedRaw) > 0) ? array_values(array_map('strval', $allowedRaw)) : ['*'];
    $plan['download_access_enabled'] = !array_key_exists('download_access_enabled', $plan) || !empty($plan['download_access_enabled']);
    $plan['max_release_version'] = trim((string) ($plan['max_release_version'] ?? ''));
    $features = ajk_query_all('SELECT * FROM plan_features WHERE plan_id = ? ORDER BY sort_order ASC', [$m[1]]);
    ajk_json(['plan' => $plan, 'features' => $features]);
}

// Admin SEO Intelligence Control Center Routes (MySQL-backed)
if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/overview') {
    ajk_require_admin();
    $count = static function (string $sql): int {
        $r = ajk_query_one($sql);
        return (int) ($r['cnt'] ?? 0);
    };
    $settingsRow = ajk_query_one("SELECT settings_json, pagespeed_api_key_enc, updated_at FROM seo_intel_settings WHERE id = 'default' LIMIT 1");
    $settings = $settingsRow ? (json_decode((string) $settingsRow['settings_json'], true) ?: []) : [];
    $settings['has_pagespeed_api_key'] = $settingsRow && trim((string) ($settingsRow['pagespeed_api_key_enc'] ?? '')) !== '';
    $settings['updated_at'] = $settingsRow['updated_at'] ?? null;
    ajk_json([
        'stats' => [
            'registered_websites' => $count("SELECT COUNT(*) AS cnt FROM managed_websites WHERE status = 'active'"),
            'verified_domains' => $count("SELECT COUNT(*) AS cnt FROM website_domains WHERE status = 'verified'"),
            'total_crawl_jobs' => $count('SELECT COUNT(*) AS cnt FROM website_crawl_jobs'),
            'total_audit_runs' => $count('SELECT COUNT(*) AS cnt FROM website_audit_runs'),
            'total_pages_crawled' => $count('SELECT COUNT(*) AS cnt FROM website_crawl_pages'),
            'total_open_findings' => $count("SELECT COUNT(*) AS cnt FROM website_audit_findings WHERE status = 'open'"),
            'total_ai_visibility_tests' => $count('SELECT COUNT(*) AS cnt FROM website_ai_visibility_tests'),
            'total_keywords' => $count('SELECT COUNT(*) AS cnt FROM website_keywords'),
            'total_competitors' => $count('SELECT COUNT(*) AS cnt FROM website_competitors'),
            'total_reports' => $count('SELECT COUNT(*) AS cnt FROM website_audit_reports'),
            'verified_backlinks' => $count("SELECT COUNT(*) AS cnt FROM website_backlink_observations WHERE link_status = 'verified_backlink'"),
        ],
        'settings' => $settings,
        'runtime_note' => 'PHP shared-hosting runtime; headless Chromium rendering is unavailable.',
    ]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/settings') {
    ajk_require_admin();
    $row = ajk_query_one("SELECT settings_json, pagespeed_api_key_enc, updated_at FROM seo_intel_settings WHERE id = 'default' LIMIT 1");
    $settings = $row ? (json_decode((string) $row['settings_json'], true) ?: []) : [];
    $settings['has_pagespeed_api_key'] = $row && trim((string) ($row['pagespeed_api_key_enc'] ?? '')) !== '';
    $settings['updated_at'] = $row['updated_at'] ?? null;
    ajk_json(['settings' => $settings]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/seo-intel/settings') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $row = ajk_query_one("SELECT * FROM seo_intel_settings WHERE id = 'default' LIMIT 1");
    $cur = $row ? (json_decode((string) $row['settings_json'], true) ?: []) : [];
    $encKey = $row ? (string) ($row['pagespeed_api_key_enc'] ?? '') : '';
    if (!empty($b['pagespeed_api_key']) && trim((string) $b['pagespeed_api_key']) !== '') {
        $encKey = ajk_encrypt(trim((string) $b['pagespeed_api_key']));
    }
    unset($b['pagespeed_api_key']);
    $merged = array_merge($cur, $b);
    $now = ajk_now();
    if ($row) {
        ajk_exec("UPDATE seo_intel_settings SET settings_json = ?, pagespeed_api_key_enc = ?, updated_at = ? WHERE id = 'default'", [json_encode($merged, JSON_UNESCAPED_SLASHES), $encKey, $now]);
    } else {
        ajk_exec('INSERT INTO seo_intel_settings (id, settings_json, pagespeed_api_key_enc, updated_at) VALUES (?, ?, ?, ?)', ['default', json_encode($merged, JSON_UNESCAPED_SLASHES), $encKey, $now]);
    }
    ajk_audit_log((string) $admin['id'], 'update_seo_intel_settings', 'seo_intel_settings', 'default', array_keys($b));
    $merged['has_pagespeed_api_key'] = $encKey !== '';
    $merged['updated_at'] = $now;
    ajk_json(['settings' => $merged]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/websites') {
    ajk_require_admin();
    ajk_json(['websites' => ajk_query_all('SELECT * FROM managed_websites ORDER BY updated_at DESC LIMIT 200')]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/jobs') {
    ajk_require_admin();
    ajk_json(['jobs' => ajk_query_all('SELECT * FROM website_crawl_jobs ORDER BY created_at DESC LIMIT 100')]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/audits') {
    ajk_require_admin();
    ajk_json(['audits' => ajk_query_all('SELECT * FROM website_audit_runs ORDER BY created_at DESC LIMIT 100')]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/reports') {
    ajk_require_admin();
    ajk_json(['reports' => ajk_query_all('SELECT id, website_id, format, title, created_at FROM website_audit_reports ORDER BY created_at DESC LIMIT 100')]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/schedules') {
    ajk_require_admin();
    ajk_json([
        'schedules' => ajk_query_all('SELECT * FROM website_monitor_schedules ORDER BY updated_at DESC LIMIT 100'),
        'runs' => ajk_query_all('SELECT * FROM website_monitor_runs ORDER BY started_at DESC LIMIT 100'),
    ]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/capabilities') {
    ajk_require_admin();
    ajk_json([
        'js_renderer' => [
            'available' => false,
            'engine' => 'none',
            'executable_path' => null,
            'external_api_configured' => false,
            'reason' => 'Headless Chromium / Playwright is unavailable on PHP shared hosting. Raw HTTP HTML checks remain active.',
        ],
        'monitor_worker_enabled' => false,
        'runtime' => 'php-shared-hosting',
    ]);
}

if ($method === 'GET' && $path === '/api/v1/admin/seo-intel/crawl-queue') {
    ajk_require_admin();
    ajk_json([
        'queue' => [
            'global_concurrency' => 1,
            'per_user_concurrency' => 1,
            'running_count' => 0,
            'queued_count' => 0,
            'completed_count' => 0,
            'failed_count' => 0,
            'queue' => [],
            'note' => 'Shared hosting PHP runtime executes HTTP checks synchronously without a persistent priority queue worker.',
        ],
    ]);
}

