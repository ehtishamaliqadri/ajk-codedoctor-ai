<?php
/**
 * AJK CodeDoctor AI — Error Handling & Exception Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class ErrorAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'ErrorAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $phpFiles = $projectContext['php_files'] ?? [];

        foreach ($phpFiles as $file) {
            $code = @file_get_contents((string) $file['path']);
            if (!is_string($code)) {
                continue;
            }
            $rel = (string) $file['relative_path'];

            if (preg_match('/catch\s*\([^)]+\)\s*\{\s*\}/s', $code, $m, PREG_OFFSET_CAPTURE) === 1) {
                $line = substr_count(substr($code, 0, (int) $m[0][1]), "\n") + 1;
                $results[] = new ScanResult(
                    'ERR-EMPTY-CATCH',
                    'Empty Catch Block Swallowing Exceptions',
                    'Error Handling',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_MEDIUM,
                    $rel,
                    $line,
                    'An exception `catch` block is completely empty.',
                    'Silently swallowing exceptions hides failures and makes production incidents extremely hard to diagnose.',
                    'Log the exception or rethrow a domain-appropriate error.',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }

            if (preg_match('/ini_set\s*\(\s*[\'"]display_errors[\'"]\s*,\s*[\'"]?(?:1|on|true)[\'"]?\s*\)/i', $code, $m, PREG_OFFSET_CAPTURE) === 1) {
                $line = substr_count(substr($code, 0, (int) $m[0][1]), "\n") + 1;
                $results[] = new ScanResult(
                    'ERR-DISP-ERR',
                    'Runtime display_errors Enabled in Code',
                    'Error Handling',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_HIGH,
                    $rel,
                    $line,
                    '`display_errors` is forced on inside PHP source code.',
                    'Displaying raw PHP errors to end users leaks file paths, SQL errors, and server configuration.',
                    'Log errors to files (`log_errors = On`) and disable `display_errors` in production.',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }
        }

        if (empty($results) && !empty($phpFiles)) {
            $results[] = new ScanResult(
                'ERR-OK',
                'Error Handling Audit',
                'Error Handling',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No empty catch blocks or forced `display_errors` statements detected.',
                'Basic error handling checks passed.',
                'No action required.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }
}
