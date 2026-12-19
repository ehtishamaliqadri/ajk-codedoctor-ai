<?php
/**
 * AJK CodeDoctor AI — PHP Version & Deprecated Feature Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class PhpVersionAnalyzer implements AnalyzerInterface
{
    private const DEPRECATED_PATTERNS = [
        '/\bmysql_connect\s*\(/i' => 'Removed `mysql_*` extension function',
        '/\bmysql_query\s*\(/i' => 'Removed `mysql_*` extension function',
        '/\bereg\s*\(/i' => 'Removed `ereg()` regex function',
        '/\bsplit\s*\(/i' => 'Removed `split()` function',
        '/\bcreate_function\s*\(/i' => 'Removed `create_function()` dynamic code helper',
        '/\beach\s*\(/i' => 'Removed `each()` array iteration function',
        '/\bmcrypt_encrypt\s*\(/i' => 'Removed `mcrypt_*` cryptography extension',
        '/\$\{([a-zA-Z_]\w*)\}/' => 'Deprecated `${var}` string interpolation in PHP 8.2+',
        '/#\[AllowDynamicProperties\]/' => 'Dynamic property compatibility attribute noted',
    ];

    public function getName(): string
    {
        return 'PhpVersionAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $composerData = $projectContext['composer_data'] ?? null;

        if (is_array($composerData) && isset($composerData['require']['php'])) {
            $constraint = (string) $composerData['require']['php'];
            $isOld = preg_match('/\b(5\.|7\.[0-4]|8\.0|8\.1)\b/', $constraint) === 1 && !str_contains($constraint, '8.2');
            $results[] = new ScanResult(
                'PHP-VER-001',
                'Composer PHP Version Constraint',
                'PHP Compatibility',
                $isOld ? ScanResult::STATUS_WARNING : ScanResult::STATUS_PASS,
                $isOld ? ScanResult::SEVERITY_MEDIUM : ScanResult::SEVERITY_INFO,
                'composer.json',
                null,
                sprintf('Declared PHP constraint: `%s`.', $constraint),
                $isOld
                    ? 'The declared constraint targets PHP versions that have reached or are approaching End-of-Life.'
                    : 'The declared PHP constraint supports modern supported PHP 8.2+ runtimes.',
                $isOld ? 'Upgrade project constraint and test under PHP 8.2 or 8.3.' : 'No action required.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        } else {
            $results[] = new ScanResult(
                'PHP-VER-002',
                'PHP Version Constraint Declaration',
                'PHP Compatibility',
                ScanResult::STATUS_INFO,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No `composer.json` PHP constraint found; scanning code against PHP 8.2+ compatibility rules.',
                'Core PHP projects without Composer do not declare a formal PHP constraint.',
                'Document your target PHP version in README.md or add composer.json.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        $deprecatedHits = 0;
        foreach (($projectContext['php_files'] ?? []) as $file) {
            $code = @file_get_contents((string) $file['path']);
            if (!is_string($code)) {
                continue;
            }
            $lines = explode("\n", $code);
            foreach ($lines as $idx => $lineText) {
                foreach (self::DEPRECATED_PATTERNS as $regex => $desc) {
                    if (preg_match($regex, $lineText) === 1) {
                        $deprecatedHits++;
                        $results[] = new ScanResult(
                            'PHP-VER-DEP',
                            'Deprecated or Removed PHP Feature',
                            'PHP Compatibility',
                            ScanResult::STATUS_FAIL,
                            ScanResult::SEVERITY_HIGH,
                            (string) $file['relative_path'],
                            $idx + 1,
                            $desc . ' detected.',
                            'Removed or deprecated functions fail on modern PHP 8.x runtimes.',
                            'Migrate to supported PHP 8.2+ equivalents (e.g., PDO, preg_match, random_bytes, openssl, or {$var}).',
                            ScanResult::VERIFICATION_CONFIRMED,
                            $this->getName()
                        );
                    }
                }
            }
        }

        if ($deprecatedHits === 0 && !empty($projectContext['php_files'])) {
            $results[] = new ScanResult(
                'PHP-VER-CLEAN',
                'Deprecated PHP Feature Check',
                'PHP Compatibility',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No removed or deprecated legacy PHP calls matched.',
                'Scanned PHP source files do not use legacy mysql_*, ereg, create_function, or mcrypt calls.',
                'No action required.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }
}
