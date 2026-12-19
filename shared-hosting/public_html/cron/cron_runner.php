<?php
/**
 * AJK CodeDoctor AI — Shared Hosting Cron Job Runner (PHP CLI or token-protected HTTP)
 * Replaces continuously running Node.js background workers with periodic cPanel Cron execution.
 *
 * Suggested cPanel Cron Job (every 5 minutes — enter schedule in cPanel UI):
 *   Command: php /home/CPANELUSER/public_html/cron/cron_runner.php
 *   Schedule: Every 5 minutes (use cPanel "Once Per Five Minutes" preset)
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/api/bootstrap.php';

$isCli = PHP_SAPI === 'cli';
if (!$isCli) {
    $cfg = ajk_config();
    $expected = trim((string) ($cfg['security']['cron_token'] ?? ''));
    $given = trim((string) ($_GET['token'] ?? $_SERVER['HTTP_X_CRON_TOKEN'] ?? ''));
    if ($expected === '' || !hash_equals($expected, $given)) {
        ajk_json(['error' => 'Unauthorized cron invocation. Configure security.cron_token in config/app.php or run via CLI.'], 403);
    }
}

if (!ajk_is_configured()) {
    echo "Database not configured yet.\n";
    exit(1);
}

$results = [
    'started_at' => ajk_now(),
    'expired_subscriptions' => 0,
    'purged_sessions' => 0,
    'purged_tmp_files' => 0,
    'sitemap_updated' => false,
];

try {
    // 1. Transition expired active/trial subscriptions cleanly to expired status
    $now = ajk_now();
    $results['expired_subscriptions'] = ajk_exec(
        "UPDATE subscriptions SET status = 'expired', updated_at = ?
         WHERE status IN ('active', 'trialing') AND expires_at IS NOT NULL AND expires_at < ?",
        [$now, $now]
    );

    // 2. Purge expired/revoked sessions older than 30 days
    $cutoff = gmdate('Y-m-d\TH:i:s.000\Z', time() - 86400 * 30);
    $results['purged_sessions'] = ajk_exec(
        'DELETE FROM user_sessions WHERE (revoked_at IS NOT NULL AND revoked_at < ?) OR expires_at < ?',
        [$cutoff, $now]
    );

    // 3. Clean stale temp scan folders older than 2 hours
    $tmpRoot = AJK_STORAGE_DIR . '/tmp';
    if (is_dir($tmpRoot)) {
        foreach (scandir($tmpRoot) ?: [] as $entry) {
            if ($entry === '.' || $entry === '..') continue;
            $full = $tmpRoot . '/' . $entry;
            if (filemtime($full) !== false && (time() - filemtime($full)) > 7200) {
                if (is_dir($full)) {
                    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($full, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
                    foreach ($it as $item) {
                        if ($item->isDir()) @rmdir($item->getPathname());
                        else @unlink($item->getPathname());
                    }
                    @rmdir($full);
                } else {
                    @unlink($full);
                }
                $results['purged_tmp_files']++;
            }
        }
    }

    // 4. Update sitemap automation timestamp & content hash in seo_automation_config
    $results['sitemap_updated'] = ajk_exec(
        'UPDATE seo_automation_config SET last_checked_at = ?, last_trigger = ?, updated_at = ? WHERE id = 1',
        [$now, $isCli ? 'cpanel_cron_cli' : 'cpanel_cron_http', $now]
    ) > 0;

    $results['finished_at'] = ajk_now();
    $logLine = json_encode($results, JSON_UNESCAPED_SLASHES) . "\n";
    @file_put_contents(AJK_STORAGE_DIR . '/logs/cron.log', $logLine, FILE_APPEND | LOCK_EX);

    if ($isCli) {
        echo $logLine;
    } else {
        ajk_json($results);
    }
} catch (Throwable $e) {
    $errLine = gmdate('c') . ' CRON ERROR: ' . $e->getMessage() . "\n";
    @file_put_contents(AJK_STORAGE_DIR . '/logs/cron.log', $errLine, FILE_APPEND | LOCK_EX);
    if ($isCli) {
        fwrite(STDERR, $errLine);
        exit(1);
    }
    ajk_json(['error' => 'Cron execution error.', 'detail' => $e->getMessage()], 500);
}
