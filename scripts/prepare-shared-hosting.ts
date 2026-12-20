/**
 * Prepare shared-hosting/public_html for cPanel upload and generate:
 *   1. shared-hosting/public_html/storage/downloads/AJK-CodeDoctor-AI-PHP-CLI-0.1.0.zip
 *   2. shared-hosting/public_html/storage/downloads/AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip (legacy endpoint alias)
 *   3. shared-hosting/public_html/storage/downloads/AJK-CodeDoctor-AI-Developer-Source-0.1.0.zip
 *   4. shared-hosting/AJK-CodeDoctor-AI-cPanel-public_html-0.1.0.zip
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const ROOT = process.cwd();
const PHP_REPO_DIR = path.join(ROOT, 'AJK-CodeDoctor-AI');
const DIST_DIR = path.join(ROOT, 'dist');
const PUBLIC_BRAND_DIR = path.join(ROOT, 'public', 'brand');
const PUBLIC_HTML_DIR = path.join(ROOT, 'shared-hosting', 'public_html');
const HOSTING_ZIP_PATH = path.join(ROOT, 'shared-hosting', 'AJK-CodeDoctor-AI-cPanel-public_html-0.1.0.zip');
const PHP_CLI_PRIMARY_NAME = 'AJK-CodeDoctor-AI-PHP-CLI-0.1.0.zip';
const PHP_CLI_LEGACY_NAME = 'AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip';
const DEV_SOURCE_ARCHIVE_NAME = 'AJK-CodeDoctor-AI-Developer-Source-0.1.0.zip';

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function addFilteredDirToZip(
  zip: JSZip,
  baseDir: string,
  zipPrefix: string,
  excludedDirs: Set<string>,
  excludedFiles: Set<string>,
  excludedRelativePaths: Set<string> = new Set()
): number {
  let count = 0;
  const walk = (dir: string, relPrefix: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (excludedRelativePaths.has(rel)) continue;
      if (entry.isDirectory()) {
        if (excludedDirs.has(entry.name)) continue;
        walk(full, rel);
      } else if (entry.isFile()) {
        if (excludedFiles.has(entry.name)) continue;
        if (entry.name.endsWith('.sqlite') || entry.name.endsWith('.sqlite-wal') || entry.name.endsWith('.sqlite-shm')) continue;
        zip.file(zipPrefix ? `${zipPrefix}/${rel}` : rel, fs.readFileSync(full));
        count++;
      }
    }
  };
  walk(baseDir, '');
  return count;
}

async function main(): Promise<void> {
  if (!fs.existsSync(DIST_DIR) || !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('Built dist/index.html is missing. Run "NODE_ENV=production npm run build" first.');
  }
  if (!fs.existsSync(PHP_REPO_DIR)) {
    throw new Error(`Missing PHP source directory: ${PHP_REPO_DIR}`);
  }

  // 1. Sync built frontend bundle & assets cleanly into shared-hosting/public_html/
  const hostingAssetsDir = path.join(PUBLIC_HTML_DIR, 'assets');
  fs.mkdirSync(hostingAssetsDir, { recursive: true });
  for (const oldFile of fs.readdirSync(hostingAssetsDir)) {
    fs.rmSync(path.join(hostingAssetsDir, oldFile), { recursive: true, force: true });
  }
  fs.copyFileSync(path.join(DIST_DIR, 'index.html'), path.join(PUBLIC_HTML_DIR, 'index.html'));
  fs.cpSync(path.join(DIST_DIR, 'assets'), hostingAssetsDir, { recursive: true, force: true });
  if (fs.existsSync(path.join(DIST_DIR, 'src', 'assets'))) {
    fs.cpSync(path.join(DIST_DIR, 'src', 'assets'), path.join(PUBLIC_HTML_DIR, 'src', 'assets'), { recursive: true, force: true });
  }
  if (fs.existsSync(PUBLIC_BRAND_DIR)) {
    fs.cpSync(PUBLIC_BRAND_DIR, path.join(PUBLIC_HTML_DIR, 'brand'), { recursive: true, force: true });
  }

  // 2. Ensure storage directory layout & .gitkeep files exist
  for (const sub of ['downloads', 'releases', 'logs', 'tmp', 'history']) {
    const subDir = path.join(PUBLIC_HTML_DIR, 'storage', sub);
    fs.mkdirSync(subDir, { recursive: true });
    const gitkeep = path.join(subDir, '.gitkeep');
    if (!fs.existsSync(gitkeep)) {
      fs.writeFileSync(gitkeep, '');
    }
  }

  // 3. Build standalone PHP CLI archive (both clean v0.1.0 filename and legacy route alias)
  const phpCliZip = new JSZip();
  const phpCliFileCount = addFilteredDirToZip(
    phpCliZip,
    PHP_REPO_DIR,
    'AJK-CodeDoctor-AI',
    new Set(['tests', 'storage', 'vendor', '.git']),
    new Set(['.env', '.DS_Store', 'Thumbs.db'])
  );
  const phpCliBuf = await phpCliZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const phpCliPrimaryDest = path.join(PUBLIC_HTML_DIR, 'storage', 'downloads', PHP_CLI_PRIMARY_NAME);
  const phpCliLegacyDest = path.join(PUBLIC_HTML_DIR, 'storage', 'downloads', PHP_CLI_LEGACY_NAME);
  fs.writeFileSync(phpCliPrimaryDest, phpCliBuf);
  fs.writeFileSync(phpCliLegacyDest, phpCliBuf);
  const phpCliSha = sha256Buffer(phpCliBuf);

  // Also mirror into Node storage/downloads/ so Node and PHP serve identical verified archives
  const nodeDownloadsDir = path.join(ROOT, 'storage', 'downloads');
  fs.mkdirSync(nodeDownloadsDir, { recursive: true });
  fs.writeFileSync(path.join(nodeDownloadsDir, PHP_CLI_PRIMARY_NAME), phpCliBuf);
  fs.writeFileSync(path.join(nodeDownloadsDir, PHP_CLI_LEGACY_NAME), phpCliBuf);

  // 4. Build Developer Source Code Archive (clean repo excluding secrets, node_modules, build outputs & storage binaries)
  const devSourceZip = new JSZip();
  const devSourceCount = addFilteredDirToZip(
    devSourceZip,
    ROOT,
    'ajk-codedoctor-ai-source',
    new Set(['node_modules', 'dist', 'dist-electron', 'release', 'storage', 'vendor', '.git', 'test-results']),
    new Set(['.env', '.env.local', '.env.production', '.DS_Store', 'Thumbs.db']),
    new Set([
      'shared-hosting/AJK-CodeDoctor-AI-cPanel-public_html-0.1.0.zip',
      'shared-hosting/public_html/config/app.php',
      'shared-hosting/public_html/storage/installed.lock',
      'shared-hosting/public_html/storage/downloads/' + PHP_CLI_PRIMARY_NAME,
      'shared-hosting/public_html/storage/downloads/' + PHP_CLI_LEGACY_NAME,
      'shared-hosting/public_html/storage/downloads/' + DEV_SOURCE_ARCHIVE_NAME,
    ])
  );
  const devSourceBuf = await devSourceZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const devSourceDest = path.join(PUBLIC_HTML_DIR, 'storage', 'downloads', DEV_SOURCE_ARCHIVE_NAME);
  fs.writeFileSync(devSourceDest, devSourceBuf);
  fs.writeFileSync(path.join(nodeDownloadsDir, DEV_SOURCE_ARCHIVE_NAME), devSourceBuf);
  const devSourceSha = sha256Buffer(devSourceBuf);

  // 5. Package ready-to-upload cPanel public_html ZIP (including .htaccess files, excluding live config/locks)
  const hostingZip = new JSZip();
  let hostingFileCount = 0;
  const walkHosting = (dir: string, relPrefix: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walkHosting(full, rel);
      } else if (entry.isFile()) {
        if (rel === 'config/app.php' || rel === 'storage/installed.lock') continue;
        if (rel.startsWith('storage/logs/') && entry.name.endsWith('.log')) continue;
        if (rel.startsWith('storage/tmp/') && entry.name !== '.gitkeep') continue;
        hostingZip.file(rel, fs.readFileSync(full));
        hostingFileCount++;
      }
    }
  };
  walkHosting(PUBLIC_HTML_DIR, '');
  const hostingBuf = await hostingZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(HOSTING_ZIP_PATH, hostingBuf);
  const hostingSha = sha256Buffer(hostingBuf);

  // Verify generated ZIPs can be opened cleanly
  const checkPhp = await JSZip.loadAsync(fs.readFileSync(phpCliPrimaryDest));
  const checkSrc = await JSZip.loadAsync(fs.readFileSync(devSourceDest));
  const checkHost = await JSZip.loadAsync(fs.readFileSync(HOSTING_ZIP_PATH));
  if (!checkPhp.file('AJK-CodeDoctor-AI/cli.php') || !checkPhp.file('AJK-CodeDoctor-AI/INSTALL_PHP_CLI.md')) {
    throw new Error('PHP CLI ZIP verification failed: missing cli.php or INSTALL_PHP_CLI.md');
  }
  if (!checkSrc.file('ajk-codedoctor-ai-source/package.json') || !checkSrc.file('ajk-codedoctor-ai-source/server.ts')) {
    throw new Error('Developer Source ZIP verification failed: missing package.json or server.ts');
  }
  if (checkSrc.file('ajk-codedoctor-ai-source/.env')) {
    throw new Error('Developer Source ZIP verification failed: .env must be excluded');
  }
  if (!checkHost.file('.htaccess') || !checkHost.file('index.php') || !checkHost.file('api/index.php')) {
    throw new Error('Hosting ZIP verification failed: missing .htaccess, index.php, or api/index.php');
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        php_cli_archive: {
          path: path.relative(ROOT, phpCliPrimaryDest),
          legacy_alias_path: path.relative(ROOT, phpCliLegacyDest),
          files: phpCliFileCount,
          size_bytes: phpCliBuf.byteLength,
          sha256: phpCliSha,
        },
        developer_source_archive: {
          path: path.relative(ROOT, devSourceDest),
          files: devSourceCount,
          size_bytes: devSourceBuf.byteLength,
          sha256: devSourceSha,
        },
        cpanel_upload_zip: {
          path: path.relative(ROOT, HOSTING_ZIP_PATH),
          files: hostingFileCount,
          size_bytes: hostingBuf.byteLength,
          sha256: hostingSha,
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
