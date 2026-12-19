<?php
/**
 * AJK CodeDoctor AI — Safe Path Normalization & Traversal Protection
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Helpers;

final class PathHelper
{
    public static function normalize(string $path): string
    {
        $path = str_replace("\0", '', $path);
        $path = str_replace(['\\', '/'], DIRECTORY_SEPARATOR, $path);
        return rtrim($path, DIRECTORY_SEPARATOR);
    }

    public static function isPathInsideBase(string $baseDir, string $candidatePath): bool
    {
        $realBase = realpath($baseDir);
        if ($realBase === false) {
            return false;
        }

        $realCandidate = realpath($candidatePath);
        if ($realCandidate === false) {
            $normalized = self::normalizeLexical($candidatePath);
            $realBaseNorm = self::normalize($realBase);
            return str_starts_with($normalized, $realBaseNorm . DIRECTORY_SEPARATOR) || $normalized === $realBaseNorm;
        }

        $realBase = rtrim($realBase, DIRECTORY_SEPARATOR);
        $cmpBase = DIRECTORY_SEPARATOR === '\\' ? strtolower($realBase) : $realBase;
        $cmpCandidate = DIRECTORY_SEPARATOR === '\\' ? strtolower($realCandidate) : $realCandidate;
        return $cmpCandidate === $cmpBase
            || str_starts_with($cmpCandidate, $cmpBase . DIRECTORY_SEPARATOR);
    }

    public static function normalizeLexical(string $path): string
    {
        $path = str_replace("\0", '', $path);
        $path = str_replace(['\\', '/'], '/', $path);
        $isAbsolute = str_starts_with($path, '/');
        $parts = explode('/', $path);
        $stack = [];

        foreach ($parts as $part) {
            if ($part === '' || $part === '.') {
                continue;
            }
            if ($part === '..') {
                if (!empty($stack)) {
                    array_pop($stack);
                }
                continue;
            }
            $stack[] = $part;
        }

        $result = implode(DIRECTORY_SEPARATOR, $stack);
        return $isAbsolute ? DIRECTORY_SEPARATOR . $result : $result;
    }

    public static function relativePath(string $baseDir, string $targetPath): string
    {
        $base = str_replace('\\', '/', rtrim($baseDir, '/\\'));
        $target = str_replace('\\', '/', $targetPath);
        if (str_starts_with($target, $base . '/')) {
            return substr($target, strlen($base) + 1);
        }
        return ltrim($target, '/');
    }

    public static function safeDeleteDirectory(string $dir, string $allowedParent): bool
    {
        if (!self::isPathInsideBase($allowedParent, $dir)) {
            return false;
        }
        $realDir = realpath($dir);
        $realParent = realpath($allowedParent);
        if ($realDir === false || $realParent === false || $realDir === $realParent) {
            return false;
        }
        if (!is_dir($realDir)) {
            return false;
        }

        $items = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($realDir, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST
        );

        foreach ($items as $item) {
            if ($item->isLink() || !$item->isDir()) {
                @unlink($item->getPathname());
            } else {
                @rmdir($item->getPathname());
            }
        }

        return @rmdir($realDir);
    }
}
