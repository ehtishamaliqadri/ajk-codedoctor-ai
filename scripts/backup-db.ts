/**
 * AJK CodeDoctor AI — Verified SQLite Database Backup Utility
 * Backs up codedoctor.sqlite, seo.sqlite, and platform.sqlite with SHA-256 checksums.
 * Usage: npx tsx scripts/backup-db.ts [optional-backup-dir]
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const STORAGE_ROOT = path.resolve(process.env.STORAGE_DIR || path.join(ROOT, 'storage'));
const TARGET_ROOT = path.resolve(process.argv[2] || path.join(ROOT, 'backups'));

const DB_FILES = [
  { name: 'codedoctor.sqlite', path: path.resolve(process.env.HISTORY_DB_PATH || path.join(STORAGE_ROOT, 'history', 'codedoctor.sqlite')) },
  { name: 'seo.sqlite', path: path.resolve(process.env.SEO_DB_PATH || path.join(STORAGE_ROOT, 'seo', 'seo.sqlite')) },
  { name: 'platform.sqlite', path: path.resolve(process.env.PLATFORM_DB_PATH || path.join(STORAGE_ROOT, 'saas', 'platform.sqlite')) },
];

export function runDatabaseBackup(customStorageDir?: string, customTargetDir?: string): {
  backupDir: string;
  files: { name: string; bytes: number; sha256: string }[];
  manifestPath: string;
} {
  const storageRoot = customStorageDir ? path.resolve(customStorageDir) : STORAGE_ROOT;
  const targetRoot = customTargetDir ? path.resolve(customTargetDir) : TARGET_ROOT;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(targetRoot, `backup-${stamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const sources = customStorageDir
    ? [
        { name: 'codedoctor.sqlite', path: path.join(storageRoot, 'history', 'codedoctor.sqlite') },
        { name: 'seo.sqlite', path: path.join(storageRoot, 'seo', 'seo.sqlite') },
        { name: 'platform.sqlite', path: path.join(storageRoot, 'saas', 'platform.sqlite') },
      ]
    : DB_FILES;

  const files: { name: string; bytes: number; sha256: string }[] = [];
  for (const db of sources) {
    if (!fs.existsSync(db.path)) continue;
    const dest = path.join(backupDir, db.name);
    fs.copyFileSync(db.path, dest);
    const buf = fs.readFileSync(dest);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    files.push({ name: db.name, bytes: buf.byteLength, sha256 });
  }

  const manifestPath = path.join(backupDir, 'manifest.json');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({ app: 'AJK CodeDoctor AI', version: '0.1.0', created_at: new Date().toISOString(), files }, null, 2),
    'utf8'
  );
  return { backupDir, files, manifestPath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = runDatabaseBackup();
  console.log(JSON.stringify({ ok: true, ...result }, null, 2));
}
