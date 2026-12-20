<?php
/**
 * AJK CodeDoctor AI — Shared Hosting PHP 8.2+ Extended Admin API Routes
 * Implements all remaining 69 /api/v1/admin/* endpoints against MySQL/MariaDB:
 * accounting, analytics, AI models/providers, Binance Pay, branding, CMS + versions,
 * coupons + analytics, developer profile, domains, durations, email + logs,
 * entitlement definitions, expenses, invoices, notifications, packages lifecycle/pricing/duplicate,
 * payment providers/payments/refunds, releases + artifact uploads, research providers,
 * scanner settings, subscriptions, user lifecycle, website content & scans.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

// 1. Accounting, Analytics, Invoices, Refunds, Expenses, Commissions-Payouts
if ($method === 'GET' && $path === '/api/v1/admin/analytics') {
    ajk_require_admin();
    $cnt = static fn (string $sql): int => (int) (ajk_query_one($sql)['c'] ?? 0);
    $sum = static fn (string $sql): int => (int) (ajk_query_one($sql)['s'] ?? 0);
    ajk_json([
        'users_total' => $cnt('SELECT COUNT(*) AS c FROM users WHERE deleted_at IS NULL'),
        'users_active' => $cnt("SELECT COUNT(*) AS c FROM users WHERE status = 'active' AND deleted_at IS NULL"),
        'active_subscriptions' => $cnt("SELECT COUNT(*) AS c FROM subscriptions WHERE status IN ('active','trialing')"),
        'total_scans' => $cnt('SELECT COUNT(*) AS c FROM scans'),
        'total_website_scans' => $cnt('SELECT COUNT(*) AS c FROM website_scan_jobs'),
        'revenue_cents' => $sum("SELECT COALESCE(SUM(final_amount_cents), 0) AS s FROM payments WHERE status IN ('succeeded','approved','paid')"),
        'refunded_cents' => $sum('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM refunds'),
        'expenses_cents' => $sum('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM expenses'),
    ]);
}

if ($method === 'GET' && $path === '/api/v1/admin/accounting') {
    ajk_require_admin();
    $gross = (int) (ajk_query_one("SELECT COALESCE(SUM(final_amount_cents), 0) AS s FROM payments WHERE status IN ('succeeded','approved','paid')")['s'] ?? 0);
    $fees = (int) (ajk_query_one("SELECT COALESCE(SUM(fee_cents), 0) AS s FROM payments WHERE status IN ('succeeded','approved','paid')")['s'] ?? 0);
    $refunds = (int) (ajk_query_one('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM refunds')['s'] ?? 0);
    $expenses = (int) (ajk_query_one('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM expenses')['s'] ?? 0);
    $commissions = (int) (ajk_query_one("SELECT COALESCE(SUM(commission_amount_cents), 0) AS s FROM affiliate_commissions WHERE status IN ('approved','paid')")['s'] ?? 0);
    ajk_json([
        'gross_revenue_cents' => $gross,
        'gateway_fees_cents' => $fees,
        'refunds_cents' => $refunds,
        'expenses_cents' => $expenses,
        'affiliate_commissions_cents' => $commissions,
        'net_profit_cents' => $gross - $fees - $refunds - $expenses - $commissions,
        'recent_expenses' => ajk_query_all('SELECT * FROM expenses ORDER BY incurred_at DESC LIMIT 25'),
    ]);
}

if ($method === 'GET' && $path === '/api/v1/admin/commissions-payouts') {
    ajk_require_admin();
    ajk_json([
        'commissions' => ajk_query_all('SELECT * FROM affiliate_commissions ORDER BY created_at DESC LIMIT 200'),
        'payouts' => ajk_query_all('SELECT * FROM affiliate_payouts ORDER BY created_at DESC LIMIT 200'),
    ]);
}

if ($method === 'GET' && $path === '/api/v1/admin/invoices') {
    ajk_require_admin();
    ajk_json(['invoices' => ajk_query_all('SELECT * FROM invoices ORDER BY issued_at DESC LIMIT 200')]);
}

if ($method === 'GET' && $path === '/api/v1/admin/refunds') {
    ajk_require_admin();
    ajk_json(['refunds' => ajk_query_all('SELECT * FROM refunds ORDER BY created_at DESC LIMIT 200')]);
}

if ($method === 'GET' && $path === '/api/v1/admin/expenses') {
    ajk_require_admin();
    ajk_json(['expenses' => ajk_query_all('SELECT * FROM expenses ORDER BY incurred_at DESC LIMIT 200')]);
}

if ($method === 'POST' && $path === '/api/v1/admin/expenses') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $title = trim((string) ($b['title'] ?? ''));
    $amt = (int) round((float) ($b['amount_cents'] ?? 0));
    if ($title === '' || $amt <= 0) ajk_json(['error' => 'title and positive amount_cents are required.'], 400);
    $id = ajk_id('exp');
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO expenses (id, title, category, amount_cents, currency, incurred_at, notes, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$id, substr($title, 0, 160), substr((string) ($b['category'] ?? 'operating'), 0, 60), $amt, substr((string) ($b['currency'] ?? 'USD'), 0, 10), (string) ($b['incurred_at'] ?? $now), substr((string) ($b['notes'] ?? ''), 0, 1000), (string) $admin['id'], $now, $now]
    );
    ajk_audit_log((string) $admin['id'], 'create_expense', 'expense', $id, ['amount_cents' => $amt]);
    ajk_json(['expense' => ajk_query_one('SELECT * FROM expenses WHERE id = ?', [$id])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/expenses/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec('DELETE FROM expenses WHERE id = ?', [$m[1]]);
    if ($n === 0) ajk_json(['error' => 'Expense not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'delete_expense', 'expense', $m[1], []);
    ajk_json(['ok' => true]);
}

// 2. AI Models & AI Provider Delete
if ($method === 'GET' && $path === '/api/v1/admin/ai-models') {
    ajk_require_admin();
    ajk_json(['models' => ajk_query_all('SELECT * FROM ai_models WHERE is_archived = 0 ORDER BY priority ASC, display_name ASC')]);
}

if ($method === 'POST' && $path === '/api/v1/admin/ai-models') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $provId = trim((string) ($b['provider_id'] ?? ''));
    $modelId = trim((string) ($b['model_id'] ?? ''));
    if ($provId === '' || $modelId === '') ajk_json(['error' => 'provider_id and model_id are required.'], 400);
    $id = !empty($b['id']) ? (string) $b['id'] : ajk_id('aim');
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO ai_models (id, provider_id, model_id, display_name, capabilities_json, max_input_tokens, max_output_tokens, priority, fallback_order, input_price_per_1m, output_price_per_1m, is_enabled, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
         ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), capabilities_json = VALUES(capabilities_json), max_input_tokens = VALUES(max_input_tokens), max_output_tokens = VALUES(max_output_tokens), priority = VALUES(priority), fallback_order = VALUES(fallback_order), is_enabled = VALUES(is_enabled), updated_at = VALUES(updated_at)',
        [$id, $provId, $modelId, substr((string) ($b['display_name'] ?? $modelId), 0, 120), json_encode($b['capabilities'] ?? ['text']), (int) ($b['max_input_tokens'] ?? 4000), (int) ($b['max_output_tokens'] ?? 1200), (int) ($b['priority'] ?? 10), (int) ($b['fallback_order'] ?? 10), $b['input_price_per_1m'] ?? null, $b['output_price_per_1m'] ?? null, isset($b['is_enabled']) ? (!empty($b['is_enabled']) ? 1 : 0) : 1, $now, $now]
    );
    ajk_audit_log((string) $admin['id'], 'upsert_ai_model', 'ai_model', $modelId, ['provider_id' => $provId]);
    ajk_json(['model' => ajk_query_one('SELECT * FROM ai_models WHERE provider_id = ? AND model_id = ? LIMIT 1', [$provId, $modelId])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/ai-models/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec('UPDATE ai_models SET is_archived = 1, is_enabled = 0, updated_at = ? WHERE id = ?', [ajk_now(), $m[1]]);
    if ($n === 0) ajk_json(['error' => 'AI model not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'delete_ai_model', 'ai_model', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/ai-providers/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec('UPDATE ai_providers SET is_archived = 1, is_enabled = 0, is_primary = 0, updated_at = ? WHERE id = ? OR provider_key = ?', [ajk_now(), $m[1], $m[1]]);
    if ($n === 0) ajk_json(['error' => 'AI provider not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'delete_ai_provider', 'ai_provider', $m[1], []);
    ajk_json(['ok' => true]);
}

// 3. Research Providers (Upsert / Delete / Test / Test-Draft)
if (in_array($method, ['PUT', 'POST'], true) && $path === '/api/v1/admin/research-providers') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $id = trim((string) ($b['id'] ?? ''));
    $existing = $id !== '' ? ajk_query_one('SELECT * FROM research_providers WHERE id = ? LIMIT 1', [$id]) : null;
    if (!$existing && !empty($b['provider_key'])) {
        $existing = ajk_query_one('SELECT * FROM research_providers WHERE provider_key = ? LIMIT 1', [trim((string) $b['provider_key'])]);
    }
    $providerKey = strtolower(trim((string) ($b['provider_key'] ?? ($existing['provider_key'] ?? 'custom'))));
    $providerKey = preg_replace('/[^a-z0-9_\-]/', '', $providerKey) ?: 'custom';
    $baseUrl = trim((string) ($b['base_url'] ?? ($existing['base_url'] ?? '')));
    if ($baseUrl !== '' && !ajk_ext_safe_provider_url($baseUrl)) {
        ajk_json(['error' => 'base_url must be a valid public http(s) URL.'], 400);
    }
    $encKey = $existing ? (string) ($existing['encrypted_api_key'] ?? '') : '';
    if (isset($b['api_key']) && trim((string) $b['api_key']) !== '') {
        $encKey = ajk_encrypt(trim((string) $b['api_key']));
    }
    $isDefault = isset($b['is_default']) ? (!empty($b['is_default']) ? 1 : 0) : (int) ($existing['is_default'] ?? 0);
    if ($isDefault === 1) {
        ajk_exec('UPDATE research_providers SET is_default = 0');
    }
    $now = ajk_now();
    $incJson = isset($b['include_domains']) ? json_encode(array_values(array_filter(array_map('strval', (array) $b['include_domains'])))) : (string) ($b['include_domains_json'] ?? ($existing['include_domains_json'] ?? '[]'));
    $excJson = isset($b['exclude_domains']) ? json_encode(array_values(array_filter(array_map('strval', (array) $b['exclude_domains'])))) : (string) ($b['exclude_domains_json'] ?? ($existing['exclude_domains_json'] ?? '[]'));
    if ($existing) {
        $targetId = (string) $existing['id'];
        ajk_exec(
            'UPDATE research_providers SET display_name = ?, engine_type = ?, base_url = ?, encrypted_api_key = ?, default_model = ?, search_depth = ?, max_results = ?, timeout_ms = ?, language = ?, region = ?, include_domains_json = ?, exclude_domains_json = ?, freshness = ?, daily_limit = ?, monthly_limit = ?, priority = ?, is_enabled = ?, is_default = ?, is_archived = ?, updated_at = ? WHERE id = ?',
            [
                substr(trim((string) ($b['display_name'] ?? $existing['display_name'])), 0, 120),
                substr(trim((string) ($b['engine_type'] ?? $existing['engine_type'])), 0, 60),
                $baseUrl,
                $encKey,
                substr(trim((string) ($b['default_model'] ?? $existing['default_model'])), 0, 120),
                substr(trim((string) ($b['search_depth'] ?? $existing['search_depth'])), 0, 40),
                max(1, min(25, (int) ($b['max_results'] ?? $existing['max_results'] ?? 5))),
                max(2000, min(60000, (int) ($b['timeout_ms'] ?? $existing['timeout_ms'] ?? 12000))),
                substr(trim((string) ($b['language'] ?? $existing['language'])), 0, 20),
                substr(trim((string) ($b['region'] ?? $existing['region'])), 0, 20),
                $incJson,
                $excJson,
                substr(trim((string) ($b['freshness'] ?? $existing['freshness'])), 0, 40),
                max(1, (int) ($b['daily_limit'] ?? $existing['daily_limit'] ?? 200)),
                max(1, (int) ($b['monthly_limit'] ?? $existing['monthly_limit'] ?? 5000)),
                (int) ($b['priority'] ?? $existing['priority'] ?? 50),
                isset($b['is_enabled']) ? (!empty($b['is_enabled']) ? 1 : 0) : (int) $existing['is_enabled'],
                $isDefault,
                isset($b['is_archived']) ? (!empty($b['is_archived']) ? 1 : 0) : (int) $existing['is_archived'],
                $now,
                $targetId,
            ]
        );
    } else {
        $targetId = ajk_id('rsp');
        ajk_exec(
            'INSERT INTO research_providers (id, provider_key, display_name, engine_type, base_url, encrypted_api_key, default_model, search_depth, max_results, timeout_ms, language, region, include_domains_json, exclude_domains_json, freshness, daily_limit, monthly_limit, priority, is_enabled, is_default, is_archived, health_status, last_test_status, last_test_http_status, last_test_latency_ms, last_test_at, last_error_message, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, NULL, NULL, NULL, ?, ?)',
            [
                $targetId,
                $providerKey,
                substr(trim((string) ($b['display_name'] ?? $providerKey)), 0, 120),
                substr(trim((string) ($b['engine_type'] ?? 'web_search')), 0, 60),
                $baseUrl,
                $encKey,
                substr(trim((string) ($b['default_model'] ?? '')), 0, 120),
                substr(trim((string) ($b['search_depth'] ?? 'basic')), 0, 40),
                max(1, min(25, (int) ($b['max_results'] ?? 5))),
                max(2000, min(60000, (int) ($b['timeout_ms'] ?? 12000))),
                substr(trim((string) ($b['language'] ?? 'en')), 0, 20),
                substr(trim((string) ($b['region'] ?? '')), 0, 20),
                $incJson,
                $excJson,
                substr(trim((string) ($b['freshness'] ?? '')), 0, 40),
                max(1, (int) ($b['daily_limit'] ?? 200)),
                max(1, (int) ($b['monthly_limit'] ?? 5000)),
                (int) ($b['priority'] ?? 50),
                !empty($b['is_enabled']) ? 1 : 0,
                $isDefault,
                'not_tested',
                'not_tested',
                '',
                $now,
            ]
        );
    }
    ajk_audit_log((string) $admin['id'], 'upsert_research_provider', 'research_provider', $targetId, ['provider_key' => $providerKey]);
    $saved = ajk_query_one('SELECT * FROM research_providers WHERE id = ? LIMIT 1', [$targetId]);
    if ($saved) {
        $saved['api_key_configured'] = trim((string) ($saved['encrypted_api_key'] ?? '')) !== '';
        unset($saved['encrypted_api_key']);
        $saved['is_enabled'] = (bool) $saved['is_enabled'];
        $saved['is_default'] = (bool) $saved['is_default'];
        $saved['is_archived'] = (bool) $saved['is_archived'];
    }
    ajk_json(['provider' => $saved]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/research-providers/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec('UPDATE research_providers SET is_archived = 1, is_enabled = 0, updated_at = ? WHERE id = ? OR provider_key = ?', [ajk_now(), $m[1], $m[1]]);
    if ($n === 0) ajk_json(['error' => 'Research provider not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'delete_research_provider', 'research_provider', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && $path === '/api/v1/admin/research-providers/test-draft') {
    ajk_require_admin();
    $b = ajk_json_body();
    $url = trim((string) ($b['base_url'] ?? ''));
    $key = trim((string) ($b['api_key'] ?? ''));
    if ($url === '' || !ajk_ext_safe_provider_url($url)) ajk_json(['ok' => false, 'error' => 'Valid public http(s) base_url is required.'], 400);
    if ($key === '') ajk_json(['ok' => false, 'error' => 'API key is required to test draft provider.'], 400);
    $t0 = microtime(true);
    $resp = ajk_safe_http_request('POST', $url, ['Content-Type' => 'application/json', 'Authorization' => 'Bearer ' . $key], json_encode(['query' => 'connectivity check', 'max_results' => 1]), 10, 65536);
    $ms = (int) round((microtime(true) - $t0) * 1000);
    ajk_json(['ok' => $resp['ok'] && $resp['status'] < 400, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => $resp['error'] ?? null]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/research-providers/([a-zA-Z0-9_\-]+)/test$#', $path, $m)) {
    ajk_require_admin();
    $prov = ajk_query_one('SELECT * FROM research_providers WHERE id = ? OR provider_key = ? LIMIT 1', [$m[1], $m[1]]);
    if (!$prov) ajk_json(['error' => 'Research provider not found.'], 404);
    $key = ajk_decrypt((string) ($prov['encrypted_api_key'] ?? ''));
    $url = (string) ($prov['base_url'] ?? '');
    if ($key === '' || !ajk_ext_safe_provider_url($url)) ajk_json(['ok' => false, 'error' => 'Provider is missing API key or has invalid URL.'], 400);
    $t0 = microtime(true);
    $resp = ajk_safe_http_request('POST', $url, ['Content-Type' => 'application/json', 'Authorization' => 'Bearer ' . $key], json_encode(['query' => 'test', 'max_results' => 1]), 10, 65536);
    $ms = (int) round((microtime(true) - $t0) * 1000);
    $ok = $resp['ok'] && $resp['status'] < 400;
    ajk_exec('UPDATE research_providers SET last_test_status = ?, last_test_http_status = ?, last_test_latency_ms = ?, last_test_at = ?, last_error_message = ?, health_status = ? WHERE id = ?',
        [$ok ? 'ok' : 'error', $resp['status'] ?: null, $ms, ajk_now(), substr((string) ($resp['error'] ?? ''), 0, 300), $ok ? 'healthy' : 'degraded', (string) $prov['id']]);
    ajk_json(['ok' => $ok, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => $resp['error'] ?? null]);
}

// 4. Binance Pay & Payment Providers & Payments Lifecycle
if ($method === 'GET' && $path === '/api/v1/admin/binance-pay') {
    ajk_require_admin();
    $row = ajk_query_one("SELECT * FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    $cfg = $row ? (json_decode((string) ($row['config_json'] ?? '{}'), true) ?: []) : [];
    $sec = $row && !empty($row['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $row['encrypted_secrets_json']), true) ?: []) : [];
    ajk_json([
        'enabled' => $row ? !empty($row['is_enabled']) : false,
        'merchant_id' => (string) ($cfg['merchant_id'] ?? ''),
        'base_url' => (string) ($cfg['base_url'] ?? 'https://bpay.binanceapi.com'),
        'has_api_key' => !empty($sec['api_key']),
        'has_secret_key' => !empty($sec['secret_key']),
        'updated_at' => $row['updated_at'] ?? null,
    ]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/binance-pay') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $row = ajk_query_one("SELECT * FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    $cfg = $row ? (json_decode((string) ($row['config_json'] ?? '{}'), true) ?: []) : [];
    $sec = $row && !empty($row['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $row['encrypted_secrets_json']), true) ?: []) : [];
    if (isset($b['merchant_id'])) $cfg['merchant_id'] = trim((string) $b['merchant_id']);
    if (isset($b['base_url'])) $cfg['base_url'] = trim((string) $b['base_url']);
    if (!empty($b['api_key'])) $sec['api_key'] = trim((string) $b['api_key']);
    if (!empty($b['secret_key'])) $sec['secret_key'] = trim((string) $b['secret_key']);
    $enabled = isset($b['enabled']) ? (!empty($b['enabled']) ? 1 : 0) : ($row ? (int) $row['is_enabled'] : 0);
    $now = ajk_now();
    if ($row) {
        ajk_exec("UPDATE payment_providers SET is_enabled = ?, config_json = ?, encrypted_secrets_json = ?, updated_at = ? WHERE provider_key = 'binance_pay'",
            [$enabled, json_encode($cfg), ajk_encrypt(json_encode($sec)), $now]);
    } else {
        ajk_exec("INSERT INTO payment_providers (id, provider_key, display_name, provider_type, is_enabled, instructions_text, config_json, countries_json, currencies_json, min_amount_cents, max_amount_cents, fee_type, fee_value, logo_data_url, icon_data_url, checkout_description, required_fields_json, display_order, encrypted_secrets_json, updated_at)
                  VALUES (?, 'binance_pay', 'Binance Pay', 'automated', ?, '', ?, '[]', '[\"USDT\",\"USD\"]', 0, 0, 'none', 0, '', '', 'Pay securely via Binance Pay.', '[]', 1, ?, ?)",
            [ajk_id('ppr'), $enabled, json_encode($cfg), ajk_encrypt(json_encode($sec)), $now]);
    }
    ajk_audit_log((string) $admin['id'], 'update_binance_pay', 'payment_provider', 'binance_pay', ['enabled' => $enabled]);
    ajk_json(['ok' => true, 'enabled' => (bool) $enabled, 'has_api_key' => !empty($sec['api_key']), 'has_secret_key' => !empty($sec['secret_key'])]);
}

if ($method === 'POST' && $path === '/api/v1/admin/binance-pay/test') {
    ajk_require_admin();
    $row = ajk_query_one("SELECT encrypted_secrets_json FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    $sec = $row && !empty($row['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $row['encrypted_secrets_json']), true) ?: []) : [];
    if (empty($sec['api_key']) || empty($sec['secret_key'])) {
        ajk_json(['ok' => false, 'status' => 'not_configured', 'error' => 'Binance Pay API key and secret key are not configured.'], 400);
    }
    $bodyStr = json_encode(['merchantTradeNo' => 'CONNECTIVITY_CHECK']);
    $ts = (string) round(microtime(true) * 1000);
    $nonce = bin2hex(random_bytes(16));
    $sig = strtoupper(hash_hmac('sha512', "{$ts}\n{$nonce}\n{$bodyStr}\n", (string) $sec['secret_key']));
    $resp = ajk_safe_http_request('POST', 'https://bpay.binanceapi.com/binancepay/openapi/v2/order/query', [
        'Content-Type' => 'application/json', 'BinancePay-Timestamp' => $ts, 'BinancePay-Nonce' => $nonce,
        'BinancePay-Certificate-SN' => (string) $sec['api_key'], 'BinancePay-Signature' => $sig,
    ], $bodyStr, 10, 65536);
    ajk_json(['ok' => $resp['ok'], 'http_status' => $resp['status'], 'response' => json_decode((string) $resp['body'], true)]);
}

if ($method === 'GET' && $path === '/api/v1/admin/payments') {
    ajk_require_admin();
    ajk_json(['payments' => ajk_query_all('SELECT * FROM payments ORDER BY created_at DESC LIMIT 200')]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/payment-providers') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $pk = trim((string) ($b['provider_key'] ?? ''));
    if ($pk === '') ajk_json(['error' => 'provider_key is required.'], 400);
    $id = !empty($b['id']) ? (string) $b['id'] : ajk_id('ppr');
    $now = ajk_now();
    $existing = ajk_query_one('SELECT * FROM payment_providers WHERE provider_key = ? LIMIT 1', [$pk]);
    $encSec = $existing ? (string) ($existing['encrypted_secrets_json'] ?? '') : '';
    if (is_array($b['secrets'] ?? null)) $encSec = ajk_encrypt(json_encode($b['secrets']));
    ajk_exec(
        'INSERT INTO payment_providers (id, provider_key, display_name, provider_type, is_enabled, instructions_text, config_json, countries_json, currencies_json, min_amount_cents, max_amount_cents, fee_type, fee_value, logo_data_url, icon_data_url, checkout_description, required_fields_json, display_order, encrypted_secrets_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), is_enabled = VALUES(is_enabled), instructions_text = VALUES(instructions_text), config_json = VALUES(config_json), encrypted_secrets_json = VALUES(encrypted_secrets_json), updated_at = VALUES(updated_at)',
        [$id, $pk, substr((string) ($b['display_name'] ?? $pk), 0, 120), substr((string) ($b['provider_type'] ?? 'manual'), 0, 40), !empty($b['is_enabled']) ? 1 : 0, (string) ($b['instructions_text'] ?? ''), json_encode($b['config'] ?? new stdClass()), json_encode($b['countries'] ?? []), json_encode($b['currencies'] ?? ['USD']), (int) ($b['min_amount_cents'] ?? 0), (int) ($b['max_amount_cents'] ?? 0), (string) ($b['fee_type'] ?? 'none'), (float) ($b['fee_value'] ?? 0), '', '', (string) ($b['checkout_description'] ?? ''), json_encode($b['required_fields'] ?? []), (int) ($b['display_order'] ?? 10), $encSec, $now]
    );
    ajk_audit_log((string) $admin['id'], 'upsert_payment_provider', 'payment_provider', $pk, []);
    ajk_json(['provider' => ajk_query_one('SELECT id, provider_key, display_name, provider_type, is_enabled, instructions_text, config_json, display_order, updated_at FROM payment_providers WHERE provider_key = ? LIMIT 1', [$pk])]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/payment-providers/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec('DELETE FROM payment_providers WHERE id = ? OR provider_key = ?', [$m[1], $m[1]]);
    if ($n === 0) ajk_json(['error' => 'Payment provider not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'delete_payment_provider', 'payment_provider', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/payments/([a-zA-Z0-9_\-]+)/reconcile-binance$#', $path, $m)) {
    $admin = ajk_require_admin();
    $pay = ajk_query_one('SELECT * FROM payments WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$pay) ajk_json(['error' => 'Payment not found.'], 404);
    $prov = ajk_query_one("SELECT encrypted_secrets_json FROM payment_providers WHERE provider_key = 'binance_pay' LIMIT 1");
    $sec = $prov && !empty($prov['encrypted_secrets_json']) ? (json_decode(ajk_decrypt((string) $prov['encrypted_secrets_json']), true) ?: []) : [];
    if (empty($sec['api_key']) || empty($sec['secret_key'])) ajk_json(['reconciled' => false, 'error' => 'Binance Pay credentials not configured.'], 503);
    $bodyStr = json_encode(['merchantTradeNo' => (string) $pay['merchant_trade_no']]);
    $ts = (string) round(microtime(true) * 1000);
    $nonce = bin2hex(random_bytes(16));
    $sig = strtoupper(hash_hmac('sha512', "{$ts}\n{$nonce}\n{$bodyStr}\n", (string) $sec['secret_key']));
    $resp = ajk_safe_http_request('POST', 'https://bpay.binanceapi.com/binancepay/openapi/v2/order/query', [
        'Content-Type' => 'application/json', 'BinancePay-Timestamp' => $ts, 'BinancePay-Nonce' => $nonce,
        'BinancePay-Certificate-SN' => (string) $sec['api_key'], 'BinancePay-Signature' => $sig,
    ], $bodyStr, 10, 65536);
    $data = json_decode((string) $resp['body'], true) ?: [];
    $st = (string) ($data['data']['status'] ?? 'UNKNOWN');
    if ($st === 'PAID' && ($pay['status'] ?? '') !== 'succeeded') {
        ajk_ext_confirm_payment_and_activate($m[1], (string) $admin['id'], (string) ($data['data']['transactionId'] ?? (string) $pay['merchant_trade_no']));
    }
    ajk_json(['reconciled' => $st === 'PAID', 'binance_status' => $st, 'payment' => ajk_query_one('SELECT * FROM payments WHERE id = ?', [$m[1]])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/payments/([a-zA-Z0-9_\-]+)/approve$#', $path, $m)) {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $pay = ajk_ext_confirm_payment_and_activate($m[1], (string) $admin['id'], substr(trim((string) ($b['external_ref'] ?? 'admin_manual_approval')), 0, 120));
    ajk_json(['ok' => true, 'payment' => $pay, 'subscription_id' => $pay['subscription_id'] ?? null]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/payments/([a-zA-Z0-9_\-]+)/reject$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec("UPDATE payments SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ?", [(string) $admin['id'], ajk_now(), $m[1]]);
    if ($n === 0) ajk_json(['error' => 'Payment not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'reject_payment', 'payment', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/payments/([a-zA-Z0-9_\-]+)/refund$#', $path, $m)) {
    $admin = ajk_require_admin();
    $pay = ajk_query_one('SELECT * FROM payments WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$pay) ajk_json(['error' => 'Payment not found.'], 404);
    $b = ajk_json_body();
    $amt = isset($b['amount_cents']) ? max(1, (int) $b['amount_cents']) : (int) $pay['final_amount_cents'];
    $now = ajk_now();
    $refId = ajk_id('ref');
    ajk_exec('INSERT INTO refunds (id, payment_id, user_id, amount_cents, reason, processed_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$refId, $m[1], (string) $pay['user_id'], $amt, substr((string) ($b['reason'] ?? 'Admin refund'), 0, 300), (string) $admin['id'], $now]);
    ajk_exec("UPDATE payments SET status = 'refunded', refunded_cents = refunded_cents + ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?", [$amt, (string) $admin['id'], $now, $m[1]]);
    if (!empty($pay['subscription_id'])) {
        ajk_exec("UPDATE subscriptions SET status = 'refunded', auto_renew = 0, cancelled_at = ?, updated_at = ? WHERE id = ?", [$now, $now, (string) $pay['subscription_id']]);
    }
    ajk_audit_log((string) $admin['id'], 'refund_payment', 'payment', $m[1], ['amount_cents' => $amt]);
    ajk_json(['ok' => true, 'refund_id' => $refId, 'payment' => ajk_query_one('SELECT * FROM payments WHERE id = ?', [$m[1]])]);
}

// 5. Branding, Developer Profile, Website Content
if ($method === 'PUT' && $path === '/api/v1/admin/branding/meta') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $now = ajk_now();
    $cur = ajk_query_one("SELECT * FROM branding_meta WHERE id = 'default' LIMIT 1") ?: [];
    ajk_exec(
        "INSERT INTO branding_meta (id, brand_name, tagline, footer_copyright, primary_accent_hex, updated_at) VALUES ('default', ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE brand_name = VALUES(brand_name), tagline = VALUES(tagline), footer_copyright = VALUES(footer_copyright), primary_accent_hex = VALUES(primary_accent_hex), updated_at = VALUES(updated_at)",
        [
            substr((string) ($b['brand_name'] ?? $cur['brand_name'] ?? 'AJK CodeDoctor AI'), 0, 120),
            substr((string) ($b['tagline'] ?? $cur['tagline'] ?? ''), 0, 200),
            substr((string) ($b['footer_copyright'] ?? $cur['footer_copyright'] ?? '© 2026 AJK CodeDoctor AI. All Rights Reserved.'), 0, 200),
            preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($b['primary_accent_hex'] ?? '')) ? (string) $b['primary_accent_hex'] : '#2563EB',
            $now,
        ]
    );
    ajk_audit_log((string) $admin['id'], 'update_branding_meta', 'branding_meta', 'default', []);
    ajk_json(['meta' => ajk_query_one("SELECT * FROM branding_meta WHERE id = 'default' LIMIT 1")]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/branding/slot') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $slot = preg_replace('/[^a-zA-Z0-9_\-]/', '', (string) ($b['slot_key'] ?? ''));
    $dataUrl = (string) ($b['data_url'] ?? '');
    if ($slot === '' || !preg_match('#^data:image/(png|jpeg|jpg|webp|x-icon|gif);base64,#i', $dataUrl)) {
        ajk_json(['error' => 'Valid slot_key and image data_url are required.'], 400);
    }
    $mime = (string) ($b['mime_type'] ?? 'image/png');
    ajk_exec(
        'INSERT INTO branding_settings (slot_key, mime_type, data_url, updated_by, updated_at) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE mime_type = VALUES(mime_type), data_url = VALUES(data_url), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
        [$slot, $mime, $dataUrl, (string) $admin['id'], ajk_now()]
    );
    ajk_audit_log((string) $admin['id'], 'update_branding_slot', 'branding_settings', $slot, []);
    ajk_json(['ok' => true, 'slot_key' => $slot]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/branding/slot/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    ajk_exec('DELETE FROM branding_settings WHERE slot_key = ?', [$m[1]]);
    ajk_audit_log((string) $admin['id'], 'delete_branding_slot', 'branding_settings', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && $path === '/api/v1/admin/developer-profile') {
    ajk_require_admin();
    ajk_json(['profile' => ajk_query_one("SELECT * FROM developer_profile WHERE id = 'default' LIMIT 1") ?: new stdClass()]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/developer-profile') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $now = ajk_now();
    ajk_exec(
        "INSERT INTO developer_profile (id, name, role_title, image_data_url, short_bio, detailed_bio, website_url, social_links_json, is_visible, updated_at)
         VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), role_title = VALUES(role_title), image_data_url = VALUES(image_data_url), short_bio = VALUES(short_bio), detailed_bio = VALUES(detailed_bio), website_url = VALUES(website_url), social_links_json = VALUES(social_links_json), is_visible = VALUES(is_visible), updated_at = VALUES(updated_at)",
        [
            substr((string) ($b['name'] ?? 'Ehtisham Ali Qadri'), 0, 120),
            substr((string) ($b['role_title'] ?? 'Founder & Developer'), 0, 120),
            (string) ($b['image_data_url'] ?? ''),
            substr((string) ($b['short_bio'] ?? ''), 0, 500),
            (string) ($b['detailed_bio'] ?? ''),
            substr((string) ($b['website_url'] ?? ''), 0, 300),
            json_encode($b['social_links'] ?? new stdClass()),
            isset($b['is_visible']) ? (!empty($b['is_visible']) ? 1 : 0) : 1,
            $now,
        ]
    );
    ajk_audit_log((string) $admin['id'], 'update_developer_profile', 'developer_profile', 'default', []);
    ajk_json(['profile' => ajk_query_one("SELECT * FROM developer_profile WHERE id = 'default' LIMIT 1")]);
}

if ($method === 'GET' && $path === '/api/v1/admin/website-content') {
    ajk_require_admin();
    ajk_json(['items' => ajk_query_all('SELECT * FROM website_content ORDER BY sort_order ASC, created_at DESC')]);
}

if ($method === 'POST' && $path === '/api/v1/admin/website-content') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $id = !empty($b['id']) ? (string) $b['id'] : ajk_id('wc');
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO website_content (id, content_type, title, subtitle, cta_label, cta_url, image_data_url, placement, sort_order, is_active, starts_at, ends_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE title = VALUES(title), subtitle = VALUES(subtitle), cta_label = VALUES(cta_label), cta_url = VALUES(cta_url), placement = VALUES(placement), sort_order = VALUES(sort_order), is_active = VALUES(is_active), updated_at = VALUES(updated_at)',
        [$id, (string) ($b['content_type'] ?? 'banner'), substr((string) ($b['title'] ?? ''), 0, 200), substr((string) ($b['subtitle'] ?? ''), 0, 400), substr((string) ($b['cta_label'] ?? ''), 0, 60), substr((string) ($b['cta_url'] ?? ''), 0, 300), (string) ($b['image_data_url'] ?? ''), substr((string) ($b['placement'] ?? 'home'), 0, 60), (int) ($b['sort_order'] ?? 1), isset($b['is_active']) ? (!empty($b['is_active']) ? 1 : 0) : 1, $b['starts_at'] ?? null, $b['ends_at'] ?? null, $now, $now]
    );
    ajk_audit_log((string) $admin['id'], 'upsert_website_content', 'website_content', $id, []);
    ajk_json(['item' => ajk_query_one('SELECT * FROM website_content WHERE id = ?', [$id])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/website-content/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    ajk_exec('DELETE FROM website_content WHERE id = ?', [$m[1]]);
    ajk_audit_log((string) $admin['id'], 'delete_website_content', 'website_content', $m[1], []);
    ajk_json(['ok' => true]);
}

// 6. CMS Pages & Version History
if ($method === 'GET' && $path === '/api/v1/admin/cms/pages') {
    ajk_require_admin();
    ajk_json(['pages' => ajk_query_all('SELECT * FROM cms_pages ORDER BY slug ASC')]);
}

if ($method === 'POST' && $path === '/api/v1/admin/cms/pages') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $slug = strtolower(preg_replace('/[^a-z0-9\-_]/i', '-', trim((string) ($b['slug'] ?? ''))));
    if ($slug === '') ajk_json(['error' => 'slug is required.'], 400);
    $routePath = '/' . trim((string) ($b['route_path'] ?? $slug), '/');
    $now = ajk_now();
    $existing = ajk_query_one('SELECT * FROM cms_pages WHERE slug = ? LIMIT 1', [$slug]);
    $id = $existing ? (string) $existing['id'] : ajk_id('cms');
    $sectionsJson = json_encode($b['sections'] ?? [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if ($existing) {
        $vNum = ((int) (ajk_query_one('SELECT COALESCE(MAX(version_number), 0) AS m FROM cms_page_versions WHERE page_id = ?', [$id])['m'] ?? 0)) + 1;
        ajk_exec('INSERT INTO cms_page_versions (id, page_id, version_number, title, description, status, sections_json, saved_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('cmsv'), $id, $vNum, (string) $existing['title'], (string) $existing['description'], (string) $existing['status'], (string) $existing['sections_json'], (string) $admin['id'], $now]);
        ajk_exec('UPDATE cms_pages SET route_path = ?, title = ?, description = ?, status = ?, seo_title = ?, seo_description = ?, sections_json = ?, updated_by = ?, updated_at = ? WHERE id = ?',
            [$routePath, substr((string) ($b['title'] ?? $existing['title']), 0, 200), (string) ($b['description'] ?? ''), (string) ($b['status'] ?? 'draft'), (string) ($b['seo_title'] ?? ''), (string) ($b['seo_description'] ?? ''), $sectionsJson, (string) $admin['id'], $now, $id]);
    } else {
        ajk_exec('INSERT INTO cms_pages (id, slug, route_path, title, description, status, seo_title, seo_description, canonical_url, og_image, banner_image, is_system, sections_json, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)',
            [$id, $slug, $routePath, substr((string) ($b['title'] ?? $slug), 0, 200), (string) ($b['description'] ?? ''), (string) ($b['status'] ?? 'draft'), (string) ($b['seo_title'] ?? ''), (string) ($b['seo_description'] ?? ''), '', '', '', $sectionsJson, (string) $admin['id'], $now, $now]);
    }
    ajk_audit_log((string) $admin['id'], 'upsert_cms_page', 'cms_page', $id, ['slug' => $slug]);
    ajk_json(['page' => ajk_query_one('SELECT * FROM cms_pages WHERE id = ?', [$id])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/cms/pages/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $p = ajk_query_one('SELECT is_system FROM cms_pages WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$p) ajk_json(['error' => 'CMS page not found.'], 404);
    if (!empty($p['is_system'])) ajk_json(['error' => 'System CMS pages cannot be deleted.'], 400);
    ajk_exec('DELETE FROM cms_pages WHERE id = ?', [$m[1]]);
    ajk_audit_log((string) $admin['id'], 'delete_cms_page', 'cms_page', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && preg_match('#^/api/v1/admin/cms/pages/([a-zA-Z0-9_\-]+)/versions$#', $path, $m)) {
    ajk_require_admin();
    ajk_json(['versions' => ajk_query_all('SELECT * FROM cms_page_versions WHERE page_id = ? ORDER BY version_number DESC LIMIT 50', [$m[1]])]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/cms/pages/([a-zA-Z0-9_\-]+)/restore/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $ver = ajk_query_one('SELECT * FROM cms_page_versions WHERE id = ? AND page_id = ? LIMIT 1', [$m[2], $m[1]]);
    if (!$ver) ajk_json(['error' => 'CMS version not found.'], 404);
    ajk_exec('UPDATE cms_pages SET title = ?, description = ?, status = ?, sections_json = ?, updated_by = ?, updated_at = ? WHERE id = ?',
        [(string) $ver['title'], (string) $ver['description'], (string) $ver['status'], (string) $ver['sections_json'], (string) $admin['id'], ajk_now(), $m[1]]);
    ajk_audit_log((string) $admin['id'], 'restore_cms_version', 'cms_page', $m[1], ['version_id' => $m[2]]);
    ajk_json(['page' => ajk_query_one('SELECT * FROM cms_pages WHERE id = ?', [$m[1]])]);
}

// 7. Coupons, Durations, Entitlement Definitions & Package Lifecycle/Pricing/Duplicate
if ($method === 'POST' && $path === '/api/v1/admin/coupons') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $code = strtoupper(preg_replace('/[^A-Z0-9_\-]/', '', (string) ($b['code'] ?? '')));
    if ($code === '') ajk_json(['error' => 'Coupon code is required.'], 400);
    $id = !empty($b['id']) ? (string) $b['id'] : ajk_id('cpn');
    ajk_exec(
        'INSERT INTO coupons (id, code, name, description, discount_type, discount_value, currency, max_redemptions, redemptions_count, per_user_limit, first_purchase_only, min_purchase_cents, max_discount_cents, applicable_plan_ids_json, applicable_duration_ids_json, starts_at, expires_at, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), discount_type = VALUES(discount_type), discount_value = VALUES(discount_value), max_redemptions = VALUES(max_redemptions), expires_at = VALUES(expires_at), is_active = VALUES(is_active)',
        [$id, $code, substr((string) ($b['name'] ?? $code), 0, 120), substr((string) ($b['description'] ?? ''), 0, 300), ($b['discount_type'] ?? 'percent') === 'fixed' ? 'fixed' : 'percent', max(0.0, (float) ($b['discount_value'] ?? 0)), 'USD', $b['max_redemptions'] ?? null, $b['per_user_limit'] ?? null, !empty($b['first_purchase_only']) ? 1 : 0, (int) ($b['min_purchase_cents'] ?? 0), $b['max_discount_cents'] ?? null, json_encode($b['applicable_plan_ids'] ?? []), json_encode($b['applicable_duration_ids'] ?? []), $b['starts_at'] ?? null, $b['expires_at'] ?? null, isset($b['is_active']) ? (!empty($b['is_active']) ? 1 : 0) : 1, ajk_now()]
    );
    ajk_audit_log((string) $admin['id'], 'upsert_coupon', 'coupon', $code, []);
    ajk_json(['coupon' => ajk_query_one('SELECT * FROM coupons WHERE code = ? LIMIT 1', [$code])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/coupons/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $n = ajk_exec('DELETE FROM coupons WHERE id = ? OR UPPER(code) = UPPER(?)', [$m[1], $m[1]]);
    if ($n === 0) ajk_json(['error' => 'Coupon not found.'], 404);
    ajk_audit_log((string) $admin['id'], 'delete_coupon', 'coupon', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && $path === '/api/v1/admin/coupons/analytics') {
    ajk_require_admin();
    ajk_json([
        'coupons' => ajk_query_all('SELECT * FROM coupons ORDER BY redemptions_count DESC'),
        'total_redemptions' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM coupon_redemptions')['c'] ?? 0),
        'total_discount_cents' => (int) (ajk_query_one('SELECT COALESCE(SUM(discount_cents), 0) AS s FROM coupon_redemptions')['s'] ?? 0),
    ]);
}

if ($method === 'POST' && $path === '/api/v1/admin/durations') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $slug = strtolower(preg_replace('/[^a-z0-9_\-]/i', '-', trim((string) ($b['slug'] ?? ''))));
    $months = max(0, min(240, (int) ($b['months'] ?? 1)));
    if ($slug === '') ajk_json(['error' => 'slug is required.'], 400);
    $id = !empty($b['id']) ? (string) $b['id'] : ajk_id('dur');
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO billing_durations (id, slug, label, months, sort_order, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE label = VALUES(label), months = VALUES(months), sort_order = VALUES(sort_order), is_active = VALUES(is_active), updated_at = VALUES(updated_at)',
        [$id, $slug, substr((string) ($b['label'] ?? ($months === 0 ? 'Lifetime (One-Time)' : "{$months} Month(s)")), 0, 80), $months, (int) ($b['sort_order'] ?? 1), isset($b['is_active']) ? (!empty($b['is_active']) ? 1 : 0) : 1, $now, $now]
    );
    ajk_audit_log((string) $admin['id'], 'upsert_duration', 'billing_duration', $slug, ['months' => $months]);
    ajk_json(['duration' => ajk_query_one('SELECT * FROM billing_durations WHERE slug = ? LIMIT 1', [$slug])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/durations/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    ajk_exec('UPDATE billing_durations SET is_active = 0, updated_at = ? WHERE id = ?', [ajk_now(), $m[1]]);
    ajk_audit_log((string) $admin['id'], 'archive_duration', 'billing_duration', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && $path === '/api/v1/admin/entitlement-definitions') {
    ajk_require_admin();
    ajk_json([
        'definitions' => [
            ['key' => 'max_projects', 'label' => 'Max Code Projects', 'category' => 'Code Scanning', 'value_type' => 'number'],
            ['key' => 'max_zip_size_mb', 'label' => 'Max ZIP Upload Size (MB)', 'category' => 'Code Scanning', 'value_type' => 'number'],
            ['key' => 'max_storage_mb', 'label' => 'Max Storage (MB)', 'category' => 'Code Scanning', 'value_type' => 'number'],
            ['key' => 'daily_scans_limit', 'label' => 'Daily Code Scans', 'category' => 'Code Scanning', 'value_type' => 'number'],
            ['key' => 'max_websites', 'label' => 'Max Registered Websites', 'category' => 'Website & SEO', 'value_type' => 'number'],
            ['key' => 'website_scans_daily', 'label' => 'Daily Website Security Checks', 'category' => 'Website & SEO', 'value_type' => 'number'],
            ['key' => 'priority_processing_enabled', 'label' => 'Priority Crawl Queue Processing', 'category' => 'Website & SEO', 'value_type' => 'boolean'],
            ['key' => 'ai_enabled', 'label' => 'AI Assistance Enabled', 'category' => 'AI', 'value_type' => 'boolean'],
            ['key' => 'exports_enabled', 'label' => 'Report Exports Enabled', 'category' => 'Exports', 'value_type' => 'boolean'],
        ],
    ]);
}

if ($method === 'POST' && $path === '/api/v1/admin/packages') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $id = trim((string) ($b['id'] ?? ''));
    $name = trim((string) ($b['name'] ?? ''));
    $slug = strtolower(trim((string) ($b['slug'] ?? '')));
    $slug = preg_replace('/[^a-z0-9\-_]+/', '-', $slug);
    $slug = trim((string) $slug, '-');
    if ($name === '') ajk_json(['error' => 'Package name is required.'], 400);
    if ($slug === '') {
        $slug = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-');
    }
    if ($slug === '') ajk_json(['error' => 'Package slug is required.'], 400);
    $existing = $id !== '' ? ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$id]) : ajk_query_one('SELECT * FROM plans WHERE slug = ? LIMIT 1', [$slug]);
    $isRec = !empty($b['is_recommended_default']) ? 1 : 0;
    if ($isRec === 1) ajk_exec('UPDATE plans SET is_recommended_default = 0');
    $purchaseKind = (($b['purchase_kind'] ?? ($existing['purchase_kind'] ?? 'subscription')) === 'one_time') ? 'one_time' : 'subscription';
    $allowedPlatformsArr = isset($b['allowed_platforms']) && is_array($b['allowed_platforms']) && count($b['allowed_platforms']) > 0
        ? array_values(array_map('strval', $b['allowed_platforms']))
        : ($existing ? (json_decode((string) ($existing['allowed_platforms_json'] ?? '["*"]'), true) ?: ['*']) : ['*']);
    $allowedPlatformsJson = json_encode($allowedPlatformsArr);
    $dlAccess = isset($b['download_access_enabled'])
        ? (!empty($b['download_access_enabled']) ? 1 : 0)
        : ($existing && array_key_exists('download_access_enabled', $existing) ? (!empty($existing['download_access_enabled']) ? 1 : 0) : 1);
    $maxRelVer = substr(trim((string) ($b['max_release_version'] ?? ($existing['max_release_version'] ?? ''))), 0, 40);

    $now = ajk_now();
    if ($existing) {
        $targetId = (string) $existing['id'];
        ajk_exec(
            'UPDATE plans SET slug = ?, name = ?, tagline = ?, description = ?, badge_label = ?, is_recommended_default = ?, is_free = ?, purchase_kind = ?, allowed_platforms_json = ?, download_access_enabled = ?, max_release_version = ?, sort_order = ?, is_active = ?, is_archived = ?, updated_at = ? WHERE id = ?',
            [
                $slug,
                substr($name, 0, 120),
                substr((string) ($b['tagline'] ?? $existing['tagline']), 0, 200),
                (string) ($b['description'] ?? $existing['description']),
                substr((string) ($b['badge_label'] ?? $existing['badge_label']), 0, 60),
                $isRec,
                isset($b['is_free']) ? (!empty($b['is_free']) ? 1 : 0) : (int) $existing['is_free'],
                $purchaseKind,
                $allowedPlatformsJson,
                $dlAccess,
                $maxRelVer,
                isset($b['sort_order']) ? (int) $b['sort_order'] : (int) $existing['sort_order'],
                isset($b['is_active']) ? (!empty($b['is_active']) ? 1 : 0) : (int) $existing['is_active'],
                isset($b['is_archived']) ? (!empty($b['is_archived']) ? 1 : 0) : (int) $existing['is_archived'],
                $now,
                $targetId,
            ]
        );
    } else {
        $targetId = $id !== '' ? $id : ajk_id('pln');
        ajk_exec(
            'INSERT INTO plans (id, slug, name, tagline, description, badge_label, is_recommended_default, is_free, purchase_kind, allowed_platforms_json, download_access_enabled, max_release_version, sort_order, is_active, is_archived, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $targetId,
                $slug,
                substr($name, 0, 120),
                substr((string) ($b['tagline'] ?? ''), 0, 200),
                (string) ($b['description'] ?? ''),
                substr((string) ($b['badge_label'] ?? ''), 0, 60),
                $isRec,
                !empty($b['is_free']) ? 1 : 0,
                $purchaseKind,
                $allowedPlatformsJson,
                $dlAccess,
                $maxRelVer,
                (int) ($b['sort_order'] ?? 10),
                isset($b['is_active']) ? (!empty($b['is_active']) ? 1 : 0) : 1,
                !empty($b['is_archived']) ? 1 : 0,
                $now,
                $now,
            ]
        );
    }
    ajk_audit_log((string) $admin['id'], 'upsert_package', 'plan', $targetId, ['slug' => $slug]);
    $saved = ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$targetId]);
    if ($saved) {
        $saved['purchase_kind'] = (($saved['purchase_kind'] ?? 'subscription') === 'one_time') ? 'one_time' : 'subscription';
        $saved['allowed_platforms'] = json_decode((string) ($saved['allowed_platforms_json'] ?? '["*"]'), true) ?: ['*'];
        $saved['download_access_enabled'] = !empty($saved['download_access_enabled']);
        $saved['max_release_version'] = (string) ($saved['max_release_version'] ?? '');
    }
    ajk_json(['plan' => $saved], $existing ? 200 : 201);
}

if ($method === 'PUT' && preg_match('#^/api/v1/admin/packages/([a-zA-Z0-9_\-]+)/full$#', $path, $m)) {
    $admin = ajk_require_admin();
    $planId = $m[1];
    $existing = ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$planId]);
    if (!$existing) ajk_json(['error' => 'Package not found.'], 404);
    $b = ajk_json_body();
    $pdo = ajk_db();
    $pdo->beginTransaction();
    try {
        $now = ajk_now();
        $meta = is_array($b['plan'] ?? null) ? $b['plan'] : $b;
        $isRec = isset($meta['is_recommended_default']) ? (!empty($meta['is_recommended_default']) ? 1 : 0) : (int) $existing['is_recommended_default'];
        if ($isRec === 1) ajk_exec('UPDATE plans SET is_recommended_default = 0 WHERE id <> ?', [$planId]);
        $newSlug = isset($meta['slug']) ? trim((string) preg_replace('/[^a-z0-9\-_]+/', '-', strtolower(trim((string) $meta['slug']))), '-') : (string) $existing['slug'];
        if ($newSlug === '') $newSlug = (string) $existing['slug'];
        $purchaseKind = (($meta['purchase_kind'] ?? ($existing['purchase_kind'] ?? 'subscription')) === 'one_time') ? 'one_time' : 'subscription';
        $allowedPlatArr = isset($meta['allowed_platforms']) && is_array($meta['allowed_platforms']) && count($meta['allowed_platforms']) > 0
            ? array_values(array_map('strval', $meta['allowed_platforms']))
            : (json_decode((string) ($existing['allowed_platforms_json'] ?? '["*"]'), true) ?: ['*']);
        $dlAccess = isset($meta['download_access_enabled'])
            ? (!empty($meta['download_access_enabled']) ? 1 : 0)
            : (array_key_exists('download_access_enabled', $existing) ? (!empty($existing['download_access_enabled']) ? 1 : 0) : 1);
        $maxRelVer = substr(trim((string) ($meta['max_release_version'] ?? ($existing['max_release_version'] ?? ''))), 0, 40);

        ajk_exec(
            'UPDATE plans SET slug = ?, name = ?, tagline = ?, description = ?, badge_label = ?, is_recommended_default = ?, is_free = ?, purchase_kind = ?, allowed_platforms_json = ?, download_access_enabled = ?, max_release_version = ?, sort_order = ?, is_active = ?, is_archived = ?, updated_at = ? WHERE id = ?',
            [
                $newSlug,
                substr(trim((string) ($meta['name'] ?? $existing['name'])), 0, 120),
                substr((string) ($meta['tagline'] ?? $existing['tagline']), 0, 200),
                (string) ($meta['description'] ?? $existing['description']),
                substr((string) ($meta['badge_label'] ?? $existing['badge_label']), 0, 60),
                $isRec,
                isset($meta['is_free']) ? (!empty($meta['is_free']) ? 1 : 0) : (int) $existing['is_free'],
                $purchaseKind,
                json_encode($allowedPlatArr),
                $dlAccess,
                $maxRelVer,
                isset($meta['sort_order']) ? (int) $meta['sort_order'] : (int) $existing['sort_order'],
                isset($meta['is_active']) ? (!empty($meta['is_active']) ? 1 : 0) : (int) $existing['is_active'],
                isset($meta['is_archived']) ? (!empty($meta['is_archived']) ? 1 : 0) : (int) $existing['is_archived'],
                $now,
                $planId,
            ]
        );
        if (is_array($b['features'] ?? null)) {
            $aliasGroups = [
                'max_zip_size_mb' => ['max_zip_mb'],
                'max_file_size_kb' => ['max_file_kb'],
                'website_scans_daily_limit' => ['website_scans_daily'],
                'website_deep_scan_allowed' => ['website_deep_scan'],
                'exports_allowed' => ['exports_enabled'],
            ];
            foreach ($b['features'] as $it) {
                if (!is_array($it)) continue;
                $fk = trim((string) ($it['feature_key'] ?? ''));
                if ($fk === '') continue;
                if (isset($aliasGroups[$fk])) {
                    foreach ($aliasGroups[$fk] as $legacyKey) {
                        ajk_exec('DELETE FROM plan_features WHERE plan_id = ? AND feature_key = ?', [$planId, $legacyKey]);
                    }
                }
                ajk_exec(
                    'INSERT INTO plan_features (id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE feature_label = VALUES(feature_label), category = VALUES(category), value_type = VALUES(value_type), value_text = VALUES(value_text), unit = VALUES(unit), sort_order = VALUES(sort_order)',
                    [ajk_id('pf'), $planId, $fk, trim((string) ($it['feature_label'] ?? $fk)), trim((string) ($it['category'] ?? 'Limits')), trim((string) ($it['value_type'] ?? 'numeric')), (string) ($it['value_text'] ?? ''), trim((string) ($it['unit'] ?? '')), (int) ($it['sort_order'] ?? 10)]
                );
            }
        }
        if (is_array($b['pricing'] ?? null)) {
            foreach ($b['pricing'] as $r) {
                if (!is_array($r) || empty($r['duration_id'])) continue;
                ajk_exec(
                    'INSERT INTO plan_duration_pricing (id, plan_id, duration_id, base_price_cents, discount_type, discount_value, promo_label, promo_starts_at, promo_ends_at, requires_coupon, is_available)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE base_price_cents = VALUES(base_price_cents), discount_type = VALUES(discount_type), discount_value = VALUES(discount_value), promo_label = VALUES(promo_label), promo_starts_at = VALUES(promo_starts_at), promo_ends_at = VALUES(promo_ends_at), requires_coupon = VALUES(requires_coupon), is_available = VALUES(is_available)',
                    [ajk_id('pdp'), $planId, (string) $r['duration_id'], max(0, (int) ($r['base_price_cents'] ?? 0)), (string) ($r['discount_type'] ?? 'none'), (float) ($r['discount_value'] ?? 0), (string) ($r['promo_label'] ?? ''), $r['promo_starts_at'] ?? null, $r['promo_ends_at'] ?? null, !empty($r['requires_coupon']) ? 1 : 0, isset($r['is_available']) ? (!empty($r['is_available']) ? 1 : 0) : 1]
                );
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('AJK update_package_full failed: ' . $e->getMessage());
        ajk_json(['error' => 'Failed to update package atomically.'], 500);
    }
    ajk_audit_log((string) $admin['id'], 'update_package_full', 'plan', $planId, [
        'features_count' => is_array($b['features'] ?? null) ? count($b['features']) : 0,
        'pricing_count' => is_array($b['pricing'] ?? null) ? count($b['pricing']) : 0,
    ]);
    $plan = ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$planId]);
    if ($plan) {
        $plan['purchase_kind'] = (($plan['purchase_kind'] ?? 'subscription') === 'one_time') ? 'one_time' : 'subscription';
        $plan['allowed_platforms'] = json_decode((string) ($plan['allowed_platforms_json'] ?? '["*"]'), true) ?: ['*'];
        $plan['download_access_enabled'] = !empty($plan['download_access_enabled']);
        $plan['max_release_version'] = (string) ($plan['max_release_version'] ?? '');
        $plan['features'] = ajk_query_all('SELECT * FROM plan_features WHERE plan_id = ? ORDER BY sort_order ASC', [$planId]);
        $plan['pricing'] = ajk_query_all('SELECT * FROM plan_duration_pricing WHERE plan_id = ?', [$planId]);
    }
    ajk_json(['plan' => $plan]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/packages/([a-zA-Z0-9_\-]+)/duplicate$#', $path, $m)) {
    $admin = ajk_require_admin();
    $orig = ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$orig) ajk_json(['error' => 'Plan not found.'], 404);
    $newId = ajk_id('pln');
    $newSlug = (string) $orig['slug'] . '-copy-' . substr(bin2hex(random_bytes(2)), 0, 4);
    $now = ajk_now();
    ajk_exec(
        'INSERT INTO plans (id, slug, name, tagline, description, badge_label, is_recommended_default, is_free, purchase_kind, allowed_platforms_json, download_access_enabled, max_release_version, sort_order, is_active, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)',
        [
            $newId,
            $newSlug,
            (string) $orig['name'] . ' (Copy)',
            (string) $orig['tagline'],
            (string) $orig['description'],
            (string) $orig['badge_label'],
            (int) $orig['is_free'],
            (string) ($orig['purchase_kind'] ?? 'subscription'),
            (string) ($orig['allowed_platforms_json'] ?? '["*"]'),
            array_key_exists('download_access_enabled', $orig) ? (!empty($orig['download_access_enabled']) ? 1 : 0) : 1,
            (string) ($orig['max_release_version'] ?? ''),
            ((int) $orig['sort_order']) + 1,
            $now,
            $now,
        ]
    );
    foreach (ajk_query_all('SELECT * FROM plan_features WHERE plan_id = ?', [$m[1]]) as $f) {
        ajk_exec('INSERT INTO plan_features (id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('pf'), $newId, (string) $f['feature_key'], (string) $f['feature_label'], (string) $f['category'], (string) $f['value_type'], (string) $f['value_text'], (string) $f['unit'], (int) $f['sort_order']]);
    }
    foreach (ajk_query_all('SELECT * FROM plan_duration_pricing WHERE plan_id = ?', [$m[1]]) as $p) {
        ajk_exec('INSERT INTO plan_duration_pricing (id, plan_id, duration_id, base_price_cents, discount_type, discount_value, promo_label, promo_starts_at, promo_ends_at, requires_coupon, is_available) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('pdp'), $newId, (string) $p['duration_id'], (int) $p['base_price_cents'], (string) $p['discount_type'], (float) $p['discount_value'], (string) $p['promo_label'], $p['promo_starts_at'], $p['promo_ends_at'], (int) $p['requires_coupon'], (int) $p['is_available']]);
    }
    ajk_audit_log((string) $admin['id'], 'duplicate_package', 'plan', $newId, ['source_id' => $m[1]]);
    ajk_json(['plan' => ajk_query_one('SELECT * FROM plans WHERE id = ?', [$newId])], 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/packages/([a-zA-Z0-9_\-]+)/features/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    ajk_exec('DELETE FROM plan_features WHERE plan_id = ? AND feature_key = ?', [$m[1], $m[2]]);
    ajk_audit_log((string) $admin['id'], 'delete_package_feature', 'plan', $m[1], ['feature_key' => $m[2]]);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/packages/([a-zA-Z0-9_\-]+)/lifecycle$#', $path, $m)) {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $action = (string) ($b['action'] ?? '');
    $now = ajk_now();
    if ($action === 'archive') ajk_exec('UPDATE plans SET is_archived = 1, is_active = 0, updated_at = ? WHERE id = ?', [$now, $m[1]]);
    elseif ($action === 'restore') ajk_exec('UPDATE plans SET is_archived = 0, updated_at = ? WHERE id = ?', [$now, $m[1]]);
    elseif ($action === 'activate') ajk_exec('UPDATE plans SET is_active = 1, is_archived = 0, updated_at = ? WHERE id = ?', [$now, $m[1]]);
    elseif ($action === 'deactivate') ajk_exec('UPDATE plans SET is_active = 0, updated_at = ? WHERE id = ?', [$now, $m[1]]);
    else ajk_json(['error' => 'Invalid lifecycle action.'], 400);
    ajk_audit_log((string) $admin['id'], 'package_lifecycle_' . $action, 'plan', $m[1], []);
    ajk_json(['plan' => ajk_query_one('SELECT * FROM plans WHERE id = ?', [$m[1]])]);
}

if ($method === 'PUT' && preg_match('#^/api/v1/admin/packages/([a-zA-Z0-9_\-]+)/pricing$#', $path, $m)) {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $rows = is_array($b['pricing'] ?? null) ? $b['pricing'] : [$b];
    foreach ($rows as $r) {
        if (!is_array($r) || empty($r['duration_id'])) continue;
        ajk_exec(
            'INSERT INTO plan_duration_pricing (id, plan_id, duration_id, base_price_cents, discount_type, discount_value, promo_label, promo_starts_at, promo_ends_at, requires_coupon, is_available)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE base_price_cents = VALUES(base_price_cents), discount_type = VALUES(discount_type), discount_value = VALUES(discount_value), promo_label = VALUES(promo_label), is_available = VALUES(is_available)',
            [ajk_id('pdp'), $m[1], (string) $r['duration_id'], max(0, (int) ($r['base_price_cents'] ?? 0)), (string) ($r['discount_type'] ?? 'none'), (float) ($r['discount_value'] ?? 0), (string) ($r['promo_label'] ?? ''), $r['promo_starts_at'] ?? null, $r['promo_ends_at'] ?? null, !empty($r['requires_coupon']) ? 1 : 0, isset($r['is_available']) ? (!empty($r['is_available']) ? 1 : 0) : 1]
        );
    }
    ajk_audit_log((string) $admin['id'], 'update_package_pricing', 'plan', $m[1], ['count' => count($rows)]);
    ajk_json(['pricing' => ajk_query_all('SELECT * FROM plan_duration_pricing WHERE plan_id = ?', [$m[1]])]);
}

// 8. Domains, Website Scans, Scanner Settings
if ($method === 'GET' && $path === '/api/v1/admin/domains') {
    ajk_require_admin();
    ajk_json(['domains' => ajk_query_all('SELECT * FROM website_domains ORDER BY created_at DESC LIMIT 200')]);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/domains/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    ajk_exec('DELETE FROM website_domains WHERE id = ?', [$m[1]]);
    ajk_audit_log((string) $admin['id'], 'delete_domain', 'website_domain', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'GET' && $path === '/api/v1/admin/website-scans') {
    ajk_require_admin();
    ajk_json(['scans' => ajk_query_all('SELECT * FROM website_scan_jobs ORDER BY created_at DESC LIMIT 200')]);
}

if ($method === 'GET' && $path === '/api/v1/admin/scanner-settings') {
    ajk_require_admin();
    ajk_json(['settings' => ajk_query_one("SELECT * FROM scanner_settings WHERE id = 'default' LIMIT 1") ?: new stdClass()]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/scanner-settings') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $now = ajk_now();
    ajk_exec(
        "INSERT INTO scanner_settings (id, website_scanner_enabled, passive_mode_allowed, require_verification_for_deep, max_crawl_pages, request_timeout_ms, max_response_bytes, user_agent, allow_exposed_path_probe, updated_at)
         VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE website_scanner_enabled = VALUES(website_scanner_enabled), passive_mode_allowed = VALUES(passive_mode_allowed), require_verification_for_deep = VALUES(require_verification_for_deep), max_crawl_pages = VALUES(max_crawl_pages), request_timeout_ms = VALUES(request_timeout_ms), max_response_bytes = VALUES(max_response_bytes), user_agent = VALUES(user_agent), allow_exposed_path_probe = VALUES(allow_exposed_path_probe), updated_at = VALUES(updated_at)",
        [
            isset($b['website_scanner_enabled']) ? (!empty($b['website_scanner_enabled']) ? 1 : 0) : 1,
            isset($b['passive_mode_allowed']) ? (!empty($b['passive_mode_allowed']) ? 1 : 0) : 1,
            isset($b['require_verification_for_deep']) ? (!empty($b['require_verification_for_deep']) ? 1 : 0) : 1,
            max(1, min(100, (int) ($b['max_crawl_pages'] ?? 10))),
            max(1000, min(30000, (int) ($b['request_timeout_ms'] ?? 8000))),
            max(65536, min(10485760, (int) ($b['max_response_bytes'] ?? 2097152))),
            substr((string) ($b['user_agent'] ?? 'AJK-CodeDoctor-SecurityScanner/1.0'), 0, 160),
            isset($b['allow_exposed_path_probe']) ? (!empty($b['allow_exposed_path_probe']) ? 1 : 0) : 1,
            $now,
        ]
    );
    ajk_audit_log((string) $admin['id'], 'update_scanner_settings', 'scanner_settings', 'default', []);
    ajk_json(['settings' => ajk_query_one("SELECT * FROM scanner_settings WHERE id = 'default' LIMIT 1")]);
}

// 9. Email Settings, Logs & Test
if ($method === 'GET' && $path === '/api/v1/admin/email') {
    ajk_require_admin();
    $row = ajk_query_one("SELECT id, enabled, smtp_host, smtp_port, smtp_secure, smtp_user, encrypted_smtp_pass, from_name, from_email, reply_to, templates_json, updated_at FROM email_settings WHERE id = 'default' LIMIT 1");
    if ($row) {
        $row['has_smtp_pass'] = trim((string) ($row['encrypted_smtp_pass'] ?? '')) !== '';
        unset($row['encrypted_smtp_pass']);
    }
    ajk_json(['settings' => $row ?: new stdClass()]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/email') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $cur = ajk_query_one("SELECT * FROM email_settings WHERE id = 'default' LIMIT 1");
    $encPass = $cur ? (string) ($cur['encrypted_smtp_pass'] ?? '') : '';
    if (!empty($b['smtp_pass'])) $encPass = ajk_encrypt((string) $b['smtp_pass']);
    $now = ajk_now();
    ajk_exec(
        "INSERT INTO email_settings (id, enabled, smtp_host, smtp_port, smtp_secure, smtp_user, encrypted_smtp_pass, from_name, from_email, reply_to, templates_json, updated_at)
         VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), smtp_host = VALUES(smtp_host), smtp_port = VALUES(smtp_port), smtp_secure = VALUES(smtp_secure), smtp_user = VALUES(smtp_user), encrypted_smtp_pass = VALUES(encrypted_smtp_pass), from_name = VALUES(from_name), from_email = VALUES(from_email), reply_to = VALUES(reply_to), templates_json = VALUES(templates_json), updated_at = VALUES(updated_at)",
        [!empty($b['enabled']) ? 1 : 0, substr((string) ($b['smtp_host'] ?? ''), 0, 190), max(1, (int) ($b['smtp_port'] ?? 587)), !empty($b['smtp_secure']) ? 1 : 0, substr((string) ($b['smtp_user'] ?? ''), 0, 190), $encPass, substr((string) ($b['from_name'] ?? 'AJK CodeDoctor AI'), 0, 120), substr((string) ($b['from_email'] ?? ''), 0, 190), substr((string) ($b['reply_to'] ?? ''), 0, 190), json_encode($b['templates'] ?? new stdClass()), $now]
    );
    ajk_audit_log((string) $admin['id'], 'update_email_settings', 'email_settings', 'default', []);
    ajk_json(['ok' => true, 'has_smtp_pass' => $encPass !== '']);
}

if ($method === 'GET' && $path === '/api/v1/admin/email/logs') {
    ajk_require_admin();
    ajk_json(['logs' => ajk_query_all('SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 200')]);
}

if ($method === 'POST' && $path === '/api/v1/admin/email/test') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $to = trim((string) ($b['to'] ?? $b['recipient'] ?? $admin['email']));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) ajk_json(['error' => 'Valid recipient email is required.'], 400);
    $cfg = ajk_query_one("SELECT * FROM email_settings WHERE id = 'default' LIMIT 1");
    if (!$cfg || empty($cfg['enabled']) || empty($cfg['smtp_host'])) {
        ajk_exec('INSERT INTO email_logs (id, recipient, subject, template_key, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('elog'), $to, 'AJK CodeDoctor AI SMTP Test', 'test', 'not_configured', 'SMTP host not configured or disabled.', ajk_now()]);
        ajk_json(['ok' => false, 'status' => 'not_configured', 'error' => 'SMTP settings are not enabled or smtp_host is missing.'], 400);
    }
    $err = 'Direct authenticated SMTP socket delivery requires verified mail credentials on target cPanel host.';
    ajk_exec('INSERT INTO email_logs (id, recipient, subject, template_key, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [ajk_id('elog'), $to, 'AJK CodeDoctor AI SMTP Test', 'test', 'queued', $err, ajk_now()]);
    ajk_json(['ok' => false, 'status' => 'requires_smtp_verification', 'error' => $err], 503);
}

// 10. Admin Notifications
if ($method === 'GET' && $path === '/api/v1/admin/notifications') {
    ajk_require_admin();
    $prefsRow = ajk_query_one("SELECT prefs_json FROM admin_notification_prefs WHERE id = 'default' LIMIT 1");
    ajk_json([
        'notifications' => ajk_query_all('SELECT * FROM admin_notifications ORDER BY created_at DESC LIMIT 100'),
        'prefs' => $prefsRow ? (json_decode((string) $prefsRow['prefs_json'], true) ?: new stdClass()) : new stdClass(),
    ]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/notifications/([a-zA-Z0-9_\-]+)/read$#', $path, $m)) {
    ajk_require_admin();
    ajk_exec('UPDATE admin_notifications SET is_read = 1 WHERE id = ?', [$m[1]]);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && $path === '/api/v1/admin/notifications/read-all') {
    ajk_require_admin();
    ajk_exec('UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0');
    ajk_json(['ok' => true]);
}

if ($method === 'PUT' && $path === '/api/v1/admin/notifications/prefs') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    ajk_exec("INSERT INTO admin_notification_prefs (id, prefs_json, updated_at) VALUES ('default', ?, ?) ON DUPLICATE KEY UPDATE prefs_json = VALUES(prefs_json), updated_at = VALUES(updated_at)",
        [json_encode($b), ajk_now()]);
    ajk_audit_log((string) $admin['id'], 'update_notification_prefs', 'admin_notification_prefs', 'default', []);
    ajk_json(['ok' => true, 'prefs' => $b]);
}

// 11. Releases & Artifact Uploads
if ($method === 'GET' && $path === '/api/v1/admin/releases') {
    ajk_require_admin();
    $rows = ajk_query_all('SELECT * FROM software_releases ORDER BY created_at DESC LIMIT 100');
    $logs = ajk_query_all('SELECT l.*, r.version, r.title AS release_title FROM software_download_logs l LEFT JOIN software_releases r ON r.id = l.release_id ORDER BY l.created_at DESC LIMIT 120');
    ajk_json([
        'releases' => array_map('ajk_format_release_row', $rows),
        'download_logs' => $logs,
        'analytics' => ajk_release_download_analytics(),
    ]);
}

if ($method === 'POST' && $path === '/api/v1/admin/releases') {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $ver = substr(trim((string) ($b['version'] ?? '')), 0, 40);
    $title = substr(trim((string) ($b['title'] ?? '')), 0, 120);
    if ($ver === '' || $title === '') ajk_json(['error' => 'Release version and title are required.'], 400);
    $id = !empty($b['id']) ? trim((string) $b['id']) : '';
    $existing = $id !== '' ? ajk_query_one('SELECT * FROM software_releases WHERE id = ? LIMIT 1', [$id]) : null;
    $now = ajk_now();
    $isLatest = isset($b['is_latest']) ? (!empty($b['is_latest']) ? 1 : 0) : ($existing ? (int) $existing['is_latest'] : 0);
    if ($isLatest === 1) {
        ajk_exec('UPDATE software_releases SET is_latest = 0');
    }
    if ($existing) {
        $targetId = (string) $existing['id'];
        ajk_exec(
            'UPDATE software_releases SET version = ?, title = ?, notes = ?, channel = ?, architecture = ?, min_os = ?, os_platform = ?, access_level = ?, min_plan_slug = ?, is_latest = ?, published = ?, archived = ?, updated_at = ? WHERE id = ?',
            [
                $ver,
                $title,
                (string) ($b['notes'] ?? $existing['notes'] ?? ''),
                (string) ($b['channel'] ?? $existing['channel'] ?? 'stable'),
                (string) ($b['architecture'] ?? $existing['architecture'] ?? 'x64'),
                (string) ($b['min_os'] ?? $existing['min_os'] ?? 'Windows 10 / 11 (x64)'),
                (string) ($b['os_platform'] ?? $existing['os_platform'] ?? 'cross-platform'),
                (string) ($b['access_level'] ?? $existing['access_level'] ?? 'public'),
                array_key_exists('min_plan_slug', $b) ? ($b['min_plan_slug'] ?: null) : $existing['min_plan_slug'],
                $isLatest,
                isset($b['published']) ? (!empty($b['published']) ? 1 : 0) : (int) $existing['published'],
                isset($b['archived']) ? (!empty($b['archived']) ? 1 : 0) : (int) $existing['archived'],
                $now,
                $targetId,
            ]
        );
    } else {
        $targetId = $id !== '' ? preg_replace('/[^a-zA-Z0-9_\-]/', '', $id) : ajk_id('rel');
        ajk_exec(
            'INSERT INTO software_releases (id, version, title, notes, channel, architecture, min_os, os_platform, artifacts_json, setup_file_name, setup_storage_name, setup_sha256, setup_size_bytes, portable_file_name, portable_storage_name, portable_sha256, portable_size_bytes, access_level, min_plan_slug, is_latest, published, archived, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)',
            [
                $targetId,
                $ver,
                $title,
                (string) ($b['notes'] ?? ''),
                (string) ($b['channel'] ?? 'stable'),
                (string) ($b['architecture'] ?? 'x64'),
                (string) ($b['min_os'] ?? 'Windows 10 / 11, Linux x64, macOS 12+'),
                (string) ($b['os_platform'] ?? 'cross-platform'),
                '{}', '', '', '', '', '', '',
                (string) ($b['access_level'] ?? 'public'),
                !empty($b['min_plan_slug']) ? (string) $b['min_plan_slug'] : null,
                $isLatest,
                !empty($b['published']) ? 1 : 0,
                !empty($b['archived']) ? 1 : 0,
                $now,
                $now,
            ]
        );
    }
    ajk_audit_log((string) $admin['id'], 'upsert_release', 'software_release', $targetId, ['version' => $ver]);
    $saved = ajk_query_one('SELECT * FROM software_releases WHERE id = ?', [$targetId]);
    ajk_json(['release' => $saved ? ajk_format_release_row($saved) : null], $existing ? 200 : 201);
}

if ($method === 'DELETE' && preg_match('#^/api/v1/admin/releases/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $existing = ajk_query_one('SELECT id, version, title FROM software_releases WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$existing) ajk_json(['error' => 'Release record not found.'], 404);
    ajk_exec('DELETE FROM software_releases WHERE id = ?', [$m[1]]);
    ajk_audit_log((string) $admin['id'], 'delete_release', 'software_release', $m[1], ['version' => $existing['version'], 'title' => $existing['title']]);
    ajk_json(['ok' => true]);
}

if ($method === 'PATCH' && preg_match('#^/api/v1/admin/releases/([a-zA-Z0-9_\-]+)/artifacts/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $rel = ajk_query_one('SELECT * FROM software_releases WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$rel) ajk_json(['error' => 'Release not found.'], 404);
    $slot = strtolower(trim($m[2]));
    $b = ajk_json_body();
    $enabled = !empty($b['enabled']);
    $artifacts = json_decode((string) ($rel['artifacts_json'] ?? '{}'), true);
    if (!is_array($artifacts) || !isset($artifacts[$slot]) || !is_array($artifacts[$slot])) {
        ajk_json(['error' => 'Release artifact slot not found.'], 404);
    }
    $artifacts[$slot]['enabled'] = $enabled;
    ajk_exec('UPDATE software_releases SET artifacts_json = ?, updated_at = ? WHERE id = ?', [json_encode($artifacts), ajk_now(), $m[1]]);
    ajk_audit_log((string) $admin['id'], 'toggle_release_os_artifact', 'software_release', $m[1], ['slot' => $slot, 'enabled' => $enabled]);
    $updated = ajk_query_one('SELECT * FROM software_releases WHERE id = ?', [$m[1]]);
    $formatted = $updated ? ajk_format_release_row($updated) : null;
    $formattedSlot = ($formatted && isset($formatted['artifacts'][$slot])) ? $formatted['artifacts'][$slot] : $artifacts[$slot];
    ajk_json(['artifact' => $formattedSlot, 'release' => $formatted]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/releases/([a-zA-Z0-9_\-]+)/upload-os/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $rel = ajk_query_one('SELECT * FROM software_releases WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$rel) ajk_json(['error' => 'Release not found.'], 404);
    $slot = strtolower(trim($m[2]));
    $slotMap = ajk_release_slot_extensions();
    if (!isset($slotMap[$slot])) ajk_json(['error' => 'Unsupported OS artifact slot.'], 400);

    $mimeHeader = strtolower((string) ($_SERVER['HTTP_X_FILE_MIME'] ?? $_SERVER['CONTENT_TYPE'] ?? ''));
    if (preg_match('/text\/html|text\/php|application\/x-php|image\/svg/i', $mimeHeader)) {
        ajk_json(['error' => 'Rejected disallowed upload MIME type.'], 400);
    }

    $dir = AJK_STORAGE_DIR . '/releases';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);

    $origName = '';
    $bytes = null;
    $tmpUploaded = '';
    if (!empty($_FILES['file']['tmp_name']) && is_uploaded_file($_FILES['file']['tmp_name'])) {
        $origName = (string) ($_FILES['file']['name'] ?? '');
        $tmpUploaded = (string) $_FILES['file']['tmp_name'];
    } elseif (str_contains($mimeHeader, 'application/octet-stream')) {
        $origName = rawurldecode((string) ($_SERVER['HTTP_X_FILE_NAME'] ?? ''));
        $bytes = file_get_contents('php://input');
    } else {
        $b = ajk_json_body();
        $origName = (string) ($b['file_name'] ?? '');
        $b64 = (string) ($b['content_base64'] ?? '');
        $bytes = $b64 !== '' ? base64_decode($b64, true) : '';
        if ($bytes === false) ajk_json(['error' => 'Invalid base64 upload payload.'], 400);
    }

    $safeFileName = ajk_sanitize_download_name($origName);
    $lower = strtolower($safeFileName);
    if ($origName === '' || ($tmpUploaded === '' && ($bytes === null || $bytes === ''))) {
        ajk_json(['error' => 'Installer file_name and non-empty binary payload are required.'], 400);
    }
    if (preg_match('/\.(php|phtml|phar|html|htm|js|mjs|sh|bat|cmd|ps1|svg)(\.|$)/i', $lower)) {
        ajk_json(['error' => 'Disallowed script extension inside installer filename.'], 400);
    }
    $matchedExt = null;
    foreach ($slotMap[$slot] as $ext) {
        if (str_ends_with($lower, $ext)) {
            $matchedExt = $ext;
            break;
        }
    }
    if ($matchedExt === null) {
        ajk_json(['error' => 'Invalid file extension for "' . $slot . '". Expected: ' . implode(', ', $slotMap[$slot])], 400);
    }

    $storageName = preg_replace('/[^a-zA-Z0-9_\-]/', '_', $m[1]) . '_' . $slot . '_' . time() . $matchedExt;
    $targetPath = $dir . '/' . $storageName;
    if ($tmpUploaded !== '') {
        move_uploaded_file($tmpUploaded, $targetPath);
    } else {
        if (strlen((string) $bytes) > 500 * 1024 * 1024) {
            ajk_json(['error' => 'Binary size exceeds 500 MB upload cap.'], 400);
        }
        file_put_contents($targetPath, $bytes);
    }
    $size = (int) (@filesize($targetPath) ?: 0);
    if ($size <= 0 || $size > 500 * 1024 * 1024) {
        @unlink($targetPath);
        ajk_json(['error' => 'Uploaded binary size is invalid.'], 400);
    }
    if (ajk_is_desktop_binary_slot($slot) && $matchedExt === '.zip') {
        $zipErr = ajk_validate_desktop_zip_file($targetPath);
        if ($zipErr !== null) {
            @unlink($targetPath);
            ajk_json(['error' => $zipErr], 400);
        }
    }
    $sha = hash_file('sha256', $targetPath) ?: '';
    $artifacts = json_decode((string) ($rel['artifacts_json'] ?? '{}'), true);
    if (!is_array($artifacts)) $artifacts = [];
    $now = ajk_now();
    $artifacts[$slot] = [
        'slot' => $slot,
        'file_name' => $safeFileName,
        'storage_name' => $storageName,
        'sha256' => $sha,
        'size_bytes' => $size,
        'enabled' => true,
        'uploaded_at' => $now,
    ];
    if ($slot === 'windows_setup') {
        ajk_exec(
            'UPDATE software_releases SET artifacts_json = ?, setup_file_name = ?, setup_storage_name = ?, setup_sha256 = ?, setup_size_bytes = ?, updated_at = ? WHERE id = ?',
            [json_encode($artifacts), $safeFileName, $storageName, $sha, $size, $now, $m[1]]
        );
    } elseif ($slot === 'windows_portable') {
        ajk_exec(
            'UPDATE software_releases SET artifacts_json = ?, portable_file_name = ?, portable_storage_name = ?, portable_sha256 = ?, portable_size_bytes = ?, updated_at = ? WHERE id = ?',
            [json_encode($artifacts), $safeFileName, $storageName, $sha, $size, $now, $m[1]]
        );
    } else {
        ajk_exec('UPDATE software_releases SET artifacts_json = ?, updated_at = ? WHERE id = ?', [json_encode($artifacts), $now, $m[1]]);
    }
    ajk_audit_log((string) $admin['id'], 'upload_release_os_artifact', 'software_release', $m[1], ['slot' => $slot, 'size' => $size, 'sha256' => $sha]);
    $updated = ajk_query_one('SELECT * FROM software_releases WHERE id = ?', [$m[1]]);
    $formatted = $updated ? ajk_format_release_row($updated) : null;
    ajk_json(['ok' => true, 'artifact' => $formatted['artifacts'][$slot] ?? $artifacts[$slot], 'release' => $formatted]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/releases/([a-zA-Z0-9_\-]+)/upload/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
    $admin = ajk_require_admin();
    $rel = ajk_query_one('SELECT * FROM software_releases WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$rel) ajk_json(['error' => 'Release not found.'], 404);
    if ($m[2] !== 'setup' && $m[2] !== 'portable') ajk_json(['error' => 'Artifact must be "setup" or "portable".'], 400);

    $mimeHeader = strtolower((string) ($_SERVER['HTTP_X_FILE_MIME'] ?? $_SERVER['CONTENT_TYPE'] ?? ''));
    if (preg_match('/text\/html|text\/php|application\/x-php|image\/svg/i', $mimeHeader)) {
        ajk_json(['error' => 'Rejected disallowed upload MIME type.'], 400);
    }

    $dir = AJK_STORAGE_DIR . '/releases';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);

    $origName = '';
    $bytes = null;
    $tmpUploaded = '';
    if (!empty($_FILES['file']['tmp_name']) && is_uploaded_file($_FILES['file']['tmp_name'])) {
        $origName = (string) ($_FILES['file']['name'] ?? '');
        $tmpUploaded = (string) $_FILES['file']['tmp_name'];
    } elseif (str_contains($mimeHeader, 'application/octet-stream')) {
        $origName = rawurldecode((string) ($_SERVER['HTTP_X_FILE_NAME'] ?? ''));
        $bytes = file_get_contents('php://input');
    } else {
        $b = ajk_json_body();
        $origName = (string) ($b['file_name'] ?? '');
        $b64 = (string) ($b['content_base64'] ?? '');
        $bytes = $b64 !== '' ? base64_decode($b64, true) : '';
        if ($bytes === false) ajk_json(['error' => 'Invalid base64 upload payload.'], 400);
    }

    $safeFileName = ajk_sanitize_download_name($origName);
    $lower = strtolower($safeFileName);
    if ($origName === '' || ($tmpUploaded === '' && ($bytes === null || $bytes === ''))) {
        ajk_json(['error' => 'Installer file_name and non-empty binary payload are required.'], 400);
    }
    if (preg_match('/\.(php|phtml|phar|html|htm|js|mjs|sh|bat|cmd|ps1|svg)(\.|$)/i', $lower)) {
        ajk_json(['error' => 'Disallowed script extension inside installer filename.'], 400);
    }
    $dotPos = strrpos($lower, '.');
    $ext = $dotPos !== false ? substr($lower, $dotPos) : '';
    if (!in_array($ext, ['.exe', '.zip', '.msi', '.appimage', '.dmg', '.deb', '.rpm', '.pkg'], true)) {
        ajk_json(['error' => 'Unsupported release installer extension.'], 400);
    }

    $storageName = preg_replace('/[^a-zA-Z0-9_\-]/', '_', $m[1]) . '_' . $m[2] . '_' . time() . $ext;
    $targetPath = $dir . '/' . $storageName;
    if ($tmpUploaded !== '') {
        move_uploaded_file($tmpUploaded, $targetPath);
    } else {
        if (strlen((string) $bytes) > 500 * 1024 * 1024) {
            ajk_json(['error' => 'Binary size exceeds 500 MB upload cap.'], 400);
        }
        file_put_contents($targetPath, $bytes);
    }
    $size = (int) (@filesize($targetPath) ?: 0);
    if ($size <= 0 || $size > 500 * 1024 * 1024) {
        @unlink($targetPath);
        ajk_json(['error' => 'Uploaded binary size is invalid.'], 400);
    }
    if ($ext === '.zip') {
        $zipErr = ajk_validate_desktop_zip_file($targetPath);
        if ($zipErr !== null) {
            @unlink($targetPath);
            ajk_json(['error' => $zipErr], 400);
        }
    }
    $sha = hash_file('sha256', $targetPath) ?: '';
    if ($m[2] === 'portable') {
        ajk_exec('UPDATE software_releases SET portable_file_name = ?, portable_storage_name = ?, portable_sha256 = ?, portable_size_bytes = ?, updated_at = ? WHERE id = ?', [$safeFileName, $storageName, $sha, $size, ajk_now(), $m[1]]);
    } else {
        ajk_exec('UPDATE software_releases SET setup_file_name = ?, setup_storage_name = ?, setup_sha256 = ?, setup_size_bytes = ?, updated_at = ? WHERE id = ?', [$safeFileName, $storageName, $sha, $size, ajk_now(), $m[1]]);
    }
    ajk_audit_log((string) $admin['id'], 'upload_release_artifact', 'software_release', $m[1], ['artifact' => $m[2], 'size' => $size, 'sha256' => $sha]);
    $updated = ajk_query_one('SELECT * FROM software_releases WHERE id = ?', [$m[1]]);
    ajk_json(['ok' => true, 'release' => $updated ? ajk_format_release_row($updated) : null, 'file_name' => $safeFileName, 'sha256' => $sha, 'size_bytes' => $size]);
}

// 12. Subscriptions & User Lifecycle (Soft Delete, Restore, Assign Subscription)
if ($method === 'GET' && $path === '/api/v1/admin/subscriptions') {
    ajk_require_admin();
    ajk_json(['subscriptions' => ajk_query_all('SELECT * FROM subscriptions ORDER BY created_at DESC LIMIT 200')]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/users/([a-zA-Z0-9_\-]+)/soft-delete$#', $path, $m)) {
    $admin = ajk_require_admin();
    if ($m[1] === (string) $admin['id']) ajk_json(['error' => 'Cannot delete your own active administrator account.'], 400);
    $now = ajk_now();
    ajk_exec("UPDATE users SET status = 'deleted', deleted_at = ?, updated_at = ? WHERE id = ?", [$now, $now, $m[1]]);
    ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [$now, $m[1]]);
    ajk_audit_log((string) $admin['id'], 'soft_delete_user', 'user', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/users/([a-zA-Z0-9_\-]+)/restore$#', $path, $m)) {
    $admin = ajk_require_admin();
    ajk_exec("UPDATE users SET status = 'active', deleted_at = NULL, updated_at = ? WHERE id = ?", [ajk_now(), $m[1]]);
    ajk_audit_log((string) $admin['id'], 'restore_user', 'user', $m[1], []);
    ajk_json(['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/v1/admin/users/([a-zA-Z0-9_\-]+)/subscription$#', $path, $m)) {
    $admin = ajk_require_admin();
    $b = ajk_json_body();
    $planId = trim((string) ($b['plan_id'] ?? ''));
    $durId = trim((string) ($b['duration_id'] ?? ''));
    $plan = ajk_query_one('SELECT id, is_free, purchase_kind FROM plans WHERE id = ? LIMIT 1', [$planId]);
    if (!$plan) ajk_json(['error' => 'Plan not found.'], 404);
    $dur = $durId !== '' ? ajk_query_one('SELECT id, months FROM billing_durations WHERE id = ? LIMIT 1', [$durId]) : ajk_query_one('SELECT id, months FROM billing_durations ORDER BY sort_order ASC, months ASC LIMIT 1');
    if (!$dur) ajk_json(['error' => 'Duration not found.'], 404);
    $now = ajk_now();
    $months = max(0, (int) ($dur['months'] ?? 0));
    $isLifetime = !empty($plan['is_free']) || (($plan['purchase_kind'] ?? 'subscription') === 'one_time') || $months <= 0;
    $exp = $isLifetime ? null : gmdate('Y-m-d\TH:i:s.000\Z', strtotime("+{$months} months"));
    $subId = ajk_id('sub');
    ajk_exec("UPDATE subscriptions SET status = 'replaced', updated_at = ? WHERE user_id = ? AND status IN ('active','trialing','trial')", [$now, $m[1]]);
    ajk_exec(
        'INSERT INTO subscriptions (id, user_id, plan_id, duration_id, status, started_at, expires_at, auto_renew, cancel_at_period_end, price_paid_cents, currency, notes, entitlements_snapshot_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, ?)',
        [$subId, $m[1], $planId, (string) $dur['id'], (string) ($b['status'] ?? 'active'), $now, $exp, 'USD', (string) ($b['notes'] ?? 'Assigned by administrator'), '{}', $now, $now]
    );
    ajk_audit_log((string) $admin['id'], 'assign_subscription', 'user', $m[1], ['plan_id' => $planId, 'subscription_id' => $subId]);
    ajk_json(['subscription' => ajk_query_one('SELECT * FROM subscriptions WHERE id = ?', [$subId])], 201);
}

if ($method === 'PUT' && preg_match('#^/api/v1/admin/users/([a-zA-Z0-9_\-]+)/download-access$#', $path, $m)) {
    $admin = ajk_require_admin();
    $target = ajk_query_one('SELECT * FROM users WHERE id = ? LIMIT 1', [$m[1]]);
    if (!$target) ajk_json(['error' => 'User not found.'], 404);
    $b = ajk_json_body();
    $override = (string) ($b['override'] ?? 'default');
    if (!in_array($override, ['default', 'granted', 'revoked'], true)) {
        ajk_json(['error' => 'override must be "default", "granted", or "revoked".'], 400);
    }
    $ov = json_decode((string) ($target['quota_overrides_json'] ?? '{}'), true);
    if (!is_array($ov)) $ov = [];
    if ($override === 'default') unset($ov['download_access_override']);
    else $ov['download_access_override'] = $override;
    ajk_exec('UPDATE users SET quota_overrides_json = ?, updated_at = ? WHERE id = ?', [json_encode($ov), ajk_now(), $m[1]]);
    ajk_audit_log((string) $admin['id'], 'set_user_download_access', 'user', $m[1], ['download_access_override' => $override]);
    $uRow = ajk_query_one('SELECT id, email, full_name, role, status, email_verified, admin_mfa_enabled, quota_overrides_json, last_login_at, last_login_ip, created_at, updated_at FROM users WHERE id = ? LIMIT 1', [$m[1]]);
    if ($uRow) {
        $uRow['download_access_override'] = $override;
    }
    ajk_json(['user' => $uRow]);
}
