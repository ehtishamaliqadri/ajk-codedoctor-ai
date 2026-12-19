-- AJK CodeDoctor AI — SQLite Database Schema
-- Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
-- Stores scan metadata and report summaries only. Never stores complete source code or secrets.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    project_label TEXT NOT NULL,
    scan_mode TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'COMPLETED',
    is_laravel INTEGER NOT NULL DEFAULT 0,
    files_examined INTEGER NOT NULL DEFAULT 0,
    files_skipped INTEGER NOT NULL DEFAULT 0,
    total_checks INTEGER NOT NULL DEFAULT 0,
    passed_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    warning_count INTEGER NOT NULL DEFAULT 0,
    info_count INTEGER NOT NULL DEFAULT 0,
    skipped_count INTEGER NOT NULL DEFAULT 0,
    error_count INTEGER NOT NULL DEFAULT 0,
    critical_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    report_path TEXT DEFAULT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scan_findings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id TEXT NOT NULL,
    check_id TEXT NOT NULL,
    check_name TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL,
    severity TEXT NOT NULL,
    file_path TEXT NOT NULL,
    line_number INTEGER DEFAULT NULL,
    error_description TEXT NOT NULL,
    technical_explanation TEXT NOT NULL,
    suggested_fix TEXT NOT NULL,
    verification_status TEXT NOT NULL,
    scanner_name TEXT NOT NULL,
    FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_findings_scan_id ON scan_findings(scan_id);
CREATE INDEX IF NOT EXISTS idx_findings_status ON scan_findings(status);
CREATE INDEX IF NOT EXISTS idx_findings_severity ON scan_findings(severity);
