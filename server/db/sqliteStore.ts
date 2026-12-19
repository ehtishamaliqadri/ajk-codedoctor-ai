/**
 * AJK CodeDoctor AI — Cross-Platform SQLite Persistent Scan History Store
 * Supports Node.js native node:sqlite and pure-WASM sql.js (for Electron Windows builds).
 * Includes integrity checks, corrupt-DB quarantine recovery, schema versioning, and backup/restore.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Stores scan summaries and findings only; never stores raw project source code or secrets.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import type { ScanFinding, ScanMode, ScanReport } from '../types.ts';

const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'ascii');
const CURRENT_SCHEMA_VERSION = 2;

const SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};

  CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    project_label TEXT NOT NULL,
    scan_mode TEXT NOT NULL,
    status TEXT NOT NULL,
    app_version TEXT NOT NULL,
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
    limitations_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    user_id TEXT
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
    line_number INTEGER,
    error_description TEXT NOT NULL,
    technical_explanation TEXT NOT NULL,
    suggested_fix TEXT NOT NULL,
    verification_status TEXT NOT NULL,
    scanner_name TEXT NOT NULL,
    FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
  );
`;

interface NativeSqliteDb {
  exec(sql: string): void;
  close?: () => void;
  prepare(sql: string): {
    run(...params: unknown[]): { changes?: number | bigint };
    all(...params: unknown[]): Record<string, unknown>[];
    get(...params: unknown[]): Record<string, unknown> | undefined;
  };
}

export class SqliteScanStore {
  private readonly dbPath: string;
  private readonly preferSqlJs: boolean;
  private readonly wasmPath?: string;
  private nativeDb: NativeSqliteDb | null = null;
  private sqlJsStatic: SqlJsStatic | null = null;
  private sqlJsDb: SqlJsDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private recoveryNotice: string | null = null;

  constructor(dbPath: string, options?: { preferSqlJs?: boolean; wasmPath?: string }) {
    this.dbPath = dbPath;
    this.preferSqlJs = Boolean(options?.preferSqlJs);
    this.wasmPath = options?.wasmPath;

    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!this.preferSqlJs) {
      try {
        const req = typeof require === 'function' ? require : createRequire(import.meta.url);
        const mod = req('node:sqlite') as { DatabaseSync: new (p: string) => NativeSqliteDb };
        this.openNativeWithRecovery(mod.DatabaseSync);
        return;
      } catch {
        // Fallback cleanly to sql.js when node:sqlite is unavailable (e.g. Electron runtime)
      }
    }

    this.initPromise = this.initSqlJs(this.wasmPath);
  }

  private openNativeWithRecovery(DatabaseSync: new (p: string) => NativeSqliteDb): void {
    try {
      const db = new DatabaseSync(this.dbPath);
      db.exec('PRAGMA busy_timeout = 5000;');
      const qc = db.prepare('PRAGMA quick_check').get() as Record<string, unknown> | undefined;
      const qcVal = qc ? Object.values(qc)[0] : 'ok';
      if (qcVal !== 'ok') {
        throw new Error(`Integrity check failed: ${String(qcVal)}`);
      }
      db.exec(SCHEMA_SQL);
      this.nativeDb = db;
      this.ensureAdditiveMigrations();
    } catch {
      this.quarantineCorruptFile();
      const db = new DatabaseSync(this.dbPath);
      db.exec('PRAGMA busy_timeout = 5000;');
      db.exec(SCHEMA_SQL);
      this.nativeDb = db;
      this.ensureAdditiveMigrations();
    }
  }

  private ensureAdditiveMigrations(): void {
    const cols = this.queryAll('PRAGMA table_info(scans)').map((c) => String(c.name));
    if (!cols.includes('user_id')) {
      this.runStmt('ALTER TABLE scans ADD COLUMN user_id TEXT');
      this.persistSqlJs();
    }
  }

  private quarantineCorruptFile(): void {
    if (!fs.existsSync(this.dbPath)) return;
    const backupPath = `${this.dbPath}.corrupt.${Date.now()}.bak`;
    try {
      fs.renameSync(this.dbPath, backupPath);
      this.recoveryNotice = `Corrupted SQLite history database was quarantined safely to ${path.basename(backupPath)} and replaced with a clean database.`;
    } catch {
      // Leave recovery notice null if rename failed
    }
  }

  private async loadSqlJsStatic(explicitWasmPath?: string): Promise<SqlJsStatic> {
    if (this.sqlJsStatic) return this.sqlJsStatic;
    const sqlMod = (await import('sql.js')) as {
      default?: (cfg?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>;
    };
    const initSqlJs =
      typeof sqlMod.default === 'function'
        ? sqlMod.default
        : (sqlMod as unknown as (cfg?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>);

    this.sqlJsStatic = await initSqlJs({
      locateFile: (file: string) => {
        if (explicitWasmPath && fs.existsSync(explicitWasmPath)) {
          return explicitWasmPath;
        }
        const currentDir = typeof __dirname !== 'undefined'
          ? __dirname
          : path.dirname(fileURLToPath(import.meta.url));
        const siblingWasm = path.join(currentDir, file);
        if (fs.existsSync(siblingWasm)) {
          return siblingWasm;
        }
        return path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file);
      },
    });
    return this.sqlJsStatic;
  }

  private async initSqlJs(explicitWasmPath?: string): Promise<void> {
    const SQL = await this.loadSqlJsStatic(explicitWasmPath);
    const existing = fs.existsSync(this.dbPath) ? fs.readFileSync(this.dbPath) : undefined;
    try {
      const db = existing ? new SQL.Database(existing) : new SQL.Database();
      if (existing) {
        const res = db.exec('PRAGMA quick_check');
        const checkVal = res?.[0]?.values?.[0]?.[0];
        if (checkVal !== 'ok') {
          db.close();
          throw new Error('Corrupt SQLite file detected');
        }
      }
      db.exec(SCHEMA_SQL);
      this.sqlJsDb = db;
      this.ensureAdditiveMigrations();
      if (!existing) {
        this.persistSqlJs();
      }
    } catch {
      this.quarantineCorruptFile();
      const freshDb = new SQL.Database();
      freshDb.exec(SCHEMA_SQL);
      this.sqlJsDb = freshDb;
      this.ensureAdditiveMigrations();
      this.persistSqlJs();
    }
  }

  async ensureReady(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  getRecoveryNotice(): string | null {
    return this.recoveryNotice;
  }

  private persistSqlJs(): void {
    if (!this.sqlJsDb) return;
    const data = this.sqlJsDb.export();
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.dbPath);
  }

  private queryAll(sql: string, params: unknown[] = []): Record<string, unknown>[] {
    if (this.nativeDb) {
      return this.nativeDb.prepare(sql).all(...params);
    }
    if (!this.sqlJsDb) {
      throw new Error('SQLite store is not initialized yet. Call ensureReady() first.');
    }
    const stmt = this.sqlJsDb.prepare(sql);
    try {
      if (params.length > 0) stmt.bind(params as (string | number | null | Uint8Array)[]);
      const rows: Record<string, unknown>[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as Record<string, unknown>);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  private runStmt(sql: string, params: unknown[] = []): number {
    if (this.nativeDb) {
      const info = this.nativeDb.prepare(sql).run(...params);
      return Number(info.changes ?? 0);
    }
    if (!this.sqlJsDb) {
      throw new Error('SQLite store is not initialized yet. Call ensureReady() first.');
    }
    this.sqlJsDb.run(sql, params as (string | number | null | Uint8Array)[]);
    return this.sqlJsDb.getRowsModified();
  }

  saveScan(report: ScanReport, userId: string | null = null): void {
    if (report.status !== 'COMPLETED') return;

    const exec = (sql: string) => {
      if (this.nativeDb) this.nativeDb.exec(sql);
      else if (this.sqlJsDb) this.sqlJsDb.exec(sql);
    };

    exec('BEGIN');
    try {
      const s = report.summary;
      this.runStmt(
        `INSERT OR REPLACE INTO scans (
          id, project_label, scan_mode, status, app_version, is_laravel,
          files_examined, files_skipped, total_checks,
          passed_count, failed_count, warning_count, info_count,
          skipped_count, error_count, critical_count, duration_ms,
          limitations_json, created_at, user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          report.id,
          report.project_label,
          report.scan_mode,
          report.status,
          report.app_version,
          report.is_laravel ? 1 : 0,
          s.files_examined,
          s.files_skipped,
          s.total_checks,
          s.passed_count,
          s.failed_count,
          s.warning_count,
          s.info_count,
          s.skipped_count,
          s.error_count,
          s.critical_count,
          report.duration_ms,
          JSON.stringify(report.limitations),
          report.created_at,
          userId,
        ]
      );

      this.runStmt('DELETE FROM scan_findings WHERE scan_id = ?', [report.id]);

      for (const f of report.findings) {
        this.runStmt(
          `INSERT INTO scan_findings (
            scan_id, check_id, check_name, category, status, severity,
            file_path, line_number, error_description, technical_explanation,
            suggested_fix, verification_status, scanner_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            report.id,
            f.check_id,
            f.check_name,
            f.category,
            f.status,
            f.severity,
            f.file_path,
            f.line_number,
            f.error_description,
            f.technical_explanation,
            f.suggested_fix,
            f.verification_status,
            f.scanner_name,
          ]
        );
      }
      exec('COMMIT');
      this.persistSqlJs();
    } catch (err) {
      exec('ROLLBACK');
      throw err;
    }
  }

  listScans(userId?: string | null): Omit<ScanReport, 'findings' | 'limitations'>[] {
    const rows = userId
      ? this.queryAll('SELECT * FROM scans WHERE user_id = ? ORDER BY created_at DESC', [userId])
      : this.queryAll('SELECT * FROM scans ORDER BY created_at DESC');
    return rows.map((r) => ({
      id: String(r.id),
      project_label: String(r.project_label),
      scan_mode: String(r.scan_mode) as ScanMode,
      status: String(r.status) as 'COMPLETED' | 'CANCELLED',
      app_version: String(r.app_version),
      is_laravel: Boolean(r.is_laravel),
      duration_ms: Number(r.duration_ms),
      created_at: String(r.created_at),
      summary: {
        files_examined: Number(r.files_examined),
        files_skipped: Number(r.files_skipped),
        total_checks: Number(r.total_checks),
        passed_count: Number(r.passed_count),
        failed_count: Number(r.failed_count),
        warning_count: Number(r.warning_count),
        info_count: Number(r.info_count),
        skipped_count: Number(r.skipped_count),
        error_count: Number(r.error_count),
        critical_count: Number(r.critical_count),
      },
    }));
  }

  getScanWithOwner(id: string): { scan: ScanReport; user_id: string | null } | null {
    const scanRows = this.queryAll('SELECT * FROM scans WHERE id = ? LIMIT 1', [id]);
    const scanRow = scanRows[0];
    if (!scanRow) return null;

    const findingRows = this.queryAll('SELECT * FROM scan_findings WHERE scan_id = ? ORDER BY id ASC', [id]);
    const findings: ScanFinding[] = findingRows.map((f) => ({
      check_id: String(f.check_id),
      check_name: String(f.check_name),
      category: String(f.category),
      status: f.status as ScanFinding['status'],
      severity: f.severity as ScanFinding['severity'],
      file_path: String(f.file_path),
      line_number: f.line_number === null ? null : Number(f.line_number),
      error_description: String(f.error_description),
      technical_explanation: String(f.technical_explanation),
      suggested_fix: String(f.suggested_fix),
      verification_status: f.verification_status as ScanFinding['verification_status'],
      scanner_name: String(f.scanner_name),
    }));

    let limitations: string[] = [];
    try {
      limitations = JSON.parse(String(scanRow.limitations_json || '[]'));
    } catch {
      limitations = [];
    }

    return {
      user_id: scanRow.user_id ? String(scanRow.user_id) : null,
      scan: {
        id: String(scanRow.id),
        project_label: String(scanRow.project_label),
        scan_mode: String(scanRow.scan_mode) as ScanMode,
        status: String(scanRow.status) as 'COMPLETED' | 'CANCELLED',
        app_version: String(scanRow.app_version),
        is_laravel: Boolean(scanRow.is_laravel),
        duration_ms: Number(scanRow.duration_ms),
        created_at: String(scanRow.created_at),
        summary: {
          files_examined: Number(scanRow.files_examined),
          files_skipped: Number(scanRow.files_skipped),
          total_checks: Number(scanRow.total_checks),
          passed_count: Number(scanRow.passed_count),
          failed_count: Number(scanRow.failed_count),
          warning_count: Number(scanRow.warning_count),
          info_count: Number(scanRow.info_count),
          skipped_count: Number(scanRow.skipped_count),
          error_count: Number(scanRow.error_count),
          critical_count: Number(scanRow.critical_count),
        },
        findings,
        limitations,
      },
    };
  }

  getScan(id: string): ScanReport | null {
    return this.getScanWithOwner(id)?.scan ?? null;
  }

  deleteScanOwned(id: string, userId: string, isAdmin: boolean): boolean {
    const changes = isAdmin
      ? this.runStmt('DELETE FROM scans WHERE id = ?', [id])
      : this.runStmt('DELETE FROM scans WHERE id = ? AND user_id = ?', [id, userId]);
    if (changes > 0) this.persistSqlJs();
    return changes > 0;
  }

  deleteScan(id: string): boolean {
    const changes = this.runStmt('DELETE FROM scans WHERE id = ?', [id]);
    if (changes > 0) this.persistSqlJs();
    return changes > 0;
  }

  clearAll(): void {
    this.runStmt('DELETE FROM scans');
    this.persistSqlJs();
  }

  exportDatabaseBytes(): Buffer {
    if (this.sqlJsDb) {
      this.persistSqlJs();
      return Buffer.from(this.sqlJsDb.export());
    }
    if (!fs.existsSync(this.dbPath)) {
      throw new Error('History database file does not exist yet.');
    }
    return fs.readFileSync(this.dbPath);
  }

  backupTo(destPath: string): void {
    const bytes = this.exportDatabaseBytes();
    const tmpPath = `${destPath}.tmp`;
    fs.writeFileSync(tmpPath, bytes);
    fs.renameSync(tmpPath, destPath);
  }

  async restoreFromBytes(rawBytes: Buffer): Promise<{ restoredCount: number }> {
    if (rawBytes.byteLength < 100 || !rawBytes.subarray(0, SQLITE_HEADER.length).equals(SQLITE_HEADER)) {
      throw new Error('Invalid backup file: not a valid SQLite 3 database.');
    }
    if (rawBytes.byteLength > 100 * 1024 * 1024) {
      throw new Error('Backup file exceeds 100 MB safety limit.');
    }

    // Validate integrity and schema via sql.js in memory before touching active database
    const SQL = await this.loadSqlJsStatic(this.wasmPath);
    const candidateDb = new SQL.Database(rawBytes);
    let restoredCount = 0;
    try {
      const qc = candidateDb.exec('PRAGMA quick_check');
      if (qc?.[0]?.values?.[0]?.[0] !== 'ok') {
        throw new Error('Backup integrity check failed.');
      }
      const tablesRes = candidateDb.exec(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('scans', 'scan_findings')"
      );
      const tableNames = (tablesRes?.[0]?.values ?? []).map((r) => String(r[0]));
      if (!tableNames.includes('scans') || !tableNames.includes('scan_findings')) {
        throw new Error('Backup database is missing required AJK CodeDoctor AI scan tables.');
      }
      const countRes = candidateDb.exec('SELECT COUNT(*) FROM scans');
      restoredCount = Number(countRes?.[0]?.values?.[0]?.[0] ?? 0);
    } finally {
      candidateDb.close();
    }

    // Preserve safety snapshot of current DB prior to replacement
    if (fs.existsSync(this.dbPath)) {
      const safetySnap = `${this.dbPath}.pre-restore.${Date.now()}.bak`;
      fs.copyFileSync(this.dbPath, safetySnap);
    }

    if (this.nativeDb) {
      try {
        this.nativeDb.close?.();
      } catch {
        // Ignore close failure before swap
      }
      this.nativeDb = null;
    }
    if (this.sqlJsDb) {
      this.sqlJsDb.close();
      this.sqlJsDb = null;
    }

    const tmpPath = `${this.dbPath}.restore.tmp`;
    fs.writeFileSync(tmpPath, rawBytes);
    fs.renameSync(tmpPath, this.dbPath);

    if (!this.preferSqlJs) {
      try {
        const req = typeof require === 'function' ? require : createRequire(import.meta.url);
        const mod = req('node:sqlite') as { DatabaseSync: new (p: string) => NativeSqliteDb };
        this.openNativeWithRecovery(mod.DatabaseSync);
        return { restoredCount };
      } catch {
        // Fallback cleanly to sql.js
      }
    }

    await this.initSqlJs(this.wasmPath);
    return { restoredCount };
  }

  close(): void {
    try {
      this.persistSqlJs();
    } catch {
      // Ignore final flush errors if DB already closed
    }
    if (this.sqlJsDb) {
      this.sqlJsDb.close();
      this.sqlJsDb = null;
    }
    if (this.nativeDb) {
      try {
        this.nativeDb.close?.();
      } catch {
        // Ignore close errors
      }
      this.nativeDb = null;
    }
  }
}
