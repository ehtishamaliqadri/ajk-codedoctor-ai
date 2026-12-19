/**
 * AJK CodeDoctor AI — Verified SQLite Database Restore Utility
 * Validates SHA-256 checksums against manifest.json and saves .pre-restore.bak copies before restoring.
 * Usage: npx tsx scripts/restore-db.ts <backup-folder-path> [optional-storage-dir]
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export function runDatabaseRestore(backupDirInput: string, customStorageDir?: string): {
  restored: string[];
  safetyBackups: string[];
} {
  const backupDir = path.resolve(backupDirInput);
  const manifestPath = path.join(backupDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Backup manifest not found at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    files: { name: string; bytes: number; sha256: string }[];
  };

  const storageRoot = customStorageDir
    ? path.resolve(customStorageDir)
    : path.resolve(process.env.STORAGE_DIR || path.join(ROOT, 'storage'));

  const destMap: Record<string, string> = {
    'codedoctor.sqlite': customStorageDir
      ? path.join(storageRoot, 'history', 'codedoctor.sqlite')
      : path.resolve(process.env.HISTORY_DB_PATH || path.join(storageRoot, 'history', 'codedoctor.sqlite')),
    'seo.sqlite': customStorageDir
      ? path.join(storageRoot, 'seo', 'seo.sqlite')
      : path.resolve(process.env.SEO_DB_PATH || path.join(storageRoot, 'seo', 'seo.sqlite')),
    'platform.sqlite': customStorageDir
      ? path.join(storageRoot, 'saas', 'platform.sqlite')
      : path.resolve(process.env.PLATFORM_DB_PATH || path.join(storageRoot, 'saas', 'platform.sqlite')),
  };

  const restored: string[] = [];
  const safetyBackups: string[] = [];
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');

  for (const entry of manifest.files) {
    const dest = destMap[entry.name];
    if (!dest) continue;
    const src = path.join(backupDir, entry.name);
    if (!fs.existsSync(src)) {
      throw new Error(`Backup file missing: ${src}`);
    }
    const buf = fs.readFileSync(src);
    const actualHash = crypto.createHash('sha256').update(buf).digest('hex');
    if (actualHash !== entry.sha256) {
      throw new Error(`SHA-256 mismatch for ${entry.name}: expected ${entry.sha256}, got ${actualHash}`);
    }

    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (fs.existsSync(dest)) {
      const bak = `${dest}.pre-restore.${stamp}.bak`;
      fs.copyFileSync(dest, bak);
      safetyBackups.push(bak);
    }
    fs.writeFileSync(dest, buf);
    restored.push(entry.name);
  }

  return { restored, safetyBackups };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const backupDir = process.argv[2];
  if (!backupDir) {
    console.error('Usage: npx tsx scripts/restore-db.ts <backup-folder-path> [optional-storage-dir]');
    process.exit(1);
  }
  const result = runDatabaseRestore(backupDir, process.argv[3]);
  console.log(JSON.stringify({ ok: true, ...result }, null, 2));
}
