<?php
/**
 * AJK CodeDoctor AI — Environment Guard & Diagnostics
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Core;

final class EnvironmentGuard
{
    /**
     * @return array{ok: boolean, php_version: string, errors: array<string>, warnings: array<string>}
     */
    public static function check(string $storagePath): array
    {
        $errors = [];
        $warnings = [];

        if (PHP_VERSION_ID < 80200) {
            $errors[] = sprintf('PHP 8.2.0 or higher is required. Current PHP version is %s.', PHP_VERSION);
        }

        $requiredExts = ['json', 'pdo', 'pdo_sqlite', 'tokenizer', 'zip', 'mbstring'];
        foreach ($requiredExts as $ext) {
            if (!extension_loaded($ext)) {
                $errors[] = sprintf('Required PHP extension "%s" is not loaded or enabled.', $ext);
            }
        }

        $dirs = [
            $storagePath,
            $storagePath . DIRECTORY_SEPARATOR . 'history',
            $storagePath . DIRECTORY_SEPARATOR . 'reports',
            $storagePath . DIRECTORY_SEPARATOR . 'temp',
        ];

        foreach ($dirs as $dir) {
            if (!is_dir($dir)) {
                @mkdir($dir, 0750, true);
            }
            if (!is_dir($dir) || !is_writable($dir)) {
                $errors[] = sprintf('Storage directory is not writable or missing: %s', $dir);
            }
        }

        return [
            'ok' => empty($errors),
            'php_version' => PHP_VERSION,
            'errors' => $errors,
            'warnings' => $warnings,
        ];
    }
}
