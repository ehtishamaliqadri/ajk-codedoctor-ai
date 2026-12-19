<?php
/**
 * AJK CodeDoctor AI — Required PHP Extensions Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class PhpExtensionAnalyzer implements AnalyzerInterface
{
    private const EXTENSION_HINTS = [
        'pdo' => '/\bnew\s+PDO\b|\bPDO::/i',
        'mysqli' => '/\bmysqli_connect\b|\bnew\s+mysqli\b/i',
        'mbstring' => '/\bmb_[a-z_]+\s*\(/i',
        'openssl' => '/\bopenssl_[a-z_]+\s*\(/i',
        'curl' => '/\bcurl_init\s*\(/i',
        'zip' => '/\bZipArchive\b/i',
        'gd' => '/\bimagecreate(from)?/i',
        'json' => '/\bjson_(encode|decode)\s*\(/i',
    ];

    public function getName(): string
    {
        return 'PhpExtensionAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $required = [];

        $composerData = $projectContext['composer_data'] ?? null;
        if (is_array($composerData) && isset($composerData['require']) && is_array($composerData['require'])) {
            foreach ($composerData['require'] as $pkg => $ver) {
                if (str_starts_with((string) $pkg, 'ext-')) {
                    $required[substr((string) $pkg, 4)] = 'composer.json';
                }
            }
        }

        if (!empty($projectContext['is_laravel'])) {
            foreach (['ctype', 'curl', 'dom', 'fileinfo', 'filter', 'hash', 'mbstring', 'openssl', 'pcre', 'pdo', 'session', 'tokenizer', 'xml'] as $ext) {
                $required[$ext] = $required[$ext] ?? 'Laravel requirement';
            }
        }

        foreach (($projectContext['php_files'] ?? []) as $file) {
            $code = @file_get_contents((string) $file['path']);
            if (!is_string($code)) {
                continue;
            }
            foreach (self::EXTENSION_HINTS as $ext => $regex) {
                if (preg_match($regex, $code) === 1) {
                    $required[$ext] = $required[$ext] ?? (string) $file['relative_path'];
                }
            }
        }

        if (empty($required)) {
            $results[] = new ScanResult(
                'PHP-EXT-NONE',
                'PHP Extension Requirements',
                'PHP Extensions',
                ScanResult::STATUS_INFO,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No specialized PHP extension dependencies detected.',
                'Only core PHP runtime features were observed.',
                'No action required.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
            return $results;
        }

        $missingLocally = [];
        foreach ($required as $ext => $source) {
            if (!extension_loaded($ext)) {
                $missingLocally[$ext] = $source;
            }
        }

        if (!empty($missingLocally)) {
            foreach ($missingLocally as $ext => $source) {
                $results[] = new ScanResult(
                    'PHP-EXT-MISS',
                    sprintf('PHP Extension Missing on Local Host: ext-%s', $ext),
                    'PHP Extensions',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_MEDIUM,
                    'composer.json',
                    null,
                    sprintf('Extension `ext-%s` (inferred from %s) is not loaded in this local PHP runtime.', $ext, $source),
                    'Missing extensions cause runtime errors on target servers if not enabled in php.ini.',
                    sprintf('Verify `ext-%s` is enabled on your target hosting server (`php -m`).', $ext),
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }
        } else {
            $results[] = new ScanResult(
                'PHP-EXT-OK',
                'Required PHP Extensions Available Locally',
                'PHP Extensions',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                sprintf('All %d inferred PHP extension(s) (%s) are active on this machine.', count($required), implode(', ', array_keys($required))),
                'Also confirm these extensions are enabled on your target production hosting server.',
                'Include `ext-*` requirements in composer.json for deployment repeatability.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }
}
