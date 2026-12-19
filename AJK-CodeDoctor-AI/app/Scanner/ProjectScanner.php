<?php
/**
 * AJK CodeDoctor AI — Project Discovery & Metadata Builder
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Scanner;

use AjkCodeDoctor\Core\Config;

final class ProjectScanner
{
    public function __construct(
        private readonly FileScanner $fileScanner,
        private readonly Config $config
    ) {
    }

    /**
     * @return array<string, mixed>
     */
    public function buildContext(string $projectDir): array
    {
        $realRoot = realpath($projectDir);
        if ($realRoot === false || !is_dir($realRoot)) {
            throw new \RuntimeException('Project directory does not exist: ' . $projectDir);
        }

        $scanData = $this->fileScanner->scanDirectory(
            $realRoot,
            (array) $this->config->get('scanner.excluded_directories', []),
            (array) $this->config->get('scanner.scannable_extensions', []),
            (int) $this->config->get('security.max_file_size_bytes', 2097152),
            (int) $this->config->get('security.max_project_size_bytes', 104857600),
            (int) $this->config->get('security.max_file_count', 5000)
        );

        $composerJsonPath = $realRoot . DIRECTORY_SEPARATOR . 'composer.json';
        $composerData = null;
        if (is_file($composerJsonPath)) {
            $raw = @file_get_contents($composerJsonPath);
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            if (is_array($decoded)) {
                $composerData = $decoded;
            }
        }

        $isLaravel = is_file($realRoot . DIRECTORY_SEPARATOR . 'artisan')
            || (is_array($composerData) && isset($composerData['require']['laravel/framework']));

        $phpFiles = array_values(array_filter(
            $scanData['files'],
            static fn (array $f): bool => in_array($f['extension'], ['php', 'phtml', 'inc'], true)
        ));

        return [
            'root_path' => $realRoot,
            'is_laravel' => $isLaravel,
            'has_composer_json' => is_file($composerJsonPath),
            'has_composer_lock' => is_file($realRoot . DIRECTORY_SEPARATOR . 'composer.lock'),
            'composer_data' => $composerData,
            'files' => $scanData['files'],
            'php_files' => $phpFiles,
            'skipped_files' => $scanData['skipped'],
            'total_size' => $scanData['total_size'],
        ];
    }
}
