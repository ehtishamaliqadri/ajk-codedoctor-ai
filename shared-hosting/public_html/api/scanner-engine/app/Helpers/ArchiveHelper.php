<?php
/**
 * AJK CodeDoctor AI — Hardened ZIP Archive Extractor (ZIP Slip & Bomb Protection)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Helpers;

final class ArchiveHelper
{
    public function __construct(
        private readonly int $maxArchiveSizeBytes = 52428800,
        private readonly int $maxTotalExtractedBytes = 104857600,
        private readonly int $maxFileCount = 5000,
        private readonly int $maxCompressionRatio = 100
    ) {
    }

    /**
     * @return array{ok: bool, path?: string, error?: string, files_extracted?: int}
     */
    public function extractSafely(string $zipPath, string $tempBaseDir): array
    {
        if (!class_exists(\ZipArchive::class)) {
            return ['ok' => false, 'error' => 'PHP ext-zip extension is required to extract ZIP archives.'];
        }
        if (!is_file($zipPath)) {
            return ['ok' => false, 'error' => 'Archive file does not exist.'];
        }
        $archiveSize = filesize($zipPath);
        if ($archiveSize === false || $archiveSize > $this->maxArchiveSizeBytes) {
            return ['ok' => false, 'error' => 'Archive exceeds maximum allowed size limit.'];
        }

        $zip = new \ZipArchive();
        if ($zip->open($zipPath) !== true) {
            return ['ok' => false, 'error' => 'Unable to open ZIP archive.'];
        }

        $entryCount = $zip->numFiles;
        if ($entryCount > $this->maxFileCount) {
            $zip->close();
            return ['ok' => false, 'error' => 'Archive exceeds maximum allowed file count.'];
        }

        $totalUncompressed = 0;
        $seenLowerEntries = [];
        $reservedNames = ['CON','PRN','AUX','NUL','COM1','COM2','COM3','COM4','COM5','COM6','COM7','COM8','COM9','LPT1','LPT2','LPT3','LPT4','LPT5','LPT6','LPT7','LPT8','LPT9'];

        for ($i = 0; $i < $entryCount; $i++) {
            $stat = $zip->statIndex($i);
            if (!is_array($stat)) {
                continue;
            }
            $entryName = (string) $stat['name'];

            // ZIP Slip, control char, and Windows reserved filename detection
            if (
                preg_match('/[\x00-\x1F\x7F]/', $entryName) === 1
                || str_starts_with($entryName, '/')
                || str_starts_with($entryName, '\\')
                || preg_match('/^[A-Za-z]:/', $entryName) === 1
                || preg_match('#(^|[\\\\/])\.\.([\\\\/]|$)#', $entryName) === 1
            ) {
                $zip->close();
                return ['ok' => false, 'error' => 'Security violation: ZIP Slip path traversal detected in archive entry: ' . $entryName];
            }

            foreach (explode('/', str_replace('\\', '/', $entryName)) as $seg) {
                if ($seg === '' || $seg === '.') {
                    continue;
                }
                $stem = strtoupper(explode('.', $seg)[0]);
                if (in_array($stem, $reservedNames, true) || str_ends_with($seg, ' ')) {
                    $zip->close();
                    return ['ok' => false, 'error' => 'Security violation: Reserved or malformed filename in archive entry: ' . $entryName];
                }
            }

            if (!str_ends_with($entryName, '/')) {
                $lower = strtolower(str_replace('\\', '/', $entryName));
                if (isset($seenLowerEntries[$lower])) {
                    $zip->close();
                    return ['ok' => false, 'error' => 'Security violation: Duplicate or case-colliding archive entry: ' . $entryName];
                }
                $seenLowerEntries[$lower] = true;
            }

            // Symlink check via external attributes (Unix S_IFLNK = 0120000)
            $externalAttr = (int) ($stat['external_attributes'] ?? 0);
            $unixMode = ($externalAttr >> 16) & 0xF000;
            if ($unixMode === 0120000) {
                $zip->close();
                return ['ok' => false, 'error' => 'Security violation: Symbolic links inside ZIP archives are blocked.'];
            }

            $uncompressed = (int) ($stat['size'] ?? 0);
            $compressed = max(1, (int) ($stat['comp_size'] ?? 1));
            if ($uncompressed > 0 && ($uncompressed / $compressed) > $this->maxCompressionRatio) {
                $zip->close();
                return ['ok' => false, 'error' => 'Security violation: Excessive compression ratio detected (potential ZIP bomb).'];
            }

            $totalUncompressed += $uncompressed;
            if ($totalUncompressed > $this->maxTotalExtractedBytes) {
                $zip->close();
                return ['ok' => false, 'error' => 'Extracted archive contents exceed maximum allowed project size.'];
            }
        }

        if (!is_dir($tempBaseDir)) {
            @mkdir($tempBaseDir, 0750, true);
        }
        $extractDir = rtrim($tempBaseDir, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'scan_' . bin2hex(random_bytes(8));
        if (!@mkdir($extractDir, 0750, true)) {
            $zip->close();
            return ['ok' => false, 'error' => 'Failed to create isolated temporary extraction directory.'];
        }

        $extractedCount = 0;
        for ($i = 0; $i < $entryCount; $i++) {
            $entryName = $zip->getNameIndex($i);
            if (!is_string($entryName) || str_ends_with($entryName, '/')) {
                continue;
            }
            $relative = ltrim(str_replace('\\', '/', $entryName), '/');
            $targetPath = $extractDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relative);
            $targetDir = dirname($targetPath);
            if (!is_dir($targetDir)) {
                @mkdir($targetDir, 0750, true);
            }
            if (!PathHelper::isPathInsideBase($extractDir, $targetDir)) {
                $zip->close();
                PathHelper::safeDeleteDirectory($extractDir, $tempBaseDir);
                return ['ok' => false, 'error' => 'Security violation: Path escaped extraction sandbox.'];
            }

            $stream = $zip->getStream($entryName);
            if ($stream === false) {
                continue;
            }
            $out = @fopen($targetPath, 'wb');
            if ($out !== false) {
                stream_copy_to_stream($stream, $out);
                fclose($out);
                $extractedCount++;
            }
            fclose($stream);
        }

        $zip->close();
        return ['ok' => true, 'path' => $extractDir, 'files_extracted' => $extractedCount];
    }
}
