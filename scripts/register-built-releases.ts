/**
 * Register verified built desktop installers from release/ into storage/releases/
 * and the SaaS SQLite database without overwriting any existing user data.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PlatformSqliteStore } from '../server/saas/platformStore';

interface BuiltArtifactSpec {
  slot: string;
  match: (fileName: string) => boolean;
}

const isSourceArchive = (f: string): boolean => /php[-_]?cli|source/i.test(f);

const ARTIFACT_SPECS: BuiltArtifactSpec[] = [
  { slot: 'linux_appimage', match: (f) => /\.appimage$/i.test(f) },
  { slot: 'linux_deb', match: (f) => /\.deb$/i.test(f) },
  { slot: 'linux_rpm', match: (f) => /\.rpm$/i.test(f) },
  { slot: 'windows_setup', match: (f) => /setup.*\.exe$/i.test(f) && !/innosetup/i.test(f) },
  { slot: 'windows_portable', match: (f) => /portable.*\.exe$/i.test(f) },
  { slot: 'windows_zip', match: (f) => !isSourceArchive(f) && /(-win|windows.*)\.zip$/i.test(f) },
  { slot: 'windows_msi', match: (f) => /\.msi$/i.test(f) },
  { slot: 'mac_dmg', match: (f) => /\.dmg$/i.test(f) },
  { slot: 'mac_zip', match: (f) => !isSourceArchive(f) && /macos.*\.zip$/i.test(f) },
  { slot: 'mac_pkg', match: (f) => /\.pkg$/i.test(f) },
];

function sha256File(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(1024 * 1024);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

async function main(): Promise<void> {
  const root = process.cwd();
  const releaseOutDir = path.join(root, 'release');
  if (!fs.existsSync(releaseOutDir)) {
    throw new Error(`Build directory not found: ${releaseOutDir}`);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    version?: string;
    name?: string;
  };
  const version = String(pkg.version || '0.1.0').trim();

  const dbPath = path.join(root, 'storage', 'saas', 'platform.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  await store.ensureReady();

  const candidates = fs.readdirSync(releaseOutDir).filter((f) => {
    const full = path.join(releaseOutDir, f);
    return fs.statSync(full).isFile() && fs.statSync(full).size > 0;
  });

  const relId = `rel_v${version.replace(/[^a-zA-Z0-9]+/g, '_')}`;
  const release = store.upsertRelease({
    id: relId,
    version,
    title: `AJK CodeDoctor AI Desktop v${version}`,
    notes:
      'Verified cross-platform Electron desktop release built with bundled local analysis engine, SSRF-guarded SEO auditing, and real-time workspace synchronization.',
    channel: 'stable',
    architecture: 'x64',
    min_os: 'Windows 10/11 x64, Linux x86_64 (.AppImage / .deb / .rpm), macOS (x64 / arm64 .dmg / .zip)',
    os_platform: 'cross-platform',
    access_level: 'public',
    is_latest: true,
    published: true,
    archived: false,
  });

  const phpRelDir = path.join(root, 'shared-hosting', 'public_html', 'storage', 'releases');
  fs.mkdirSync(phpRelDir, { recursive: true });

  const registered: Record<string, { fileName: string; storageName: string; sizeBytes: number; sha256: string }> = {};

  for (const spec of ARTIFACT_SPECS) {
    const matchedFile = candidates.find(spec.match);
    if (!matchedFile) continue;

    const srcPath = path.join(releaseOutDir, matchedFile);
    const sizeBytes = fs.statSync(srcPath).size;
    const sha256 = sha256File(srcPath);
    const ext = path.extname(matchedFile).toLowerCase() || path.extname(matchedFile);
    const storageName = `${release.id}_${spec.slot}_${matchedFile.replace(/[^a-zA-Z0-9._\-]/g, '_')}`;

    const destPath = path.join(store.releasesDir, storageName);
    fs.copyFileSync(srcPath, destPath);
    fs.copyFileSync(srcPath, path.join(phpRelDir, storageName));

    // Verify copied integrity matches source exact byte-for-byte
    const copiedSha = sha256File(destPath);
    if (copiedSha !== sha256 || fs.statSync(destPath).size !== sizeBytes) {
      throw new Error(`Integrity mismatch after copying ${matchedFile}`);
    }

    store.ext.attachMultiOsReleaseArtifact(
      release.id,
      spec.slot,
      matchedFile,
      storageName,
      sha256,
      sizeBytes,
      'system_cli'
    );

    registered[spec.slot] = {
      fileName: matchedFile,
      storageName,
      sizeBytes,
      sha256,
    };
  }

  store.close();
  console.log(JSON.stringify({ ok: true, release_id: release.id, version, registered }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
