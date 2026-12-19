/**
 * AJK CodeDoctor AI — Security Utilities (ZIP Slip, Path Validation, Secret Redaction)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import path from 'node:path';
import JSZip from 'jszip';
import type { ScannedFileInput } from '../types.ts';

export function resolveServerMaxUploadBytes(): number {
  const rawMb = Number(process.env.AJK_SERVER_MAX_UPLOAD_MB || '');
  const mb = Number.isFinite(rawMb) && rawMb >= 10 && rawMb <= 4096 ? Math.floor(rawMb) : 512;
  return mb * 1024 * 1024;
}

export const SECURITY_LIMITS = {
  MAX_ARCHIVE_BYTES: 512 * 1024 * 1024,
  MAX_PROJECT_BYTES: 512 * 1024 * 1024,
  MAX_FILE_BYTES: 10 * 1024 * 1024,
  MAX_FILE_COUNT: 5000,
  MAX_COMPRESSION_RATIO: 100,
};

const EXCLUDED_DIRS = [
  '.git',
  'node_modules',
  'vendor',
  '.idea',
  '.vscode',
  'storage/framework/cache',
  'storage/framework/views',
];

const ALLOWED_EXTENSIONS = new Set([
  'php', 'phtml', 'inc', 'json', 'lock', 'env', 'example',
  'htaccess', 'conf', 'yml', 'yaml', 'xml', 'sql', 'md', 'gitkeep',
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx',
  'py', 'html', 'htm', 'css', 'scss',
]);

const WINDOWS_RESERVED_NAMES = new Set([
  'CON', 'PRN', 'AUX', 'NUL',
  'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
  'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
]);

export function sanitizeProjectLabel(label: string): string {
  const clean = label.replace(/<[^>]*>/g, '').replace(/[^\w\s.\-]/g, '').trim();
  return clean ? clean.slice(0, 120) : 'Unnamed Project';
}

export function isUnsafeRelativePath(entryPath: string): boolean {
  if (!entryPath) return true;
  // Block NUL byte and ASCII control characters
  if (/[\u0000-\u001F\u007F]/.test(entryPath)) return true;
  const normalizedUnicode = entryPath.normalize('NFC');
  if (normalizedUnicode.startsWith('/') || normalizedUnicode.startsWith('\\')) return true;
  if (/^[A-Za-z]:/.test(normalizedUnicode)) return true;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(normalizedUnicode)) return true;

  const normalized = normalizedUnicode.replace(/\\/g, '/');
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (seg === '..') return true;
    if (seg === '') continue;
    // Block Windows trailing dots/spaces or reserved DOS device names
    if (seg !== '.' && (seg.endsWith(' ') || (seg.endsWith('.') && seg !== '..'))) {
      return true;
    }
    const baseName = seg.split('.')[0].toUpperCase();
    if (WINDOWS_RESERVED_NAMES.has(baseName)) {
      return true;
    }
  }
  return false;
}

export function isPathInsideBase(baseDir: string, candidatePath: string): boolean {
  let resolvedBase = path.resolve(baseDir);
  let resolvedCandidate = path.resolve(candidatePath);
  if (process.platform === 'win32') {
    resolvedBase = resolvedBase.toLowerCase();
    resolvedCandidate = resolvedCandidate.toLowerCase();
  }
  const normalizedBase = resolvedBase.endsWith(path.sep) ? resolvedBase.slice(0, -1) : resolvedBase;
  return resolvedCandidate === normalizedBase || resolvedCandidate.startsWith(normalizedBase + path.sep);
}

export function redactSecrets(text: string): string {
  return text
    .replace(
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gi,
      '[REDACTED_PRIVATE_KEY]'
    )
    .replace(
      /(password|passwd|pwd|secret|api_key|apikey|token|app_key|db_password|db_pass|auth_token|private_key|jwt_secret|aws_secret_access_key|stripe_secret)\s*([=:])\s*(['"]?)([^\s'";,]{3,})\3/gi,
      '$1$2$3[REDACTED]$3'
    )
    .replace(/\b(Bearer\s+)[A-Za-z0-9._\-]{12,}/gi, '$1[REDACTED_TOKEN]')
    .replace(/([a-z]+:\/\/[^:\s/@]+:)([^@\s]+)(@)/gi, '$1[REDACTED]$3')
    .replace(/(sk_live_|pk_live_|AIza|ghp_|github_pat_|xoxb-|xoxp-|AKIA)[A-Za-z0-9_\-]{8,}/g, '[REDACTED_TOKEN]');
}

export function shouldExcludePath(relativePath: string): boolean {
  const norm = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return EXCLUDED_DIRS.some((dir) => norm === dir || norm.startsWith(`${dir}/`));
}

export interface ZipExtractionLimits {
  maxArchiveBytes?: number;
  maxProjectBytes?: number;
  maxFileBytes?: number;
  maxFileCount?: number;
  maxCompressionRatio?: number;
  maxDepth?: number;
  maxArchiveNestingDepth?: number;
  allowedExtensions?: string[];
  blockedExtensions?: string[];
}

export function isScannableFile(
  relativePath: string,
  allowedExtensions?: string[],
  blockedExtensions?: string[]
): boolean {
  const base = path.posix.basename(relativePath.replace(/\\/g, '/'));
  const dotIdx = base.lastIndexOf('.');
  const ext = dotIdx === -1 ? '' : base.slice(dotIdx + 1).toLowerCase();

  if (blockedExtensions && blockedExtensions.length > 0 && ext && blockedExtensions.includes(ext)) {
    return false;
  }
  if (base === 'artisan' || base.startsWith('.env') || base === '.htaccess') {
    return true;
  }
  if (!ext) return false;
  if (allowedExtensions && allowedExtensions.length > 0) {
    return allowedExtensions.includes(ext);
  }
  return ALLOWED_EXTENSIONS.has(ext);
}

export async function extractZipInMemorySafely(
  buffer: Buffer,
  limits?: ZipExtractionLimits
): Promise<{
  ok: boolean;
  error?: string;
  files?: ScannedFileInput[];
  skipped?: { relative_path: string; reason: string }[];
}> {
  const serverCeiling = resolveServerMaxUploadBytes();
  const requestedArchiveMax =
    limits?.maxArchiveBytes === -1
      ? serverCeiling
      : (limits?.maxArchiveBytes ?? SECURITY_LIMITS.MAX_ARCHIVE_BYTES);
  const maxArchiveBytes = Math.min(Math.max(1024, requestedArchiveMax), serverCeiling);
  const maxProjectBytes =
    limits?.maxProjectBytes === -1
      ? serverCeiling * 2
      : Math.max(1024, limits?.maxProjectBytes ?? SECURITY_LIMITS.MAX_PROJECT_BYTES);
  const maxFileBytes =
    limits?.maxFileBytes === -1
      ? Math.min(serverCeiling, 100 * 1024 * 1024)
      : Math.max(1024, limits?.maxFileBytes ?? SECURITY_LIMITS.MAX_FILE_BYTES);
  const maxFileCount =
    limits?.maxFileCount === -1
      ? 25000
      : Math.max(1, limits?.maxFileCount ?? SECURITY_LIMITS.MAX_FILE_COUNT);
  const maxCompressionRatio = limits?.maxCompressionRatio ?? SECURITY_LIMITS.MAX_COMPRESSION_RATIO;
  const maxDepth = limits?.maxDepth ?? 20;
  const maxArchiveNestingDepth = limits?.maxArchiveNestingDepth ?? 3;

  if (buffer.byteLength === 0) {
    return { ok: false, error: 'Empty archive buffer.' };
  }
  if (buffer.byteLength > maxArchiveBytes) {
    const isInfraLimit = requestedArchiveMax > serverCeiling && buffer.byteLength > serverCeiling;
    return {
      ok: false,
      error: isInfraLimit
        ? `Archive exceeds the server hosting upload ceiling of ${Math.round(serverCeiling / (1024 * 1024))} MB (your package allows ${requestedArchiveMax === -1 ? 'unlimited' : `${Math.round(requestedArchiveMax / (1024 * 1024))} MB`}).`
        : `Archive exceeds plan maximum ZIP limit (${Math.round(maxArchiveBytes / (1024 * 1024))} MB).`,
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    return { ok: false, error: 'Unable to parse ZIP archive. Ensure the file is a valid .zip archive.' };
  }

  const entries = Object.values(zip.files);
  if (entries.length > maxFileCount) {
    return { ok: false, error: `Archive exceeds maximum file limit (${maxFileCount}).` };
  }

  const files: ScannedFileInput[] = [];
  const skipped: { relative_path: string; reason: string }[] = [];
  let totalBytes = 0;

  const nonDirNames = entries.filter((e) => !e.dir).map((e) => e.name.replace(/\\/g, '/'));
  for (const entry of entries) {
    if (isUnsafeRelativePath(entry.name)) {
      return { ok: false, error: `Security violation: ZIP Slip or unsafe path detected in entry "${entry.name}".` };
    }
    const unixMode = typeof entry.unixPermissions === 'number' ? (entry.unixPermissions & 0o170000) : 0;
    if (unixMode === 0o120000) {
      return { ok: false, error: `Security violation: Symbolic link blocked in ZIP entry "${entry.name}".` };
    }

    const depth = entry.name.replace(/\\/g, '/').split('/').filter(Boolean).length;
    if (depth > maxDepth) {
      return { ok: false, error: `Security violation: Archive nesting depth exceeds maximum (${maxDepth}).` };
    }

    // Pre-decompression header compression ratio check if internal metadata is available
    const meta = (entry as unknown as { _data?: { uncompressedSize?: number; compressedSize?: number } })._data;
    if (meta && typeof meta.uncompressedSize === 'number' && typeof meta.compressedSize === 'number') {
      const comp = Math.max(1, meta.compressedSize);
      if (meta.uncompressedSize > 1024 * 1024 && meta.uncompressedSize / comp > maxCompressionRatio) {
        return { ok: false, error: `Security violation: Excessive compression ratio in "${entry.name}" (potential ZIP bomb).` };
      }
      if (!entry.dir && meta.uncompressedSize > maxFileBytes * 4 && isScannableFile(entry.name, limits?.allowedExtensions, limits?.blockedExtensions)) {
        return {
          ok: false,
          error: `Archive entry "${entry.name}" exceeds maximum safe per-file limit (${Math.round(maxFileBytes / 1024)} KB).`,
        };
      }
    }
  }

  let commonPrefix = '';
  if (nonDirNames.length > 0) {
    const firstSlash = nonDirNames[0].indexOf('/');
    if (firstSlash > 0) {
      const candidate = nonDirNames[0].slice(0, firstSlash + 1);
      if (nonDirNames.every((n) => n.startsWith(candidate))) {
        commonPrefix = candidate;
      }
    }
  }

  const seenCaseInsensitivePaths = new Set<string>();

  for (const entry of entries) {
    if (entry.dir) continue;
    let rel = entry.name.normalize('NFC').replace(/\\/g, '/');
    if (commonPrefix && rel.startsWith(commonPrefix)) {
      rel = rel.slice(commonPrefix.length);
    }
    if (!rel) continue;

    const lowerKey = rel.toLowerCase();
    if (seenCaseInsensitivePaths.has(lowerKey)) {
      return { ok: false, error: `Security violation: Duplicate or case-colliding archive entry "${rel}".` };
    }
    seenCaseInsensitivePaths.add(lowerKey);

    if (shouldExcludePath(rel)) {
      skipped.push({ relative_path: rel, reason: 'Excluded directory (vendor/node_modules/.git)' });
      continue;
    }

    if (/\.(zip|tar|gz|tgz|rar|7z|exe|dll|so|phar)$/i.test(rel)) {
      if (/\.(zip|tar|gz|tgz|rar|7z)$/i.test(rel) && maxArchiveNestingDepth === 0) {
        return { ok: false, error: `Security violation: Nested archives are disabled by your plan (${rel}).` };
      }
      skipped.push({ relative_path: rel, reason: 'Nested archive or binary executable skipped safely' });
      continue;
    }

    if (!isScannableFile(rel, limits?.allowedExtensions, limits?.blockedExtensions)) {
      skipped.push({ relative_path: rel, reason: 'Non-target binary, asset, or blocked extension' });
      continue;
    }

    const rawBytes = await entry.async('nodebuffer');
    if (rawBytes.byteLength > maxFileBytes) {
      skipped.push({ relative_path: rel, reason: `Exceeds per-file limit (${Math.round(maxFileBytes / 1024)} KB)` });
      continue;
    }
    totalBytes += rawBytes.byteLength;
    if (totalBytes > maxProjectBytes) {
      return {
        ok: false,
        error: `Extracted archive exceeds maximum project size limit (${Math.round(maxProjectBytes / (1024 * 1024))} MB).`,
      };
    }

    files.push({
      relative_path: rel,
      content: rawBytes.toString('utf8'),
      size: rawBytes.byteLength,
    });
  }

  return { ok: true, files, skipped };
}
