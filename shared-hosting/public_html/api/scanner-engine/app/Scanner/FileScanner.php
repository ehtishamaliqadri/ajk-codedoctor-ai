<?php
/**
 * AJK CodeDoctor AI — Safe File Scanner
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Scanner;

use AjkCodeDoctor\Helpers\PathHelper;

final class FileScanner
{
    /**
     * @param list<string> $excludedDirs
     * @param list<string> $allowedExtensions
     * @return array{
     *   files: list<array{path: string, relative_path: string, extension: string, size: int, permissions: int}>,
     *   skipped: list<array{relative_path: string, reason: string}>,
     *   total_size: int
     * }
     */
    public function scanDirectory(
        string $rootDir,
        array $excludedDirs,
        array $allowedExtensions,
        int $maxFileSizeBytes,
        int $maxProjectSizeBytes,
        int $maxFileCount
    ): array {
        $realRoot = realpath($rootDir);
        if ($realRoot === false || !is_dir($realRoot)) {
            throw new \RuntimeException('Invalid project root directory.');
        }

        $files = [];
        $skipped = [];
        $totalSize = 0;

        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveCallbackFilterIterator(
                new \RecursiveDirectoryIterator($realRoot, \FilesystemIterator::SKIP_DOTS),
                static function (\SplFileInfo $current) use ($realRoot, $excludedDirs): bool {
                    if ($current->isLink()) {
                        return false; // Skip symlinks to prevent traversal outside root
                    }
                    $rel = PathHelper::relativePath($realRoot, $current->getPathname());
                    if ($current->isDir()) {
                        foreach ($excludedDirs as $excluded) {
                            $excludedNorm = trim(str_replace('\\', '/', $excluded), '/');
                            if ($rel === $excludedNorm || str_starts_with($rel, $excludedNorm . '/')) {
                                return false;
                            }
                        }
                    }
                    return true;
                }
            ),
            \RecursiveIteratorIterator::LEAVES_ONLY
        );

        foreach ($iterator as $fileInfo) {
            /** @var \SplFileInfo $fileInfo */
            if ($fileInfo->isLink()) {
                $skipped[] = [
                    'relative_path' => PathHelper::relativePath($realRoot, $fileInfo->getPathname()),
                    'reason' => 'Symbolic link skipped for security',
                ];
                continue;
            }

            if (!$fileInfo->isFile()) {
                continue;
            }

            $fullPath = $fileInfo->getPathname();
            if (!PathHelper::isPathInsideBase($realRoot, $fullPath)) {
                $skipped[] = [
                    'relative_path' => PathHelper::relativePath($realRoot, $fullPath),
                    'reason' => 'Path outside project root',
                ];
                continue;
            }

            if (count($files) >= $maxFileCount) {
                $skipped[] = [
                    'relative_path' => PathHelper::relativePath($realRoot, $fullPath),
                    'reason' => 'Maximum file count limit reached',
                ];
                continue;
            }

            $size = (int) $fileInfo->getSize();
            $relative = PathHelper::relativePath($realRoot, $fullPath);
            $basename = $fileInfo->getBasename();
            $ext = strtolower($fileInfo->getExtension());
            if ($ext === '' && str_starts_with($basename, '.env')) {
                $ext = 'env';
            } elseif ($basename === '.htaccess') {
                $ext = 'htaccess';
            }

            if ($size > $maxFileSizeBytes) {
                $skipped[] = [
                    'relative_path' => $relative,
                    'reason' => 'File exceeds max size limit',
                ];
                continue;
            }

            if (($totalSize + $size) > $maxProjectSizeBytes) {
                $skipped[] = [
                    'relative_path' => $relative,
                    'reason' => 'Project size limit exceeded',
                ];
                continue;
            }

            if (!in_array($ext, $allowedExtensions, true) && !str_starts_with($basename, '.env')) {
                $skipped[] = [
                    'relative_path' => $relative,
                    'reason' => 'Non-target file extension',
                ];
                continue;
            }

            $totalSize += $size;
            $files[] = [
                'path' => $fullPath,
                'relative_path' => $relative,
                'extension' => $ext,
                'size' => $size,
                'permissions' => (int) ($fileInfo->getPerms() & 0777),
            ];
        }

        return [
            'files' => $files,
            'skipped' => $skipped,
            'total_size' => $totalSize,
        ];
    }
}
