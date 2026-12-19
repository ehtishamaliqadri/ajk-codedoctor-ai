<?php
/**
 * AJK CodeDoctor AI — Safe Environment (.env) Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 *
 * SECURITY RULE: Never expose or store secret values from .env files.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class EnvironmentAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'EnvironmentAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $root = (string) $projectContext['root_path'];
        $envFile = $root . DIRECTORY_SEPARATOR . '.env';
        $envExample = $root . DIRECTORY_SEPARATOR . '.env.example';
        $isLaravel = !empty($projectContext['is_laravel']);

        if (!is_file($envFile)) {
            $results[] = new ScanResult(
                'ENV-MISS',
                'Environment File (.env) Not Found',
                'Environment Configuration',
                $isLaravel ? ScanResult::STATUS_WARNING : ScanResult::STATUS_INFO,
                $isLaravel ? ScanResult::SEVERITY_MEDIUM : ScanResult::SEVERITY_INFO,
                '.env',
                null,
                '`.env` file is not present in project root.',
                $isLaravel
                    ? 'Laravel relies on `.env` or server environment variables for APP_KEY and database settings.'
                    : 'Project may use PHP config files or server-level environment variables.',
                is_file($envExample) ? 'Copy `.env.example` to `.env` locally and set required secrets without committing `.env`.' : 'Ensure required environment variables are configured on your host.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
            return $results;
        }

        $raw = @file_get_contents($envFile);
        if (!is_string($raw)) {
            return $results;
        }

        $vars = $this->parseEnvKeysSafely($raw);

        // Check APP_DEBUG in production
        $appEnv = strtolower((string) ($vars['APP_ENV'] ?? ''));
        $appDebug = strtolower((string) ($vars['APP_DEBUG'] ?? ''));
        if ($appEnv === 'production' && ($appDebug === 'true' || $appDebug === '1')) {
            $results[] = new ScanResult(
                'ENV-DEBUG-PROD',
                'Debug Mode Enabled in Production',
                'Environment Configuration',
                ScanResult::STATUS_FAIL,
                ScanResult::SEVERITY_CRITICAL,
                '.env',
                null,
                'APP_DEBUG is enabled while APP_ENV is set to production.',
                'Leaving APP_DEBUG=true in production exposes stack traces, environment variables, and internal paths to visitors.',
                'Set `APP_DEBUG=false` for production deployments.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        } elseif ($appDebug === 'true' || $appDebug === '1') {
            $results[] = new ScanResult(
                'ENV-DEBUG-ON',
                'APP_DEBUG Enabled',
                'Environment Configuration',
                ScanResult::STATUS_WARNING,
                ScanResult::SEVERITY_MEDIUM,
                '.env',
                null,
                'APP_DEBUG is enabled (acceptable locally, dangerous in production).',
                'Remember to switch APP_DEBUG=false before uploading `.env` to live hosting.',
                'Disable APP_DEBUG in production environments.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        // Compare .env.example keys against .env
        if (is_file($envExample)) {
            $exRaw = @file_get_contents($envExample);
            if (is_string($exRaw)) {
                $exVars = $this->parseEnvKeysSafely($exRaw);
                $missingKeys = array_diff(array_keys($exVars), array_keys($vars));
                if (!empty($missingKeys)) {
                    $results[] = new ScanResult(
                        'ENV-KEYS-DIFF',
                        'Missing Keys Declared in .env.example',
                        'Environment Configuration',
                        ScanResult::STATUS_WARNING,
                        ScanResult::SEVERITY_MEDIUM,
                        '.env',
                        null,
                        'Keys present in `.env.example` but missing in `.env`: ' . implode(', ', $missingKeys),
                        'Missing configuration variables may trigger null config errors at runtime.',
                        'Define these keys in `.env` (values redacted by scanner policy).',
                        ScanResult::VERIFICATION_CONFIRMED,
                        $this->getName()
                    );
                }
            }
        }

        // Check if .env is inside public/
        if (is_file($root . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . '.env')) {
            $results[] = new ScanResult(
                'ENV-PUBLIC',
                'Sensitive .env File Inside Public Directory',
                'Environment Configuration',
                ScanResult::STATUS_FAIL,
                ScanResult::SEVERITY_CRITICAL,
                'public/.env',
                null,
                '`.env` file exists inside `public/` web root.',
                'Files in `public/` can be downloaded directly by anyone over HTTP, exposing all database passwords and keys.',
                'Delete `public/.env` immediately, keep `.env` outside web root, and rotate all exposed credentials.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        if (empty($results)) {
            $results[] = new ScanResult(
                'ENV-OK',
                'Environment Configuration Inspection',
                'Environment Configuration',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.env',
                null,
                sprintf('Inspected %d environment key(s) safely without exposing secret values.', count($vars)),
                'Secret values are never stored or included in reports.',
                'Ensure `.env` is excluded from Git via `.gitignore`.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }

    /**
     * @return array<string, string>
     */
    private function parseEnvKeysSafely(string $content): array
    {
        $parsed = [];
        foreach (explode("\n", $content) as $line) {
            $trim = trim($line);
            if ($trim === '' || str_starts_with($trim, '#')) {
                continue;
            }
            $pos = strpos($trim, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($trim, 0, $pos));
            $val = trim(substr($trim, $pos + 1), " \t\n\r\0\x0B\"'");
            if ($key !== '') {
                // Store only non-secret flags like APP_ENV/APP_DEBUG; redact everything else in memory
                $parsed[$key] = in_array($key, ['APP_ENV', 'APP_DEBUG', 'DB_CONNECTION'], true) ? $val : '[REDACTED]';
            }
        }
        return $parsed;
    }
}
