<?php
/**
 * AJK CodeDoctor AI — Shared Hosting PHP 8.2+ Core Bootstrap
 * Provides PDO MySQL/MariaDB access, bearer auth, RBAC, password hashing/verify,
 * AES-256-GCM encryption, SSRF-safe HTTP client, HTML sanitization, and hosting limit detection.
 *
 * Zero Node.js, npm, or Composer runtime dependencies required.
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

define('AJK_ROOT', dirname(__DIR__));
define('AJK_CONFIG_FILE', AJK_ROOT . '/config/app.php');
define('AJK_STORAGE_DIR', AJK_ROOT . '/storage');
define('AJK_UPLOADS_DIR', AJK_ROOT . '/uploads');
define('AJK_REPORTS_DIR', AJK_ROOT . '/reports');
define('AJK_USER_COOKIE', 'ajk_user_session');
define('AJK_ADMIN_COOKIE', 'ajk_admin_session');
define('AJK_CSRF_COOKIE', 'ajk_csrf_token');

error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');
if (!is_dir(AJK_STORAGE_DIR . '/logs')) {
    @mkdir(AJK_STORAGE_DIR . '/logs', 0750, true);
}
ini_set('error_log', AJK_STORAGE_DIR . '/logs/php_error.log');

/** @return array<string, mixed> */
function ajk_config(): array
{
    static $cfg = null;
    if ($cfg !== null) {
        return $cfg;
    }
    if (is_file(AJK_CONFIG_FILE)) {
        $loaded = require AJK_CONFIG_FILE;
        $cfg = is_array($loaded) ? $loaded : [];
    } else {
        $example = require AJK_ROOT . '/config/app.example.php';
        $cfg = is_array($example) ? $example : [];
    }
    $tz = (string) ($cfg['app']['timezone'] ?? 'UTC');
    @date_default_timezone_set($tz ?: 'UTC');
    return $cfg;
}

function ajk_is_configured(): bool
{
    if (!is_file(AJK_CONFIG_FILE)) {
        return false;
    }
    $cfg = ajk_config();
    $dbName = trim((string) ($cfg['db']['database'] ?? ''));
    $dbUser = trim((string) ($cfg['db']['username'] ?? ''));
    return $dbName !== '' && $dbUser !== '' && $dbName !== 'cpaneluser_codedoctor';
}

function ajk_db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $cfg = ajk_config();
    $host = (string) ($cfg['db']['host'] ?? 'localhost');
    $port = (int) ($cfg['db']['port'] ?? 3306);
    $dbname = (string) ($cfg['db']['database'] ?? '');
    $user = (string) ($cfg['db']['username'] ?? '');
    $pass = (string) ($cfg['db']['password'] ?? '');
    $charset = (string) ($cfg['db']['charset'] ?? 'utf8mb4');

    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $dbname, $charset);
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

/** @param list<mixed> $params */
function ajk_query_all(string $sql, array $params = []): array
{
    $stmt = ajk_db()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll() ?: [];
}

/** @param list<mixed> $params */
function ajk_query_one(string $sql, array $params = []): ?array
{
    $stmt = ajk_db()->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch();
    return $row === false ? null : $row;
}

/** @param list<mixed> $params */
function ajk_exec(string $sql, array $params = []): int
{
    $stmt = ajk_db()->prepare($sql);
    $stmt->execute($params);
    return $stmt->rowCount();
}

function ajk_id(string $prefix): string
{
    return $prefix . '_' . bin2hex(random_bytes(8));
}

function ajk_now(): string
{
    return gmdate('Y-m-d\TH:i:s.000\Z');
}

function ajk_json(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

/** @return array<string, mixed> */
function ajk_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function ajk_bearer_token(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($header === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $k => $v) {
            if (strtolower((string) $k) === 'authorization') {
                $header = (string) $v;
                break;
            }
        }
    }
    if (preg_match('/^Bearer\s+(.+)$/i', trim($header), $m)) {
        return trim($m[1]);
    }
    return null;
}

function ajk_hash_password(string $password): string
{
    return password_hash($password, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT);
}

/**
 * Returns true if the stored hash uses the legacy Node.js crypto.scrypt
 * format ("saltHex:derivedKeyHex" or "salt:128-hex-chars").
 */
function ajk_is_legacy_node_scrypt_hash(string $stored): bool
{
    if (!str_contains($stored, ':')) {
        return false;
    }
    [$salt, $hexHash] = explode(':', $stored, 2);
    return strlen($salt) >= 16 && strlen($hexHash) === 128 && ctype_xdigit($hexHash);
}

/**
 * Supports PHP password_hash() (bcrypt/argon2id) as well as legacy Node.js
 * crypto.scrypt (N=16384, r=8, p=1, keylen=64) when the PHP host exposes openssl_scrypt.
 * Note: PHP libsodium's scryptsalsa208sha256 is NOT byte-compatible with Node's default
 * scrypt parameters; when openssl_scrypt is unavailable, callers should detect
 * ajk_is_legacy_node_scrypt_hash() and direct the user through a one-time password reset.
 */
function ajk_verify_password(string $password, string $stored): bool
{
    if ($stored === '') {
        return false;
    }
    if (str_starts_with($stored, '$2') || str_starts_with($stored, '$argon2')) {
        return password_verify($password, $stored);
    }
    if (ajk_is_legacy_node_scrypt_hash($stored)) {
        [$salt, $hexHash] = explode(':', $stored, 2);
        if (function_exists('openssl_scrypt')) {
            // Node crypto.scryptSync(password, salt, 64) defaults: N=16384, r=8, p=1
            $derived = @openssl_scrypt($password, $salt, 64, 16384, 8, 1);
            if (is_string($derived) && strlen($derived) === 64) {
                return hash_equals(strtolower($hexHash), strtolower(bin2hex($derived)));
            }
        }
        // Fail closed when OpenSSL scrypt is unavailable on shared hosting PHP builds.
        return false;
    }
    return false;
}

function ajk_encrypt(string $plaintext): string
{
    if ($plaintext === '') {
        return '';
    }
    $cfg = ajk_config();
    $keyRaw = (string) ($cfg['security']['encryption_key'] ?? '');
    if ($keyRaw === '') {
        throw new RuntimeException('Encryption key is not configured in config/app.php.');
    }
    $key = hash('sha256', $keyRaw, true);
    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    if ($cipher === false) {
        throw new RuntimeException('Encryption failed.');
    }
    return 'v1:' . base64_encode($iv) . ':' . base64_encode($tag) . ':' . base64_encode($cipher);
}

function ajk_decrypt(string $encoded): string
{
    if ($encoded === '') {
        return '';
    }
    $parts = explode(':', $encoded);
    if (count($parts) !== 4 || $parts[0] !== 'v1') {
        return '';
    }
    $cfg = ajk_config();
    $keyRaw = (string) ($cfg['security']['encryption_key'] ?? '');
    if ($keyRaw === '') {
        return '';
    }
    $key = hash('sha256', $keyRaw, true);
    $iv = base64_decode($parts[1], true);
    $tag = base64_decode($parts[2], true);
    $cipher = base64_decode($parts[3], true);
    if ($iv === false || $tag === false || $cipher === false) {
        return '';
    }
    $plain = openssl_decrypt($cipher, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    return $plain === false ? '' : $plain;
}

function ajk_parse_ini_bytes(string $value): int
{
    $v = trim($value);
    if ($v === '' || $v === '-1') {
        return -1;
    }
    $unit = strtolower(substr($v, -1));
    $num = (float) $v;
    return match ($unit) {
        'g' => (int) round($num * 1024 * 1024 * 1024),
        'm' => (int) round($num * 1024 * 1024),
        'k' => (int) round($num * 1024),
        default => (int) round($num),
    };
}

/** @return array<string, mixed> */
function ajk_hosting_limits(): array
{
    $cfg = ajk_config();
    $uploadMaxBytes = ajk_parse_ini_bytes((string) ini_get('upload_max_filesize'));
    $postMaxBytes = ajk_parse_ini_bytes((string) ini_get('post_max_size'));
    $memoryBytes = ajk_parse_ini_bytes((string) ini_get('memory_limit'));
    $appCapMb = max(1, (int) ($cfg['limits']['app_max_upload_mb'] ?? 500));
    $appCapBytes = $appCapMb * 1024 * 1024;

    $candidates = [$appCapBytes];
    if ($uploadMaxBytes > 0) $candidates[] = $uploadMaxBytes;
    if ($postMaxBytes > 0) $candidates[] = $postMaxBytes;
    $effectiveBytes = min($candidates);

    return [
        'php_version' => PHP_VERSION,
        'upload_max_filesize' => (string) ini_get('upload_max_filesize'),
        'upload_max_bytes' => $uploadMaxBytes,
        'post_max_size' => (string) ini_get('post_max_size'),
        'post_max_bytes' => $postMaxBytes,
        'memory_limit' => (string) ini_get('memory_limit'),
        'memory_limit_bytes' => $memoryBytes,
        'max_execution_time' => (int) ini_get('max_execution_time'),
        'max_input_time' => (int) ini_get('max_input_time'),
        'max_input_vars' => (int) ini_get('max_input_vars'),
        'app_cap_mb' => $appCapMb,
        'server_max_upload_bytes' => $effectiveBytes,
        'server_max_upload_mb' => round($effectiveBytes / (1024 * 1024), 2),
    ];
}

function ajk_audit_log(?string $adminId, string $action, string $targetType, string $targetId, mixed $details = []): void
{
    try {
        ajk_exec(
            'INSERT INTO admin_audit_logs (id, admin_user_id, action, target_type, target_id, details_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                ajk_id('aud'),
                $adminId,
                substr($action, 0, 120),
                substr($targetType, 0, 80),
                substr($targetId, 0, 120),
                json_encode($details, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
                ajk_now(),
            ]
        );
    } catch (Throwable) {
        // Non-blocking audit logging
    }
}

function ajk_notify_user(string $userId, string $title, string $message, string $category = 'system'): void
{
    try {
        ajk_exec(
            'INSERT INTO user_notifications (id, user_id, title, message, category, is_read, created_at)
             VALUES (?, ?, ?, ?, ?, 0, ?)',
            [ajk_id('ntf'), $userId, substr($title, 0, 180), substr($message, 0, 1000), substr($category, 0, 40), ajk_now()]
        );
    } catch (Throwable) {
        // Non-blocking notification
    }
}

function ajk_is_https_request(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    return strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}

function ajk_is_strong_admin_password(string $password): bool
{
    if (strlen($password) < 12 || strlen($password) > 128) {
        return false;
    }
    return preg_match('/[A-Z]/', $password) === 1
        && preg_match('/[a-z]/', $password) === 1
        && preg_match('/\d/', $password) === 1
        && preg_match('/[^A-Za-z0-9]/', $password) === 1;
}

function ajk_generate_totp_secret(): string
{
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bytes = random_bytes(20);
    $out = '';
    for ($i = 0; $i < 20; $i++) {
        $out .= $alphabet[ord($bytes[$i]) & 31];
    }
    return $out;
}

function ajk_build_totp_uri(string $email, string $secret, string $issuer = 'AJK CodeDoctor AI Admin'): string
{
    $label = rawurlencode($issuer . ':' . $email);
    return sprintf('otpauth://totp/%s?secret=%s&issuer=%s&algorithm=SHA1&digits=6&period=30', $label, $secret, rawurlencode($issuer));
}

function ajk_base32_decode(string $input): string
{
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $clean = preg_replace('/[^A-Z2-7]/', '', strtoupper($input)) ?? '';
    $bits = '';
    $len = strlen($clean);
    for ($i = 0; $i < $len; $i++) {
        $idx = strpos($alphabet, $clean[$i]);
        if ($idx === false) continue;
        $bits .= str_pad(decbin($idx), 5, '0', STR_PAD_LEFT);
    }
    $bytes = '';
    $bLen = strlen($bits);
    for ($i = 0; $i + 8 <= $bLen; $i += 8) {
        $bytes .= chr((int) bindec(substr($bits, $i, 8)));
    }
    return $bytes;
}

function ajk_verify_totp_code(string $base32Secret, string $code, int $window = 1): bool
{
    $cleanCode = preg_replace('/\s+/', '', $code) ?? '';
    if (!preg_match('/^\d{6}$/', $cleanCode)) {
        return false;
    }
    $key = ajk_base32_decode($base32Secret);
    if ($key === '') {
        return false;
    }
    $step = (int) floor(time() / 30);
    for ($offset = -$window; $offset <= $window; $offset++) {
        $counter = $step + $offset;
        $binCounter = pack('N*', 0) . pack('N*', $counter);
        $hmac = hash_hmac('sha1', $binCounter, $key, true);
        $pos = ord($hmac[19]) & 0x0f;
        $num = ((ord($hmac[$pos]) & 0x7f) << 24)
            | ((ord($hmac[$pos + 1]) & 0xff) << 16)
            | ((ord($hmac[$pos + 2]) & 0xff) << 8)
            | (ord($hmac[$pos + 3]) & 0xff);
        $otp = str_pad((string) ($num % 1000000), 6, '0', STR_PAD_LEFT);
        if (hash_equals($otp, $cleanCode)) {
            return true;
        }
    }
    return false;
}

function ajk_ensure_csrf_cookie(): string
{
    $existing = trim((string) ($_COOKIE[AJK_CSRF_COOKIE] ?? ''));
    $tok = strlen($existing) >= 32 ? $existing : bin2hex(random_bytes(24));
    $_COOKIE[AJK_CSRF_COOKIE] = $tok;
    setcookie(AJK_CSRF_COOKIE, $tok, [
        'expires' => time() + 604800,
        'path' => '/',
        'secure' => ajk_is_https_request(),
        'httponly' => false,
        'samesite' => 'Lax',
    ]);
    return $tok;
}

function ajk_set_scoped_session_cookies(string $rawToken, string $panelScope, int $ttl): void
{
    $cookieName = $panelScope === 'admin' ? AJK_ADMIN_COOKIE : AJK_USER_COOKIE;
    $secure = ajk_is_https_request();
    setcookie($cookieName, $rawToken, [
        'expires' => time() + $ttl,
        'path' => '/',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    ajk_ensure_csrf_cookie();
}

function ajk_clear_scoped_session_cookie(string $panelScope): void
{
    $cookieName = $panelScope === 'admin' ? AJK_ADMIN_COOKIE : AJK_USER_COOKIE;
    setcookie($cookieName, '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => ajk_is_https_request(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function ajk_verify_csrf_for_cookie_auth(): void
{
    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    $origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin !== '' && $host !== '') {
        $originHost = strtolower((string) (parse_url($origin, PHP_URL_HOST) ?? ''));
        $originPort = parse_url($origin, PHP_URL_PORT);
        $fullOrigin = $originPort ? $originHost . ':' . $originPort : $originHost;
        $hostNoPort = explode(':', $host)[0];
        if ($fullOrigin !== $host && $originHost !== $hostNoPort) {
            ajk_json(['error' => 'Cross-origin request blocked by CSRF protection.'], 403);
        }
    }
    $csrfCookie = trim((string) ($_COOKIE[AJK_CSRF_COOKIE] ?? ''));
    $csrfHeader = trim((string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''));
    if ($csrfCookie === '' || $csrfHeader === '' || !hash_equals($csrfCookie, $csrfHeader)) {
        ajk_json(['error' => 'Missing or invalid CSRF token. Refresh the page and try again.'], 403);
    }
}

function ajk_resolve_origin(): string
{
    $proto = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https') ? 'https' : 'http';
    $host = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? 'localhost';
    $host = explode(',', $host)[0];
    return $proto . '://' . trim($host);
}

function ajk_security_event(string $severity, string $eventType, ?string $userEmail, string $target): void
{
    try {
        $uid = null;
        if ($userEmail !== null && trim($userEmail) !== '') {
            $u = ajk_query_one('SELECT id FROM users WHERE email = ? LIMIT 1', [strtolower(trim($userEmail))]);
            if ($u && !empty($u['id'])) {
                $uid = (string) $u['id'];
            }
        }
        $details = $userEmail ? ['user_email' => substr($userEmail, 0, 190)] : new stdClass();
        ajk_exec(
            'INSERT INTO security_events (id, event_type, severity, user_id, ip_address, target, details_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                ajk_id('sec'),
                substr($eventType, 0, 80),
                strtoupper(substr($severity, 0, 16)),
                $uid,
                substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64),
                substr($target, 0, 160),
                json_encode($details) ?: '{}',
                ajk_now(),
            ]
        );
    } catch (Throwable) {
        // Ignore if table unavailable
    }
}

function ajk_resolve_scoped_session(string $requiredScope, bool $enforceCsrf = true): ?array
{
    $bearer = ajk_bearer_token();
    $cookieName = $requiredScope === 'admin' ? AJK_ADMIN_COOKIE : AJK_USER_COOKIE;
    $cookieTok = trim((string) ($_COOKIE[$cookieName] ?? ''));

    // Never allow user-scoped bearer tokens on admin routes
    $token = ($requiredScope === 'user' && $bearer) ? $bearer : ($cookieTok !== '' ? $cookieTok : null);
    $viaCookie = !($requiredScope === 'user' && $bearer) && $cookieTok !== '';
    if (!$token) {
        return null;
    }
    if ($viaCookie && $enforceCsrf) {
        ajk_verify_csrf_for_cookie_auth();
    }
    $hash = hash('sha256', $token);
    $row = ajk_query_one(
        'SELECT u.*, s.id AS session_id, s.panel_scope, s.last_reauth_at, s.expires_at AS session_expires_at, s.revoked_at
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? LIMIT 1',
        [$hash]
    );
    if (!$row) {
        return null;
    }
    if (!empty($row['revoked_at'])) {
        return null;
    }
    if (!empty($row['session_expires_at']) && strtotime((string) $row['session_expires_at']) < time()) {
        return null;
    }
    if (($row['status'] ?? '') !== 'active' || !empty($row['deleted_at'])) {
        return null;
    }
    $sessionScope = (string) ($row['panel_scope'] ?? 'user');
    if ($sessionScope !== $requiredScope) {
        return null;
    }
    unset($row['password_hash'], $row['admin_mfa_secret_enc']);
    return $row;
}

function ajk_current_user(): ?array
{
    return ajk_resolve_scoped_session('user', false);
}

function ajk_require_auth(): array
{
    $u = ajk_resolve_scoped_session('user', true);
    if (!$u) {
        ajk_json(['error' => 'Authentication required. Please sign in to User Panel.'], 401);
    }
    if (($u['role'] ?? '') === 'admin') {
        ajk_json(['error' => 'Administrator accounts cannot operate inside the User Panel.'], 403);
    }
    return $u;
}

function ajk_require_admin(): array
{
    $u = ajk_resolve_scoped_session('admin', true);
    if (!$u) {
        ajk_json(['error' => 'Administrator authentication required.'], 401);
    }
    if (($u['role'] ?? '') !== 'admin') {
        ajk_json(['error' => 'Administrator privileges required.'], 403);
    }
    return $u;
}

function ajk_issue_session(string $userId, string $clientType = 'web', string $panelScope = 'user'): string
{
    $cfg = ajk_config();
    $ttl = max(3600, (int) ($cfg['security']['session_ttl_seconds'] ?? 604800));
    if ($panelScope === 'admin') {
        $ttl = min($ttl, 28800);
    }
    $raw = bin2hex(random_bytes(32));
    $hash = hash('sha256', $raw);
    $now = ajk_now();
    $exp = gmdate('Y-m-d\TH:i:s.000\Z', time() + $ttl);
    ajk_exec(
        'INSERT INTO user_sessions (id, user_id, token_hash, client_type, panel_scope, last_reauth_at, user_agent, ip_address, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            ajk_id('ses'),
            $userId,
            $hash,
            substr($clientType, 0, 32),
            $panelScope === 'admin' ? 'admin' : 'user',
            $now,
            substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 240),
            substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64),
            $exp,
            $now,
        ]
    );
    if ($clientType === 'web') {
        ajk_set_scoped_session_cookies($raw, $panelScope, $ttl);
    }
    return $raw;
}

/** Strict server-side HTML sanitizer (blocks scripts, iframes, event handlers, entity-encoded URLs). */
function ajk_sanitize_html(string $html): string
{
    $html = substr($html, 0, 1500000);
    if (trim($html) === '') {
        return '';
    }
    $allowedTags = ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'code', 'pre', 'div', 'span', 'hr'];
    $html = preg_replace('/<(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select)\b[^>]*>.*?<\/\1>/is', '', $html) ?? '';
    $html = preg_replace('/<(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|meta|link)\b[^>]*\/?>/is', '', $html) ?? '';
    $allowedSet = '<' . implode('><', $allowedTags) . '>';
    $clean = strip_tags($html, $allowedSet);

    return preg_replace_callback('/<([a-z0-9]+)\b([^>]*)>/i', static function (array $m) use ($allowedTags): string {
        $tag = strtolower($m[1]);
        if (!in_array($tag, $allowedTags, true)) {
            return '';
        }
        $attrStr = $m[2];
        $safeAttrs = [];
        if (preg_match_all('/([a-z\-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))/i', $attrStr, $am, PREG_SET_ORDER)) {
            foreach ($am as $a) {
                $name = strtolower($a[1]);
                if (str_starts_with($name, 'on')) {
                    continue;
                }
                $val = $a[2] !== '' ? $a[2] : ($a[3] !== '' ? $a[3] : ($a[4] ?? ''));
                $decoded = html_entity_decode($val, ENT_QUOTES | ENT_HTML5, 'UTF-8');
                $decodedCompact = preg_replace('/\s+/', '', strtolower($decoded)) ?? '';

                if ($name === 'href' && $tag === 'a') {
                    if (preg_match('/^(https?:\/\/|mailto:|\/)/i', trim($decoded)) && !str_starts_with($decodedCompact, 'javascript:')) {
                        $safeAttrs[] = 'href="' . htmlspecialchars($decoded, ENT_QUOTES, 'UTF-8') . '"';
                        $safeAttrs[] = 'rel="noopener noreferrer"';
                    }
                } elseif ($name === 'src' && $tag === 'img') {
                    if (preg_match('/^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i', trim($decoded)) && !str_starts_with($decodedCompact, 'javascript:')) {
                        $safeAttrs[] = 'src="' . htmlspecialchars($decoded, ENT_QUOTES, 'UTF-8') . '"';
                    }
                } elseif ($name === 'alt' && $tag === 'img') {
                    $safeAttrs[] = 'alt="' . htmlspecialchars(substr($val, 0, 160), ENT_QUOTES, 'UTF-8') . '"';
                } elseif ($name === 'style') {
                    $parts = explode(';', $val);
                    $okStyles = [];
                    foreach ($parts as $p) {
                        if (!str_contains($p, ':')) continue;
                        [$k, $v] = array_map('trim', explode(':', $p, 2));
                        $kl = strtolower($k);
                        if (in_array($kl, ['color', 'background-color', 'text-align', 'max-width', 'width', 'padding', 'border-left', 'border-radius', 'font-weight'], true)
                            && !preg_match('/url\s*\(|expression\s*\(|javascript:/i', $v)) {
                            $okStyles[] = $kl . ':' . preg_replace('/[^a-zA-Z0-9#(),.\s%\-]/', '', $v);
                        }
                    }
                    if (!empty($okStyles)) {
                        $safeAttrs[] = 'style="' . htmlspecialchars(implode(';', $okStyles), ENT_QUOTES, 'UTF-8') . '"';
                    }
                }
            }
        }
        return '<' . $tag . (!empty($safeAttrs) ? ' ' . implode(' ', $safeAttrs) : '') . '>';
    }, $clean) ?? '';
}

/** SSRF protection: validates URL scheme and blocks private/loopback/link-local/metadata IPs. */
function ajk_is_private_ip(string $ip): bool
{
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
        return true;
    }
    if (str_starts_with($ip, '169.254.') || str_starts_with($ip, '127.') || $ip === '::1') {
        return true;
    }
    return false;
}

/** @return array{ok:bool,url?:string,host?:string,ip?:string,error?:string} */
function ajk_validate_public_url(string $rawUrl): array
{
    $url = trim($rawUrl);
    if (!preg_match('/^https?:\/\//i', $url)) {
        return ['ok' => false, 'error' => 'Only http:// and https:// URLs are allowed.'];
    }
    $parts = parse_url($url);
    if (!$parts || empty($parts['host'])) {
        return ['ok' => false, 'error' => 'Invalid URL.'];
    }
    $host = strtolower((string) $parts['host']);
    if ($host === 'localhost' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
        return ['ok' => false, 'error' => 'Local/internal hostnames are blocked.'];
    }
    $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
    if (empty($ips)) {
        return ['ok' => false, 'error' => 'Unable to resolve hostname via DNS.'];
    }
    foreach ($ips as $ip) {
        if (ajk_is_private_ip($ip)) {
            return ['ok' => false, 'error' => 'Private, loopback, or reserved IP addresses are blocked.'];
        }
    }
    return ['ok' => true, 'url' => $url, 'host' => $host, 'ip' => $ips[0]];
}

/**
 * SSRF-safe cURL GET/HEAD/POST with manual redirect validation & DNS IP pinning.
 * @param array<string, string> $headers
 * @return array{ok:bool,status:int,headers:array<string,string>,body:string,effective_url:string,error?:string}
 */
function ajk_safe_http_request(string $method, string $url, array $headers = [], ?string $body = null, int $timeoutSec = 10, int $maxBytes = 2097152, int $maxRedirects = 3): array
{
    if (!function_exists('curl_init')) {
        return ['ok' => false, 'status' => 0, 'headers' => [], 'body' => '', 'effective_url' => $url, 'error' => 'PHP cURL extension is not enabled on this host.'];
    }
    $currentUrl = $url;
    for ($hop = 0; $hop <= $maxRedirects; $hop++) {
        $check = ajk_validate_public_url($currentUrl);
        if (!$check['ok']) {
            return ['ok' => false, 'status' => 0, 'headers' => [], 'body' => '', 'effective_url' => $currentUrl, 'error' => $check['error'] ?? 'Blocked URL'];
        }
        $ch = curl_init($currentUrl);
        $respHeaders = [];
        $port = (int) (parse_url($currentUrl, PHP_URL_PORT) ?: (str_starts_with(strtolower($currentUrl), 'https://') ? 443 : 80));
        $resolveEntry = $check['host'] . ':' . $port . ':' . $check['ip'];

        $headerLines = [];
        foreach ($headers as $k => $v) {
            $headerLines[] = $k . ': ' . $v;
        }
        $collected = '';
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => strtoupper($method),
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT => $timeoutSec,
            CURLOPT_CONNECTTIMEOUT => min(5, $timeoutSec),
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_RESOLVE => [$resolveEntry],
            CURLOPT_HTTPHEADER => $headerLines,
            CURLOPT_USERAGENT => 'AJK-CodeDoctor-SecurityScanner/1.0',
            CURLOPT_HEADERFUNCTION => static function ($curl, string $line) use (&$respHeaders): int {
                if (str_contains($line, ':')) {
                    [$k, $v] = array_map('trim', explode(':', $line, 2));
                    $respHeaders[strtolower($k)] = $v;
                }
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$collected, $maxBytes): int {
                if (strlen($collected) + strlen($chunk) > $maxBytes) {
                    return 0;
                }
                $collected .= $chunk;
                return strlen($chunk);
            },
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($status >= 300 && $status < 400 && !empty($respHeaders['location']) && $hop < $maxRedirects) {
            $loc = $respHeaders['location'];
            if (!preg_match('/^https?:\/\//i', $loc)) {
                $p = parse_url($currentUrl);
                $origin = ($p['scheme'] ?? 'https') . '://' . ($p['host'] ?? '');
                $loc = str_starts_with($loc, '/') ? $origin . $loc : $origin . '/' . $loc;
            }
            $currentUrl = $loc;
            continue;
        }
        if ($status === 0 && $curlErr !== '') {
            return ['ok' => false, 'status' => 0, 'headers' => $respHeaders, 'body' => '', 'effective_url' => $currentUrl, 'error' => $curlErr];
        }
        return ['ok' => true, 'status' => $status, 'headers' => $respHeaders, 'body' => $collected, 'effective_url' => $currentUrl];
    }
    return ['ok' => false, 'status' => 0, 'headers' => [], 'body' => '', 'effective_url' => $currentUrl, 'error' => 'Too many redirects.'];
}

/** Resolves effective user entitlements dynamically from MySQL with alias normalization. */
function ajk_user_entitlements(string $userId): array
{
    $hosting = ajk_hosting_limits();
    $user = ajk_query_one('SELECT * FROM users WHERE id = ? LIMIT 1', [$userId]);
    if (!$user) {
        throw new RuntimeException('User not found.');
    }
    unset($user['password_hash'], $user['admin_mfa_secret_enc']);
    $user['admin_mfa_enabled'] = !empty($user['admin_mfa_enabled']);

    $sub = ajk_query_one(
        "SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1",
        [$userId]
    );
    $activePlanId = null;
    if ($sub && in_array($sub['status'], ['active', 'trialing', 'trial'], true)) {
        if (!empty($sub['expires_at']) && strtotime((string) $sub['expires_at']) <= time()) {
            $now = ajk_now();
            ajk_exec("UPDATE subscriptions SET status = 'expired', updated_at = ? WHERE id = ?", [$now, (string) $sub['id']]);
            $sub['status'] = 'expired';
        } else {
            $activePlanId = (string) $sub['plan_id'];
        }
    }
    $plan = $activePlanId
        ? ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [$activePlanId])
        : ajk_query_one('SELECT * FROM plans WHERE is_free = 1 ORDER BY sort_order ASC LIMIT 1');
    if (!$plan) {
        $plan = [
            'id' => 'plan_free',
            'slug' => 'free',
            'name' => 'Free',
            'is_free' => 1,
            'purchase_kind' => 'subscription',
            'allowed_platforms_json' => '["*"]',
            'download_access_enabled' => 1,
            'max_release_version' => '',
            'sort_order' => 1,
        ];
    }

    $ovRaw = json_decode((string) ($user['quota_overrides_json'] ?? '{}'), true);
    $ovrStr = is_array($ovRaw) ? (string) ($ovRaw['download_access_override'] ?? 'default') : 'default';
    $dlOverride = in_array($ovrStr, ['granted', 'revoked'], true) ? $ovrStr : 'default';
    $user['download_access_override'] = $dlOverride;

    $allowedPlatRaw = json_decode((string) ($plan['allowed_platforms_json'] ?? '["*"]'), true);
    $allowedPlatforms = (is_array($allowedPlatRaw) && count($allowedPlatRaw) > 0) ? array_values(array_map('strval', $allowedPlatRaw)) : ['*'];
    $purchaseKind = (($plan['purchase_kind'] ?? 'subscription') === 'one_time') ? 'one_time' : 'subscription';
    $dlAccessEnabled = !array_key_exists('download_access_enabled', $plan) || !empty($plan['download_access_enabled']);
    $maxRelVer = trim((string) ($plan['max_release_version'] ?? ''));

    $features = ajk_query_all('SELECT feature_key, value_type, value_text FROM plan_features WHERE plan_id = ?', [(string) $plan['id']]);
    $featMap = [];
    foreach ($features as $f) {
        $featMap[(string) $f['feature_key']] = $f;
    }

    $readNum = static function (array $keys, int $fallback, int $mult = 1) use ($featMap): int {
        foreach ($keys as $k) {
            if (!isset($featMap[$k])) continue;
            $vt = strtolower((string) $featMap[$k]['value_type']);
            $tx = strtolower(trim((string) $featMap[$k]['value_text']));
            if ($vt === 'unlimited' || $tx === 'unlimited' || $tx === '-1') return -1;
            if (is_numeric($tx) && (float) $tx >= 0) return (int) floor(((float) $tx) * $mult);
        }
        return $fallback;
    };
    $readBool = static function (array $keys, bool $fallback) use ($featMap): bool {
        foreach ($keys as $k) {
            if (!isset($featMap[$k])) continue;
            $tx = strtolower(trim((string) $featMap[$k]['value_text']));
            return in_array($tx, ['true', '1', 'yes'], true);
        }
        return $fallback;
    };

    $isFree = (bool) ($plan['is_free'] ?? false);
    $maxZipBytes = $readNum(['max_zip_size_mb', 'max_zip_mb'], 50, 1024 * 1024);
    $maxFileBytes = $readNum(['max_file_size_kb', 'max_file_kb'], 2048, 1024);
    $maxStorageBytes = $readNum(['max_storage_mb'], 500, 1024 * 1024);
    $dlAccessAllowed = $dlOverride === 'revoked' ? false : ($dlOverride === 'granted' ? true : $dlAccessEnabled);

    return [
        'user' => $user,
        'plan' => [
            'id' => (string) $plan['id'],
            'slug' => (string) $plan['slug'],
            'name' => (string) $plan['name'],
            'is_free' => $isFree,
            'purchase_kind' => $purchaseKind,
            'allowed_platforms' => $allowedPlatforms,
            'download_access_enabled' => $dlAccessEnabled,
            'max_release_version' => $maxRelVer,
            'sort_order' => (int) ($plan['sort_order'] ?? 0),
        ],
        'subscription' => $sub,
        'account_active' => ($user['status'] ?? '') === 'active',
        'max_zip_bytes' => $maxZipBytes,
        'max_file_bytes' => $maxFileBytes,
        'max_storage_bytes' => $maxStorageBytes,
        'server_max_upload_bytes' => $hosting['server_max_upload_bytes'],
        'server_max_upload_mb' => $hosting['server_max_upload_mb'],
        'daily_scans_limit' => $readNum(['daily_scans_limit'], $isFree ? 5 : -1),
        'monthly_scans_limit' => $readNum(['monthly_scans_limit'], -1),
        'website_scans_daily_limit' => $readNum(['website_scans_daily', 'website_scans_daily_limit'], $isFree ? 3 : 20),
        'website_deep_scan_allowed' => $readBool(['website_deep_scan', 'website_deep_scan_allowed'], !$isFree),
        'exports_allowed' => $readBool(['exports_enabled', 'exports_allowed'], true),
        'ai_allowed' => $readBool(['ai_enabled'], false),
        'ads_enabled' => $isFree && !$readBool(['hide_ads'], false) && $readBool(['ads_enabled'], true),
        'max_projects' => $readNum(['max_projects'], $isFree ? 3 : 50),
        'max_websites' => $readNum(['max_websites', 'managed_websites_limit', 'max_registered_websites', 'max_seo_projects'], $isFree ? 1 : 10),
        'max_files_per_project' => $readNum(['max_files_per_project'], $isFree ? 500 : 5000),
        'ai_monthly_limit' => $readNum(['ai_monthly_requests', 'ai_monthly_limit'], $isFree ? 0 : 100),
        'download_access_allowed' => $dlAccessAllowed,
        'download_access_override' => $dlOverride,
        'allowed_platforms' => $allowedPlatforms,
        'max_release_version' => $maxRelVer,
    ];
}

/** @return array<string, mixed> */
function ajk_system_settings(): array
{
    $defaults = [
        'subscriptions_enabled' => true,
        'payments_enabled' => true,
        'downloads_enabled' => true,
        'registration_enabled' => true,
        'ai_system_enabled' => false,
        'currency' => 'USD',
    ];
    try {
        $rows = ajk_query_all('SELECT `key`, `value_json` FROM system_settings');
        foreach ($rows as $r) {
            $k = (string) ($r['key'] ?? '');
            if ($k === '') continue;
            $val = json_decode((string) ($r['value_json'] ?? 'null'), true);
            $defaults[$k] = json_last_error() === JSON_ERROR_NONE ? $val : (string) ($r['value_json'] ?? '');
        }
    } catch (Throwable) {
        // Fallback to safe defaults
    }
    return $defaults;
}

function ajk_set_system_setting(string $key, mixed $value): void
{
    ajk_exec(
        'INSERT INTO system_settings (`key`, `value_json`, `updated_at`) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE `value_json` = VALUES(`value_json`), `updated_at` = VALUES(`updated_at`)',
        [substr($key, 0, 120), json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), ajk_now()]
    );
}

/** @return array<string, mixed> */
function ajk_admin_config(): array
{
    $def = [
        'admin_base_path' => '/admin-control-center',
        'previous_paths' => [],
        'admin_brand_title' => 'AJK CodeDoctor AI — Admin Console',
        'sidebar_default_theme' => 'dark',
        'menu_items' => [],
        'dashboard_widgets' => [],
        'updated_at' => ajk_now(),
    ];
    try {
        $row = ajk_query_one("SELECT `value_json` FROM admin_config WHERE `key` = 'default' LIMIT 1");
        if ($row && !empty($row['value_json'])) {
            $decoded = json_decode((string) $row['value_json'], true);
            if (is_array($decoded)) {
                return array_merge($def, $decoded);
            }
        }
    } catch (Throwable) {
        // Fallback safely
    }
    return $def;
}

/** @param array<string, mixed> $config */
function ajk_save_admin_config(array $config): void
{
    $config['updated_at'] = ajk_now();
    ajk_exec(
        "INSERT INTO admin_config (`key`, `value_json`, `updated_at`) VALUES ('default', ?, ?)
         ON DUPLICATE KEY UPDATE `value_json` = VALUES(`value_json`), `updated_at` = VALUES(`updated_at`)",
        [json_encode($config, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $config['updated_at']]
    );
}

/** Formats a MySQL scans row (plus optional findings) into the React ScanHistoryItem/ScanReport contract. */
function ajk_format_scan_row(array $row, ?array $findings = null): array
{
    $out = [
        'id' => (string) $row['id'],
        'project_label' => (string) ($row['project_label'] ?? 'Project'),
        'scan_mode' => (string) ($row['scan_mode'] ?? 'full'),
        'status' => (string) ($row['status'] ?? 'COMPLETED'),
        'app_version' => (string) ($row['app_version'] ?? '0.1.0'),
        'is_laravel' => (bool) ($row['is_laravel'] ?? false),
        'duration_ms' => (int) ($row['duration_ms'] ?? 0),
        'created_at' => (string) ($row['created_at'] ?? ajk_now()),
        'limitations' => json_decode((string) ($row['limitations_json'] ?? '[]'), true) ?: [],
        'summary' => [
            'files_examined' => (int) ($row['files_examined'] ?? 0),
            'files_skipped' => (int) ($row['files_skipped'] ?? 0),
            'total_checks' => (int) ($row['total_checks'] ?? 0),
            'passed_count' => (int) ($row['passed_count'] ?? 0),
            'failed_count' => (int) ($row['failed_count'] ?? 0),
            'warning_count' => (int) ($row['warning_count'] ?? 0),
            'info_count' => (int) ($row['info_count'] ?? 0),
            'skipped_count' => (int) ($row['skipped_count'] ?? 0),
            'error_count' => (int) ($row['error_count'] ?? 0),
            'critical_count' => (int) ($row['critical_count'] ?? 0),
        ],
    ];
    if ($findings !== null) {
        $out['findings'] = $findings;
    }
    return $out;
}

/** @return array<string, mixed> */
function ajk_get_wallet_summary(string $userId): array
{
    $availRow = ajk_query_one('SELECT COALESCE(SUM(amount_cents), 0) AS s FROM wallet_ledger WHERE user_id = ?', [$userId]);
    $depRow = ajk_query_one("SELECT COALESCE(SUM(amount_cents), 0) AS s FROM wallet_ledger WHERE user_id = ? AND entry_type = 'deposit_credit' AND amount_cents > 0", [$userId]);
    $wdRow = ajk_query_one("SELECT COALESCE(SUM(ABS(amount_cents)), 0) AS s FROM wallet_ledger WHERE user_id = ? AND entry_type = 'withdrawal_debit'", [$userId]);
    $pendRow = ajk_query_one("SELECT COALESCE(SUM(requested_amount_base), 0) AS s FROM finance_requests WHERE user_id = ? AND request_type = 'withdrawal' AND status IN ('pending','processing','approved')", [$userId]);
    return [
        'available_cents' => (int) ($availRow['s'] ?? 0),
        'total_deposited_cents' => (int) ($depRow['s'] ?? 0),
        'total_withdrawn_cents' => (int) ($wdRow['s'] ?? 0),
        'pending_withdrawal_cents' => (int) round(((float) ($pendRow['s'] ?? 0)) * 100),
    ];
}

/** @return array<string, mixed> */
function ajk_finance_calculate(array $gateway, float $amountBase): array
{
    $rate = max(0.000001, (float) ($gateway['exchange_rate'] ?? 1));
    $direction = ($gateway['rate_direction'] ?? 'base_to_gateway') === 'gateway_to_base' ? 'gateway_to_base' : 'base_to_gateway';
    $precision = max(0, min(8, (int) ($gateway['decimal_precision'] ?? 2)));
    $converted = $direction === 'gateway_to_base' ? ($amountBase / $rate) : ($amountBase * $rate);
    $fixedFee = !empty($gateway['fee_fixed_enabled']) ? max(0.0, (float) ($gateway['fee_fixed_amount'] ?? 0)) : 0.0;
    $pctRate = !empty($gateway['fee_percent_enabled']) ? max(0.0, (float) ($gateway['fee_percent_rate'] ?? 0)) : 0.0;
    $pctFee = $converted * ($pctRate / 100.0);
    $totalFee = $fixedFee + $pctFee;
    $feeDir = ($gateway['fee_direction'] ?? 'add') === 'deduct' ? 'deduct' : 'add';
    $final = $feeDir === 'deduct' ? max(0.0, $converted - $totalFee) : ($converted + $totalFee);

    return [
        'base_currency' => (string) ($gateway['base_currency'] ?? 'USD'),
        'gateway_currency' => (string) ($gateway['currency_code'] ?? 'USD'),
        'requested_amount_base' => round($amountBase, 2),
        'exchange_rate' => $rate,
        'rate_direction' => $direction,
        'decimal_precision' => $precision,
        'converted_amount_gateway' => round($converted, $precision),
        'fee_fixed_amount' => round($fixedFee, $precision),
        'fee_percent_rate' => $pctRate,
        'fee_percent_amount' => round($pctFee, $precision),
        'total_fee_amount_gateway' => round($totalFee, $precision),
        'fee_direction' => $feeDir,
        'final_amount_gateway' => round($final, $precision),
    ];
}

function ajk_ai_normalize_openai_url(string $rawBase): string
{
    $clean = rtrim(trim($rawBase), '/');
    if (str_ends_with($clean, '/chat/completions')) return $clean;
    if (preg_match('#/(v1|openai/v1|api/v1|inference/v1)$#i', $clean)) return $clean . '/chat/completions';
    if (preg_match('#^https?://api\.perplexity\.ai$#i', $clean)) return $clean . '/chat/completions';
    if (preg_match('#^https?://openrouter\.ai/api$#i', $clean)) return $clean . '/v1/chat/completions';
    if (preg_match('#^https?://api\.groq\.com/openai$#i', $clean)) return $clean . '/v1/chat/completions';
    if (preg_match('#^https?://api\.fireworks\.ai/inference$#i', $clean)) return $clean . '/v1/chat/completions';
    if (preg_match('#^https?://[^/]+$#i', $clean)) return $clean . '/v1/chat/completions';
    return $clean;
}

function ajk_ai_normalize_gemini_base(string $rawBase): string
{
    $clean = rtrim(trim($rawBase), '/');
    if (str_contains($clean, ':generateContent')) return $clean;
    if (preg_match('#/v1(beta|alpha)?$#i', $clean)) return $clean;
    if (preg_match('#^https?://generativelanguage\.googleapis\.com$#i', $clean)) return $clean . '/v1beta';
    return $clean;
}

function ajk_ai_normalize_anthropic_url(string $rawBase): string
{
    $clean = rtrim(trim($rawBase), '/');
    if (str_ends_with($clean, '/messages')) return $clean;
    if (str_ends_with($clean, '/v1')) return $clean . '/messages';
    return $clean . '/v1/messages';
}

function ajk_ai_normalize_cohere_url(string $rawBase): string
{
    $clean = rtrim(trim($rawBase), '/');
    if (str_ends_with($clean, '/v2/chat') || str_ends_with($clean, '/chat')) return $clean;
    if (str_ends_with($clean, '/v2')) return $clean . '/chat';
    return $clean . '/v2/chat';
}

/** @return array<string, mixed>|null */
function ajk_get_active_ai_provider(): ?array
{
    $rows = ajk_query_all('SELECT * FROM ai_providers WHERE is_enabled = 1 AND is_archived = 0 ORDER BY is_primary DESC, priority ASC');
    foreach ($rows as $row) {
        $key = ajk_decrypt((string) ($row['encrypted_api_key'] ?? ''));
        if ($key !== '' || !empty($row['allow_local_endpoint'])) {
            $row['api_key'] = $key;
            return $row;
        }
    }
    $cfg = ajk_config();
    $fallbackKey = trim((string) ($cfg['services']['gemini_api_key'] ?? ''));
    if ($fallbackKey !== '') {
        return [
            'id' => 'cfg_gemini',
            'provider_key' => 'gemini',
            'display_name' => 'Google Gemini (config/app.php)',
            'api_format' => 'gemini_rest',
            'base_url' => 'https://generativelanguage.googleapis.com/v1beta',
            'api_key' => $fallbackKey,
            'default_model' => 'gemini-2.5-flash',
            'timeout_ms' => 25000,
            'max_output_tokens' => 1024,
            'temperature' => 0.2,
            'allow_local_endpoint' => 0,
        ];
    }
    return null;
}

/** @return array{ok:bool,text?:string,prompt_tokens?:int,completion_tokens?:int,http_status:int,latency_ms:int,error?:string} */
function ajk_invoke_ai_provider(array $provider, string $systemPrompt, string $userPrompt, ?int $maxTokensOverride = null): array
{
    $t0 = microtime(true);
    $format = (string) ($provider['api_format'] ?? 'openai_compatible');
    $baseUrl = (string) ($provider['base_url'] ?? '');
    $apiKey = (string) ($provider['api_key'] ?? '');
    $model = trim((string) ($provider['default_model'] ?? ''));
    $timeoutSec = max(5, min(60, (int) ceil(((int) ($provider['timeout_ms'] ?? 20000)) / 1000)));
    $maxOut = $maxTokensOverride ?? max(64, (int) ($provider['max_output_tokens'] ?? 1024));
    $temp = is_numeric($provider['temperature'] ?? null) ? (float) $provider['temperature'] : 0.2;

    if ($apiKey === '' && empty($provider['allow_local_endpoint'])) {
        return ['ok' => false, 'http_status' => 401, 'latency_ms' => 0, 'error' => 'API key is not configured for this provider.'];
    }

    if ($format === 'gemini_rest') {
        $base = ajk_ai_normalize_gemini_base($baseUrl);
        $url = str_contains($base, ':generateContent') ? $base : $base . '/models/' . rawurlencode($model ?: 'gemini-2.5-flash') . ':generateContent';
        $payload = json_encode([
            'systemInstruction' => ['parts' => [['text' => $systemPrompt]]],
            'contents' => [['role' => 'user', 'parts' => [['text' => $userPrompt]]]],
            'generationConfig' => ['maxOutputTokens' => $maxOut, 'temperature' => $temp],
        ]);
        $resp = ajk_safe_http_request('POST', $url, ['Content-Type' => 'application/json', 'x-goog-api-key' => $apiKey], $payload, $timeoutSec, 1048576);
        $ms = (int) round((microtime(true) - $t0) * 1000);
        if (!$resp['ok'] || $resp['status'] >= 400) {
            return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => $resp['error'] ?? ('Gemini HTTP ' . $resp['status'])];
        }
        $data = json_decode($resp['body'], true) ?: [];
        $parts = (array) ($data['candidates'][0]['content']['parts'] ?? []);
        $text = implode('', array_map(static fn ($p) => (string) ($p['text'] ?? ''), $parts));
        if (trim($text) === '') {
            $reason = (string) ($data['promptFeedback']['blockReason'] ?? $data['candidates'][0]['finishReason'] ?? 'unknown');
            return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => "Gemini returned empty payload (reason: {$reason})."];
        }
        return ['ok' => true, 'text' => $text, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'prompt_tokens' => (int) ($data['usageMetadata']['promptTokenCount'] ?? 0), 'completion_tokens' => (int) ($data['usageMetadata']['candidatesTokenCount'] ?? 0)];
    }

    if ($format === 'anthropic_messages') {
        $url = ajk_ai_normalize_anthropic_url($baseUrl);
        $payload = json_encode([
            'model' => $model ?: 'claude-3-5-sonnet-20241022',
            'max_tokens' => $maxOut,
            'system' => $systemPrompt,
            'messages' => [['role' => 'user', 'content' => $userPrompt]],
            'temperature' => $temp,
        ]);
        $headers = ['Content-Type' => 'application/json', 'x-api-key' => $apiKey, 'anthropic-version' => (string) ($provider['api_version'] ?: '2023-06-01')];
        $resp = ajk_safe_http_request('POST', $url, $headers, $payload, $timeoutSec, 1048576);
        $ms = (int) round((microtime(true) - $t0) * 1000);
        if (!$resp['ok'] || $resp['status'] >= 400) {
            return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => $resp['error'] ?? ('Anthropic HTTP ' . $resp['status'])];
        }
        $data = json_decode($resp['body'], true) ?: [];
        $text = implode('', array_map(static fn ($c) => (string) ($c['text'] ?? ''), (array) ($data['content'] ?? [])));
        if (trim($text) === '') return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => 'Anthropic returned empty payload.'];
        return ['ok' => true, 'text' => $text, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'prompt_tokens' => (int) ($data['usage']['input_tokens'] ?? 0), 'completion_tokens' => (int) ($data['usage']['output_tokens'] ?? 0)];
    }

    if ($format === 'cohere_v2') {
        $url = ajk_ai_normalize_cohere_url($baseUrl);
        $payload = json_encode([
            'model' => $model ?: 'command-r-plus',
            'messages' => [['role' => 'system', 'content' => $systemPrompt], ['role' => 'user', 'content' => $userPrompt]],
            'max_tokens' => $maxOut,
            'temperature' => $temp,
        ]);
        $resp = ajk_safe_http_request('POST', $url, ['Content-Type' => 'application/json', 'Authorization' => 'Bearer ' . $apiKey], $payload, $timeoutSec, 1048576);
        $ms = (int) round((microtime(true) - $t0) * 1000);
        if (!$resp['ok'] || $resp['status'] >= 400) {
            return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => $resp['error'] ?? ('Cohere HTTP ' . $resp['status'])];
        }
        $data = json_decode($resp['body'], true) ?: [];
        $text = implode('', array_map(static fn ($c) => (string) ($c['text'] ?? ''), (array) ($data['message']['content'] ?? [])));
        if (trim($text) === '') return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => 'Cohere returned empty payload.'];
        return ['ok' => true, 'text' => $text, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'prompt_tokens' => (int) ($data['usage']['tokens']['input_tokens'] ?? 0), 'completion_tokens' => (int) ($data['usage']['tokens']['output_tokens'] ?? 0)];
    }

    // OpenAI-compatible
    $url = ajk_ai_normalize_openai_url($baseUrl);
    $bodyArr = [
        'model' => $model,
        'messages' => [['role' => 'system', 'content' => $systemPrompt], ['role' => 'user', 'content' => $userPrompt]],
    ];
    if (preg_match('/^(o1|o3|o4|gpt-5)([-.]|$)/i', $model)) {
        $bodyArr['max_completion_tokens'] = $maxOut;
    } else {
        $bodyArr['max_tokens'] = $maxOut;
        $bodyArr['temperature'] = $temp;
    }
    $headers = ['Content-Type' => 'application/json'];
    if ($apiKey !== '') $headers['Authorization'] = 'Bearer ' . $apiKey;
    if (!empty($provider['org_id'])) $headers['OpenAI-Organization'] = (string) $provider['org_id'];
    $resp = ajk_safe_http_request('POST', $url, $headers, json_encode($bodyArr), $timeoutSec, 1048576);
    $ms = (int) round((microtime(true) - $t0) * 1000);
    if (!$resp['ok'] || $resp['status'] >= 400) {
        return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => $resp['error'] ?? ('Provider HTTP ' . $resp['status'])];
    }
    $data = json_decode($resp['body'], true) ?: [];
    $text = (string) ($data['choices'][0]['message']['content'] ?? '');
    if (trim($text) === '') {
        $reason = (string) ($data['choices'][0]['message']['refusal'] ?? $data['choices'][0]['finish_reason'] ?? 'unknown');
        return ['ok' => false, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'error' => "AI provider returned empty completion (reason: {$reason})."];
    }
    return ['ok' => true, 'text' => $text, 'http_status' => $resp['status'], 'latency_ms' => $ms, 'prompt_tokens' => (int) ($data['usage']['prompt_tokens'] ?? 0), 'completion_tokens' => (int) ($data['usage']['completion_tokens'] ?? 0)];
}

/** @return array<string, mixed> */
function ajk_public_ai_capabilities(): array
{
    $rows = ajk_query_all('SELECT provider_key, display_name, default_model, api_format, is_primary, health_status, last_test_status, encrypted_api_key, allow_local_endpoint FROM ai_providers WHERE is_enabled = 1 AND is_archived = 0 ORDER BY is_primary DESC, priority ASC');
    $aiPub = [];
    foreach ($rows as $r) {
        if (trim((string) ($r['encrypted_api_key'] ?? '')) === '' && empty($r['allow_local_endpoint'])) continue;
        $verified = ($r['health_status'] ?? '') === 'connected' || ($r['last_test_status'] ?? '') === 'connected';
        $aiPub[] = [
            'provider_key' => (string) $r['provider_key'],
            'display_name' => (string) $r['display_name'],
            'model' => (string) $r['default_model'],
            'wire_format' => (string) $r['api_format'],
            'is_primary' => (bool) $r['is_primary'],
            'health_status' => (string) ($r['health_status'] ?? 'not_tested'),
            'last_test_status' => (string) ($r['last_test_status'] ?? 'not_tested'),
            'verified_connected' => $verified,
        ];
    }
    $rRows = ajk_query_all('SELECT provider_key, display_name, is_default, health_status, last_test_status, encrypted_api_key FROM research_providers WHERE is_enabled = 1 AND is_archived = 0 ORDER BY is_default DESC, priority ASC');
    $resPub = [];
    foreach ($rRows as $r) {
        if (trim((string) ($r['encrypted_api_key'] ?? '')) === '') continue;
        $resPub[] = [
            'provider_key' => (string) $r['provider_key'],
            'display_name' => (string) $r['display_name'],
            'is_default' => (bool) $r['is_default'],
            'health_status' => (string) ($r['health_status'] ?? 'not_tested'),
            'verified_connected' => ($r['health_status'] ?? '') === 'connected' || ($r['last_test_status'] ?? '') === 'connected',
        ];
    }
    return [
        'any_ai_enabled' => count($aiPub) > 0,
        'any_ai_verified' => count(array_filter($aiPub, static fn ($p) => $p['verified_connected'])) > 0,
        'ai_providers' => $aiPub,
        'any_research_enabled' => count($resPub) > 0,
        'research_providers' => $resPub,
    ];
}

function ajk_sanitize_download_name(string $name): string
{
    $base = basename(str_replace('\\', '/', $name));
    $clean = preg_replace('/[^a-zA-Z0-9._\-\(\) ]+/', '_', $base) ?: 'installer.bin';
    return trim($clean) !== '' ? $clean : 'installer.bin';
}

function ajk_installer_mime_type(string $fileName): string
{
    $lower = strtolower($fileName);
    if (str_ends_with($lower, '.exe')) return 'application/vnd.microsoft.portable-executable';
    if (str_ends_with($lower, '.msi')) return 'application/x-msi';
    if (str_ends_with($lower, '.dmg')) return 'application/x-apple-diskimage';
    if (str_ends_with($lower, '.pkg')) return 'application/x-newton-compatible-pkg';
    if (str_ends_with($lower, '.deb')) return 'application/vnd.debian.binary-package';
    if (str_ends_with($lower, '.rpm')) return 'application/x-rpm';
    if (str_ends_with($lower, '.appimage')) return 'application/vnd.appimage';
    if (str_ends_with($lower, '.tar.gz') || str_ends_with($lower, '.tgz')) return 'application/gzip';
    if (str_ends_with($lower, '.zip')) return 'application/zip';
    return 'application/octet-stream';
}

/** @return list<array<string, mixed>> */
function ajk_release_slot_specs(): array
{
    return [
        ['slot' => 'windows_setup', 'label' => 'Windows Installer (x64)', 'category' => 'installer', 'os' => 'windows', 'platformKey' => 'windows', 'arch' => 'x64', 'format' => 'NSIS .exe', 'extensions' => ['.exe']],
        ['slot' => 'windows_setup_arm64', 'label' => 'Windows Installer (ARM64)', 'category' => 'installer', 'os' => 'windows', 'platformKey' => 'windows', 'arch' => 'arm64', 'format' => 'NSIS .exe', 'extensions' => ['.exe']],
        ['slot' => 'windows_msi', 'label' => 'Windows Enterprise MSI (x64)', 'category' => 'installer', 'os' => 'windows', 'platformKey' => 'windows', 'arch' => 'x64', 'format' => 'Windows .msi', 'extensions' => ['.msi']],
        ['slot' => 'windows_portable', 'label' => 'Windows Portable Executable (x64)', 'category' => 'portable_zip', 'os' => 'windows', 'platformKey' => 'windows', 'arch' => 'x64', 'format' => 'Portable .exe / .zip', 'extensions' => ['.exe', '.zip']],
        ['slot' => 'windows_portable_arm64', 'label' => 'Windows Portable Executable (ARM64)', 'category' => 'portable_zip', 'os' => 'windows', 'platformKey' => 'windows', 'arch' => 'arm64', 'format' => 'Portable .exe / .zip', 'extensions' => ['.exe', '.zip']],
        ['slot' => 'windows_zip', 'label' => 'Windows Portable ZIP (x64)', 'category' => 'portable_zip', 'os' => 'windows', 'platformKey' => 'windows', 'arch' => 'x64', 'format' => 'Portable .zip', 'extensions' => ['.zip']],
        ['slot' => 'windows_zip_arm64', 'label' => 'Windows Portable ZIP (ARM64)', 'category' => 'portable_zip', 'os' => 'windows', 'platformKey' => 'windows', 'arch' => 'arm64', 'format' => 'Portable .zip', 'extensions' => ['.zip']],
        ['slot' => 'linux_appimage', 'label' => 'Linux AppImage (x64)', 'category' => 'installer', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'x64', 'format' => '.AppImage', 'extensions' => ['.appimage']],
        ['slot' => 'linux_appimage_arm64', 'label' => 'Linux AppImage (ARM64)', 'category' => 'installer', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'arm64', 'format' => '.AppImage', 'extensions' => ['.appimage']],
        ['slot' => 'linux_deb', 'label' => 'Linux Debian / Ubuntu (x64)', 'category' => 'installer', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'x64', 'format' => '.deb', 'extensions' => ['.deb']],
        ['slot' => 'linux_deb_arm64', 'label' => 'Linux Debian / Ubuntu (ARM64)', 'category' => 'installer', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'arm64', 'format' => '.deb', 'extensions' => ['.deb']],
        ['slot' => 'linux_rpm', 'label' => 'Linux Fedora / RHEL (x64)', 'category' => 'installer', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'x64', 'format' => '.rpm', 'extensions' => ['.rpm']],
        ['slot' => 'linux_zip', 'label' => 'Linux Portable ZIP (x64)', 'category' => 'portable_zip', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'x64', 'format' => 'Portable .zip', 'extensions' => ['.zip']],
        ['slot' => 'linux_zip_arm64', 'label' => 'Linux Portable ZIP (ARM64)', 'category' => 'portable_zip', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'arm64', 'format' => 'Portable .zip', 'extensions' => ['.zip']],
        ['slot' => 'linux_tar', 'label' => 'Linux Portable Tarball (x64)', 'category' => 'portable_zip', 'os' => 'linux', 'platformKey' => 'linux', 'arch' => 'x64', 'format' => '.tar.gz', 'extensions' => ['.tar.gz', '.tgz']],
        ['slot' => 'mac_dmg', 'label' => 'macOS Installer (Intel x64)', 'category' => 'installer', 'os' => 'macos', 'platformKey' => 'macos', 'arch' => 'x64', 'format' => '.dmg', 'extensions' => ['.dmg']],
        ['slot' => 'mac_dmg_arm64', 'label' => 'macOS Installer (Apple Silicon)', 'category' => 'installer', 'os' => 'macos', 'platformKey' => 'macos', 'arch' => 'arm64', 'format' => '.dmg', 'extensions' => ['.dmg']],
        ['slot' => 'mac_pkg', 'label' => 'macOS Package Installer (Universal)', 'category' => 'installer', 'os' => 'macos', 'platformKey' => 'macos', 'arch' => 'universal', 'format' => '.pkg', 'extensions' => ['.pkg']],
        ['slot' => 'mac_zip', 'label' => 'macOS App ZIP (Intel x64)', 'category' => 'portable_zip', 'os' => 'macos', 'platformKey' => 'macos', 'arch' => 'x64', 'format' => '.zip', 'extensions' => ['.zip']],
        ['slot' => 'mac_zip_arm64', 'label' => 'macOS App ZIP (Apple Silicon)', 'category' => 'portable_zip', 'os' => 'macos', 'platformKey' => 'macos', 'arch' => 'arm64', 'format' => '.zip', 'extensions' => ['.zip']],
        ['slot' => 'php_cli_zip', 'label' => 'PHP 8.2+ Standalone CLI Engine', 'category' => 'php_cli', 'os' => 'php', 'platformKey' => 'php_cli', 'arch' => 'any', 'format' => 'CLI .zip', 'extensions' => ['.zip']],
        ['slot' => 'source_code_zip', 'label' => 'Full Developer Source Code Archive', 'category' => 'developer_source', 'os' => 'source', 'platformKey' => 'source_code', 'arch' => 'any', 'format' => 'Source .zip', 'extensions' => ['.zip']],
    ];
}

/** @return array<string, list<string>> */
function ajk_release_slot_extensions(): array
{
    $map = [];
    foreach (ajk_release_slot_specs() as $s) {
        $map[(string) $s['slot']] = (array) $s['extensions'];
    }
    return $map;
}

function ajk_release_slot_platform(string $slot): string
{
    $norm = strtolower(trim($slot));
    foreach (ajk_release_slot_specs() as $s) {
        if ($s['slot'] === $norm) return (string) $s['platformKey'];
    }
    if ($norm === 'setup' || $norm === 'portable' || str_starts_with($norm, 'windows')) return 'windows';
    if (str_starts_with($norm, 'linux')) return 'linux';
    if (str_starts_with($norm, 'mac')) return 'macos';
    if (str_contains($norm, 'php_cli')) return 'php_cli';
    return 'source_code';
}

function ajk_is_desktop_binary_slot(string $slot): bool
{
    $norm = strtolower(trim($slot));
    return $norm === 'setup' || $norm === 'portable' || str_starts_with($norm, 'windows_') || str_starts_with($norm, 'linux_') || str_starts_with($norm, 'mac_');
}

function ajk_validate_desktop_zip_file(string $tmpPath): ?string
{
    if (!class_exists('ZipArchive')) {
        return null;
    }
    $zip = new ZipArchive();
    if ($zip->open($tmpPath) !== true) {
        return 'Invalid or corrupted ZIP archive.';
    }
    if ($zip->numFiles === 0) {
        $zip->close();
        return 'ZIP archive is empty.';
    }
    $hasDesktopMarkers = false;
    $hasPhpCliMarkers = false;
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $entry = strtolower(str_replace('\\', '/', (string) $zip->getNameIndex($i)));
        if (
            str_ends_with($entry, '.exe') ||
            str_contains($entry, 'resources/app.asar') ||
            str_contains($entry, 'contents/macos/') ||
            str_contains($entry, '.app/') ||
            str_ends_with($entry, '/ajk codedoctor ai') ||
            str_ends_with($entry, '/ajk-codedoctor-ai') ||
            str_contains($entry, 'libffmpeg.so') ||
            str_contains($entry, 'chrome_100_percent.pak') ||
            str_contains($entry, 'readme-windows.txt') ||
            str_contains($entry, 'readme-linux.txt') ||
            str_contains($entry, 'readme-macos.txt')
        ) {
            $hasDesktopMarkers = true;
        }
        if (
            $entry === 'cli.php' ||
            str_ends_with($entry, '/cli.php') ||
            str_ends_with($entry, '/router.php') ||
            str_contains($entry, 'app/scanners/') ||
            str_contains($entry, 'server/saas/') ||
            $entry === 'package.json'
        ) {
            $hasPhpCliMarkers = true;
        }
    }
    $zip->close();
    if ($hasPhpCliMarkers && !$hasDesktopMarkers) {
        return 'Uploaded ZIP appears to be a PHP CLI or source code archive rather than a compiled desktop application distribution.';
    }
    if (!$hasDesktopMarkers) {
        return 'Uploaded desktop ZIP does not contain recognizable compiled Electron/desktop runtime files.';
    }
    return null;
}

/** @return array<string, mixed> */
function ajk_format_release_row(array $r): array
{
    $relDir = AJK_STORAGE_DIR . '/releases';
    $setupStorage = (string) ($r['setup_storage_name'] ?? '');
    $portableStorage = (string) ($r['portable_storage_name'] ?? '');
    $setupPath = $setupStorage !== '' ? $relDir . '/' . basename($setupStorage) : '';
    $portablePath = $portableStorage !== '' ? $relDir . '/' . basename($portableStorage) : '';

    $rawArtifacts = json_decode((string) ($r['artifacts_json'] ?? '{}'), true);
    if (!is_array($rawArtifacts)) $rawArtifacts = [];
    $artifacts = [];
    foreach ($rawArtifacts as $slot => $entry) {
        if (!is_array($entry)) continue;
        $storage = (string) ($entry['storage_name'] ?? '');
        $path = $storage !== '' ? $relDir . '/' . basename($storage) : '';
        $exists = $path !== '' && is_file($path) && (int) @filesize($path) > 0;
        $enabled = !array_key_exists('enabled', $entry) || $entry['enabled'] !== false;
        $artifacts[(string) $slot] = [
            'slot' => (string) ($entry['slot'] ?? $slot),
            'file_name' => (string) ($entry['file_name'] ?? ''),
            'sha256' => (string) ($entry['sha256'] ?? ''),
            'size_bytes' => (int) ($entry['size_bytes'] ?? ($exists ? (int) @filesize($path) : 0)),
            'enabled' => $enabled,
            'available' => $enabled && $exists,
            'uploaded_at' => (string) ($entry['uploaded_at'] ?? ($r['updated_at'] ?? $r['created_at'] ?? ajk_now())),
        ];
    }

    return [
        'id' => (string) $r['id'],
        'version' => (string) $r['version'],
        'title' => (string) $r['title'],
        'notes' => (string) ($r['notes'] ?? ''),
        'channel' => (string) ($r['channel'] ?? 'stable'),
        'architecture' => (string) ($r['architecture'] ?? 'x64'),
        'min_os' => (string) ($r['min_os'] ?? 'Windows 10 / 11, Linux x64, macOS 12+'),
        'os_platform' => (string) ($r['os_platform'] ?? 'cross-platform'),
        'setup_file_name' => (string) ($r['setup_file_name'] ?? ''),
        'setup_sha256' => (string) ($r['setup_sha256'] ?? ''),
        'setup_size_bytes' => (int) ($r['setup_size_bytes'] ?? 0),
        'setup_available' => $setupPath !== '' && is_file($setupPath) && (int) @filesize($setupPath) > 0,
        'portable_file_name' => (string) ($r['portable_file_name'] ?? ''),
        'portable_sha256' => (string) ($r['portable_sha256'] ?? ''),
        'portable_size_bytes' => (int) ($r['portable_size_bytes'] ?? 0),
        'portable_available' => $portablePath !== '' && is_file($portablePath) && (int) @filesize($portablePath) > 0,
        'artifacts' => empty($artifacts) ? new stdClass() : $artifacts,
        'access_level' => (string) ($r['access_level'] ?? 'public'),
        'min_plan_slug' => !empty($r['min_plan_slug']) ? (string) $r['min_plan_slug'] : null,
        'is_latest' => !empty($r['is_latest']),
        'published' => !empty($r['published']),
        'archived' => !empty($r['archived']),
        'release_date' => (string) ($r['updated_at'] ?? $r['created_at'] ?? ajk_now()),
        'created_at' => (string) ($r['created_at'] ?? ajk_now()),
        'updated_at' => (string) ($r['updated_at'] ?? $r['created_at'] ?? ajk_now()),
    ];
}

function ajk_release_download_rate_check(): void
{
    $tmpDir = AJK_STORAGE_DIR . '/tmp';
    if (!is_dir($tmpDir)) @mkdir($tmpDir, 0750, true);
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $bucketFile = $tmpDir . '/dl_rl_' . hash('sha256', $ip) . '.json';
    $now = time();
    $window = 900;
    $limit = 60;
    $hits = [];
    if (is_file($bucketFile)) {
        $raw = @file_get_contents($bucketFile);
        $decoded = $raw !== false ? json_decode($raw, true) : null;
        if (is_array($decoded)) {
            $hits = array_values(array_filter($decoded, static fn ($ts) => is_int($ts) && ($now - $ts) < $window));
        }
    }
    if (count($hits) >= $limit) {
        ajk_json(['error' => 'Download rate limit exceeded. Please wait before downloading again.'], 429);
    }
    $hits[] = $now;
    @file_put_contents($bucketFile, json_encode($hits), LOCK_EX);
}

/** @return array{allowed:bool,status_code:int,error:?string} */
function ajk_evaluate_release_access(array $rel, ?string $userId, string $slot): array
{
    $sys = ajk_system_settings();
    if (empty($sys['downloads_enabled'])) {
        return ['allowed' => false, 'status_code' => 403, 'error' => 'Software downloads are disabled by the administrator.'];
    }
    $user = $userId ? ajk_query_one('SELECT * FROM users WHERE id = ? LIMIT 1', [$userId]) : null;
    if ($user) {
        if (($user['status'] ?? '') !== 'active' || !empty($user['deleted_at'])) {
            return ['allowed' => false, 'status_code' => 403, 'error' => 'Account is suspended or inactive.'];
        }
        $ov = json_decode((string) ($user['quota_overrides_json'] ?? '{}'), true);
        $ovr = is_array($ov) ? (string) ($ov['download_access_override'] ?? 'default') : 'default';
        if ($ovr === 'revoked') {
            return ['allowed' => false, 'status_code' => 403, 'error' => 'Download access has been revoked for this account by an administrator.'];
        }
    }

    $access = (string) ($rel['access_level'] ?? 'public');
    if ($access === 'login' && !$user) {
        return ['allowed' => false, 'status_code' => 401, 'error' => 'Sign in required to download this software release.'];
    }
    if ($access === 'subscription') {
        if (!$user) {
            return ['allowed' => false, 'status_code' => 401, 'error' => 'Sign in and active package purchase required for this download.'];
        }
        $ent = ajk_user_entitlements((string) $user['id']);
        if (($ent['download_access_override'] ?? 'default') === 'granted') {
            return ['allowed' => true, 'status_code' => 200, 'error' => null];
        }
        $plan = (array) ($ent['plan'] ?? []);
        $sub = $ent['subscription'] ?? null;
        if (!$sub || !in_array((string) ($sub['status'] ?? ''), ['active', 'trialing', 'trial'], true) || !empty($plan['is_free'])) {
            return ['allowed' => false, 'status_code' => 403, 'error' => 'An active paid package or subscription is required to download this release.'];
        }
        if (array_key_exists('download_access_enabled', $plan) && empty($plan['download_access_enabled'])) {
            return ['allowed' => false, 'status_code' => 403, 'error' => 'Your "' . (string) $plan['name'] . '" package does not include binary downloads.'];
        }
        $allowedPlatforms = (array) ($plan['allowed_platforms'] ?? ['*']);
        $slotPlatform = ajk_release_slot_platform($slot);
        if (!empty($allowedPlatforms) && !in_array('*', $allowedPlatforms, true) && !in_array($slotPlatform, $allowedPlatforms, true)) {
            return ['allowed' => false, 'status_code' => 403, 'error' => 'Your "' . (string) $plan['name'] . "\" package does not include {$slotPlatform} downloads."];
        }
        $maxVer = trim((string) ($plan['max_release_version'] ?? ''));
        if ($maxVer !== '' && version_compare(ltrim((string) $rel['version'], 'vV'), ltrim($maxVer, 'vV'), '>')) {
            return ['allowed' => false, 'status_code' => 403, 'error' => 'Your "' . (string) $plan['name'] . "\" package permits releases up to v{$maxVer}."];
        }
        $minSlug = (string) ($rel['min_plan_slug'] ?? '');
        if ($minSlug !== '' && ($plan['slug'] ?? '') !== $minSlug) {
            $reqPlan = ajk_query_one('SELECT sort_order, name FROM plans WHERE slug = ? LIMIT 1', [$minSlug]);
            if ($reqPlan && (int) ($plan['sort_order'] ?? 0) < (int) ($reqPlan['sort_order'] ?? 0)) {
                return ['allowed' => false, 'status_code' => 403, 'error' => 'Minimum package "' . (string) $reqPlan['name'] . '" is required for this release.'];
            }
        }
    }
    return ['allowed' => true, 'status_code' => 200, 'error' => null];
}

function ajk_enforce_release_access(array $rel, ?array $user, string $artifactLabel, string $slot = ''): void
{
    $effSlot = $slot !== '' ? $slot : $artifactLabel;
    $eval = ajk_evaluate_release_access($rel, $user ? (string) $user['id'] : null, $effSlot);
    if (!$eval['allowed']) {
        $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
        ajk_exec(
            'INSERT INTO software_download_logs (id, release_id, artifact_type, user_id, ip_address, client_type, os_platform, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [ajk_id('dlog'), (string) $rel['id'], $artifactLabel, $user ? (string) $user['id'] : null, $ip, 'web', ajk_release_slot_platform($effSlot), 'failed', (string) ($eval['error'] ?? 'Access denied'), ajk_now()]
        );
        ajk_json(['error' => $eval['error'] ?? 'Download access denied.'], (int) $eval['status_code']);
    }
}

/** @return array<string, mixed> */
function ajk_ext_confirm_payment_and_activate(string $paymentId, string $actorId, string $externalRef = ''): array
{
    $pay = ajk_query_one('SELECT * FROM payments WHERE id = ? LIMIT 1', [$paymentId]);
    if (!$pay) {
        throw new RuntimeException('Payment not found.');
    }
    $now = ajk_now();
    if (($pay['status'] ?? '') === 'succeeded' && !empty($pay['subscription_id'])) {
        return $pay;
    }

    $plan = ajk_query_one('SELECT * FROM plans WHERE id = ? LIMIT 1', [(string) $pay['plan_id']]);
    $dur = ajk_query_one('SELECT * FROM billing_durations WHERE id = ? LIMIT 1', [(string) $pay['duration_id']]);
    $months = $dur ? max(0, (int) ($dur['months'] ?? 0)) : 1;
    $isLifetime = !empty($plan['is_free']) || (($plan['purchase_kind'] ?? 'subscription') === 'one_time') || $months <= 0;
    $exp = $isLifetime ? null : gmdate('Y-m-d\TH:i:s.000\Z', strtotime("+{$months} months"));
    $autoRenew = (!$isLifetime && $months > 0) ? 1 : 0;

    ajk_exec("UPDATE subscriptions SET status = 'replaced', updated_at = ? WHERE user_id = ? AND status IN ('active','trialing','trial')", [$now, (string) $pay['user_id']]);
    $subId = ajk_id('sub');
    ajk_exec(
        'INSERT INTO subscriptions (id, user_id, plan_id, duration_id, status, started_at, expires_at, auto_renew, cancel_at_period_end, price_paid_cents, currency, notes, entitlements_snapshot_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)',
        [
            $subId,
            (string) $pay['user_id'],
            (string) $pay['plan_id'],
            (string) $pay['duration_id'],
            'active',
            $now,
            $exp,
            $autoRenew,
            (int) $pay['final_amount_cents'],
            (string) ($pay['currency'] ?? 'USD'),
            $isLifetime ? 'Activated (Lifetime / One-Time Purchase)' : 'Activated on verified payment',
            '{}',
            $now,
            $now,
        ]
    );

    $extRefVal = $externalRef !== '' ? $externalRef : ((string) ($pay['external_ref'] ?? 'confirmed'));
    ajk_exec(
        "UPDATE payments SET status = 'succeeded', subscription_id = ?, external_ref = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
        [$subId, $extRefVal, $actorId, $now, $paymentId]
    );

    $existingInv = ajk_query_one('SELECT id FROM invoices WHERE payment_id = ? LIMIT 1', [$paymentId]);
    if (!$existingInv) {
        $invNum = 'INV-' . gmdate('Ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        ajk_exec(
            'INSERT INTO invoices (id, invoice_number, user_id, payment_id, subscription_id, plan_name, duration_label, subtotal_cents, discount_cents, total_cents, currency, status, issued_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                ajk_id('inv'),
                $invNum,
                (string) $pay['user_id'],
                $paymentId,
                $subId,
                (string) ($plan['name'] ?? $pay['plan_id']),
                (string) ($dur['label'] ?? ($isLifetime ? 'Lifetime (One-Time)' : "{$months} mo")),
                (int) $pay['base_amount_cents'],
                (int) $pay['discount_amount_cents'],
                (int) $pay['final_amount_cents'],
                (string) ($pay['currency'] ?? 'USD'),
                'paid',
                $now,
            ]
        );
    }

    ajk_notify_user((string) $pay['user_id'], 'Payment Verified & Package Activated', 'Your package entitlement and downloads are now active.', 'billing');
    ajk_audit_log($actorId, 'confirm_payment', 'payment', $paymentId, ['subscription_id' => $subId, 'lifetime' => $isLifetime]);
    return ajk_query_one('SELECT * FROM payments WHERE id = ? LIMIT 1', [$paymentId]) ?: $pay;
}

/** @return array<string, mixed> */
function ajk_release_download_analytics(): array
{
    $total = (int) (ajk_query_one('SELECT COUNT(*) AS c FROM software_download_logs')['c'] ?? 0);
    $failed = (int) (ajk_query_one("SELECT COUNT(*) AS c FROM software_download_logs WHERE status = 'failed'")['c'] ?? 0);
    $byOs = ajk_query_all('SELECT os_platform, artifact_type, COUNT(*) AS download_count FROM software_download_logs GROUP BY os_platform, artifact_type ORDER BY download_count DESC');
    $byRel = ajk_query_all('SELECT r.version, r.title, COUNT(l.id) AS download_count FROM software_releases r LEFT JOIN software_download_logs l ON l.release_id = r.id GROUP BY r.id, r.version, r.title ORDER BY download_count DESC');
    return [
        'total_downloads' => $total,
        'failed_downloads' => $failed,
        'by_os' => $byOs,
        'by_release' => $byRel,
    ];
}


