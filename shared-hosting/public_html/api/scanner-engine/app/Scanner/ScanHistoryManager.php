<?php
/**
 * AJK CodeDoctor AI — SQLite Scan History Manager
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Scanner;

use AjkCodeDoctor\Database\SqliteConnection;

final class ScanHistoryManager
{
    public function __construct(private readonly SqliteConnection $db)
    {
    }

    /**
     * @param array<string, mixed> $scanData
     */
    public function save(array $scanData): void
    {
        $pdo = $this->db->pdo();
        $pdo->beginTransaction();
        try {
            $summary = $scanData['summary'] ?? [];
            $stmt = $pdo->prepare(
                'INSERT INTO scans (
                    id, project_label, scan_mode, status, is_laravel,
                    files_examined, files_skipped, total_checks,
                    passed_count, failed_count, warning_count, info_count,
                    skipped_count, error_count, critical_count, duration_ms,
                    report_path, created_at
                ) VALUES (
                    :id, :project_label, :scan_mode, :status, :is_laravel,
                    :files_examined, :files_skipped, :total_checks,
                    :passed_count, :failed_count, :warning_count, :info_count,
                    :skipped_count, :error_count, :critical_count, :duration_ms,
                    :report_path, :created_at
                )'
            );

            $stmt->execute([
                ':id' => (string) $scanData['id'],
                ':project_label' => (string) $scanData['project_label'],
                ':scan_mode' => (string) $scanData['scan_mode'],
                ':status' => (string) ($scanData['status'] ?? 'COMPLETED'),
                ':is_laravel' => !empty($scanData['is_laravel']) ? 1 : 0,
                ':files_examined' => (int) ($summary['files_examined'] ?? 0),
                ':files_skipped' => (int) ($summary['files_skipped'] ?? 0),
                ':total_checks' => (int) ($summary['total_checks'] ?? 0),
                ':passed_count' => (int) ($summary['passed_count'] ?? 0),
                ':failed_count' => (int) ($summary['failed_count'] ?? 0),
                ':warning_count' => (int) ($summary['warning_count'] ?? 0),
                ':info_count' => (int) ($summary['info_count'] ?? 0),
                ':skipped_count' => (int) ($summary['skipped_count'] ?? 0),
                ':error_count' => (int) ($summary['error_count'] ?? 0),
                ':critical_count' => (int) ($summary['critical_count'] ?? 0),
                ':duration_ms' => (int) ($scanData['duration_ms'] ?? 0),
                ':report_path' => $scanData['report_path'] ?? null,
                ':created_at' => (string) $scanData['created_at'],
            ]);

            $findingStmt = $pdo->prepare(
                'INSERT INTO scan_findings (
                    scan_id, check_id, check_name, category, status, severity,
                    file_path, line_number, error_description, technical_explanation,
                    suggested_fix, verification_status, scanner_name
                ) VALUES (
                    :scan_id, :check_id, :check_name, :category, :status, :severity,
                    :file_path, :line_number, :error_description, :technical_explanation,
                    :suggested_fix, :verification_status, :scanner_name
                )'
            );

            foreach (($scanData['findings'] ?? []) as $f) {
                $findingStmt->execute([
                    ':scan_id' => (string) $scanData['id'],
                    ':check_id' => (string) $f['check_id'],
                    ':check_name' => (string) $f['check_name'],
                    ':category' => (string) $f['category'],
                    ':status' => (string) $f['status'],
                    ':severity' => (string) $f['severity'],
                    ':file_path' => (string) $f['file_path'],
                    ':line_number' => $f['line_number'],
                    ':error_description' => (string) $f['error_description'],
                    ':technical_explanation' => (string) $f['technical_explanation'],
                    ':suggested_fix' => (string) $f['suggested_fix'],
                    ':verification_status' => (string) $f['verification_status'],
                    ':scanner_name' => (string) $f['scanner_name'],
                ]);
            }

            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listAll(): array
    {
        $stmt = $this->db->pdo()->query('SELECT * FROM scans ORDER BY created_at DESC');
        return $stmt !== false ? $stmt->fetchAll() : [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findById(string $scanId): ?array
    {
        $stmt = $this->db->pdo()->prepare('SELECT * FROM scans WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $scanId]);
        $scan = $stmt->fetch();
        if (!is_array($scan)) {
            return null;
        }

        $fStmt = $this->db->pdo()->prepare('SELECT * FROM scan_findings WHERE scan_id = :id ORDER BY id ASC');
        $fStmt->execute([':id' => $scanId]);
        $findings = $fStmt->fetchAll();

        $scan['summary'] = [
            'files_examined' => (int) $scan['files_examined'],
            'files_skipped' => (int) $scan['files_skipped'],
            'total_checks' => (int) $scan['total_checks'],
            'passed_count' => (int) $scan['passed_count'],
            'failed_count' => (int) $scan['failed_count'],
            'warning_count' => (int) $scan['warning_count'],
            'info_count' => (int) $scan['info_count'],
            'skipped_count' => (int) $scan['skipped_count'],
            'error_count' => (int) $scan['error_count'],
            'critical_count' => (int) $scan['critical_count'],
        ];
        $scan['findings'] = $findings;
        return $scan;
    }

    public function deleteById(string $scanId): bool
    {
        $stmt = $this->db->pdo()->prepare('DELETE FROM scans WHERE id = :id');
        $stmt->execute([':id' => $scanId]);
        return $stmt->rowCount() > 0;
    }

    public function clearAll(): void
    {
        $this->db->pdo()->exec('DELETE FROM scans');
    }
}
