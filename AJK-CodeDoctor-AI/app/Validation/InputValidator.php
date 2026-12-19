<?php
/**
 * AJK CodeDoctor AI — Request Input Validator
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Validation;

final class InputValidator
{
    private const ALLOWED_MODES = ['quick', 'full', 'php', 'laravel', 'security', 'deployment', 'custom'];

    public static function sanitizeProjectLabel(string $label): string
    {
        $clean = trim(strip_tags($label));
        $clean = preg_replace('/[^\w\s.\-]/', '', $clean) ?? '';
        return $clean !== '' ? substr($clean, 0, 120) : 'Unnamed Project';
    }

    public static function validateScanMode(string $mode): string
    {
        $lower = strtolower(trim($mode));
        return in_array($lower, self::ALLOWED_MODES, true) ? $lower : 'full';
    }

    public static function validateDirectoryPath(string $path): ?string
    {
        $clean = str_replace("\0", '', trim($path));
        if ($clean === '' || !is_dir($clean)) {
            return null;
        }
        $real = realpath($clean);
        return ($real !== false && is_dir($real)) ? $real : null;
    }
}
