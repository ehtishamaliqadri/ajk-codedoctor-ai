/**
 * AJK CodeDoctor AI — HTML, JSON & CSV Report Generator (Secret-Redacted)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import type { ScanReport } from '../types.ts';
import { redactSecrets } from './securityUtils.ts';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function generateJsonReport(report: ScanReport): string {
  return redactSecrets(JSON.stringify(report, null, 2));
}

export function generateCsvReport(report: ScanReport): string {
  const esc = (v: string | number | null) => {
    let s = redactSecrets(v === null ? '' : String(v));
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = [
    'Check ID', 'Check Name', 'Category', 'Status', 'Severity',
    'File Path', 'Line Number', 'Description', 'Technical Explanation',
    'Suggested Fix', 'Verification Status', 'Scanner Name',
  ].map(esc).join(',');

  const rows = report.findings.map((f) => [
    f.check_id, f.check_name, f.category, f.status, f.severity,
    f.file_path, f.line_number, f.error_description, f.technical_explanation,
    f.suggested_fix, f.verification_status, f.scanner_name,
  ].map(esc).join(','));

  return [header, ...rows].join('\n');
}

export function generateHtmlReport(report: ScanReport): string {
  const s = report.summary;
  const rows = report.findings.map((f) => `
    <tr>
      <td>${escapeHtml(f.check_id)}</td>
      <td>${escapeHtml(f.status)}</td>
      <td>${escapeHtml(f.severity)}</td>
      <td>${escapeHtml(f.check_name)}</td>
      <td><code>${escapeHtml(f.file_path)}${f.line_number !== null ? `:${f.line_number}` : ''}</code></td>
      <td>${escapeHtml(redactSecrets(f.error_description))}</td>
      <td>${escapeHtml(redactSecrets(f.suggested_fix))}</td>
    </tr>
  `).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>AJK CodeDoctor AI Report — ${escapeHtml(report.project_label)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 32px; color: #0f172a; background: #f8fafc; }
  h1 { margin: 0 0 4px; }
  .meta { color: #475569; margin: 0 0 20px; font-size: 14px; }
  .summary { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 24px; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e2e8f0; }
  th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 13px; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; }
  .limits { margin-top: 24px; padding: 16px; background: #fff; border: 1px solid #e2e8f0; font-size: 13px; color: #334155; }
</style>
</head>
<body>
  <h1>AJK CodeDoctor AI — Diagnostic Report</h1>
  <p class="meta">Project: ${escapeHtml(report.project_label)} · Mode: ${escapeHtml(report.scan_mode)} · Date: ${escapeHtml(report.created_at)} · Version: ${escapeHtml(report.app_version)}</p>
  <div class="summary">
    <span><strong>Files Examined:</strong> ${s.files_examined}</span>
    <span><strong>Skipped:</strong> ${s.files_skipped}</span>
    <span><strong>Checks:</strong> ${s.total_checks}</span>
    <span><strong>Passed:</strong> ${s.passed_count}</span>
    <span><strong>Failed:</strong> ${s.failed_count}</span>
    <span><strong>Warnings:</strong> ${s.warning_count}</span>
    <span><strong>Critical:</strong> ${s.critical_count}</span>
  </div>
  <table>
    <thead><tr><th>ID</th><th>Status</th><th>Severity</th><th>Check</th><th>Location</th><th>Description</th><th>Suggested Fix</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="limits">
    <strong>Scanner Limitations:</strong>
    <ul>${report.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
    <p>&copy; ${new Date().getFullYear()} AJK CodeDoctor AI. All Rights Reserved. &middot; Developer By: Ehtisham Ali Qadri</p>
  </div>
</body>
</html>`;
}
