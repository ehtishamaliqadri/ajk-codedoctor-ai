<?php
/**
 * AJK CodeDoctor AI — Application Bootstrap & Offline-Capable Autoloader
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

$vendorAutoload = __DIR__ . DIRECTORY_SEPARATOR . 'vendor' . DIRECTORY_SEPARATOR . 'autoload.php';
if (is_file($vendorAutoload)) {
    require_once $vendorAutoload;
} else {
    spl_autoload_register(static function (string $class): void {
        $prefix = 'AjkCodeDoctor\\';
        if (!str_starts_with($class, $prefix)) {
            return;
        }
        $relative = substr($class, strlen($prefix));
        $file = __DIR__ . DIRECTORY_SEPARATOR . 'app' . DIRECTORY_SEPARATOR . str_replace('\\', DIRECTORY_SEPARATOR, $relative) . '.php';
        if (is_file($file)) {
            require_once $file;
        }
    });
}

use AjkCodeDoctor\Core\Config;
use AjkCodeDoctor\Core\RateLimiter;
use AjkCodeDoctor\Database\SqliteConnection;
use AjkCodeDoctor\Reports\ReportGenerator;
use AjkCodeDoctor\Scanner\FileScanner;
use AjkCodeDoctor\Scanner\ProjectScanner;
use AjkCodeDoctor\Scanner\ScanHistoryManager;
use AjkCodeDoctor\Scanner\ScanManager;

$config = new Config(__DIR__ . DIRECTORY_SEPARATOR . 'config');

$db = new SqliteConnection(
    (string) $config->get('database.path'),
    (string) $config->get('database.schema_path')
);

$historyManager = new ScanHistoryManager($db);
$reportGenerator = new ReportGenerator();
$projectScanner = new ProjectScanner(new FileScanner(), $config);
$scanManager = new ScanManager($projectScanner, $historyManager, $reportGenerator, $config);
$rateLimiter = new RateLimiter(
    (string) $config->get('app.temp_path'),
    (int) $config->get('security.rate_limit_requests_per_minute', 60)
);

return [
    'config' => $config,
    'db' => $db,
    'history' => $historyManager,
    'reports' => $reportGenerator,
    'scanner' => $scanManager,
    'rate_limiter' => $rateLimiter,
];
