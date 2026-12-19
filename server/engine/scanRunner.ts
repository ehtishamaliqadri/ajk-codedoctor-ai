/**
 * AJK CodeDoctor AI — Scan Runner & Context Builder
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ProjectContext, ScanFinding, ScanMode, ScanReport, ScannedFileInput } from '../types.ts';
import {
  runCodeQualityAnalyzer,
  runComposerAnalyzer,
  runDatabaseConfigurationAnalyzer,
  runDeploymentAnalyzer,
  runEnvironmentAnalyzer,
  runErrorAnalyzer,
  runLaravelAnalyzer,
  runPermissionAnalyzer,
  runPhpExtensionAnalyzer,
  runPhpStaticAnalyzer,
  runPhpSyntaxAnalyzer,
  runPhpVersionAnalyzer,
  runSecurityAnalyzer,
} from './analyzers.ts';
import { isPathInsideBase, isScannableFile, redactSecrets, sanitizeProjectLabel, SECURITY_LIMITS, shouldExcludePath } from './securityUtils.ts';

const MODE_MAP: Record<Exclude<ScanMode, 'custom'>, string[]> = {
  quick: ['syntax', 'environment', 'security'],
  full: ['syntax', 'static', 'version', 'extensions', 'laravel', 'composer', 'environment', 'database', 'security', 'permissions', 'deployment', 'quality', 'errors'],
  php: ['syntax', 'static', 'version', 'extensions', 'quality', 'errors'],
  laravel: ['laravel', 'composer', 'environment', 'database', 'permissions', 'deployment'],
  security: ['security', 'environment', 'permissions'],
  deployment: ['deployment', 'version', 'extensions', 'composer', 'environment', 'database', 'permissions'],
};

const ANALYZER_REGISTRY: Record<string, { label: string; fn: (ctx: ProjectContext) => ScanFinding[] }> = {
  syntax: { label: 'PhpSyntaxAnalyzer', fn: runPhpSyntaxAnalyzer },
  static: { label: 'PhpStaticAnalyzer', fn: runPhpStaticAnalyzer },
  version: { label: 'PhpVersionAnalyzer', fn: runPhpVersionAnalyzer },
  extensions: { label: 'PhpExtensionAnalyzer', fn: runPhpExtensionAnalyzer },
  laravel: { label: 'LaravelAnalyzer', fn: runLaravelAnalyzer },
  composer: { label: 'ComposerAnalyzer', fn: runComposerAnalyzer },
  environment: { label: 'EnvironmentAnalyzer', fn: runEnvironmentAnalyzer },
  database: { label: 'DatabaseConfigurationAnalyzer', fn: runDatabaseConfigurationAnalyzer },
  security: { label: 'SecurityAnalyzer', fn: runSecurityAnalyzer },
  permissions: { label: 'PermissionAnalyzer', fn: runPermissionAnalyzer },
  deployment: { label: 'DeploymentAnalyzer', fn: runDeploymentAnalyzer },
  quality: { label: 'CodeQualityAnalyzer', fn: runCodeQualityAnalyzer },
  errors: { label: 'ErrorAnalyzer', fn: runErrorAnalyzer },
};

export function collectDirectorySafely(rootDir: string): {
  files: ScannedFileInput[];
  skipped: { relative_path: string; reason: string }[];
  directorySet: Set<string>;
} {
  const realRoot = fs.realpathSync(rootDir);
  const files: ScannedFileInput[] = [];
  const skipped: { relative_path: string; reason: string }[] = [];
  const directorySet = new Set<string>();
  let totalBytes = 0;

  function walk(dir: string) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(realRoot, full).replace(/\\/g, '/');

      if (entry.isSymbolicLink()) {
        skipped.push({ relative_path: rel, reason: 'Symbolic link skipped for security' });
        continue;
      }
      if (!isPathInsideBase(realRoot, full)) {
        skipped.push({ relative_path: rel, reason: 'Path outside project boundary' });
        continue;
      }
      if (entry.isDirectory()) {
        if (shouldExcludePath(rel)) {
          skipped.push({ relative_path: rel, reason: 'Excluded directory' });
          continue;
        }
        directorySet.add(rel);
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (files.length >= SECURITY_LIMITS.MAX_FILE_COUNT) {
        skipped.push({ relative_path: rel, reason: 'Maximum file count exceeded' });
        continue;
      }
      const stat = fs.statSync(full);
      if (stat.size > SECURITY_LIMITS.MAX_FILE_BYTES) {
        skipped.push({
          relative_path: rel,
          reason: `Exceeds ${Math.round(SECURITY_LIMITS.MAX_FILE_BYTES / (1024 * 1024))} MB per-file limit`,
        });
        continue;
      }
      if (!isScannableFile(rel)) {
        skipped.push({ relative_path: rel, reason: 'Non-target extension' });
        continue;
      }
      if (totalBytes + stat.size > SECURITY_LIMITS.MAX_PROJECT_BYTES) {
        skipped.push({ relative_path: rel, reason: 'Project size limit exceeded' });
        continue;
      }
      totalBytes += stat.size;
      files.push({
        relative_path: rel,
        content: fs.readFileSync(full, 'utf8'),
        size: stat.size,
        permissions: stat.mode & 0o777,
      });
    }
  }

  walk(realRoot);
  return { files, skipped, directorySet };
}

export function buildProjectContext(
  projectLabel: string,
  files: ScannedFileInput[],
  skipped: { relative_path: string; reason: string }[] = [],
  directorySet?: Set<string>
): ProjectContext {
  const dirs = directorySet ?? new Set<string>();
  for (const f of files) {
    const parts = f.relative_path.replace(/\\/g, '/').split('/');
    for (let i = 1; i < parts.length; i++) {
      dirs.add(parts.slice(0, i).join('/'));
    }
  }

  const composerFile = files.find((f) => f.relative_path === 'composer.json');
  let composerData: Record<string, unknown> | null = null;
  if (composerFile) {
    try {
      const parsed = JSON.parse(composerFile.content);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        composerData = parsed as Record<string, unknown>;
      }
    } catch {
      composerData = null;
    }
  }

  const reqObj = composerData?.require as Record<string, unknown> | undefined;
  const isLaravel = files.some((f) => f.relative_path === 'artisan') || Boolean(reqObj && 'laravel/framework' in reqObj);

  const phpFiles = files.filter((f) => {
    const lower = f.relative_path.toLowerCase();
    return lower.endsWith('.php') || lower.endsWith('.phtml') || lower.endsWith('.inc');
  });

  return {
    project_label: sanitizeProjectLabel(projectLabel),
    is_laravel: isLaravel,
    has_composer_json: Boolean(composerFile),
    has_composer_lock: files.some((f) => f.relative_path === 'composer.lock'),
    composer_data: composerData,
    files,
    php_files: phpFiles,
    skipped_files: skipped,
    total_size: files.reduce((acc, f) => acc + f.size, 0),
    directory_set: dirs,
  };
}

export function executeScan(
  ctx: ProjectContext,
  scanMode: ScanMode = 'full',
  customCategories: string[] = [],
  options?: { shouldCancel?: () => boolean }
): ScanReport {
  const start = Date.now();
  const categories = scanMode === 'custom' && customCategories.length > 0
    ? customCategories
    : MODE_MAP[scanMode === 'custom' ? 'full' : scanMode];

  const findings: ScanFinding[] = [];
  let cancelled = false;
  const ran = new Set<string>();

  for (const cat of categories) {
    if (options?.shouldCancel?.()) {
      cancelled = true;
      break;
    }
    const mod = ANALYZER_REGISTRY[cat];
    if (!mod || ran.has(mod.label)) continue;
    ran.add(mod.label);
    const results = mod.fn(ctx);
    for (const r of results) {
      findings.push({
        ...r,
        error_description: redactSecrets(r.error_description),
        technical_explanation: redactSecrets(r.technical_explanation),
        suggested_fix: redactSecrets(r.suggested_fix),
      });
    }
  }

  const summary = {
    files_examined: ctx.files.length,
    files_skipped: ctx.skipped_files.length,
    total_checks: findings.length,
    passed_count: findings.filter((f) => f.status === 'PASS').length,
    failed_count: findings.filter((f) => f.status === 'FAIL').length,
    warning_count: findings.filter((f) => f.status === 'WARNING').length,
    info_count: findings.filter((f) => f.status === 'INFO').length,
    skipped_count: findings.filter((f) => f.status === 'SKIPPED').length,
    error_count: findings.filter((f) => f.status === 'ERROR').length,
    critical_count: findings.filter((f) => f.severity === 'CRITICAL' && f.status !== 'PASS').length,
  };

  // Build per-file security & diagnostic breakdown
  const fileMap = new Map<string, { file_path: string; total_findings: number; critical: number; high: number; medium: number; low: number }>();
  for (const f of findings) {
    if (!f.file_path || f.file_path === '.' || f.status === 'PASS' || f.status === 'SKIPPED') continue;
    let entry = fileMap.get(f.file_path);
    if (!entry) {
      entry = { file_path: f.file_path, total_findings: 0, critical: 0, high: 0, medium: 0, low: 0 };
      fileMap.set(f.file_path, entry);
    }
    entry.total_findings++;
    if (f.severity === 'CRITICAL') entry.critical++;
    else if (f.severity === 'HIGH') entry.high++;
    else if (f.severity === 'MEDIUM') entry.medium++;
    else if (f.severity === 'LOW') entry.low++;
  }
  const file_breakdown = Array.from(fileMap.values())
    .map((e) => ({
      ...e,
      highest_severity: (e.critical > 0
        ? 'CRITICAL'
        : e.high > 0
          ? 'HIGH'
          : e.medium > 0
            ? 'MEDIUM'
            : e.low > 0
              ? 'LOW'
              : 'INFO') as ScanFinding['severity'],
    }))
    .sort((a, b) => b.critical - a.critical || b.high - a.high || b.total_findings - a.total_findings);

  return {
    id: `scan_${crypto.randomBytes(6).toString('hex')}`,
    project_label: ctx.project_label,
    scan_mode: scanMode,
    status: cancelled ? 'CANCELLED' : 'COMPLETED',
    app_version: '0.1.0',
    is_laravel: ctx.is_laravel,
    duration_ms: Math.max(1, Date.now() - start),
    created_at: new Date().toISOString(),
    summary,
    findings,
    file_breakdown,
    limitations: [
      'Static pattern checks (HEURISTIC) highlight potentially unsafe code but do not prove runtime exploitability.',
      'Scanned source files and Composer scripts are never executed.',
      'Live hosting server settings (cPanel PHP selector, Nginx/Apache config, TLS, firewall) cannot be inspected locally.',
      'Secret values in .env and source files are automatically redacted and never stored.',
    ],
  };
}
