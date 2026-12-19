<?php
/**
 * AJK CodeDoctor AI — Deployment Readiness & Hosting Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class DeploymentAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'DeploymentAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $root = (string) $projectContext['root_path'];
        $isLaravel = !empty($projectContext['is_laravel']);

        // Entry point check
        $hasIndex = is_file($root . DIRECTORY_SEPARATOR . 'index.php')
            || is_file($root . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . 'index.php');

        $results[] = new ScanResult(
            'DEP-ENTRY',
            'Web Entry Point Detection',
            'Deployment Readiness',
            $hasIndex ? ScanResult::STATUS_PASS : ScanResult::STATUS_FAIL,
            $hasIndex ? ScanResult::SEVERITY_INFO : ScanResult::SEVERITY_CRITICAL,
            $isLaravel ? 'public/index.php' : 'index.php',
            null,
            $hasIndex
                ? 'Valid web entry point (`index.php` or `public/index.php`) found.'
                : 'No `index.php` or `public/index.php` entry point found.',
            'Apache, Nginx, and cPanel hosting require a valid front controller entry file; missing index files cause 403/404/500 responses.',
            $isLaravel ? 'Point domain document root to `public/` on cPanel/Apache/Nginx.' : 'Ensure `index.php` exists in your document root.',
            ScanResult::VERIFICATION_CONFIRMED,
            $this->getName()
        );

        // .htaccess check for Apache/cPanel
        $htaccessPath = $isLaravel
            ? $root . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . '.htaccess'
            : $root . DIRECTORY_SEPARATOR . '.htaccess';

        if (!is_file($htaccessPath)) {
            $results[] = new ScanResult(
                'DEP-HTACCESS',
                'Apache / cPanel .htaccess Rewrite Check',
                'Deployment Readiness',
                ScanResult::STATUS_INFO,
                ScanResult::SEVERITY_INFO,
                $isLaravel ? 'public/.htaccess' : '.htaccess',
                null,
                'No `.htaccess` file detected at expected web root (normal for Nginx/PHP-FPM).',
                'On Apache/cPanel shared hosting, missing `.htaccess` rewrite rules cause 404 errors on clean routes.',
                'If deploying to Apache/cPanel, include `.htaccess`; if deploying to Nginx, configure `try_files $uri $uri/ /index.php?$query_string;`.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        // Vendor directory awareness
        if (!empty($projectContext['has_composer_json']) && !is_dir($root . DIRECTORY_SEPARATOR . 'vendor')) {
            $results[] = new ScanResult(
                'DEP-VENDOR',
                'Vendor Dependencies Directory Missing Locally',
                'Deployment Readiness',
                ScanResult::STATUS_WARNING,
                ScanResult::SEVERITY_HIGH,
                'vendor/',
                null,
                '`composer.json` exists, but `vendor/` is absent in this project directory.',
                'Deploying to shared hosting/cPanel without running `composer install --no-dev --optimize-autoloader` causes immediate HTTP 500 fatal require errors.',
                'Run `composer install --no-dev --optimize-autoloader` before packaging for shared hosting, or run it on your VPS.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        // Explicit statement that remote server configuration cannot be verified locally
        $results[] = new ScanResult(
            'DEP-SERVER-SCOPE',
            'Remote Hosting Server Verification Boundary',
            'Deployment Readiness',
            ScanResult::STATUS_SKIPPED,
            ScanResult::SEVERITY_INFO,
            '.',
            null,
            'Live server settings (cPanel PHP selector, Nginx/Apache vhost, PHP-FPM pool, TLS certificates, live DB firewall) cannot be verified by local file inspection.',
            'AJK CodeDoctor AI inspects project-side readiness only and does not falsify remote server status.',
            'Verify PHP version, enabled extensions, document root, and file ownership directly in cPanel/VPS SSH.',
            ScanResult::VERIFICATION_UNVERIFIED,
            $this->getName()
        );

        return $results;
    }
}
