<?php
/**
 * AJK CodeDoctor AI — Shared Hosting Configuration Template
 * Copy this file to config/app.php (or let /installation/ generate it) and enter
 * your cPanel MySQL/MariaDB database credentials and secret keys.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

declare(strict_types=1);

return [
    'app' => [
        'name' => 'AJK CodeDoctor AI',
        'version' => '0.1.0',
        'env' => 'production',
        'url' => 'https://yourdomain.example', // Update to your live HTTPS domain
        'debug' => false,
        'timezone' => 'UTC',
    ],

    // MySQL 8.0+ / MariaDB 10.6+ credentials created in cPanel -> MySQL Databases
    'db' => [
        'host' => 'localhost',
        'port' => 3306,
        'database' => 'cpaneluser_codedoctor',
        'username' => 'cpaneluser_dbuser',
        'password' => '',
        'charset' => 'utf8mb4',
    ],

    // Server-side cryptographic secrets (generate unique 64-char hex strings during install)
    'security' => [
        // Used to encrypt stored AI/SMTP/payment provider credentials with AES-256-GCM
        'encryption_key' => '',
        // Required token when invoking /cron/cron_runner.php via HTTP (leave empty to allow CLI only)
        'cron_token' => '',
        // Optional bootstrap passcode for initial admin claim (leave empty to claim in UI)
        'admin_passcode' => '',
        // Session bearer token TTL in seconds (7 days default)
        'session_ttl_seconds' => 604800,
    ],

    // Optional upload ceiling in MB (effective limit is always MIN(package, PHP ini, this value))
    'limits' => [
        'app_max_upload_mb' => 500,
        'max_crawl_pages' => 10,
        'request_timeout_seconds' => 12,
    ],

    // Optional SMTP defaults (can also be managed in Admin Panel -> Email Settings)
    'smtp' => [
        'enabled' => false,
        'host' => '',
        'port' => 587,
        'secure' => 'tls', // 'tls', 'ssl', or 'none'
        'username' => '',
        'password' => '',
        'from_email' => 'noreply@yourdomain.example',
        'from_name' => 'AJK CodeDoctor AI',
    ],

    // Optional external API keys (never exposed to browser; can also be configured in Admin Panel)
    'services' => [
        'gemini_api_key' => '',
        'pagespeed_api_key' => '',
    ],
];
