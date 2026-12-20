<?php
/**
 * AJK CodeDoctor AI — Shared Hosting PHP 8.2+ REST API Front Controller
 * Implements core SaaS, Auth, 13-Analyzer Code Scanning, SSRF-Protected Website Checks,
 * Dynamic Packages (50 -> 500 MB sync), Finance Gateways, Affiliates, Ads, Multi-Provider AI Proxy,
 * Workspace/Projects CRUD, and Admin Operations on MySQL/MariaDB.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$rawPath = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
$path = '/' . trim($rawPath, '/');

header('Cache-Control: no-store');

// Always allow health & runtime check even before DB install
if ($method === 'GET' && $path === '/api/health') {
    $hosting = ajk_hosting_limits();
    $dbOk = false;
    $dbErr = null;
    if (ajk_is_configured()) {
        try {
            ajk_db()->query('SELECT 1');
            $dbOk = true;
        } catch (Throwable $e) {
            $dbErr = $e->getMessage();
        }
    }
    ajk_json([
        'ok' => $dbOk,
        'runtime' => 'php-shared-hosting',
        'php_version' => PHP_VERSION,
        'configured' => ajk_is_configured(),
        'database_connected' => $dbOk,
        'database_error' => $dbErr,
        'php_cli_available' => function_exists('exec'),
        'recovery_notice' => null,
        'server_max_upload_bytes' => $hosting['server_max_upload_bytes'],
        'server_max_upload_mb' => $hosting['server_max_upload_mb'],
        'upload_max_filesize' => $hosting['upload_max_filesize'],
        'post_max_size' => $hosting['post_max_size'],
        'memory_limit' => $hosting['memory_limit'],
    ]);
}

// Always allow /api/fixtures safely (empty sample list on shared hosting when no local fixtures bundle)
if ($method === 'GET' && $path === '/api/fixtures') {
    ajk_json(['fixtures' => []]);
}

if (!ajk_is_configured()) {
    ajk_json(['error' => 'Application not installed yet. Visit /installation/ to configure MySQL and initialize the database.'], 503);
}

// Helper: load scanner engine classes cleanly (zero Composer dependency)
function ajk_boot_scanner_engine(): array
{
    $engineRoot = __DIR__ . '/scanner-engine';
    if (!is_dir($engineRoot . '/app')) {
        throw new RuntimeException('Bundled PHP scanner engine is missing from api/scanner-engine/.');
    }
    spl_autoload_register(static function (string $class) use ($engineRoot): void {
        $prefix = 'AjkCodeDoctor\\';
        if (!str_starts_with($class, $prefix)) return;
        $rel = substr($class, strlen($prefix));
        $file = $engineRoot . '/app/' . str_replace('\\', '/', $rel) . '.php';
        if (is_file($file)) require_once $file;
    });
    $config = new AjkCodeDoctor\Core\Config($engineRoot . '/config');
    $projectScanner = new AjkCodeDoctor\Scanner\ProjectScanner(new AjkCodeDoctor\Scanner\FileScanner(), $config);
    $reportGen = new AjkCodeDoctor\Reports\ReportGenerator();
    $historyDir = AJK_STORAGE_DIR . '/history';
    if (!is_dir($historyDir)) @mkdir($historyDir, 0750, true);
    $sqliteConn = new AjkCodeDoctor\Database\SqliteConnection($historyDir . '/codedoctor.sqlite', $engineRoot . '/database/schema.sql');
    $history = new AjkCodeDoctor\Scanner\ScanHistoryManager($sqliteConn);
    $manager = new AjkCodeDoctor\Scanner\ScanManager($projectScanner, $history, $reportGen, $config);
    return ['manager' => $manager, 'reports' => $reportGen, 'config' => $config];
}

// Helper: persist scan report into MySQL scans & scan_findings tables with user_id isolation
function ajk_persist_scan_mysql(array $report, string $userId): string
{
    $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];
    $scanId = (string) ($report['id'] ?? ajk_id('scan'));
    ajk_exec(
        'INSERT IGNORE INTO scans (id, user_id, project_label, scan_mode, status, app_version, is_laravel, files_examined, files_skipped, total_checks, passed_count, failed_count, warning_count, info_count, skipped_count, error_count, critical_count, duration_ms, limitations_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $scanId,
            $userId,
            (string) ($report['project_label'] ?? 'Uploaded Project'),
            (string) ($report['scan_mode'] ?? 'full'),
            (string) ($report['status'] ?? 'COMPLETED'),
            (string) ($report['app_version'] ?? '0.1.0'),
            !empty($report['is_laravel']) ? 1 : 0,
            (int) ($summary['files_examined'] ?? 0),
            (int) ($summary['files_skipped'] ?? 0),
            (int) ($summary['total_checks'] ?? 0),
            (int) ($summary['passed_count'] ?? $summary['passed'] ?? 0),
            (int) ($summary['failed_count'] ?? $summary['failed'] ?? 0),
            (int) ($summary['warning_count'] ?? $summary['warnings'] ?? 0),
            (int) ($summary['info_count'] ?? $summary['info'] ?? 0),
            (int) ($summary['skipped_count'] ?? $summary['skipped'] ?? 0),
            (int) ($summary['error_count'] ?? $summary['errors'] ?? 0),
            (int) ($summary['critical_count'] ?? $summary['critical'] ?? 0),
            (int) ($report['duration_ms'] ?? 0),
            json_encode($report['limitations'] ?? [], JSON_UNESCAPED_SLASHES),
            (string) ($report['created_at'] ?? ajk_now()),
        ]
    );
    foreach ((array) ($report['findings'] ?? []) as $f) {
        ajk_exec(
            'INSERT INTO scan_findings (scan_id, check_id, check_name, category, status, severity, file_path, line_number, error_description, technical_explanation, suggested_fix, verification_status, scanner_name)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $scanId,
                (string) ($f['check_id'] ?? ''),
                (string) ($f['check_name'] ?? ''),
                (string) ($f['category'] ?? ''),
                (string) ($f['status'] ?? ''),
                (string) ($f['severity'] ?? ''),
                (string) ($f['file_path'] ?? ''),
                isset($f['line_number']) ? (int) $f['line_number'] : null,
                (string) ($f['error_description'] ?? ''),
                (string) ($f['technical_explanation'] ?? ''),
                (string) ($f['suggested_fix'] ?? ''),
                (string) ($f['verification_status'] ?? 'VERIFIED'),
                (string) ($f['scanner_name'] ?? 'php-engine'),
            ]
        );
    }
    ajk_exec(
        'INSERT INTO usage_events (id, user_id, event_type, quantity, bytes_delta, metadata_json, created_at) VALUES (?, ?, ?, 1, 0, ?, ?)',
        [ajk_id('usg'), $userId, 'code_scan', json_encode(['scan_id' => $scanId, 'mode' => $report['scan_mode'] ?? 'full']), ajk_now()]
    );
    return $scanId;
}

function ajk_rmdir_recursive(string $dir): void
{
    if (!is_dir($dir)) return;
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );
    foreach ($it as $item) {
        if ($item->isDir()) @rmdir($item->getPathname());
        else @unlink($item->getPathname());
    }
    @rmdir($dir);
}

function ajk_safe_extract_zip(string $zipPath, string $destDir, int $maxTotalBytes, int $maxFileBytes, int $maxFiles = 2000): array
{
    if (!class_exists('ZipArchive')) {
        return ['ok' => false, 'error' => 'PHP ZipArchive extension is not enabled on this hosting account.'];
    }
    $zip = new ZipArchive();
    if ($zip->open($zipPath) !== true) {
        return ['ok' => false, 'error' => 'Uploaded file is not a valid ZIP archive.'];
    }
    @mkdir($destDir, 0750, true);
    $realDest = realpath($destDir);
    if ($realDest === false) {
        $zip->close();
        return ['ok' => false, 'error' => 'Failed to create temporary scan workspace.'];
    }
    $totalUncompressed = 0;
    $extracted = 0;
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $stat = $zip->statIndex($i);
        if (!$stat) continue;
        $name = str_replace('\\', '/', (string) $stat['name']);
        if ($name === '' || str_ends_with($name, '/')) continue;
        if (str_contains($name, '../') || str_starts_with($name, '/') || preg_match('/^[a-zA-Z]:/', $name)) {
            $zip->close();
            return ['ok' => false, 'error' => 'ZIP archive blocked: unsafe path traversal entry detected (ZIP Slip protection).'];
        }
        $extracted++;
        if ($extracted > $maxFiles) {
            $zip->close();
            return ['ok' => false, 'error' => "ZIP archive exceeds maximum allowed file count ({$maxFiles})."];
        }
        $entrySize = (int) ($stat['size'] ?? 0);
        if ($maxFileBytes > 0 && $entrySize > $maxFileBytes) continue;
        $totalUncompressed += $entrySize;
        if ($maxTotalBytes > 0 && $totalUncompressed > $maxTotalBytes) {
            $zip->close();
            return ['ok' => false, 'error' => 'ZIP archive exceeds safe decompression limit.'];
        }
        $target = $destDir . '/' . ltrim($name, '/');
        $parent = dirname($target);
        if (!is_dir($parent)) @mkdir($parent, 0750, true);
        $realParent = realpath($parent);
        if ($realParent === false || !str_starts_with($realParent, $realDest)) {
            $zip->close();
            return ['ok' => false, 'error' => 'ZIP archive blocked: target path escaped workspace boundary.'];
        }
        $stream = $zip->getStream($stat['name']);
        if ($stream === false) continue;
        $out = @fopen($target, 'wb');
        if ($out !== false) {
            stream_copy_to_stream($stream, $out, $maxFileBytes > 0 ? $maxFileBytes + 1 : -1);
            fclose($out);
        }
        fclose($stream);
    }
    $zip->close();
    return ['ok' => true, 'files' => $extracted, 'bytes' => $totalUncompressed];
}

function ajk_list_plans(bool $includeInactive = false): array
{
    $plans = ajk_query_all(
        $includeInactive
            ? 'SELECT * FROM plans ORDER BY sort_order ASC, name ASC'
            : 'SELECT * FROM plans WHERE is_active = 1 AND is_archived = 0 ORDER BY sort_order ASC, name ASC'
    );
    $features = ajk_query_all('SELECT * FROM plan_features ORDER BY sort_order ASC');
    $pricing = ajk_query_all('SELECT * FROM plan_duration_pricing');
    $durations = ajk_query_all('SELECT * FROM billing_durations WHERE is_active = 1 ORDER BY sort_order ASC');

    $fByPlan = [];
    foreach ($features as $f) $fByPlan[(string) $f['plan_id']][] = $f;
    $pByPlan = [];
    foreach ($pricing as $p) $pByPlan[(string) $p['plan_id']][] = $p;

    foreach ($plans as &$pl) {
        $pl['is_free'] = (bool) $pl['is_free'];
        $pl['is_active'] = (bool) $pl['is_active'];
        $pl['is_archived'] = (bool) ($pl['is_archived'] ?? false);
        $pl['purchase_kind'] = (($pl['purchase_kind'] ?? 'subscription') === 'one_time') ? 'one_time' : 'subscription';
        $allowedRaw = json_decode((string) ($pl['allowed_platforms_json'] ?? '["*"]'), true);
        $pl['allowed_platforms'] = (is_array($allowedRaw) && count($allowedRaw) > 0) ? array_values(array_map('strval', $allowedRaw)) : ['*'];
        $pl['download_access_enabled'] = !array_key_exists('download_access_enabled', $pl) || !empty($pl['download_access_enabled']);
        $pl['max_release_version'] = trim((string) ($pl['max_release_version'] ?? ''));
        $pl['features'] = $fByPlan[(string) $pl['id']] ?? [];
        $pl['pricing'] = $pByPlan[(string) $pl['id']] ?? [];
        $pl['durations'] = $durations;
    }
    return $plans;
}

try {
    // -----------------------------------------------------------------------
    // 1. Public Bootstrap, SEO, Plans, CMS, Releases, Contact, Admin Shell Match
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/api/v1/admin-shell/match') {
        $checkPath = '/' . trim((string) ($_GET['path'] ?? '/'), '/');
        $cfg = ajk_admin_config();
        $base = '/' . trim((string) ($cfg['admin_base_path'] ?? '/admin-control-center'), '/');
        $matched = ($checkPath === $base || str_starts_with($checkPath, $base . '/'));
        $retired = false;
        if (!$matched) {
            foreach ((array) ($cfg['previous_paths'] ?? []) as $old) {
                $oldClean = '/' . trim((string) $old, '/');
                if ($oldClean !== '/' && ($checkPath === $oldClean || str_starts_with($checkPath, $oldClean . '/'))) {
                    $retired = true;
                    break;
                }
            }
        }
        ajk_json([
            'is_admin_route' => $matched,
            'is_retired_route' => $retired,
            ...($matched ? ['brand_title' => $cfg['admin_brand_title']] : []),
        ]);
    }

    if ($method === 'GET' && $path === '/api/v1/bootstrap') {
        $brandingRow = ajk_query_one("SELECT * FROM branding_meta WHERE id = 'default' LIMIT 1") ?: [];
        $slotRows = ajk_query_all('SELECT slot_key, mime_type, data_url FROM branding_settings');
        $slots = [];
        foreach ($slotRows as $sr) {
            $slots[(string) $sr['slot_key']] = ['mime_type' => (string) $sr['mime_type'], 'data_url' => (string) $sr['data_url']];
        }
        $devRow = ajk_query_one("SELECT * FROM developer_profile WHERE id = 'default' LIMIT 1") ?: [];
        $sys = ajk_system_settings();
        $hosting = ajk_hosting_limits();
        ajk_json([
            'runtime' => 'php-shared-hosting',
            'branding' => [
                'brand_name' => (string) ($brandingRow['brand_name'] ?? 'AJK CodeDoctor AI'),
                'tagline' => (string) ($brandingRow['tagline'] ?? 'Code & Website Security Platform'),
                'footer_copyright' => (string) ($brandingRow['footer_copyright'] ?? '© 2026 AJK CodeDoctor AI. All Rights Reserved.'),
                'primary_accent_hex' => (string) ($brandingRow['primary_accent_hex'] ?? '#2563EB'),
                'slots' => empty($slots) ? new stdClass() : $slots,
            ],
            'developer_profile' => $devRow,
            'downloads_enabled' => !empty($sys['downloads_enabled']),
            'subscriptions_enabled' => !empty($sys['subscriptions_enabled']),
            'payments_enabled' => !empty($sys['payments_enabled']),
            'registration_enabled' => !empty($sys['registration_enabled']),
            'server_max_upload_bytes' => $hosting['server_max_upload_bytes'],
            'server_max_upload_mb' => $hosting['server_max_upload_mb'],
        ]);
    }

    if ($method === 'GET' && $path === '/api/v1/plans') {
        $sys = ajk_system_settings();
        ajk_json([
            'currency' => (string) ($sys['currency'] ?? 'USD'),
            'subscriptions_enabled' => !empty($sys['subscriptions_enabled']),
            'payments_enabled' => !empty($sys['payments_enabled']),
            'plans' => ajk_list_plans(false),
            'durations' => ajk_query_all('SELECT * FROM billing_durations WHERE is_active = 1 ORDER BY sort_order ASC'),
        ]);
    }

    if ($method === 'GET' && $path === '/api/v1/public/cms/pages') {
        ajk_json(['pages' => ajk_query_all("SELECT id, slug, route_path, title, description, status, updated_at FROM cms_pages WHERE status = 'published' ORDER BY slug ASC")]);
    }

    if ($method === 'GET' && preg_match('#^/api/v1/public/cms/pages/([a-z0-9\-_]+)$#i', $path, $m)) {
        $p = ajk_query_one("SELECT * FROM cms_pages WHERE slug = ? AND status = 'published' LIMIT 1", [$m[1]]);
        if (!$p) ajk_json(['error' => 'CMS page not found.'], 404);
        ajk_json(['page' => $p]);
    }

    if ($method === 'GET' && $path === '/api/v1/public/developer-profile') {
        ajk_json(['profile' => ajk_query_one("SELECT * FROM developer_profile WHERE id = 'default' LIMIT 1") ?: new stdClass()]);
    }

    if ($method === 'GET' && $path === '/api/v1/public/ai-capabilities') {
        ajk_json(ajk_public_ai_capabilities());
    }

    if ($method === 'GET' && $path === '/api/v1/releases') {
        $sys = ajk_system_settings();
        $enabled = !empty($sys['downloads_enabled']);
        $rows = $enabled
            ? ajk_query_all('SELECT * FROM software_releases WHERE published = 1 AND archived = 0 ORDER BY is_latest DESC, created_at DESC LIMIT 20')
            : [];
        ajk_json([
            'downloads_enabled' => $enabled,
            'releases' => array_map('ajk_format_release_row', $rows),
        ]);
    }

    if ($method === 'GET' && ($path === '/api/seo/public' || $path === '/api/v1/seo/public')) {
        $row = ajk_query_one('SELECT payload_json FROM seo_settings WHERE id = 1 LIMIT 1');
        $settings = $row ? (json_decode((string) $row['payload_json'], true) ?: []) : [];
        $overrides = ajk_query_all('SELECT * FROM seo_page_overrides WHERE published = 1');
        ajk_json(['settings' => $settings, 'overrides' => $overrides]);
    }

    if ($method === 'POST' && $path === '/api/v1/contact') {
        $b = ajk_json_body();
        $email = trim((string) ($b['email'] ?? ''));
        $msg = trim((string) ($b['message'] ?? ''));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($msg) < 5) {
            ajk_json(['error' => 'Please provide a valid email address and message.'], 400);
        }
        ajk_exec(
            'INSERT INTO contact_inquiries (id, email, subject, message, created_at) VALUES (?, ?, ?, ?, ?)',
            [ajk_id('cnt'), $email, substr((string) ($b['subject'] ?? 'Inquiry'), 0, 160), substr($msg, 0, 4000), ajk_now()]
        );
        ajk_json(['ok' => true]);
    }

    // -----------------------------------------------------------------------
    // 2. Strict Panel-Separated Authentication (User Panel vs Admin Console)
    // -----------------------------------------------------------------------
    if ($method === 'GET' && ($path === '/api/v1/auth/admin-bootstrap-status' || $path === '/api/v1/admin/auth/bootstrap-status')) {
        $admin = ajk_query_one("SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL LIMIT 1");
        ajk_json(['has_admin' => $admin !== null]);
    }

    if ($method === 'POST' && ($path === '/api/v1/auth/claim-admin' || $path === '/api/v1/admin/auth/claim')) {
        $existing = ajk_query_one("SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL LIMIT 1");
        if ($existing) ajk_json(['error' => 'Administrator account already exists. Please sign in.'], 409);
        $b = ajk_json_body();
        $email = strtolower(trim((string) ($b['email'] ?? '')));
        $pass = (string) ($b['password'] ?? '');
        $name = trim((string) ($b['full_name'] ?? 'Administrator'));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            ajk_json(['error' => 'A valid administrator email address is required.'], 400);
        }
        if (!ajk_is_strong_admin_password($pass)) {
            ajk_json(['error' => 'Administrator password must be 12-128 characters and include uppercase, lowercase, number, and symbol characters.'], 400);
        }
        $uid = ajk_id('usr');
        $now = ajk_now();
        $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
        ajk_exec(
            "INSERT INTO users (id, email, full_name, password_hash, password_salt, role, status, email_verified, verification_token_hash, reset_token_hash, admin_mfa_enabled, admin_mfa_secret_enc, failed_login_count, last_login_ip, quota_overrides_json, notification_prefs_json, phone, company, created_at, updated_at)
             VALUES (?, ?, ?, ?, '', 'admin', 'active', 1, '', '', 0, '', 0, ?, '{}', '{}', '', '', ?, ?)",
            [$uid, $email, substr($name, 0, 120), ajk_hash_password($pass), $ip, $now, $now]
        );
        ajk_issue_session($uid, 'web', 'admin');
        ajk_audit_log($uid, 'claim_initial_admin', 'user', $uid, ['email' => $email]);
        $ent = ajk_user_entitlements($uid);
        ajk_json([
            'user' => $ent['user'],
            'csrf_token' => ajk_ensure_csrf_cookie(),
            'panel_scope' => 'admin',
            'entitlements' => $ent,
        ], 201);
    }

    if ($method === 'POST' && $path === '/api/v1/admin/auth/login') {
        $b = ajk_json_body();
        $email = strtolower(trim((string) ($b['email'] ?? '')));
        $pass = (string) ($b['password'] ?? '');
        $totpCode = trim((string) ($b['totp_code'] ?? ''));
        $user = ajk_query_one('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL LIMIT 1', [$email]);
        if ($user && !empty($user['locked_until']) && strtotime((string) $user['locked_until']) > time()) {
            ajk_json(['error' => 'Administrator account temporarily locked after failed login attempts. Try again later.'], 429);
        }
        $adminHash = $user ? (string) ($user['password_hash'] ?? '') : '';
        if ($user && ($user['role'] ?? '') === 'admin' && ajk_is_legacy_node_scrypt_hash($adminHash) && !function_exists('openssl_scrypt')) {
            ajk_security_event('WARNING', 'admin_legacy_hash_reset_required', $email, '/api/v1/admin/auth/login');
            ajk_json([
                'error' => 'This migrated account uses a legacy Node.js scrypt password hash and this PHP server lacks OpenSSL scrypt support. Please complete a one-time password reset.',
                'code' => 'LEGACY_HASH_RESET_REQUIRED',
            ], 409);
        }
        if (!$user || ($user['role'] ?? '') !== 'admin' || !ajk_verify_password($pass, $adminHash)) {
            if ($user) {
                $fails = ((int) ($user['failed_login_count'] ?? 0)) + 1;
                $lockUntil = $fails >= 5 ? gmdate('Y-m-d\TH:i:s.000\Z', time() + 900) : null;
                ajk_exec('UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?', [$fails, $lockUntil, (string) $user['id']]);
            }
            ajk_security_event('WARNING', 'admin_login_failed', $email !== '' ? $email : null, '/api/v1/admin/auth/login');
            ajk_json(['error' => 'Invalid administrator credentials.'], 401);
        }
        if (ajk_is_legacy_node_scrypt_hash($adminHash)) {
            ajk_exec('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?', [ajk_hash_password($pass), '', ajk_now(), (string) $user['id']]);
        }
        if (($user['status'] ?? '') !== 'active') {
            ajk_json(['error' => 'Administrator account is suspended or inactive.'], 403);
        }
        if (!empty($user['admin_mfa_enabled'])) {
            if ($totpCode === '') {
                ajk_json(['error' => 'MFA verification code required.', 'mfa_required' => true], 403);
            }
            $secret = ajk_decrypt((string) ($user['admin_mfa_secret_enc'] ?? ''));
            if ($secret === '' || !ajk_verify_totp_code($secret, $totpCode)) {
                ajk_security_event('HIGH', 'admin_mfa_failed', $email, '/api/v1/admin/auth/login');
                ajk_json(['error' => 'Invalid 6-digit authenticator code.', 'mfa_required' => true], 401);
            }
        }
        $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
        $oldIp = (string) ($user['last_login_ip'] ?? '');
        if ($oldIp !== '' && $ip !== '' && $oldIp !== $ip) {
            ajk_security_event('WARNING', 'admin_new_ip_login', $email, $ip);
        }
        $now = ajk_now();
        ajk_exec('UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, last_login_ip = ? WHERE id = ?', [$now, $ip, (string) $user['id']]);
        ajk_issue_session((string) $user['id'], 'web', 'admin');
        ajk_audit_log((string) $user['id'], 'admin_login', 'session', (string) $user['id'], ['ip' => $ip]);
        $ent = ajk_user_entitlements((string) $user['id']);
        ajk_json([
            'user' => $ent['user'],
            'csrf_token' => ajk_ensure_csrf_cookie(),
            'panel_scope' => 'admin',
            'entitlements' => $ent,
        ]);
    }

    if ($method === 'POST' && $path === '/api/v1/admin/auth/logout') {
        $cookieTok = trim((string) ($_COOKIE[AJK_ADMIN_COOKIE] ?? ''));
        if ($cookieTok !== '') {
            ajk_verify_csrf_for_cookie_auth();
            ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ?', [ajk_now(), hash('sha256', $cookieTok)]);
        }
        ajk_clear_scoped_session_cookie('admin');
        ajk_json(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/v1/admin/auth/me') {
        $admin = ajk_require_admin();
        ajk_json([
            'user' => $admin,
            'csrf_token' => ajk_ensure_csrf_cookie(),
            'panel_scope' => 'admin',
            'last_reauth_at' => $admin['last_reauth_at'] ?? null,
        ]);
    }

    if ($method === 'POST' && $path === '/api/v1/admin/auth/reauth') {
        $admin = ajk_require_admin();
        $b = ajk_json_body();
        $pass = (string) ($b['password'] ?? '');
        $totpCode = trim((string) ($b['totp_code'] ?? ''));
        $full = ajk_query_one('SELECT * FROM users WHERE id = ? LIMIT 1', [(string) $admin['id']]);
        if (!$full || !ajk_verify_password($pass, (string) ($full['password_hash'] ?? ''))) {
            ajk_json(['error' => 'Invalid administrator password for re-authentication.'], 401);
        }
        if (!empty($full['admin_mfa_enabled'])) {
            $secret = ajk_decrypt((string) ($full['admin_mfa_secret_enc'] ?? ''));
            if ($secret === '' || !ajk_verify_totp_code($secret, $totpCode)) {
                ajk_json(['error' => 'Valid 6-digit authenticator code required for re-authentication.'], 401);
            }
        }
        $now = ajk_now();
        ajk_exec('UPDATE user_sessions SET last_reauth_at = ? WHERE id = ?', [$now, (string) $admin['session_id']]);
        ajk_audit_log((string) $admin['id'], 'admin_reauth', 'session', (string) $admin['session_id'], []);
        ajk_json(['ok' => true, 'last_reauth_at' => $now]);
    }

    if ($method === 'POST' && $path === '/api/v1/admin/auth/mfa/setup') {
        $admin = ajk_require_admin();
        $secret = ajk_generate_totp_secret();
        $enc = ajk_encrypt($secret);
        ajk_exec('UPDATE users SET admin_mfa_secret_enc = ?, admin_mfa_enabled = 0, updated_at = ? WHERE id = ?', [$enc, ajk_now(), (string) $admin['id']]);
        ajk_json([
            'secret' => $secret,
            'otpauth_uri' => ajk_build_totp_uri((string) $admin['email'], $secret),
        ]);
    }

    if ($method === 'POST' && $path === '/api/v1/admin/auth/mfa/enable') {
        $admin = ajk_require_admin();
        $b = ajk_json_body();
        $code = trim((string) ($b['totp_code'] ?? ''));
        $full = ajk_query_one('SELECT admin_mfa_secret_enc FROM users WHERE id = ? LIMIT 1', [(string) $admin['id']]);
        $secret = ajk_decrypt((string) ($full['admin_mfa_secret_enc'] ?? ''));
        if ($secret === '' || !ajk_verify_totp_code($secret, $code)) {
            ajk_json(['error' => 'Invalid 6-digit verification code. Confirm your authenticator clock and retry.'], 400);
        }
        ajk_exec('UPDATE users SET admin_mfa_enabled = 1, updated_at = ? WHERE id = ?', [ajk_now(), (string) $admin['id']]);
        ajk_audit_log((string) $admin['id'], 'enable_admin_mfa', 'user', (string) $admin['id'], []);
        ajk_json(['ok' => true, 'mfa_enabled' => true]);
    }

    if ($method === 'POST' && $path === '/api/v1/admin/auth/mfa/disable') {
        $admin = ajk_require_admin();
        $b = ajk_json_body();
        $pass = (string) ($b['password'] ?? '');
        $code = trim((string) ($b['totp_code'] ?? ''));
        $full = ajk_query_one('SELECT * FROM users WHERE id = ? LIMIT 1', [(string) $admin['id']]);
        if (!$full || !ajk_verify_password($pass, (string) ($full['password_hash'] ?? ''))) {
            ajk_json(['error' => 'Invalid administrator password.'], 400);
        }
        if (!empty($full['admin_mfa_enabled'])) {
            $secret = ajk_decrypt((string) ($full['admin_mfa_secret_enc'] ?? ''));
            if ($secret === '' || !ajk_verify_totp_code($secret, $code)) {
                ajk_json(['error' => 'Valid 6-digit authenticator code required to disable MFA.'], 400);
            }
        }
        ajk_exec("UPDATE users SET admin_mfa_enabled = 0, admin_mfa_secret_enc = '', updated_at = ? WHERE id = ?", [ajk_now(), (string) $admin['id']]);
        ajk_audit_log((string) $admin['id'], 'disable_admin_mfa', 'user', (string) $admin['id'], []);
        ajk_json(['ok' => true, 'mfa_enabled' => false]);
    }

    if ($method === 'POST' && $path === '/api/v1/auth/register') {
        $sys = ajk_system_settings();
        if (empty($sys['registration_enabled'])) {
            ajk_json(['error' => 'New account registration is currently disabled by the administrator.'], 403);
        }
        $b = ajk_json_body();
        $clientType = ($b['client_type'] ?? 'web') === 'desktop' ? 'desktop' : 'web';
        $email = strtolower(trim((string) ($b['email'] ?? '')));
        $pass = (string) ($b['password'] ?? '');
        $name = trim((string) ($b['full_name'] ?? 'Developer'));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 8) {
            ajk_json(['error' => 'Valid email and password (minimum 8 characters) are required.'], 400);
        }
        if (ajk_query_one('SELECT id FROM users WHERE email = ? LIMIT 1', [$email])) {
            ajk_json(['error' => 'An account with this email already exists.'], 409);
        }
        $uid = ajk_id('usr');
        $now = ajk_now();
        $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
        $verifyTok = bin2hex(random_bytes(16));
        $verifyHash = hash('sha256', $verifyTok);
        $refCodeUsed = strtoupper(preg_replace('/[^A-Z0-9_-]/', '', (string) ($b['referral_code'] ?? '')));
        $refAff = $refCodeUsed !== '' ? ajk_query_one("SELECT a.*, u.status AS user_status FROM affiliates a JOIN users u ON u.id = a.user_id WHERE UPPER(a.referral_code) = ? LIMIT 1", [$refCodeUsed]) : null;
        $refAffId = ($refAff && (string) ($refAff['status'] ?? '') === 'approved' && (string) ($refAff['user_status'] ?? '') === 'active') ? (string) $refAff['id'] : null;

        ajk_exec(
            "INSERT INTO users (id, email, full_name, password_hash, password_salt, role, status, email_verified, verification_token_hash, reset_token_hash, admin_mfa_enabled, admin_mfa_secret_enc, failed_login_count, last_login_ip, quota_overrides_json, notification_prefs_json, referred_by_affiliate_id, referral_code_used, phone, company, created_at, updated_at)
             VALUES (?, ?, ?, ?, '', 'user', 'active', 0, ?, '', 0, '', 0, ?, '{}', '{}', ?, ?, '', '', ?, ?)",
            [$uid, $email, substr($name, 0, 120), ajk_hash_password($pass), $verifyHash, $ip, $refAffId, $refAffId ? (string) $refAff['referral_code'] : null, $now, $now]
        );
        if ($refAffId) {
            ajk_exec(
                'INSERT INTO affiliate_referrals (id, affiliate_id, referred_user_id, referral_code, fraud_flag, fraud_reason, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
                [ajk_id('aref'), $refAffId, $uid, (string) $refAff['referral_code'], '', $now]
            );
        }
        $token = ajk_issue_session($uid, $clientType, 'user');
        $ent = ajk_user_entitlements($uid);
        $payload = [
            'user' => $ent['user'],
            'csrf_token' => $clientType === 'web' ? ajk_ensure_csrf_cookie() : '',
            'panel_scope' => 'user',
            'entitlements' => $ent,
            'email_verification_required' => true,
        ];
        if ($clientType === 'desktop') {
            $payload['token'] = $token;
        }
        ajk_json($payload, 201);
    }

    if ($method === 'POST' && $path === '/api/v1/auth/login') {
        $b = ajk_json_body();
        $clientType = ($b['client_type'] ?? 'web') === 'desktop' ? 'desktop' : 'web';
        $email = strtolower(trim((string) ($b['email'] ?? '')));
        $pass = (string) ($b['password'] ?? '');
        $user = ajk_query_one('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL LIMIT 1', [$email]);
        if ($user && !empty($user['locked_until']) && strtotime((string) $user['locked_until']) > time()) {
            ajk_json(['error' => 'Account temporarily locked after failed login attempts. Try again later.'], 429);
        }
        $userHash = $user ? (string) ($user['password_hash'] ?? '') : '';
        if ($user && ajk_is_legacy_node_scrypt_hash($userHash) && !function_exists('openssl_scrypt')) {
            ajk_security_event('WARNING', 'user_legacy_hash_reset_required', $email, '/api/v1/auth/login');
            ajk_json([
                'error' => 'This migrated account uses a legacy Node.js scrypt password hash and this PHP server lacks OpenSSL scrypt support. Please reset your password once to continue.',
                'code' => 'LEGACY_HASH_RESET_REQUIRED',
            ], 409);
        }
        if (!$user || !ajk_verify_password($pass, $userHash)) {
            if ($user) {
                $fails = ((int) ($user['failed_login_count'] ?? 0)) + 1;
                $lockUntil = $fails >= 5 ? gmdate('Y-m-d\TH:i:s.000\Z', time() + 900) : null;
                ajk_exec('UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?', [$fails, $lockUntil, (string) $user['id']]);
            }
            ajk_security_event('WARNING', 'login_failed', $email !== '' ? $email : null, '/api/v1/auth/login');
            ajk_json(['error' => 'Invalid email or password.'], 401);
        }
        if (ajk_is_legacy_node_scrypt_hash($userHash)) {
            ajk_exec('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?', [ajk_hash_password($pass), '', ajk_now(), (string) $user['id']]);
        }
        if (($user['status'] ?? '') !== 'active') {
            ajk_json(['error' => 'Account is suspended or inactive.'], 403);
        }
        if (($user['role'] ?? '') === 'admin' && $clientType === 'web') {
            ajk_json(['error' => 'Administrator accounts must sign in through the independent Admin Console.'], 403);
        }
        $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
        $oldIp = (string) ($user['last_login_ip'] ?? '');
        if ($oldIp !== '' && $ip !== '' && $oldIp !== $ip) {
            ajk_security_event('INFO', 'user_new_ip_login', $email, $ip);
        }
        ajk_exec('UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, last_login_ip = ? WHERE id = ?', [ajk_now(), $ip, (string) $user['id']]);
        $token = ajk_issue_session((string) $user['id'], $clientType, 'user');
        $ent = ajk_user_entitlements((string) $user['id']);
        $payload = [
            'user' => $ent['user'],
            'csrf_token' => $clientType === 'web' ? ajk_ensure_csrf_cookie() : '',
            'panel_scope' => 'user',
            'entitlements' => $ent,
        ];
        if ($clientType === 'desktop') {
            $payload['token'] = $token;
        }
        ajk_json($payload);
    }

    if ($method === 'POST' && $path === '/api/v1/auth/logout') {
        $bearer = ajk_bearer_token();
        $cookieTok = trim((string) ($_COOKIE[AJK_USER_COOKIE] ?? ''));
        if ($cookieTok !== '' && !$bearer) {
            ajk_verify_csrf_for_cookie_auth();
            ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ?', [ajk_now(), hash('sha256', $cookieTok)]);
        } elseif ($bearer) {
            ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ?', [ajk_now(), hash('sha256', $bearer)]);
        }
        ajk_clear_scoped_session_cookie('user');
        ajk_json(['ok' => true]);
    }

    if ($method === 'POST' && $path === '/api/v1/auth/verify-email') {
        $b = ajk_json_body();
        $tok = trim((string) ($b['token'] ?? ''));
        if ($tok === '') ajk_json(['error' => 'Verification token is required.'], 400);
        $user = ajk_query_one('SELECT id FROM users WHERE verification_token_hash = ? LIMIT 1', [hash('sha256', $tok)]);
        if (!$user) ajk_json(['error' => 'Invalid or expired verification token.'], 400);
        ajk_exec("UPDATE users SET email_verified = 1, verification_token_hash = '', updated_at = ? WHERE id = ?", [ajk_now(), (string) $user['id']]);
        ajk_json(['ok' => true]);
    }

    if ($method === 'POST' && $path === '/api/v1/auth/request-password-reset') {
        $b = ajk_json_body();
        $email = strtolower(trim((string) ($b['email'] ?? '')));
        $user = $email !== '' ? ajk_query_one('SELECT id, email FROM users WHERE email = ? AND deleted_at IS NULL LIMIT 1', [$email]) : null;
        if ($user) {
            $raw = bin2hex(random_bytes(20));
            $exp = gmdate('Y-m-d\TH:i:s.000\Z', time() + 3600);
            ajk_exec('UPDATE users SET reset_token_hash = ?, reset_expires_at = ?, updated_at = ? WHERE id = ?', [hash('sha256', $raw), $exp, ajk_now(), (string) $user['id']]);
            // Note: SMTP email dispatch requires configured SMTP credentials in Admin Panel or config/app.php.
        }
        ajk_json(['ok' => true, 'message' => 'If an account with that email exists, password reset instructions have been sent.']);
    }

    if ($method === 'POST' && $path === '/api/v1/auth/reset-password') {
        $b = ajk_json_body();
        $tok = trim((string) ($b['token'] ?? ''));
        $newPass = (string) ($b['new_password'] ?? $b['password'] ?? '');
        if ($tok === '' || strlen($newPass) < 8) {
            ajk_json(['error' => 'Valid reset token and password (minimum 8 characters) required.'], 400);
        }
        $user = ajk_query_one('SELECT id, role, reset_expires_at FROM users WHERE reset_token_hash = ? LIMIT 1', [hash('sha256', $tok)]);
        if (!$user || (!empty($user['reset_expires_at']) && strtotime((string) $user['reset_expires_at']) < time())) {
            ajk_json(['error' => 'Invalid or expired reset token.'], 400);
        }
        if (($user['role'] ?? '') === 'admin' && !ajk_is_strong_admin_password($newPass)) {
            ajk_json(['error' => 'Administrator password must be 12-128 characters and include uppercase, lowercase, number, and symbol characters.'], 400);
        }
        $now = ajk_now();
        ajk_exec(
            "UPDATE users SET password_hash = ?, password_salt = '', reset_token_hash = '', reset_expires_at = NULL, failed_login_count = 0, locked_until = NULL, updated_at = ? WHERE id = ?",
            [ajk_hash_password($newPass), $now, (string) $user['id']]
        );
        ajk_exec('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [$now, (string) $user['id']]);
        ajk_json(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/v1/auth/me') {
        $u = ajk_require_auth();
        ajk_json([
            'user' => $u,
            'entitlements' => ajk_user_entitlements((string) $u['id']),
            'panel_scope' => 'user',
            'csrf_token' => ajk_ensure_csrf_cookie(),
        ]);
    }

    if ($method === 'GET' && $path === '/api/v1/account/overview') {
        $u = ajk_require_auth();
        $uid = (string) $u['id'];
        ajk_json([
            'user' => $u,
            'entitlements' => ajk_user_entitlements($uid),
            'projects' => ajk_query_all('SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [$uid]),
            'payments' => ajk_query_all('SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [$uid]),
            'notifications' => ajk_query_all('SELECT * FROM user_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [$uid]),
            'websites' => ajk_query_all('SELECT * FROM managed_websites WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [$uid]),
        ]);
    }

    if ($method === 'PUT' && $path === '/api/v1/account/profile') {
        $u = ajk_require_auth();
        $b = ajk_json_body();
        $name = trim((string) ($b['full_name'] ?? $u['full_name'] ?? ''));
        $phone = trim((string) ($b['phone'] ?? $u['phone'] ?? ''));
        $company = trim((string) ($b['company'] ?? $u['company'] ?? ''));
        ajk_exec('UPDATE users SET full_name = ?, phone = ?, company = ?, updated_at = ? WHERE id = ?', [substr($name, 0, 120), substr($phone, 0, 40), substr($company, 0, 120), ajk_now(), (string) $u['id']]);
        ajk_json(['ok' => true, 'entitlements' => ajk_user_entitlements((string) $u['id'])]);
    }

    if ($method === 'POST' && $path === '/api/v1/account/scans/quota-check') {
        $u = ajk_require_auth();
        $ent = ajk_user_entitlements((string) $u['id']);
        $b = ajk_json_body();
        $zipBytes = (int) ($b['zip_bytes'] ?? $b['incoming_zip_bytes'] ?? 0);
        $serverMax = (int) $ent['server_max_upload_bytes'];
        $pkgMax = (int) $ent['max_zip_bytes'];
        if ($zipBytes > 0 && $serverMax > 0 && $zipBytes > $serverMax) {
            ajk_json(['allowed' => false, 'code' => 'INFRA_LIMIT_EXCEEDED', 'error' => sprintf('File exceeds shared hosting PHP upload ceiling (%.1f MB).', $serverMax / 1048576)], 413);
        }
        if ($zipBytes > 0 && $pkgMax > 0 && $zipBytes > $pkgMax) {
            ajk_json(['allowed' => false, 'code' => 'QUOTA_EXCEEDED', 'error' => sprintf('File exceeds your package ZIP limit (%.1f MB).', $pkgMax / 1048576)], 403);
        }
        ajk_json(['allowed' => true, 'entitlements' => $ent]);
    }

    // -----------------------------------------------------------------------
    // 3. Real Pure-PHP 13-Analyzer Code Scanning (User-Scoped, Exact Contract)
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/api/scan/limits') {
        $u = ajk_require_auth();
        $ent = ajk_user_entitlements((string) $u['id']);
        $hosting = ajk_hosting_limits();
        $serverMax = (int) $hosting['server_max_upload_bytes'];
        $pkgMax = (int) $ent['max_zip_bytes'];
        $effective = ($pkgMax === -1 || $pkgMax <= 0) ? $serverMax : ($serverMax > 0 ? min($pkgMax, $serverMax) : $pkgMax);
        ajk_json([
            'plan_name' => (string) ($ent['plan']['name'] ?? 'Free'),
            'package_zip_bytes' => $pkgMax,
            'effective_zip_bytes' => $effective,
            'server_ceiling_bytes' => $serverMax,
            'max_file_bytes' => (int) $ent['max_file_bytes'],
            'max_storage_bytes' => (int) $ent['max_storage_bytes'],
            'remaining_storage_bytes' => (int) $ent['max_storage_bytes'],
        ]);
    }

    if ($method === 'GET' && $path === '/api/history') {
        $u = ajk_require_auth();
        $rows = ajk_query_all('SELECT * FROM scans WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [(string) $u['id']]);
        ajk_json(['scans' => array_map(static fn ($r) => ajk_format_scan_row($r), $rows)]);
    }

    if ($method === 'DELETE' && $path === '/api/history') {
        $u = ajk_require_auth();
        $uid = (string) $u['id'];
        ajk_exec('DELETE FROM scan_findings WHERE scan_id IN (SELECT id FROM scans WHERE user_id = ?)', [$uid]);
        ajk_exec('DELETE FROM scans WHERE user_id = ?', [$uid]);
        ajk_json(['ok' => true]);
    }

    if ($method === 'GET' && preg_match('#^/api/history/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
        $u = ajk_require_auth();
        $scan = ajk_query_one('SELECT * FROM scans WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
        if (!$scan) ajk_json(['error' => 'Scan report not found.'], 404);
        $findings = ajk_query_all('SELECT * FROM scan_findings WHERE scan_id = ? ORDER BY id ASC', [$m[1]]);
        ajk_json(['scan' => ajk_format_scan_row($scan, $findings)]);
    }

    if ($method === 'DELETE' && preg_match('#^/api/history/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
        $u = ajk_require_auth();
        $scan = ajk_query_one('SELECT id FROM scans WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
        if (!$scan) ajk_json(['error' => 'Scan report not found.'], 404);
        ajk_exec('DELETE FROM scan_findings WHERE scan_id = ?', [$m[1]]);
        ajk_exec('DELETE FROM scans WHERE id = ? AND user_id = ?', [$m[1], (string) $u['id']]);
        ajk_json(['ok' => true]);
    }

    if ($method === 'GET' && preg_match('#^/api/export/([a-zA-Z0-9_\-]+)$#', $path, $m)) {
        $u = ajk_require_auth();
        $format = strtolower((string) ($_GET['format'] ?? 'json'));
        $scan = ajk_query_one('SELECT * FROM scans WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], (string) $u['id']]);
        if (!$scan) ajk_json(['error' => 'Scan report not found.'], 404);
        $findings = ajk_query_all('SELECT * FROM scan_findings WHERE scan_id = ? ORDER BY id ASC', [$m[1]]);
        $formatted = ajk_format_scan_row($scan, $findings);
        if ($format === 'html') {
            header('Content-Type: text/html; charset=utf-8');
            header('Content-Disposition: attachment; filename="codedoctor-' . $m[1] . '.html"');
            echo '<!doctype html><html><head><meta charset="utf-8"><title>AJK CodeDoctor AI Report</title></head><body>';
            echo '<h1>AJK CodeDoctor AI Scan Report</h1><p>Project: ' . htmlspecialchars((string) $scan['project_label'], ENT_QUOTES) . '</p>';
            echo '<table border="1" cellpadding="6"><tr><th>Check</th><th>Severity</th><th>Status</th><th>File</th><th>Description</th></tr>';
            foreach ($findings as $f) {
                echo '<tr><td>' . htmlspecialchars((string) $f['check_id']) . '</td><td>' . htmlspecialchars((string) $f['severity']) . '</td><td>' . htmlspecialchars((string) $f['status']) . '</td><td>' . htmlspecialchars((string) $f['file_path']) . '</td><td>' . htmlspecialchars((string) $f['error_description']) . '</td></tr>';
            }
            echo '</table></body></html>';
            exit;
        }
        if ($format === 'csv') {
            header('Content-Type: text/csv; charset=utf-8');
            header('Content-Disposition: attachment; filename="codedoctor-' . $m[1] . '.csv"');
            $out = fopen('php://output', 'w');
            fputcsv($out, ['check_id', 'severity', 'status', 'file_path', 'line_number', 'error_description', 'suggested_fix']);
            foreach ($findings as $f) {
                $safe = static fn (string $v): string => preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v;
                fputcsv($out, [$safe((string) $f['check_id']), $safe((string) $f['severity']), $safe((string) $f['status']), $safe((string) $f['file_path']), (string) ($f['line_number'] ?? ''), $safe((string) $f['error_description']), $safe((string) $f['suggested_fix'])]);
            }
            fclose($out);
            exit;
        }
        header('Content-Disposition: attachment; filename="codedoctor-' . $m[1] . '.json"');
        ajk_json($formatted);
    }

    if ($method === 'POST' && ($path === '/api/scan/snippet' || $path === '/api/scan/files')) {
        $u = ajk_require_auth();
        $b = ajk_json_body();
        $mode = (string) ($b['scan_mode'] ?? $b['mode'] ?? 'full');
        $label = (string) ($b['project_label'] ?? 'Snippet Scan');
        $tmpDir = AJK_STORAGE_DIR . '/tmp/' . ajk_id('snip');
        @mkdir($tmpDir, 0750, true);
        try {
            if ($path === '/api/scan/files' && is_array($b['files'] ?? null)) {
                $count = 0;
                foreach ($b['files'] as $fileEntry) {
                    $rel = str_replace('\\', '/', ltrim((string) ($fileEntry['relative_path'] ?? ''), '/'));
                    if ($rel === '' || str_contains($rel, '../')) continue;
                    $target = $tmpDir . '/' . $rel;
                    if (!is_dir(dirname($target))) @mkdir(dirname($target), 0750, true);
                    file_put_contents($target, (string) ($fileEntry['content'] ?? ''));
                    $count++;
                }
                if ($count === 0) ajk_json(['error' => 'No valid files supplied.'], 400);
            } else {
                $code = (string) ($b['code'] ?? '');
                if (trim($code) === '') ajk_json(['error' => 'Code snippet cannot be empty.'], 400);
                $filename = preg_replace('/[^a-zA-Z0-9._\-]/', '_', basename((string) ($b['filename'] ?? 'snippet.php'))) ?: 'snippet.php';
                file_put_contents($tmpDir . '/' . $filename, $code);
                $label = 'Snippet: ' . $filename;
            }
            $eng = ajk_boot_scanner_engine();
            $report = $eng['manager']->runScan($tmpDir, $label, $mode);
            ajk_persist_scan_mysql($report, (string) $u['id']);
            ajk_json(['scan' => $report, 'report' => $report]);
        } finally {
            ajk_rmdir_recursive($tmpDir);
        }
    }

    if ($method === 'POST' && ($path === '/api/scan/zip' || $path === '/api/scan/zip/stream')) {
        $u = ajk_require_auth();
        $ent = ajk_user_entitlements((string) $u['id']);
        $hosting = ajk_hosting_limits();
        $serverMax = (int) $hosting['server_max_upload_bytes'];
        $pkgMax = (int) $ent['max_zip_bytes'];
        $effectiveMax = ($pkgMax === -1 || $pkgMax <= 0)
            ? $serverMax
            : ($serverMax > 0 ? min($pkgMax, $serverMax) : $pkgMax);

        $tmpZip = AJK_STORAGE_DIR . '/tmp/' . ajk_id('up') . '.zip';
        $tmpDir = AJK_STORAGE_DIR . '/tmp/' . ajk_id('ext');
        @mkdir(dirname($tmpZip), 0750, true);
        try {
            $label = 'Uploaded Archive';
            $mode = 'full';
            if ($path === '/api/scan/zip/stream') {
                $in = fopen('php://input', 'rb');
                $out = fopen($tmpZip, 'wb');
                $written = 0;
                while ($in && !feof($in)) {
                    $chunk = fread($in, 65536);
                    if ($chunk === false || $chunk === '') break;
                    $written += strlen($chunk);
                    if ($serverMax > 0 && $written > $serverMax) {
                        fclose($out); fclose($in);
                        ajk_json(['error' => sprintf('Upload exceeds shared hosting PHP limit (%.1f MB).', $serverMax / 1048576), 'code' => 'INFRA_LIMIT_EXCEEDED'], 413);
                    }
                    if ($pkgMax > 0 && $written > $pkgMax) {
                        fclose($out); fclose($in);
                        ajk_json(['error' => sprintf('Upload exceeds your package ZIP limit (%.1f MB).', $pkgMax / 1048576), 'code' => 'QUOTA_EXCEEDED'], 403);
                    }
                    fwrite($out, $chunk);
                }
                if ($out) fclose($out);
                if ($in) fclose($in);
                $label = substr((string) ($_GET['project_label'] ?? rawurldecode((string) ($_SERVER['HTTP_X_FILE_NAME'] ?? 'archive.zip'))), 0, 120);
                $mode = (string) ($_GET['scan_mode'] ?? $_SERVER['HTTP_X_SCAN_MODE'] ?? 'full');
            } else {
                $b = ajk_json_body();
                $rawB64 = (string) ($b['zip_base64'] ?? $b['base64'] ?? '');
                $data = base64_decode($rawB64, true);
                if ($data === false || strlen($data) === 0) ajk_json(['error' => 'Invalid ZIP base64 payload.'], 400);
                $size = strlen($data);
                if ($serverMax > 0 && $size > $serverMax) {
                    ajk_json(['error' => sprintf('Upload exceeds shared hosting PHP limit (%.1f MB).', $serverMax / 1048576), 'code' => 'INFRA_LIMIT_EXCEEDED'], 413);
                }
                if ($pkgMax > 0 && $size > $pkgMax) {
                    ajk_json(['error' => sprintf('Upload exceeds your package ZIP limit (%.1f MB).', $pkgMax / 1048576), 'code' => 'QUOTA_EXCEEDED'], 403);
                }
                file_put_contents($tmpZip, $data);
                $label = substr((string) ($b['project_label'] ?? $b['filename'] ?? 'archive.zip'), 0, 120);
                $mode = (string) ($b['scan_mode'] ?? $b['mode'] ?? 'full');
            }

            $extract = ajk_safe_extract_zip($tmpZip, $tmpDir, max(50 * 1024 * 1024, $effectiveMax * 3), (int) $ent['max_file_bytes'] > 0 ? (int) $ent['max_file_bytes'] : 10 * 1024 * 1024);
            if (!$extract['ok']) ajk_json(['error' => $extract['error']], 400);
            $eng = ajk_boot_scanner_engine();
            $report = $eng['manager']->runScan($tmpDir, $label, $mode);
            ajk_persist_scan_mysql($report, (string) $u['id']);
            ajk_json(['scan' => $report, 'report' => $report]);
        } finally {
            @unlink($tmpZip);
            ajk_rmdir_recursive($tmpDir);
        }
    }

    // -----------------------------------------------------------------------
    // 4. Managed Websites (Exact MySQL column names: primary_url, website_scan_jobs)
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/api/v1/websites') {
        $u = ajk_require_auth();
        ajk_json(['websites' => ajk_query_all('SELECT * FROM managed_websites WHERE user_id = ? ORDER BY created_at DESC', [(string) $u['id']])]);
    }

    if ($method === 'POST' && $path === '/api/v1/websites') {
        $u = ajk_require_auth();
        $uid = (string) $u['id'];
        $ent = ajk_user_entitlements($uid);
        if (empty($ent['account_active'])) {
            ajk_json(['error' => 'Your account is suspended or inactive.', 'code' => 'ACCOUNT_SUSPENDED'], 403);
        }
        $b = ajk_json_body();
        $url = trim((string) ($b['primary_url'] ?? $b['url'] ?? $b['domain'] ?? ''));
        if ($url !== '' && !preg_match('/^https?:\/\//i', $url)) $url = 'https://' . $url;
        $check = ajk_validate_public_url($url);
        if (!$check['ok']) ajk_json(['error' => $check['error']], 400);
        $maxWeb = (int) ($ent['max_websites'] ?? -1);
        if ($maxWeb === 0) {
            ajk_json(['error' => 'Website management is disabled on your current plan.', 'code' => 'PLAN_UPGRADE_REQUIRED', 'limit_name' => 'max_websites'], 403);
        }
        if ($maxWeb > 0) {
            $usedWeb = (int) (ajk_query_one("SELECT COUNT(*) AS c FROM managed_websites WHERE user_id = ? AND status = 'active'", [$uid])['c'] ?? 0);
            if ($usedWeb >= $maxWeb) {
                ajk_json(['error' => "Website limit reached ({$usedWeb}/{$maxWeb}) on your current plan. Upgrade to add more.", 'code' => 'QUOTA_EXCEEDED', 'limit_name' => 'max_websites'], 429);
            }
        }
        $wid = ajk_id('web');
        $now = ajk_now();
        ajk_exec(
            'INSERT INTO managed_websites (id, user_id, name, domain, primary_url, category, business_type, status, latest_scores_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$wid, (string) $u['id'], substr((string) ($b['name'] ?? $check['host']), 0, 120), $check['host'], $check['url'], substr((string) ($b['category'] ?? 'general'), 0, 60), substr((string) ($b['business_type'] ?? 'website'), 0, 60), 'active', '{}', $now, $now]
        );
        ajk_json(['website' => ajk_query_one('SELECT * FROM managed_websites WHERE id = ?', [$wid])], 201);
    }

    if ($method === 'POST' && preg_match('#^/api/v1/websites/([a-zA-Z0-9_\-]+)/crawl$#', $path, $m)) {
        $u = ajk_require_auth();
        $uid = (string) $u['id'];
        $site = ajk_query_one('SELECT * FROM managed_websites WHERE id = ? AND user_id = ? LIMIT 1', [$m[1], $uid]);
        if (!$site) ajk_json(['error' => 'Website not found.'], 404);
        $res = ajk_safe_http_request('GET', (string) $site['primary_url'], [], null, 12, 1048576);
        if (!$res['ok']) ajk_json(['error' => $res['error'] ?? 'Crawl failed.'], 502);
        $findings = [];
        $h = $res['headers'];
        foreach (['strict-transport-security' => 'Missing HSTS header', 'content-security-policy' => 'Missing CSP header', 'x-content-type-options' => 'Missing X-Content-Type-Options header', 'x-frame-options' => 'Missing X-Frame-Options header'] as $hk => $label) {
            if (empty($h[$hk])) $findings[] = ['code' => 'HDR-' . strtoupper(str_replace('-', '_', $hk)), 'severity' => 'MEDIUM', 'message' => $label];
        }
        $title = '';
        if (preg_match('/<title[^>]*>(.*?)<\/title>/is', $res['body'], $tm)) $title = trim(strip_tags($tm[1]));
        $hasDesc = (bool) preg_match('/<meta[^>]+name=["\']description["\']/i', $res['body']);
        if (!$hasDesc) $findings[] = ['code' => 'SEO-META-DESC', 'severity' => 'MEDIUM', 'message' => 'Missing meta description tag.'];
        $jobId = ajk_id('wsj');
        $now = ajk_now();
        $result = ['status' => $res['status'], 'title' => $title, 'has_meta_description' => $hasDesc, 'bytes' => strlen($res['body']), 'findings' => $findings, 'effective_url' => $res['effective_url']];
        ajk_exec(
            'INSERT INTO website_scan_jobs (id, user_id, target_url, hostname, scan_mode, domain_verified, status, progress_pct, current_stage, risk_score, findings_count, critical_count, high_count, medium_count, low_count, result_json, error_message, started_at, completed_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 0, ?, 100, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?, ?, ?, ?)',
            [$jobId, $uid, (string) $site['primary_url'], (string) $site['domain'], 'passive', 'completed', 'Completed', min(100, count($findings) * 12), count($findings), count($findings), json_encode($result, JSON_UNESCAPED_SLASHES), '', $now, $now, $now, $now]
        );
        ajk_exec('UPDATE managed_websites SET last_scanned_at = ?, updated_at = ? WHERE id = ?', [$now, $now, (string) $site['id']]);
        ajk_json(['job_id' => $jobId, 'status' => $res['status'], 'title' => $title, 'findings' => $findings, 'effective_url' => $res['effective_url']]);
    }

    // -----------------------------------------------------------------------
    // 5. Ads (Free Users Only — Never Admin/Paid)
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/api/v1/ads/active') {
        $surface = (string) ($_GET['surface'] ?? 'public');
        $placement = isset($_GET['placement']) ? (string) $_GET['placement'] : null;
        if ($surface === 'admin') ajk_json(['eligible' => false, 'reason' => 'admin_surface_suppressed', 'ads' => []]);
        $viewer = ajk_current_user();
        if ($viewer) {
            if (($viewer['role'] ?? '') === 'admin') ajk_json(['eligible' => false, 'reason' => 'admin_surface_suppressed', 'ads' => []]);
            $ent = ajk_user_entitlements((string) $viewer['id']);
            if (empty($ent['ads_enabled'])) ajk_json(['eligible' => false, 'reason' => 'paid_or_ad_free_plan', 'ads' => []]);
        }
        $sql = 'SELECT c.*, p.provider_type, p.client_id AS provider_client_id FROM ad_campaigns c JOIN ad_providers p ON p.id = c.provider_id WHERE c.is_enabled = 1 AND p.is_enabled = 1';
        $params = [];
        if ($placement) {
            $sql .= ' AND c.placement = ?';
            $params[] = $placement;
        }
        $sql .= ' ORDER BY c.display_order ASC';
        ajk_json(['eligible' => true, 'reason' => 'free_tier_eligible', 'ads' => ajk_query_all($sql, $params)]);
    }

    // -----------------------------------------------------------------------
    // 6. Finance Gateways & Wallet Read
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/api/v1/finance/gateways') {
        $kind = (string) ($_GET['kind'] ?? '');
        $sql = ($kind === 'deposit' || $kind === 'withdrawal')
            ? 'SELECT * FROM finance_gateways WHERE is_enabled = 1 AND kind = ? ORDER BY display_order ASC'
            : 'SELECT * FROM finance_gateways WHERE is_enabled = 1 ORDER BY display_order ASC';
        $gws = ajk_query_all($sql, ($kind === 'deposit' || $kind === 'withdrawal') ? [$kind] : []);
        foreach ($gws as &$g) {
            $g['fields'] = ajk_query_all('SELECT * FROM finance_gateway_fields WHERE gateway_id = ? AND is_enabled = 1 ORDER BY display_order ASC', [(string) $g['id']]);
        }
        ajk_json(['gateways' => $gws]);
    }

    if ($method === 'GET' && $path === '/api/v1/finance/wallet') {
        $u = ajk_require_auth();
        $uid = (string) $u['id'];
        ajk_json([
            'wallet' => ajk_get_wallet_summary($uid),
            'requests' => ajk_query_all('SELECT * FROM finance_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [$uid]),
        ]);
    }

    if ($method === 'POST' && $path === '/api/v1/admin/finance/sanitize-preview') {
        ajk_require_admin();
        $b = ajk_json_body();
        ajk_json(['safe_html' => ajk_sanitize_html((string) ($b['html'] ?? ''))]);
    }

    // -----------------------------------------------------------------------
    // 7. Admin Diagnostics & Core Reads
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/api/v1/admin/hosting-diagnostics') {
        ajk_require_admin();
        $hosting = ajk_hosting_limits();
        $exts = [];
        foreach (['pdo_mysql', 'pdo_sqlite', 'curl', 'zip', 'mbstring', 'openssl', 'json', 'dom', 'fileinfo', 'gd', 'intl'] as $ext) {
            $exts[$ext] = extension_loaded($ext);
        }
        $mysqlVer = (string) (ajk_db()->query('SELECT VERSION()')->fetchColumn() ?: 'unknown');
        $tablesCount = (int) (ajk_db()->query('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()')->fetchColumn() ?: 0);
        ajk_json([
            'runtime' => 'php-shared-hosting',
            'limits' => $hosting,
            'extensions' => $exts,
            'mysql_version' => $mysqlVer,
            'mysql_tables' => $tablesCount,
            'writable' => [
                'storage' => is_writable(AJK_STORAGE_DIR),
                'uploads' => is_dir(AJK_UPLOADS_DIR) && is_writable(AJK_UPLOADS_DIR),
                'reports' => is_dir(AJK_REPORTS_DIR) && is_writable(AJK_REPORTS_DIR),
            ],
            'disk_free_mb' => function_exists('disk_free_space') ? round((float) @disk_free_space(AJK_ROOT) / 1048576, 1) : null,
            'https' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        ]);
    }

    if ($method === 'GET' && $path === '/api/v1/admin/overview') {
        ajk_require_admin();
        ajk_json([
            'users_count' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM users WHERE deleted_at IS NULL')['c'] ?? 0),
            'plans_count' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM plans')['c'] ?? 0),
            'scans_count' => (int) (ajk_query_one('SELECT COUNT(*) AS c FROM scans')['c'] ?? 0),
            'pending_payments' => (int) (ajk_query_one("SELECT COUNT(*) AS c FROM payments WHERE status = 'pending'")['c'] ?? 0),
            'hosting_limits' => ajk_hosting_limits(),
        ]);
    }

    if ($method === 'GET' && $path === '/api/v1/admin/users') {
        ajk_require_admin();
        $userRows = ajk_query_all('SELECT id, email, full_name, role, status, email_verified, admin_mfa_enabled, quota_overrides_json, last_login_at, last_login_ip, created_at, updated_at FROM users ORDER BY created_at DESC LIMIT 200');
        foreach ($userRows as &$ur) {
            $ov = json_decode((string) ($ur['quota_overrides_json'] ?? '{}'), true);
            $ovr = is_array($ov) ? (string) ($ov['download_access_override'] ?? 'default') : 'default';
            $ur['download_access_override'] = in_array($ovr, ['granted', 'revoked'], true) ? $ovr : 'default';
        }
        ajk_json(['users' => $userRows]);
    }

    if ($method === 'GET' && $path === '/api/v1/admin/packages') {
        ajk_require_admin();
        ajk_json(['plans' => ajk_list_plans(true), 'durations' => ajk_query_all('SELECT * FROM billing_durations ORDER BY sort_order ASC')]);
    }

    if ($method === 'GET' && $path === '/api/v1/admin/shell-config') {
        ajk_require_admin();
        ajk_json(['config' => ajk_admin_config()]);
    }

    if ($method === 'PUT' && $path === '/api/v1/admin/shell-config') {
        $admin = ajk_require_admin();
        $b = ajk_json_body();
        $next = array_merge(ajk_admin_config(), $b);
        ajk_save_admin_config($next);
        ajk_audit_log((string) $admin['id'], 'update_admin_shell_config', 'admin_config', 'default', array_keys($b));
        ajk_json(['config' => $next]);
    }

    if ($method === 'GET' && $path === '/api/v1/admin/audit-logs') {
        ajk_require_admin();
        ajk_json(['logs' => ajk_query_all('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 200')]);
    }

    if ($method === 'GET' && $path === '/api/v1/admin/ads') {
        ajk_require_admin();
        ajk_json([
            'providers' => ajk_query_all('SELECT * FROM ad_providers ORDER BY provider_key ASC'),
            'campaigns' => ajk_query_all('SELECT * FROM ad_campaigns ORDER BY display_order ASC'),
        ]);
    }

    // Modular Workspace & Admin Routes
    require __DIR__ . '/routes_workspace.php';
    require __DIR__ . '/routes_admin.php';
    require __DIR__ . '/routes_public_ext.php';
    require __DIR__ . '/routes_seo_admin.php';
    require __DIR__ . '/routes_admin_ext.php';

    // Honest 501 for any genuinely unsupported runtime-only route
    ajk_json([
        'error' => 'This API endpoint is not yet available in the PHP shared-hosting runtime or requires headless browser/Node tooling.',
        'method' => $method,
        'path' => $path,
        'runtime' => 'php-shared-hosting',
    ], 501);
} catch (Throwable $e) {
    ajk_json(['error' => 'Server error occurred.', 'detail' => !empty(ajk_config()['app']['debug']) ? $e->getMessage() : null], 500);
}
