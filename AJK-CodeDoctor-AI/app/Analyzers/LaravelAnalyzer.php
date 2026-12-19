<?php
/**
 * AJK CodeDoctor AI — Laravel Project Structure & Deployment Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class LaravelAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'LaravelAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        if (empty($projectContext['is_laravel'])) {
            return [
                new ScanResult(
                    'LAR-SKIP',
                    'Laravel Framework Detection',
                    'Laravel Analysis',
                    ScanResult::STATUS_INFO,
                    ScanResult::SEVERITY_INFO,
                    '.',
                    null,
                    'Project identified as Core PHP / non-Laravel project.',
                    'Laravel-specific structure checks were skipped automatically.',
                    'No action required.',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                ),
            ];
        }

        $results = [];
        $root = (string) $projectContext['root_path'];
        $composerData = $projectContext['composer_data'] ?? [];
        $laravelVersion = is_array($composerData) ? ($composerData['require']['laravel/framework'] ?? 'Unknown') : 'Unknown';

        $results[] = new ScanResult(
            'LAR-DETECT',
            'Laravel Project Detected',
            'Laravel Analysis',
            ScanResult::STATUS_INFO,
            ScanResult::SEVERITY_INFO,
            'composer.json',
            null,
            sprintf('Laravel framework detected (constraint: %s).', (string) $laravelVersion),
            'Inspecting Laravel entry points, environment configuration, directories, and production readiness.',
            'Review Laravel findings below prior to deployment.',
            ScanResult::VERIFICATION_CONFIRMED,
            $this->getName()
        );

        // Public entry point check
        $publicIndex = $root . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . 'index.php';
        $results[] = new ScanResult(
            'LAR-PUB',
            'Laravel Public Entry Point',
            'Laravel Analysis',
            is_file($publicIndex) ? ScanResult::STATUS_PASS : ScanResult::STATUS_FAIL,
            is_file($publicIndex) ? ScanResult::SEVERITY_INFO : ScanResult::SEVERITY_CRITICAL,
            'public/index.php',
            null,
            is_file($publicIndex)
                ? '`public/index.php` entry point exists.'
                : 'Missing `public/index.php` entry point.',
            'Laravel web servers must point document root to `public/` so `.env` and `app/` stay outside web root.',
            is_file($publicIndex)
                ? 'Configure Apache/Nginx document root to point to `public/`.'
                : 'Restore `public/index.php` from standard Laravel skeleton.',
            ScanResult::VERIFICATION_CONFIRMED,
            $this->getName()
        );

        // Check bootstrap/app.php
        $bootstrapApp = $root . DIRECTORY_SEPARATOR . 'bootstrap' . DIRECTORY_SEPARATOR . 'app.php';
        if (!is_file($bootstrapApp)) {
            $results[] = new ScanResult(
                'LAR-BOOT',
                'Missing Laravel Bootstrap File',
                'Laravel Analysis',
                ScanResult::STATUS_FAIL,
                ScanResult::SEVERITY_HIGH,
                'bootstrap/app.php',
                null,
                '`bootstrap/app.php` was not found.',
                'Laravel cannot boot HTTP or Artisan kernels without `bootstrap/app.php`.',
                'Verify the `bootstrap/` directory is complete.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        // Check storage & bootstrap/cache existence and writability
        foreach (['storage', 'storage/logs', 'storage/framework', 'bootstrap/cache'] as $dir) {
            $full = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $dir);
            if (!is_dir($full)) {
                $results[] = new ScanResult(
                    'LAR-DIR-MISS',
                    'Missing Required Laravel Directory',
                    'Laravel Analysis',
                    ScanResult::STATUS_FAIL,
                    ScanResult::SEVERITY_HIGH,
                    $dir,
                    null,
                    sprintf('Required directory `%s` is missing.', $dir),
                    'Missing storage or bootstrap/cache directories commonly cause HTTP 500 errors on deployment.',
                    sprintf('Create `%s` and ensure PHP-FPM/Apache has write permission.', $dir),
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            } elseif (!is_writable($full)) {
                $results[] = new ScanResult(
                    'LAR-DIR-PERM',
                    'Laravel Directory Not Writable Locally',
                    'Laravel Analysis',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_HIGH,
                    $dir,
                    null,
                    sprintf('Directory `%s` is not writable in local inspection.', $dir),
                    'Laravel requires write permissions for logs, compiled Blade views, and cache files.',
                    sprintf('Ensure `%s` is writable by the web server user on hosting (avoid 777; use 775 with proper group).', $dir),
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }
        }

        // Check .env APP_KEY presence safely without revealing value
        $envPath = $root . DIRECTORY_SEPARATOR . '.env';
        if (is_file($envPath)) {
            $envContent = @file_get_contents($envPath);
            if (is_string($envContent)) {
                if (preg_match('/^APP_KEY=(.*)$/m', $envContent, $m) !== 1 || trim($m[1]) === '') {
                    $results[] = new ScanResult(
                        'LAR-APPKEY',
                        'Missing or Empty Laravel APP_KEY',
                        'Laravel Analysis',
                        ScanResult::STATUS_FAIL,
                        ScanResult::SEVERITY_CRITICAL,
                        '.env',
                        null,
                        'APP_KEY is missing or empty in `.env`.',
                        'Laravel requires a 32-byte application key for cookies, encrypted payloads, and sessions; missing APP_KEY triggers HTTP 500.',
                        'Run `php artisan key:generate` locally or set APP_KEY securely on your server.',
                        ScanResult::VERIFICATION_CONFIRMED,
                        $this->getName()
                    );
                }
            }
        }

        // Check routes folder (supports Laravel 10/11/12 layouts)
        $hasRoutes = is_dir($root . DIRECTORY_SEPARATOR . 'routes');
        if ($hasRoutes) {
            $results[] = new ScanResult(
                'LAR-ROUTES',
                'Laravel Routes Directory',
                'Laravel Analysis',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                'routes',
                null,
                'Routes directory found.',
                'Route definitions are present.',
                'Avoid closures inside routes if you plan to run `php artisan route:cache`.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }
}
