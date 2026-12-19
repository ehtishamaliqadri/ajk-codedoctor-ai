<?php
/**
 * AJK CodeDoctor AI — Admin-Protected Hosting Compatibility Diagnostic Page
 * Verifies PHP version, extensions, MySQL/MariaDB version, upload/memory/timeout limits,
 * writable directories, HTTPS, disk space, and cPanel Cron command guidance.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/api/bootstrap.php';

$isHttpsDiag = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $isHttpsDiag,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

// Protect diagnostics strictly behind authenticated administrator credentials
$authed = false;
$loginErr = '';
if (isset($_GET['logout'])) {
    $_SESSION = [];
    session_destroy();
    header('Location: diagnostics.php');
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['email'], $_POST['password'])) {
    if (ajk_is_configured()) {
        $email = strtolower(trim((string) $_POST['email']));
        $pass = (string) $_POST['password'];
        $user = ajk_query_one("SELECT * FROM users WHERE email = ? AND role = 'admin' AND deleted_at IS NULL LIMIT 1", [$email]);
        if ($user && ajk_verify_password($pass, (string) ($user['password_hash'] ?? ''))) {
            session_regenerate_id(true);
            $_SESSION['ajk_diag_admin_id'] = (string) $user['id'];
            $_SESSION['ajk_diag_admin_email'] = (string) $user['email'];
        } else {
            $loginErr = 'Invalid administrator credentials.';
        }
    } else {
        $loginErr = 'Database not configured yet. Complete /installation/ first.';
    }
}

$bearerAdmin = ajk_current_user();
if (($bearerAdmin && ($bearerAdmin['role'] ?? '') === 'admin') || !empty($_SESSION['ajk_diag_admin_id'])) {
    $authed = true;
}

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');

if (!$authed) {
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Admin Login — Hosting Diagnostics</title>';
    echo '<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}form{background:#1e293b;padding:2rem;border-radius:12px;width:100%;max-width:360px;box-sizing:border-box}input{width:100%;padding:.65rem;margin:.4rem 0 1rem;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#f8fafc;box-sizing:border-box}button{width:100%;padding:.7rem;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:600;cursor:pointer}.err{color:#fca5a5;font-size:.85rem;margin-bottom:.75rem}</style></head><body>';
    echo '<form method="post"><h2 style="margin-top:0">Hosting Diagnostics</h2><p style="font-size:.85rem;color:#94a3b8">Administrator sign-in required. Sensitive server details are never public.</p>';
    if ($loginErr !== '') echo '<div class="err">' . htmlspecialchars($loginErr, ENT_QUOTES) . '</div>';
    echo '<label>Admin Email</label><input type="email" name="email" required><label>Password</label><input type="password" name="password" required><button type="submit">Sign In</button></form></body></html>';
    exit;
}

$limits = ajk_hosting_limits();
$exts = ['pdo_mysql', 'pdo_sqlite', 'curl', 'zip', 'mbstring', 'openssl', 'json', 'dom', 'fileinfo', 'gd', 'intl'];
$mysqlVer = 'N/A';
$tableCount = 0;
try {
    $mysqlVer = (string) (ajk_db()->query('SELECT VERSION()')->fetchColumn() ?: 'unknown');
    $tableCount = (int) (ajk_db()->query('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()')->fetchColumn() ?: 0);
} catch (Throwable $e) {
    $mysqlVer = 'Error: ' . $e->getMessage();
}
$freeMb = function_exists('disk_free_space') ? round((float) @disk_free_space(AJK_ROOT) / 1048576, 1) : null;
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
$cronCmd = sprintf('php %s/cron/cron_runner.php', AJK_ROOT);
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>AJK CodeDoctor AI — Hosting Compatibility Diagnostics</title>
  <style>
    body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:2rem;max-width:960px;margin-inline:auto}
    h1{margin-top:0}.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:1.25rem;margin-bottom:1rem}
    table{width:100%;border-collapse:collapse;font-size:.9rem}td,th{padding:.5rem;border-bottom:1px solid #f1f5f9;text-align:left}
    .ok{color:#047857;font-weight:600}.warn{color:#b45309;font-weight:600}.bad{color:#b91c1c;font-weight:600}
    code{background:#f1f5f9;padding:.15rem .35rem;border-radius:4px;font-size:.85rem}
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center">
    <h1>Hosting Compatibility Diagnostics</h1>
    <a href="?logout=1" style="font-size:.85rem;color:#2563eb">Sign Out</a>
  </div>
  <p style="font-size:.9rem;color:#475569">AJK CodeDoctor AI — Developer By: Ehtisham Ali Qadri · © 2026 AJK CodeDoctor AI. All Rights Reserved.</p>

  <div class="card">
    <h3>PHP &amp; Server Limits</h3>
    <table>
      <tr><th>Setting</th><th>Current Value</th><th>Status</th></tr>
      <tr><td>PHP Version</td><td><?= htmlspecialchars(PHP_VERSION) ?></td><td class="<?= version_compare(PHP_VERSION, '8.2.0', '>=') ? 'ok' : 'bad' ?>"><?= version_compare(PHP_VERSION, '8.2.0', '>=') ? 'PASS' : 'NEEDS 8.2+' ?></td></tr>
      <tr><td>MySQL / MariaDB</td><td><?= htmlspecialchars($mysqlVer) ?> (<?= $tableCount ?> tables)</td><td class="<?= $tableCount >= 80 ? 'ok' : 'warn' ?>"><?= $tableCount >= 80 ? 'PASS' : 'CHECK SCHEMA' ?></td></tr>
      <tr><td>upload_max_filesize</td><td><?= htmlspecialchars((string) $limits['upload_max_filesize']) ?></td><td class="ok">DETECTED</td></tr>
      <tr><td>post_max_size</td><td><?= htmlspecialchars((string) $limits['post_max_size']) ?></td><td class="ok">DETECTED</td></tr>
      <tr><td>Effective Upload Ceiling</td><td><?= htmlspecialchars((string) $limits['server_max_upload_mb']) ?> MB</td><td class="<?= $limits['server_max_upload_mb'] >= 50 ? 'ok' : 'warn' ?>"><?= $limits['server_max_upload_mb'] >= 500 ? '500 MB READY' : 'HOSTING CAPPED' ?></td></tr>
      <tr><td>memory_limit</td><td><?= htmlspecialchars((string) $limits['memory_limit']) ?></td><td class="ok">DETECTED</td></tr>
      <tr><td>max_execution_time</td><td><?= (int) $limits['max_execution_time'] ?>s</td><td class="ok">DETECTED</td></tr>
      <tr><td>max_input_time</td><td><?= (int) $limits['max_input_time'] ?>s</td><td class="ok">DETECTED</td></tr>
      <tr><td>max_input_vars</td><td><?= (int) $limits['max_input_vars'] ?></td><td class="ok">DETECTED</td></tr>
      <tr><td>Disk Space Free</td><td><?= $freeMb !== null ? $freeMb . ' MB' : 'Unavailable' ?></td><td class="ok">DETECTED</td></tr>
      <tr><td>HTTPS / SSL</td><td><?= $https ? 'Active' : 'Not detected' ?></td><td class="<?= $https ? 'ok' : 'warn' ?>"><?= $https ? 'PASS' : 'ENABLE SSL' ?></td></tr>
      <tr><td>Session Cookie Secure</td><td><?= htmlspecialchars((string) ini_get('session.cookie_secure')) ?></td><td class="ok">DETECTED</td></tr>
      <tr><td>SMTP / mail()</td><td><?= function_exists('mail') ? 'PHP mail() present' : 'mail() disabled' ?></td><td class="warn">VERIFY SMTP</td></tr>
    </table>
  </div>

  <div class="card">
    <h3>Required &amp; Recommended PHP Extensions</h3>
    <table>
      <tr><th>Extension</th><th>Status</th></tr>
      <?php foreach ($exts as $ext): ?>
        <tr><td><code><?= htmlspecialchars($ext) ?></code></td><td class="<?= extension_loaded($ext) ? 'ok' : 'bad' ?>"><?= extension_loaded($ext) ? 'LOADED' : 'MISSING' ?></td></tr>
      <?php endforeach; ?>
    </table>
  </div>

  <div class="card">
    <h3>Directory Permissions</h3>
    <table>
      <?php foreach (['storage' => AJK_STORAGE_DIR, 'uploads' => AJK_UPLOADS_DIR, 'reports' => AJK_REPORTS_DIR] as $lbl => $dir): ?>
        <tr><td><code><?= htmlspecialchars($lbl) ?>/</code></td><td class="<?= (is_dir($dir) && is_writable($dir)) ? 'ok' : 'bad' ?>"><?= (is_dir($dir) && is_writable($dir)) ? 'WRITABLE' : 'NOT WRITABLE' ?></td></tr>
      <?php endforeach; ?>
    </table>
  </div>

  <div class="card">
    <h3>cPanel Cron Job Command (Every 5 Minutes)</h3>
    <p style="font-size:.85rem">Shared hosting does not run continuous Node.js workers. Add this command in <strong>cPanel → Cron Jobs</strong>:</p>
    <code>*/5 * * * * <?= htmlspecialchars($cronCmd) ?></code>
  </div>
</body>
</html>
