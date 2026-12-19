#!/usr/bin/env php
<?php
/**
 * AJK CodeDoctor AI — Command-Line Interface (CLI)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 *
 * Usage:
 *   php cli.php scan /path/to/project --mode=full --format=json --out=report.json
 *   php cli.php history
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "AJK CodeDoctor AI CLI must be executed from the command line.\n");
    exit(1);
}

$container = require __DIR__ . DIRECTORY_SEPARATOR . 'bootstrap.php';

use AjkCodeDoctor\Validation\InputValidator;

$args = array_slice($argv, 1);
$command = $args[0] ?? 'help';

if ($command === 'help' || $command === '--help' || $command === '-h') {
    echo "AJK CodeDoctor AI v0.1.0 — Created & Developed by Ehtisham Ali Qadri\n";
    echo "Intelligent Code Analysis, Bug Detection & Deployment Readiness.\n\n";
    echo "Commands:\n";
    echo "  scan <directory> [--mode=quick|full|php|laravel|security|deployment] [--format=json|html|csv] [--out=file] [--label=Name]\n";
    echo "  history          List stored SQLite scan history\n";
    echo "  clear-history    Clear all stored scan history\n";
    echo "  version          Show version and author details\n";
    exit(0);
}

if ($command === 'version') {
    echo "AJK CodeDoctor AI v0.1.0 (Created & Developed by Ehtisham Ali Qadri)\n";
    exit(0);
}

if ($command === 'history') {
    $rows = $container['history']->listAll();
    if (empty($rows)) {
        echo "No scan history recorded yet.\n";
        exit(0);
    }
    foreach ($rows as $r) {
        printf(
            "[%s] %s | mode=%s | files=%d | pass=%d | fail=%d | warn=%d | crit=%d | %s\n",
            $r['id'],
            $r['project_label'],
            $r['scan_mode'],
            (int) $r['files_examined'],
            (int) $r['passed_count'],
            (int) $r['failed_count'],
            (int) $r['warning_count'],
            (int) $r['critical_count'],
            $r['created_at']
        );
    }
    exit(0);
}

if ($command === 'clear-history') {
    $container['history']->clearAll();
    echo "All scan history records cleared.\n";
    exit(0);
}

if ($command === 'scan') {
    $targetPath = $args[1] ?? '';
    $validDir = InputValidator::validateDirectoryPath($targetPath);
    if ($validDir === null) {
        fwrite(STDERR, "Error: Target directory does not exist or is unreadable: {$targetPath}\n");
        exit(1);
    }

    $mode = 'full';
    $format = 'text';
    $outFile = null;
    $label = basename($validDir);

    foreach (array_slice($args, 2) as $opt) {
        if (str_starts_with($opt, '--mode=')) {
            $mode = InputValidator::validateScanMode(substr($opt, 7));
        } elseif (str_starts_with($opt, '--format=')) {
            $format = strtolower(substr($opt, 9));
        } elseif (str_starts_with($opt, '--out=')) {
            $outFile = substr($opt, 6);
        } elseif (str_starts_with($opt, '--label=')) {
            $label = InputValidator::sanitizeProjectLabel(substr($opt, 8));
        }
    }

    $report = $container['scanner']->runScan(
        $validDir,
        $label,
        $mode,
        [],
        static function (string $analyzer, int $step, int $total): void {
            fwrite(STDERR, sprintf("[%d/%d] Running %s...\n", $step, $total, $analyzer));
        }
    );

    if ($format === 'json') {
        $output = $container['reports']->toJson($report);
    } elseif ($format === 'html') {
        $output = $container['reports']->toHtml($report);
    } elseif ($format === 'csv') {
        $output = $container['reports']->toCsv($report);
    } else {
        $s = $report['summary'];
        $buf = [];
        $buf[] = "=== AJK CodeDoctor AI Scan Report ===";
        $buf[] = "Project: {$report['project_label']} | Mode: {$report['scan_mode']} | Scan ID: {$report['id']}";
        $buf[] = sprintf(
            "Files Examined: %d | Skipped: %d | Checks: %d | Passed: %d | Failed: %d | Warnings: %d | Critical: %d",
            $s['files_examined'],
            $s['files_skipped'],
            $s['total_checks'],
            $s['passed_count'],
            $s['failed_count'],
            $s['warning_count'],
            $s['critical_count']
        );
        $buf[] = str_repeat('-', 72);
        foreach ($report['findings'] as $f) {
            $loc = $f['file_path'] . ($f['line_number'] !== null ? ':' . $f['line_number'] : '');
            $buf[] = sprintf("[%s][%s] %s (%s) — %s", $f['status'], $f['severity'], $f['check_name'], $loc, $f['error_description']);
        }
        $output = implode("\n", $buf) . "\n";
    }

    if ($outFile !== null && $outFile !== '') {
        file_put_contents($outFile, $output);
        echo "Report saved to {$outFile}\n";
    } else {
        echo $output;
    }

    exit($report['summary']['critical_count'] > 0 || $report['summary']['failed_count'] > 0 ? 2 : 0);
}

fwrite(STDERR, "Unknown command '{$command}'. Run `php cli.php --help` for usage.\n");
exit(1);
