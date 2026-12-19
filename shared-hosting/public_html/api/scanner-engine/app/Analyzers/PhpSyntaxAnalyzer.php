<?php
/**
 * AJK CodeDoctor AI — PHP Native Syntax Analyzer (php -l)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;
use AjkCodeDoctor\Helpers\PathHelper;

final class PhpSyntaxAnalyzer implements AnalyzerInterface
{
    public function __construct(private readonly int $timeoutSeconds = 10)
    {
    }

    public function getName(): string
    {
        return 'PhpSyntaxAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $rootPath = (string) ($projectContext['root_path'] ?? '');
        $phpFiles = $projectContext['php_files'] ?? [];

        if (empty($phpFiles)) {
            $results[] = new ScanResult(
                'PHP-SYN-000',
                'PHP Syntax Check',
                'PHP Syntax',
                ScanResult::STATUS_INFO,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No PHP source files found to lint.',
                'The scanned directory does not contain .php, .phtml, or .inc files.',
                'Verify that you selected the root directory of a PHP or Laravel project.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
            return $results;
        }

        $phpBinary = defined('PHP_BINARY') && is_executable(PHP_BINARY) ? PHP_BINARY : null;
        if ($phpBinary === null) {
            $results[] = new ScanResult(
                'PHP-SYN-001',
                'PHP CLI Linter Unavailable',
                'PHP Syntax',
                ScanResult::STATUS_SKIPPED,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'PHP CLI binary could not be invoked for native syntax linting.',
                'Native php -l syntax verification was skipped rather than marked passed.',
                'Ensure PHP 8.2+ CLI is installed and accessible in PATH.',
                ScanResult::VERIFICATION_UNVERIFIED,
                $this->getName()
            );
            return $results;
        }

        $passedFiles = 0;
        foreach ($phpFiles as $file) {
            $fullPath = (string) $file['path'];
            $relPath = (string) $file['relative_path'];

            if (!PathHelper::isPathInsideBase($rootPath, $fullPath) || !is_file($fullPath)) {
                continue;
            }

            $lint = $this->runPhpLint($phpBinary, $fullPath);
            if ($lint['exit_code'] === 0) {
                $passedFiles++;
                continue;
            }

            if ($lint['timed_out']) {
                $results[] = new ScanResult(
                    'PHP-SYN-TIMEOUT',
                    'Syntax Lint Timeout',
                    'PHP Syntax',
                    ScanResult::STATUS_ERROR,
                    ScanResult::SEVERITY_MEDIUM,
                    $relPath,
                    null,
                    'Native syntax check timed out before completing.',
                    'The php -l process exceeded the configured safety timeout.',
                    'Inspect the file for unusually large generated blocks or encoding issues.',
                    ScanResult::VERIFICATION_UNVERIFIED,
                    $this->getName()
                );
                continue;
            }

            $line = null;
            if (preg_match('/on line (\d+)/i', $lint['output'], $m) === 1) {
                $line = (int) $m[1];
            }

            $results[] = new ScanResult(
                'PHP-SYN-ERR',
                'PHP Parse / Syntax Error',
                'PHP Syntax',
                ScanResult::STATUS_FAIL,
                ScanResult::SEVERITY_CRITICAL,
                $relPath,
                $line,
                trim($lint['output']) !== '' ? trim($lint['output']) : 'PHP syntax check failed.',
                'Native PHP tokenizer/parser (`php -l`) detected a fatal syntax error. The file was not executed.',
                'Fix the syntax error at the indicated line before deploying or running this file.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        if ($passedFiles > 0) {
            $results[] = new ScanResult(
                'PHP-SYN-PASS',
                'PHP Native Syntax Verification',
                'PHP Syntax',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                sprintf('Passed native `php -l` syntax verification on %d PHP file(s).', $passedFiles),
                'Each listed PHP file parsed cleanly without executing any project code.',
                'No action required.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        return $results;
    }

    /**
     * @return array{exit_code: int, output: string, timed_out: bool}
     */
    private function runPhpLint(string $phpBinary, string $filePath): array
    {
        $cmd = escapeshellarg($phpBinary) . ' -l -d display_errors=1 ' . escapeshellarg($filePath);
        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];
        $process = @proc_open($cmd, $descriptors, $pipes);
        if (!is_resource($process)) {
            return ['exit_code' => 1, 'output' => 'Failed to spawn php -l process.', 'timed_out' => false];
        }

        fclose($pipes[0]);
        stream_set_blocking($pipes[1], false);
        stream_set_blocking($pipes[2], false);

        $output = '';
        $start = time();
        $timedOut = false;

        while (true) {
            $status = proc_get_status($process);
            $output .= stream_get_contents($pipes[1]) ?: '';
            $output .= stream_get_contents($pipes[2]) ?: '';

            if (!$status['running']) {
                break;
            }
            if ((time() - $start) >= $this->timeoutSeconds) {
                $timedOut = true;
                proc_terminate($process, 9);
                break;
            }
            usleep(20000);
        }

        fclose($pipes[1]);
        fclose($pipes[2]);
        $exitCode = proc_close($process);

        return [
            'exit_code' => $timedOut ? 124 : $exitCode,
            'output' => $output,
            'timed_out' => $timedOut,
        ];
    }
}
