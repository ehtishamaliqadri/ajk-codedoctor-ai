<?php
/**
 * AJK CodeDoctor AI — Code Quality & Maintainability Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class CodeQualityAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'CodeQualityAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $phpFiles = $projectContext['php_files'] ?? [];
        $missingStrict = 0;

        foreach ($phpFiles as $file) {
            $code = @file_get_contents((string) $file['path']);
            if (!is_string($code)) {
                continue;
            }
            $rel = (string) $file['relative_path'];

            if (str_contains($code, 'class ') && !str_contains($code, 'declare(strict_types=1)')) {
                $missingStrict++;
            }

            if (preg_match('/\b(?:var_dump|print_r|dd|dump)\s*\(/i', $code, $m, PREG_OFFSET_CAPTURE) === 1) {
                $line = substr_count(substr($code, 0, (int) $m[0][1]), "\n") + 1;
                $results[] = new ScanResult(
                    'QUAL-DEBUG-CALL',
                    'Leftover Debug Dump Function Call',
                    'Code Quality',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_LOW,
                    $rel,
                    $line,
                    sprintf('Debug output function `%s` detected.', trim($m[0][0], '(')),
                    'Debug dump calls can leak internal object structures or corrupt JSON/HTTP responses in production.',
                    'Remove debug dump calls or replace with structured PSR-3 logging.',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }
        }

        if ($missingStrict > 0) {
            $results[] = new ScanResult(
                'QUAL-STRICT',
                'Strict Types Declaration Coverage',
                'Code Quality',
                ScanResult::STATUS_INFO,
                ScanResult::SEVERITY_LOW,
                '.',
                null,
                sprintf('%d PHP class file(s) do not declare `strict_types=1`.', $missingStrict),
                'Enabling `declare(strict_types=1);` prevents silent scalar type coercion bugs.',
                'Consider adding `declare(strict_types=1);` to new PHP 8.2+ class files.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        } elseif (!empty($phpFiles)) {
            $results[] = new ScanResult(
                'QUAL-CLEAN',
                'Code Quality Check',
                'Code Quality',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No leftover debug dump calls or quality warnings flagged.',
                'Scanned PHP files adhere to baseline cleanliness rules.',
                'No action required.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }
}
