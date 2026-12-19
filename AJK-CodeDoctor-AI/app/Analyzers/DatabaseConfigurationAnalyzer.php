<?php
/**
 * AJK CodeDoctor AI — Database Configuration Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class DatabaseConfigurationAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'DatabaseConfigurationAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $root = (string) $projectContext['root_path'];
        $envPath = $root . DIRECTORY_SEPARATOR . '.env';

        if (is_file($envPath)) {
            $raw = @file_get_contents($envPath);
            if (is_string($raw)) {
                $hasConn = preg_match('/^DB_CONNECTION=(.+)$/m', $raw, $m) === 1;
                $conn = $hasConn ? strtolower(trim($m[1], " \t\r\n\"'")) : '';

                if ($hasConn && in_array($conn, ['mysql', 'mariadb', 'sqlite', 'pgsql'], true)) {
                    if ($conn === 'sqlite') {
                        $results[] = new ScanResult(
                            'DB-SQLITE',
                            'SQLite Database Configuration',
                            'Database Configuration',
                            ScanResult::STATUS_PASS,
                            ScanResult::SEVERITY_INFO,
                            '.env',
                            null,
                            'SQLite database driver configured; no remote database server required.',
                            'Ensure the SQLite database file and its parent directory are writable and outside web root.',
                            'Keep SQLite files in `database/` or `storage/` and never in `public/`.',
                            ScanResult::VERIFICATION_CONFIRMED,
                            $this->getName()
                        );
                    } else {
                        $hasDbName = preg_match('/^DB_DATABASE=(.+)$/m', $raw, $dbm) === 1 && trim($dbm[1]) !== '';
                        $results[] = new ScanResult(
                            'DB-CFG-CHK',
                            'Relational Database Configuration Structure',
                            'Database Configuration',
                            $hasDbName ? ScanResult::STATUS_PASS : ScanResult::STATUS_WARNING,
                            $hasDbName ? ScanResult::SEVERITY_INFO : ScanResult::SEVERITY_MEDIUM,
                            '.env',
                            null,
                            $hasDbName
                                ? sprintf('Database driver `%s` and database name key present (credentials redacted).', $conn)
                                : sprintf('Database driver `%s` set without a non-empty DB_DATABASE value.', $conn),
                            'Remote database connections are never attempted automatically without explicit user consent.',
                            'Verify DB_HOST, DB_PORT, DB_DATABASE, and DB_USERNAME on the target host.',
                            ScanResult::VERIFICATION_CONFIRMED,
                            $this->getName()
                        );
                    }
                }
            }
        }

        // Core PHP database connection audit (PDO error mode / mysqli)
        foreach (($projectContext['php_files'] ?? []) as $file) {
            $code = @file_get_contents((string) $file['path']);
            if (!is_string($code)) {
                continue;
            }
            if (str_contains($code, 'new PDO(') && !str_contains($code, 'ERRMODE_EXCEPTION')) {
                $results[] = new ScanResult(
                    'DB-PDO-ERRMODE',
                    'PDO Exception Mode Not Explicitly Enabled',
                    'Database Configuration',
                    ScanResult::STATUS_INFO,
                    ScanResult::SEVERITY_LOW,
                    (string) $file['relative_path'],
                    null,
                    'PDO instantiation detected without explicit `PDO::ERRMODE_EXCEPTION` option nearby.',
                    'Explicitly setting `PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION` ensures consistent error handling across PHP versions.',
                    'Pass `[PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]` to `new PDO()`.',
                    ScanResult::VERIFICATION_HEURISTIC,
                    $this->getName()
                );
            }
        }

        if (empty($results)) {
            $results[] = new ScanResult(
                'DB-INFO',
                'Database Configuration Check',
                'Database Configuration',
                ScanResult::STATUS_INFO,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No explicit database configuration issues detected.',
                'Remote database connectivity checks are disabled by default.',
                'No action required.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }
}
