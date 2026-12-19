<?php
/**
 * AJK CodeDoctor AI — Scan Orchestrator & Mode Manager
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Scanner;

use AjkCodeDoctor\Analyzers\AnalyzerInterface;
use AjkCodeDoctor\Analyzers\CodeQualityAnalyzer;
use AjkCodeDoctor\Analyzers\ComposerAnalyzer;
use AjkCodeDoctor\Analyzers\DatabaseConfigurationAnalyzer;
use AjkCodeDoctor\Analyzers\DeploymentAnalyzer;
use AjkCodeDoctor\Analyzers\EnvironmentAnalyzer;
use AjkCodeDoctor\Analyzers\ErrorAnalyzer;
use AjkCodeDoctor\Analyzers\LaravelAnalyzer;
use AjkCodeDoctor\Analyzers\PermissionAnalyzer;
use AjkCodeDoctor\Analyzers\PhpExtensionAnalyzer;
use AjkCodeDoctor\Analyzers\PhpStaticAnalyzer;
use AjkCodeDoctor\Analyzers\PhpSyntaxAnalyzer;
use AjkCodeDoctor\Analyzers\PhpVersionAnalyzer;
use AjkCodeDoctor\Core\Config;
use AjkCodeDoctor\Core\ScanResult;
use AjkCodeDoctor\Reports\ReportGenerator;
use AjkCodeDoctor\Security\SecurityAnalyzer;

final class ScanManager
{
    /** @var array<string, AnalyzerInterface> */
    private array $analyzers;

    public function __construct(
        private readonly ProjectScanner $projectScanner,
        private readonly ScanHistoryManager $history,
        private readonly ReportGenerator $reportGenerator,
        private readonly Config $config
    ) {
        $timeout = (int) $this->config->get('security.cli_command_timeout_seconds', 10);
        $this->analyzers = [
            'syntax' => new PhpSyntaxAnalyzer($timeout),
            'static' => new PhpStaticAnalyzer(),
            'version' => new PhpVersionAnalyzer(),
            'extensions' => new PhpExtensionAnalyzer(),
            'laravel' => new LaravelAnalyzer(),
            'composer' => new ComposerAnalyzer(),
            'environment' => new EnvironmentAnalyzer(),
            'database' => new DatabaseConfigurationAnalyzer(),
            'security' => new SecurityAnalyzer(),
            'security_high' => new SecurityAnalyzer(),
            'permissions' => new PermissionAnalyzer(),
            'deployment' => new DeploymentAnalyzer(),
            'quality' => new CodeQualityAnalyzer(),
            'errors' => new ErrorAnalyzer(),
        ];
    }

    /**
     * @param list<string> $customCategories
     * @param callable(string, int, int): void|null $onProgress
     * @param callable(): bool|null $shouldCancel
     * @return array<string, mixed>
     */
    public function runScan(
        string $projectDir,
        string $projectLabel,
        string $scanMode = 'full',
        array $customCategories = [],
        ?callable $onProgress = null,
        ?callable $shouldCancel = null
    ): array {
        $startMs = (int) round(microtime(true) * 1000);
        $context = $this->projectScanner->buildContext($projectDir);

        $categories = $scanMode === 'custom' && !empty($customCategories)
            ? $customCategories
            : (array) $this->config->get('scanner.modes.' . $scanMode, $this->config->get('scanner.modes.full', []));

        $findings = [];
        $executedKeys = [];
        $totalSteps = max(1, count($categories));
        $step = 0;
        $cancelled = false;

        foreach ($categories as $catKey) {
            if ($shouldCancel !== null && $shouldCancel()) {
                $cancelled = true;
                break;
            }
            $step++;
            $analyzer = $this->analyzers[$catKey] ?? null;
            if ($analyzer === null || isset($executedKeys[$analyzer->getName()])) {
                continue;
            }
            $executedKeys[$analyzer->getName()] = true;

            if ($onProgress !== null) {
                $onProgress($analyzer->getName(), $step, $totalSteps);
            }

            foreach ($analyzer->analyze($context) as $result) {
                $findings[] = $result->toArray();
            }
        }

        $summary = $this->summarize($context, $findings);
        $scanId = 'scan_' . bin2hex(random_bytes(8));
        $createdAt = gmdate('c');
        $durationMs = max(1, (int) round(microtime(true) * 1000) - $startMs);

        $report = [
            'id' => $scanId,
            'project_label' => $projectLabel,
            'scan_mode' => $scanMode,
            'status' => $cancelled ? 'CANCELLED' : 'COMPLETED',
            'app_version' => (string) $this->config->get('app.version', '0.1.0'),
            'is_laravel' => (bool) ($context['is_laravel'] ?? false),
            'duration_ms' => $durationMs,
            'created_at' => $createdAt,
            'summary' => $summary,
            'findings' => $findings,
            'report_path' => null,
        ];

        if (!$cancelled) {
            $reportsDir = (string) $this->config->get('app.reports_path');
            if (!is_dir($reportsDir)) {
                @mkdir($reportsDir, 0750, true);
            }
            $reportFile = rtrim($reportsDir, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $scanId . '.json';
            @file_put_contents($reportFile, $this->reportGenerator->toJson($report), LOCK_EX);
            $report['report_path'] = $reportFile;
            $this->history->save($report);
        }

        return $report;
    }

    /**
     * @param array<string, mixed> $context
     * @param list<array<string, mixed>> $findings
     * @return array<string, int>
     */
    private function summarize(array $context, array $findings): array
    {
        $counts = [
            'files_examined' => count($context['files'] ?? []),
            'files_skipped' => count($context['skipped_files'] ?? []),
            'total_checks' => count($findings),
            'passed_count' => 0,
            'failed_count' => 0,
            'warning_count' => 0,
            'info_count' => 0,
            'skipped_count' => 0,
            'error_count' => 0,
            'critical_count' => 0,
        ];

        foreach ($findings as $f) {
            match ($f['status'] ?? '') {
                ScanResult::STATUS_PASS => $counts['passed_count']++,
                ScanResult::STATUS_FAIL => $counts['failed_count']++,
                ScanResult::STATUS_WARNING => $counts['warning_count']++,
                ScanResult::STATUS_INFO => $counts['info_count']++,
                ScanResult::STATUS_SKIPPED => $counts['skipped_count']++,
                ScanResult::STATUS_ERROR => $counts['error_count']++,
                default => null,
            };
            if (($f['severity'] ?? '') === ScanResult::SEVERITY_CRITICAL && ($f['status'] ?? '') !== ScanResult::STATUS_PASS) {
                $counts['critical_count']++;
            }
        }

        return $counts;
    }
}
