<?php
/**
 * AJK CodeDoctor AI — Non-Destructive Browser Installer & Upgrade Detector
 * Safe for shared hosting: creates config/app.php, applies CREATE TABLE IF NOT EXISTS schema,
 * seeds default catalog with INSERT IGNORE, creates initial admin user, and locks itself.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

$root = dirname(__DIR__);
$lockFile = $root . '/storage/installed.lock';
$configFile = $root . '/config/app.php';
$schemaFile = __DIR__ . '/install_schema_mysql.sql';
$seedFile = __DIR__ . '/seed_data_mysql.sql';

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');

if (is_file($lockFile)) {
    echo '<!doctype html><html><head><meta charset="utf-8"><title>AJK CodeDoctor AI — Already Installed</title></head><body style="font-family:system-ui,sans-serif;max-width:640px;margin:4rem auto;padding:1.5rem"><h1>Already Installed</h1><p>AJK CodeDoctor AI is already installed and locked via <code>storage/installed.lock</code> to protect your production database.</p><p>Please delete or rename the <code>/installation/</code> folder in cPanel File Manager after verifying your site works.</p><p><a href="/">Open Website</a> · <a href="/admin/diagnostics.php">Hosting Diagnostics</a></p></body></html>';
    exit;
}

$isHttpsInstall = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $isHttpsInstall,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}
if (empty($_SESSION['ajk_install_csrf']) || !is_string($_SESSION['ajk_install_csrf'])) {
    $_SESSION['ajk_install_csrf'] = bin2hex(random_bytes(32));
}

function ajk_split_sql_statements(string $sql): array
{
    $statements = [];
    $buffer = '';
    $len = strlen($sql);
    $inSingle = false;
    $inDouble = false;
    $inBacktick = false;
    $inLineComment = false;
    $inBlockComment = false;

    for ($i = 0; $i < $len; $i++) {
        $ch = $sql[$i];
        $next = $i + 1 < $len ? $sql[$i + 1] : '';

        if ($inLineComment) {
            if ($ch === "\n") $inLineComment = false;
            continue;
        }
        if ($inBlockComment) {
            if ($ch === '*' && $next === '/') {
                $inBlockComment = false;
                $i++;
            }
            continue;
        }
        if (!$inSingle && !$inDouble && !$inBacktick) {
            if ($ch === '-' && $next === '-' && ($i + 2 >= $len || ctype_space($sql[$i + 2]))) {
                $inLineComment = true;
                $i++;
                continue;
            }
            if ($ch === '#') {
                $inLineComment = true;
                continue;
            }
            if ($ch === '/' && $next === '*') {
                $inBlockComment = true;
                $i++;
                continue;
            }
        }
        if ($ch === '\\' && ($inSingle || $inDouble)) {
            $buffer .= $ch;
            if ($i + 1 < $len) {
                $buffer .= $sql[$i + 1];
                $i++;
            }
            continue;
        }
        if ($ch === "'" && !$inDouble && !$inBacktick) $inSingle = !$inSingle;
        elseif ($ch === '"' && !$inSingle && !$inBacktick) $inDouble = !$inDouble;
        elseif ($ch === '`' && !$inSingle && !$inDouble) $inBacktick = !$inBacktick;

        if ($ch === ';' && !$inSingle && !$inDouble && !$inBacktick) {
            $trimmed = trim($buffer);
            if ($trimmed !== '') $statements[] = $trimmed;
            $buffer = '';
            continue;
        }
        $buffer .= $ch;
    }
    $trimmed = trim($buffer);
    if ($trimmed !== '') $statements[] = $trimmed;
    return $statements;
}

function ajk_exec_sql_file(PDO $pdo, string $path): int
{
    $sql = (string) file_get_contents($path);
    $count = 0;
    foreach (ajk_split_sql_statements($sql) as $stmt) {
        $pdo->exec($stmt);
        $count++;
    }
    return $count;
}

$msg = '';
$err = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $csrfSubmitted = (string) ($_POST['csrf_token'] ?? '');
    if (!hash_equals((string) $_SESSION['ajk_install_csrf'], $csrfSubmitted)) {
        http_response_code(403);
        $err = 'Invalid or expired installation token. Please refresh the page and try again.';
    } else {
        $dbHost = trim((string) ($_POST['db_host'] ?? 'localhost'));
        $dbPort = (int) ($_POST['db_port'] ?? 3306);
        $dbName = trim((string) ($_POST['db_name'] ?? ''));
        $dbUser = trim((string) ($_POST['db_user'] ?? ''));
        $dbPass = (string) ($_POST['db_pass'] ?? '');
        $appUrl = rtrim(trim((string) ($_POST['app_url'] ?? '')), '/');
        $adminEmail = strtolower(trim((string) ($_POST['admin_email'] ?? '')));
        $adminPass = (string) ($_POST['admin_pass'] ?? '');
        $upgradeFile = __DIR__ . '/upgrade_migrations_mysql.sql';

        $strongAdminPass = strlen($adminPass) >= 12
            && preg_match('/[A-Z]/', $adminPass) === 1
            && preg_match('/[a-z]/', $adminPass) === 1
            && preg_match('/\d/', $adminPass) === 1
            && preg_match('/[^A-Za-z0-9]/', $adminPass) === 1;

        if ($dbName === '' || $dbUser === '' || !filter_var($adminEmail, FILTER_VALIDATE_EMAIL) || !$strongAdminPass) {
            $err = 'Please fill database name, database user, valid admin email, and a strong admin password (12+ chars with uppercase, lowercase, digit, and symbol).';
        } else {
            try {
                $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $dbHost, $dbPort, $dbName);
                $pdo = new PDO($dsn, $dbUser, $dbPass, [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_EMULATE_PREPARES => false,
                ]);

                $existingTables = (int) $pdo->query("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()")->fetchColumn();
                if (is_file($schemaFile)) {
                    ajk_exec_sql_file($pdo, $schemaFile);
                }
                if ($existingTables === 0 && is_file($seedFile)) {
                    ajk_exec_sql_file($pdo, $seedFile);
                } elseif ($existingTables > 0 && is_file($upgradeFile)) {
                    ajk_exec_sql_file($pdo, $upgradeFile);
                }

                $adminExists = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin' AND deleted_at IS NULL")->fetchColumn();
                if ($adminExists === 0) {
                    $hash = password_hash($adminPass, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT);
                    $now = gmdate('Y-m-d\TH:i:s.000\Z');
                    $stmt = $pdo->prepare("INSERT INTO users (id, email, full_name, password_hash, password_salt, role, status, email_verified, verification_token_hash, reset_token_hash, failed_login_count, quota_overrides_json, notification_prefs_json, phone, company, admin_mfa_enabled, admin_mfa_secret_enc, last_login_ip, created_at, updated_at) VALUES (?, ?, 'Administrator', ?, '', 'admin', 'active', 1, '', '', 0, '{}', '{}', '', '', 0, '', '', ?, ?)");
                    $stmt->execute(['usr_' . bin2hex(random_bytes(8)), $adminEmail, $hash, $now, $now]);
                }

                $encKey = bin2hex(random_bytes(32));
                $cronToken = bin2hex(random_bytes(24));
                $cfgPhp = "<?php\ndeclare(strict_types=1);\nreturn " . var_export([
                    'app' => ['name' => 'AJK CodeDoctor AI', 'version' => '0.1.0', 'env' => 'production', 'url' => $appUrl ?: 'https://localhost', 'debug' => false, 'timezone' => 'UTC'],
                    'db' => ['host' => $dbHost, 'port' => $dbPort, 'database' => $dbName, 'username' => $dbUser, 'password' => $dbPass, 'charset' => 'utf8mb4'],
                    'security' => ['encryption_key' => $encKey, 'cron_token' => $cronToken, 'admin_passcode' => '', 'session_ttl_seconds' => 604800],
                    'limits' => ['app_max_upload_mb' => 500, 'max_crawl_pages' => 10, 'request_timeout_seconds' => 12],
                    'smtp' => ['enabled' => false, 'host' => '', 'port' => 587, 'secure' => 'tls', 'username' => '', 'password' => '', 'from_email' => 'noreply@' . (parse_url($appUrl, PHP_URL_HOST) ?: 'localhost'), 'from_name' => 'AJK CodeDoctor AI'],
                    'services' => ['gemini_api_key' => '', 'pagespeed_api_key' => ''],
                ], true) . ";\n";
                if (!is_dir($root . '/storage')) @mkdir($root . '/storage', 0750, true);
                file_put_contents($configFile, $cfgPhp);
                @chmod($configFile, 0600);
                file_put_contents($lockFile, gmdate('c') . "\n");
                $_SESSION['ajk_install_csrf'] = bin2hex(random_bytes(32));
                $msg = $existingTables > 0
                    ? 'Existing database detected and safely upgraded (no existing records overwritten).'
                    : 'Fresh installation completed! All MySQL tables and catalog seeds are ready.';
            } catch (Throwable $e) {
                $err = 'Installation failed: ' . $e->getMessage();
            }
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>AJK CodeDoctor AI — cPanel Installer</title>
  <style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:2rem;max-width:560px;margin:auto}form{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:1.5rem}label{display:block;font-size:.85rem;font-weight:600;margin-top:.75rem}input{width:100%;padding:.6rem;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;margin-top:.25rem}button{margin-top:1.25rem;width:100%;padding:.75rem;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:600;cursor:pointer}.ok{background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;padding:1rem;border-radius:8px}.err{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;padding:1rem;border-radius:8px;margin-bottom:1rem}</style>
</head>
<body>
  <h1>AJK CodeDoctor AI — cPanel Installer</h1>
  <p style="font-size:.9rem;color:#475569">Non-destructive MySQL/MariaDB setup. Never drops or truncates existing tables.</p>
  <?php if ($msg !== ''): ?>
    <div class="ok"><?= htmlspecialchars($msg, ENT_QUOTES, 'UTF-8') ?><br><br><a href="/">Open Website</a> · <a href="/admin/diagnostics.php">Run Hosting Diagnostics</a></div>
  <?php else: ?>
    <?php if ($err !== ''): ?><div class="err"><?= htmlspecialchars($err, ENT_QUOTES, 'UTF-8') ?></div><?php endif; ?>
    <form method="post">
      <input type="hidden" name="csrf_token" value="<?= htmlspecialchars((string) $_SESSION['ajk_install_csrf'], ENT_QUOTES, 'UTF-8') ?>">
      <label>Site HTTPS URL</label><input type="url" name="app_url" placeholder="https://yourdomain.com" required>
      <label>MySQL Host</label><input type="text" name="db_host" value="localhost" required>
      <label>MySQL Port</label><input type="number" name="db_port" value="3306" required>
      <label>MySQL Database Name</label><input type="text" name="db_name" placeholder="cpaneluser_codedoctor" required>
      <label>MySQL Username</label><input type="text" name="db_user" placeholder="cpaneluser_dbuser" required>
      <label>MySQL Password</label><input type="password" name="db_pass">
      <label>Initial Admin Email</label><input type="email" name="admin_email" required>
      <label>Initial Admin Password (min 12 chars, upper/lower/digit/symbol)</label><input type="password" name="admin_pass" minlength="12" required>
      <button type="submit">Install / Safely Upgrade Database</button>
    </form>
  <?php endif; ?>
</body>
</html>
