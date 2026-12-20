import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import JSZip from 'jszip';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import { createApiV1Router } from '../server/saas/apiV1Router.ts';
import {
  RELEASE_SLOT_SPECS,
  inspectZipEntriesForDesktopSlot,
} from '../shared/releaseSlots.ts';

function makeTempStore(): { dir: string; store: PlatformSqliteStore } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-dist-commerce-test-'));
  const dbPath = path.join(dir, 'saas', 'platform.sqlite');
  const store = new PlatformSqliteStore(dbPath);
  return { dir, store };
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function makeZipBuffer(files: Record<string, string | Buffer>): Promise<Buffer> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) {
    zip.file(name, content);
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

test('Release slot registry covers 22 cross-platform slots and desktop ZIP guards reject PHP/source archives', () => {
  assert.equal(RELEASE_SLOT_SPECS.length, 22);
  const slotSet = new Set(RELEASE_SLOT_SPECS.map((s) => s.slot));
  for (const requiredSlot of [
    'windows_setup',
    'windows_setup_arm64',
    'windows_msi',
    'windows_portable',
    'windows_portable_arm64',
    'windows_zip',
    'windows_zip_arm64',
    'linux_appimage',
    'linux_appimage_arm64',
    'linux_deb',
    'linux_deb_arm64',
    'linux_rpm',
    'linux_zip',
    'linux_zip_arm64',
    'linux_tar',
    'mac_dmg',
    'mac_dmg_arm64',
    'mac_pkg',
    'mac_zip',
    'mac_zip_arm64',
    'php_cli',
    'developer_source',
  ]) {
    assert.ok(slotSet.has(requiredSlot), `Missing release slot: ${requiredSlot}`);
  }

  // Empty ZIP rejected
  assert.equal(inspectZipEntriesForDesktopSlot([]).valid, false);

  // PHP CLI archive rejected
  const phpRejection = inspectZipEntriesForDesktopSlot([
    'AJK-CodeDoctor-AI/cli.php',
    'AJK-CodeDoctor-AI/router.php',
    'AJK-CodeDoctor-AI/app/Scanners/PhpScanner.php',
    'AJK-CodeDoctor-AI/composer.lock',
  ]);
  assert.equal(phpRejection.valid, false);
  assert.match(phpRejection.reason || '', /PHP CLI or source code archive/i);

  // Developer source archive rejected
  const srcRejection = inspectZipEntriesForDesktopSlot([
    'package.json',
    'server/saas/apiV1Router.ts',
    'src/App.tsx',
  ]);
  assert.equal(srcRejection.valid, false);

  // Compiled Windows, Linux, and macOS portable desktop distributions accepted
  assert.equal(
    inspectZipEntriesForDesktopSlot([
      'AJK CodeDoctor AI.exe',
      'resources/app.asar',
      'chrome_100_percent.pak',
      'README-Windows.txt',
    ]).valid,
    true
  );
  assert.equal(
    inspectZipEntriesForDesktopSlot([
      'ajk-codedoctor-ai/ajk-codedoctor-ai',
      'ajk-codedoctor-ai/resources/app.asar',
      'ajk-codedoctor-ai/libffmpeg.so',
      'ajk-codedoctor-ai/README-Linux.txt',
    ]).valid,
    true
  );
  assert.equal(
    inspectZipEntriesForDesktopSlot([
      'AJK CodeDoctor AI.app/Contents/MacOS/AJK CodeDoctor AI',
      'AJK CodeDoctor AI.app/Contents/Resources/app.asar',
      'README-macOS.txt',
    ]).valid,
    true
  );
});

test('Release upload API rejects misclassified ZIPs and serves genuine cross-platform portable ZIPs with SHA-256 verification', async () => {
  const { dir, store } = makeTempStore();
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1', createApiV1Router(store, { appVersion: '0.1.0' }));
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    const admin = store.claimInitialAdmin({
      email: 'release-admin@example.com',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongAdminPassword!1',
    });

    const relRes = await fetch(`${baseUrl}/admin/releases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({
        version: '0.1.0',
        title: 'Cross-Platform Distribution 0.1.0',
        channel: 'stable',
        access_level: 'public',
        published: true,
        is_latest: true,
      }),
    });
    assert.equal(relRes.status, 200);
    const { release } = (await relRes.json()) as { release: { id: string } };

    // 1. PHP CLI ZIP rejected on desktop portable slots (400)
    const fakePhpCliZip = await makeZipBuffer({
      'AJK-CodeDoctor-AI/cli.php': '<?php echo "cli";',
      'AJK-CodeDoctor-AI/router.php': '<?php echo "router";',
    });
    const badOsZip = await fetch(`${baseUrl}/admin/releases/${release.id}/upload-os/windows_zip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({
        file_name: 'AJK-CodeDoctor-AI-Windows-Portable.zip',
        content_base64: fakePhpCliZip.toString('base64'),
      }),
    });
    assert.equal(badOsZip.status, 400);

    const badLegacyPortable = await fetch(`${baseUrl}/admin/releases/${release.id}/upload/portable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({
        file_name: 'AJK-CodeDoctor-AI-Portable.zip',
        content_base64: fakePhpCliZip.toString('base64'),
      }),
    });
    assert.equal(badLegacyPortable.status, 400);

    // 2. Genuine compiled Windows, Linux ARM64, and macOS ARM64 portable ZIPs accepted & downloadable
    const winPortableZip = await makeZipBuffer({
      'AJK CodeDoctor AI.exe': Buffer.from('MZ_ELECTRON_RUNTIME_HEADER'),
      'resources/app.asar': Buffer.from('ASAR_BUNDLE_DATA'),
      'README-Windows.txt': 'Extract all files and run AJK CodeDoctor AI.exe',
    });
    const linuxArmZip = await makeZipBuffer({
      'ajk-codedoctor-ai/ajk-codedoctor-ai': Buffer.from('\x7fELF_LINUX_ARM64'),
      'ajk-codedoctor-ai/resources/app.asar': Buffer.from('ASAR_BUNDLE_DATA'),
      'ajk-codedoctor-ai/libffmpeg.so': Buffer.from('ELF_FFMPEG'),
      'ajk-codedoctor-ai/README-Linux.txt': 'chmod +x ajk-codedoctor-ai',
    });
    const macArmZip = await makeZipBuffer({
      'AJK CodeDoctor AI.app/Contents/MacOS/AJK CodeDoctor AI': Buffer.from('MACHO_ARM64'),
      'AJK CodeDoctor AI.app/Contents/Resources/app.asar': Buffer.from('ASAR_BUNDLE_DATA'),
      'README-macOS.txt': 'Move AJK CodeDoctor AI.app to Applications',
    });

    for (const [slot, fileName, buf] of [
      ['windows_zip', 'AJK-CodeDoctor-AI-0.1.0-win-x64-portable.zip', winPortableZip],
      ['linux_zip_arm64', 'AJK-CodeDoctor-AI-0.1.0-linux-arm64-portable.zip', linuxArmZip],
      ['mac_zip_arm64', 'AJK-CodeDoctor-AI-0.1.0-mac-arm64.zip', macArmZip],
    ] as const) {
      const up = await fetch(`${baseUrl}/admin/releases/${release.id}/upload-os/${slot}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(fileName),
          Authorization: `Bearer ${admin.token}`,
        },
        body: new Uint8Array(buf),
      });
      assert.equal(up.status, 200, `Failed uploading ${slot}`);

      const head = await fetch(`${baseUrl}/releases/${release.id}/download-os/${slot}`, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-type'), 'application/zip');
      assert.equal(head.headers.get('x-artifact-sha256'), sha256Buffer(buf));

      const dl = await fetch(`${baseUrl}/releases/${release.id}/download-os/${slot}`);
      assert.equal(dl.status, 200);
      assert.match(dl.headers.get('content-disposition') || '', new RegExp(`filename="${fileName}"`));
      const downloaded = Buffer.from(await dl.arrayBuffer());
      assert.equal(sha256Buffer(downloaded), sha256Buffer(buf));
    }

    // 3. Unbuilt slot stays unavailable (404) and is not marked available in public listing
    const unbuilt = await fetch(`${baseUrl}/releases/${release.id}/download-os/windows_setup_arm64`);
    assert.equal(unbuilt.status, 404);
    const pubList = await fetch(`${baseUrl}/releases`);
    assert.equal(pubList.status, 200);
    const pubData = (await pubList.json()) as {
      releases: Array<{ id: string; artifacts: Record<string, { available?: boolean }> }>;
    };
    const relRow = pubData.releases.find((r) => r.id === release.id)!;
    assert.equal(relRow.artifacts.windows_zip?.available, true);
    assert.equal(Boolean(relRow.artifacts.windows_setup_arm64?.available), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Lifetime one-time packages, platform/version gating, refund revocation, and admin download overrides work end-to-end', async () => {
  const { dir, store } = makeTempStore();
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1', createApiV1Router(store, { appVersion: '0.1.0' }));
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    const admin = store.claimInitialAdmin({
      email: 'commerce-admin@example.com',
      full_name: 'Ehtisham Ali Qadri',
      password: 'StrongAdminPassword!1',
    });

    // Verify seeded lifetime duration exists with months === 0
    const durations = store.listDurations(false);
    const lifetimeDur = durations.find((d) => d.id === 'dur_lifetime' || d.months === 0);
    assert.ok(lifetimeDur, 'Seeded lifetime duration (months: 0) must exist');
    assert.equal(lifetimeDur.months, 0);

    // Create a Windows-only One-Time package capped at release v0.1.0
    const winOneTimePlan = store.upsertPlan(
      {
        slug: 'windows-solo-lifetime',
        name: 'Windows Solo Lifetime',
        tagline: 'One-time license for Windows builds up to 0.1.0',
        description: 'Single platform lifetime commercial license',
        badge_label: 'Lifetime',
        is_free: false,
        purchase_kind: 'one_time',
        allowed_platforms: ['windows'],
        download_access_enabled: true,
        max_release_version: '0.1.0',
        sort_order: 25,
        is_active: true,
      },
      admin.user.id
    );
    store.upsertPlanDurationPricing(
      winOneTimePlan.id,
      {
        duration_id: lifetimeDur.id,
        base_price_cents: 19900,
        discount_type: 'none',
        discount_value: 0,
        promo_label: 'One-Time Forever',
        is_available: true,
      },
      admin.user.id
    );

    const customer = store.registerUser({
      email: 'lifetime-buyer@example.com',
      full_name: 'Lifetime Buyer',
      password: 'BuyerPassword123',
    });

    // Publish v0.1.0 (subscription) with windows_zip + linux_zip, and v0.2.0 (subscription) with windows_zip
    const rel010 = store.upsertRelease(
      {
        version: '0.1.0',
        title: 'Commercial v0.1.0',
        access_level: 'subscription',
        published: true,
        is_latest: false,
      },
      admin.user.id
    );
    const rel020 = store.upsertRelease(
      {
        version: '0.2.0',
        title: 'Commercial v0.2.0',
        access_level: 'subscription',
        published: true,
        is_latest: true,
      },
      admin.user.id
    );

    const winZip010 = await makeZipBuffer({
      'AJK CodeDoctor AI.exe': Buffer.from('MZ_WIN_010'),
      'resources/app.asar': Buffer.from('ASAR_010'),
    });
    const linuxZip010 = await makeZipBuffer({
      'ajk-codedoctor-ai': Buffer.from('\x7fELF_LINUX_010'),
      'resources/app.asar': Buffer.from('ASAR_010'),
    });
    const winZip020 = await makeZipBuffer({
      'AJK CodeDoctor AI.exe': Buffer.from('MZ_WIN_020'),
      'resources/app.asar': Buffer.from('ASAR_020'),
    });

    const writeAndAttach = (releaseId: string, slot: string, fileName: string, buf: Buffer) => {
      const storageName = `${releaseId}_${slot}.zip`;
      fs.writeFileSync(path.join(store.releasesDir, storageName), buf);
      store.ext.attachMultiOsReleaseArtifact(releaseId, slot, fileName, storageName, sha256Buffer(buf), buf.byteLength, admin.user.id);
    };
    writeAndAttach(rel010.id, 'windows_zip', 'AJK-0.1.0-win.zip', winZip010);
    writeAndAttach(rel010.id, 'linux_zip', 'AJK-0.1.0-linux.zip', linuxZip010);
    writeAndAttach(rel020.id, 'windows_zip', 'AJK-0.2.0-win.zip', winZip020);

    // Purchase lifetime Windows package via manual bank checkout -> confirm payment
    const order = store.createCheckoutOrder({
      user_id: customer.user.id,
      plan_id: winOneTimePlan.id,
      duration_id: lifetimeDur.id,
      provider_key: 'manual_bank',
      bank_reference: 'LIFE-ORDER-001',
    });
    assert.equal(order.payment!.status, 'pending');
    store.confirmPaymentAndActivate(String(order.payment!.id), admin.user.id, 'LIFE-CONFIRMED');

    const ent = store.getUserEffectiveEntitlements(customer.user.id);
    assert.equal(ent.plan.slug, 'windows-solo-lifetime');
    assert.equal(ent.plan.purchase_kind, 'one_time');
    assert.equal(ent.subscription!.expires_at, null, 'Lifetime/one-time checkout must have null expires_at');
    assert.equal(ent.subscription!.auto_renew, false, 'Lifetime/one-time checkout must disable auto_renew');

    // Allowed: v0.1.0 windows_zip (200)
    const okWin = await fetch(`${baseUrl}/releases/${rel010.id}/download-os/windows_zip`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(okWin.status, 200);

    // Blocked by platform restriction: v0.1.0 linux_zip (403)
    const blockedLinux = await fetch(`${baseUrl}/releases/${rel010.id}/download-os/linux_zip`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(blockedLinux.status, 403);

    // Blocked by max_release_version ('0.1.0'): v0.2.0 windows_zip (403)
    const blockedVer = await fetch(`${baseUrl}/releases/${rel020.id}/download-os/windows_zip`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(blockedVer.status, 403);

    // Account downloads portal summary reflects exact allowed/blocked reasons
    const summaryRes = await fetch(`${baseUrl}/account/downloads`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(summaryRes.status, 200);
    const summary = (await summaryRes.json()) as {
      payment_verified: boolean;
      expires_at: string | null;
      releases: Array<{ id: string; slots: Array<{ slot: string; available: boolean; allowed: boolean; reason?: string }> }>;
    };
    assert.equal(summary.payment_verified, true);
    assert.equal(summary.expires_at, null);
    const r010Sum = summary.releases.find((r) => r.id === rel010.id)!;
    assert.equal(r010Sum.slots.find((s) => s.slot === 'windows_zip')?.allowed, true);
    assert.equal(r010Sum.slots.find((s) => s.slot === 'linux_zip')?.allowed, false);
    const r020Sum = summary.releases.find((r) => r.id === rel020.id)!;
    assert.equal(r020Sum.slots.find((s) => s.slot === 'windows_zip')?.allowed, false);

    // Admin override -> 'granted' unlocks both Linux and v0.2.0
    const grantRes = await fetch(`${baseUrl}/admin/users/${customer.user.id}/download-access`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ override: 'granted' }),
    });
    assert.equal(grantRes.status, 200);
    const grantedLinux = await fetch(`${baseUrl}/releases/${rel010.id}/download-os/linux_zip`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(grantedLinux.status, 200);

    // Admin override -> 'revoked' blocks even previously allowed Windows v0.1.0 download (403)
    const revokeRes = await fetch(`${baseUrl}/admin/users/${customer.user.id}/download-access`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ override: 'revoked' }),
    });
    assert.equal(revokeRes.status, 200);
    const revokedWin = await fetch(`${baseUrl}/releases/${rel010.id}/download-os/windows_zip`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(revokedWin.status, 403);

    // Reset override -> 'default', then refund payment -> revokes subscription and blocks download (403)
    await fetch(`${baseUrl}/admin/users/${customer.user.id}/download-access`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ override: 'default' }),
    });
    store.rejectOrRefundPayment(String(order.payment!.id), 'refund', 'Refund requested', admin.user.id);
    const postRefundEnt = store.getUserEffectiveEntitlements(customer.user.id);
    assert.equal(postRefundEnt.plan.slug, 'free');
    const postRefundDl = await fetch(`${baseUrl}/releases/${rel010.id}/download-os/windows_zip`, {
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    assert.equal(postRefundDl.status, 403);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('PHP CLI manifest, OS READMEs, and cross-platform release workflow files exist with expected configuration', () => {
  const root = process.cwd();
  const composerPath = path.join(root, 'AJK-CodeDoctor-AI', 'composer.json');
  assert.ok(fs.existsSync(composerPath), 'composer.json must exist');
  const composerPkg = JSON.parse(fs.readFileSync(composerPath, 'utf8')) as { require?: Record<string, string> };
  assert.equal(composerPkg.require?.php, '^8.2');
  assert.ok(fs.existsSync(path.join(root, 'AJK-CodeDoctor-AI', 'INSTALL_PHP_CLI.md')), 'INSTALL_PHP_CLI.md must exist');
  assert.ok(fs.existsSync(path.join(root, 'build', 'README-Windows.txt')), 'README-Windows.txt must exist');
  assert.ok(fs.existsSync(path.join(root, 'build', 'README-Linux.txt')), 'README-Linux.txt must exist');
  assert.ok(fs.existsSync(path.join(root, 'build', 'README-macOS.txt')), 'README-macOS.txt must exist');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'windows-release.yml'), 'utf8');
  assert.match(workflow, /windows-latest/);
  assert.match(workflow, /ubuntu-latest/);
  assert.match(workflow, /macos-latest/);
});
