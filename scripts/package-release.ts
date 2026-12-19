/**
 * AJK CodeDoctor AI — Reproducible Web Production Release Packager
 * Creates release/ajk-codedoctor-ai-web-v0.1.0.tar.gz containing ONLY production files
 * (excludes .env, secrets, node_modules, storage, SQLite DBs, tests, .git, caches, and temp files)
 * and generates release/SHA256SUMS.web.txt.
 * Usage: npx tsx scripts/package-release.ts
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const RELEASE_DIR = path.join(ROOT, 'release');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string };
const ARCHIVE_NAME = `ajk-codedoctor-ai-web-v${PKG.version}.tar.gz`;
const ARCHIVE_PATH = path.join(RELEASE_DIR, ARCHIVE_NAME);

const INCLUDE_PATHS = [
  'dist',
  'server.ts',
  'server',
  'shared',
  'src',
  'scripts/backup-db.ts',
  'scripts/restore-db.ts',
  'scripts/run-monitor-worker.ts',
  'deploy',
  'build/icon.png',
  'build/icon.ico',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
  '.env.example',
  '.env.production.example',
  '.htaccess',
  '.gitignore',
  'LICENSE',
  'COPYRIGHT.md',
  'THIRD_PARTY_NOTICES.md',
  'LICENSES',
  'README.md',
  'DEPLOYMENT.md',
];

function main() {
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run `npm run build` before packaging.');
  }
  fs.mkdirSync(RELEASE_DIR, { recursive: true });

  const existingIncludes = INCLUDE_PATHS.filter((p) => fs.existsSync(path.join(ROOT, p)));
  execFileSync(
    'tar',
    [
      '-czf',
      ARCHIVE_PATH,
      '--exclude=*.sqlite',
      '--exclude=*.sqlite-wal',
      '--exclude=*.sqlite-shm',
      '--exclude=*.bak',
      '--exclude=*.map',
      '--exclude=.env',
      '--exclude=.env.local',
      '--exclude=.env.production',
      '--exclude=node_modules',
      '--exclude=storage',
      '--exclude=.git',
      '--exclude=*.log',
      ...existingIncludes,
    ],
    { cwd: ROOT }
  );

  const buf = fs.readFileSync(ARCHIVE_PATH);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const sumFile = path.join(RELEASE_DIR, 'SHA256SUMS.web.txt');
  fs.writeFileSync(sumFile, `${sha256}  ${ARCHIVE_NAME}\n`, 'utf8');

  console.log(
    JSON.stringify(
      {
        ok: true,
        archive: `release/${ARCHIVE_NAME}`,
        bytes: buf.byteLength,
        sha256,
        checksum_file: 'release/SHA256SUMS.web.txt',
        included_roots: existingIncludes,
      },
      null,
      2
    )
  );
}

main();
