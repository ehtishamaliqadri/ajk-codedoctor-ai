<?php
/**
 * AJK CodeDoctor AI — File & Directory Permission Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class PermissionAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'PermissionAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $worldWritable = 0;

        foreach (($projectContext['files'] ?? []) as $file) {
            $perms = (int) ($file['permissions'] ?? 0);
            if (($perms & 0002) !== 0) {
                $worldWritable++;
                $results[] = new ScanResult(
                    'PERM-WW',
                    'World-Writable File Permissions Detected',
                    'Permissions & Hardening',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_HIGH,
                    (string) $file['relative_path'],
                    null,
                    sprintf('File has world-writable mode (`%04o`).', $perms),
                    'World-writable permissions (e.g., 0666 or 0777) allow any local OS user or compromised service to modify source files.',
                    'Restrict file permissions to `0644` (or `0640` for `.env` and config files).',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }
        }

        if ($worldWritable === 0) {
            $results[] = new ScanResult(
                'PERM-OK',
                'Local File Permission Check',
                'Permissions & Hardening',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No world-writable (0xx2/0xx7) files detected in local project scan.',
                'Note: Live hosting server permissions must still be verified after upload to cPanel or VPS.',
                'Use `0755` for directories and `0644` for PHP files on production servers.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }
}
