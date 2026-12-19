<?php
/**
 * AJK CodeDoctor AI — HTML, JSON & CSV Report Generator
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Reports;

use AjkCodeDoctor\Core\Response;
use AjkCodeDoctor\Helpers\SecretRedactor;

final class ReportGenerator
{
    /**
     * @param array<string, mixed> $scanReport
     */
    public function toJson(array $scanReport): string
    {
        $sanitized = $this->sanitizeReport($scanReport);
        return (string) json_encode($sanitized, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    }

    /**
     * @param array<string, mixed> $scanReport
     */
    public function toCsv(array $scanReport): string
    {
        $sanitized = $this->sanitizeReport($scanReport);
        $handle = fopen('php://temp', 'w+');
        if ($handle === false) {
            return '';
        }

        fputcsv($handle, [
            'Check ID', 'Check Name', 'Category', 'Status', 'Severity',
            'File Path', 'Line Number', 'Description', 'Technical Explanation',
            'Suggested Fix', 'Verification Status', 'Scanner Name',
        ]);

        $safeCell = static function (mixed $val): string {
            $str = SecretRedactor::redactText((string) $val);
            if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str) === 1) {
                return "'" . $str;
            }
            return $str;
        };

        foreach (($sanitized['findings'] ?? []) as $row) {
            fputcsv($handle, [
                $safeCell($row['check_id'] ?? ''),
                $safeCell($row['check_name'] ?? ''),
                $safeCell($row['category'] ?? ''),
                $safeCell($row['status'] ?? ''),
                $safeCell($row['severity'] ?? ''),
                $safeCell($row['file_path'] ?? ''),
                $safeCell($row['line_number'] ?? ''),
                $safeCell($row['error_description'] ?? ''),
                $safeCell($row['technical_explanation'] ?? ''),
                $safeCell($row['suggested_fix'] ?? ''),
                $safeCell($row['verification_status'] ?? ''),
                $safeCell($row['scanner_name'] ?? ''),
            ]);
        }

        rewind($handle);
        $csv = stream_get_contents($handle) ?: '';
        fclose($handle);
        return $csv;
    }

    /**
     * @param array<string, mixed> $scanReport
     */
    public function toHtml(array $scanReport): string
    {
        $s = $this->sanitizeReport($scanReport);
        $summary = $s['summary'] ?? [];
        $rows = '';
        foreach (($s['findings'] ?? []) as $f) {
            $rows .= '<tr>'
                . '<td>' . Response::escape((string) ($f['check_id'] ?? '')) . '</td>'
                . '<td>' . Response::escape((string) ($f['status'] ?? '')) . '</td>'
                . '<td>' . Response::escape((string) ($f['severity'] ?? '')) . '</td>'
                . '<td>' . Response::escape((string) ($f['check_name'] ?? '')) . '</td>'
                . '<td><code>' . Response::escape((string) ($f['file_path'] ?? ''))
                . ($f['line_number'] !== null ? ':' . (int) $f['line_number'] : '') . '</code></td>'
                . '<td>' . Response::escape((string) ($f['error_description'] ?? '')) . '</td>'
                . '<td>' . Response::escape((string) ($f['suggested_fix'] ?? '')) . '</td>'
                . '</tr>';
        }

        return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AJK CodeDoctor AI Report</title>'
            . '<style>body{font-family:system-ui,-apple-system,sans-serif;margin:32px;color:#0f172a;background:#f8fafc}'
            . 'h1{margin:0 0 4px}p.meta{color:#475569;margin:0 0 24px}'
            . 'table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0}'
            . 'th,td{padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:13px;vertical-align:top}'
            . 'th{background:#f1f5f9;font-weight:600}.note{margin-top:24px;padding:16px;background:#fff;border:1px solid #e2e8f0;font-size:13px;color:#334155}</style></head>'
            . '<body><h1>AJK CodeDoctor AI — Diagnostic Report</h1>'
            . '<p class="meta">Project: ' . Response::escape((string) ($s['project_label'] ?? ''))
            . ' · Mode: ' . Response::escape((string) ($s['scan_mode'] ?? ''))
            . ' · Date: ' . Response::escape((string) ($s['created_at'] ?? ''))
            . ' · Version: ' . Response::escape((string) ($s['app_version'] ?? '0.1.0')) . '</p>'
            . '<p>Files Examined: ' . (int) ($summary['files_examined'] ?? 0)
            . ' · Files Skipped: ' . (int) ($summary['files_skipped'] ?? 0)
            . ' · Total Checks: ' . (int) ($summary['total_checks'] ?? 0)
            . ' · Passed: ' . (int) ($summary['passed_count'] ?? 0)
            . ' · Failed: ' . (int) ($summary['failed_count'] ?? 0)
            . ' · Warnings: ' . (int) ($summary['warning_count'] ?? 0)
            . ' · Critical: ' . (int) ($summary['critical_count'] ?? 0) . '</p>'
            . '<table><thead><tr><th>ID</th><th>Status</th><th>Severity</th><th>Check</th><th>Location</th><th>Description</th><th>Suggested Fix</th></tr></thead>'
            . '<tbody>' . $rows . '</tbody></table>'
            . '<div class="note"><strong>Scanner Limitations:</strong> Static and heuristic checks do not execute scanned PHP code and do not prove runtime exploitability or remote hosting server configuration. Secret values are automatically redacted.<br>'
            . 'Copyright &copy; 2026 Ehtisham Ali Qadri. Created &amp; Developed by Ehtisham Ali Qadri.</div></body></html>';
    }

    /**
     * @param array<string, mixed> $report
     * @return array<string, mixed>
     */
    private function sanitizeReport(array $report): array
    {
        if (isset($report['findings']) && is_array($report['findings'])) {
            foreach ($report['findings'] as $idx => $finding) {
                if (is_array($finding)) {
                    foreach (['error_description', 'technical_explanation', 'suggested_fix'] as $field) {
                        if (isset($finding[$field]) && is_string($finding[$field])) {
                            $report['findings'][$idx][$field] = SecretRedactor::redactText($finding[$field]);
                        }
                    }
                }
            }
        }
        return $report;
    }
}
