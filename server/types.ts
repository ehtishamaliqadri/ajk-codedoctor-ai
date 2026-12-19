/**
 * AJK CodeDoctor AI — Shared TypeScript Types
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

export type CheckStatus = 'PASS' | 'FAIL' | 'WARNING' | 'INFO' | 'SKIPPED' | 'ERROR';
export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type VerificationStatus = 'CONFIRMED' | 'HEURISTIC' | 'UNVERIFIED';
export type ScanMode = 'quick' | 'full' | 'php' | 'laravel' | 'security' | 'deployment' | 'custom';

export interface ScanFinding {
  check_id: string;
  check_name: string;
  category: string;
  status: CheckStatus;
  severity: SeverityLevel;
  file_path: string;
  line_number: number | null;
  error_description: string;
  technical_explanation: string;
  suggested_fix: string;
  verification_status: VerificationStatus;
  scanner_name: string;
}

export interface ScanSummary {
  files_examined: number;
  files_skipped: number;
  total_checks: number;
  passed_count: number;
  failed_count: number;
  warning_count: number;
  info_count: number;
  skipped_count: number;
  error_count: number;
  critical_count: number;
}

export interface FileSecuritySummary {
  file_path: string;
  total_findings: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  highest_severity: SeverityLevel;
}

export interface ScanReport {
  id: string;
  project_label: string;
  scan_mode: ScanMode;
  status: 'COMPLETED' | 'CANCELLED';
  app_version: string;
  is_laravel: boolean;
  duration_ms: number;
  created_at: string;
  summary: ScanSummary;
  findings: ScanFinding[];
  file_breakdown?: FileSecuritySummary[];
  limitations: string[];
}

export interface ScannedFileInput {
  relative_path: string;
  content: string;
  size: number;
  permissions?: number;
}

export interface ProjectContext {
  project_label: string;
  is_laravel: boolean;
  has_composer_json: boolean;
  has_composer_lock: boolean;
  composer_data: Record<string, unknown> | null;
  files: ScannedFileInput[];
  php_files: ScannedFileInput[];
  skipped_files: { relative_path: string; reason: string }[];
  total_size: number;
  directory_set: Set<string>;
}
