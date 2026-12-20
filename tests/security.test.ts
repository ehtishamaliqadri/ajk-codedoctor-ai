/**
 * AJK CodeDoctor AI — Panel Isolation, Auth Hardening, CSRF, MFA, IDOR & Input Security Tests
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import JSZip from 'jszip';
import { SqliteScanStore } from '../server/db/sqliteStore.ts';
import { extractZipInMemorySafely } from '../server/engine/securityUtils.ts';
import { createApiV1Router } from '../server/saas/apiV1Router.ts';
import {
  ADMIN_SESSION_COOKIE,
  CSRF_COOKIE_NAME,
  isHttpsRequest,
  setScopedSessionCookies,
  USER_SESSION_COOKIE,
} from '../server/saas/httpAuthSecurity.ts';
import { PlatformSqliteStore } from '../server/saas/platformStore.ts';
import { checkUploadAndScanQuota } from '../server/saas/quotaEngine.ts';
import { parseAndValidatePublicUrl } from '../server/scanner/ssrfGuard.ts';
import { buildDefaultSeoSettings } from '../server/seo/seoStore.ts';
import {
  buildContentSecurityPolicyHeader,
  generateCspNonce,
  injectRouteSeoIntoHtml,
  isValidGa4MeasurementId,
} from '../server/seo/ssrHtml.ts';

function extractSetCookies(res: Response): Record<string, { value: string; raw: string }> {
  const out: Record<string, { value: string; raw: string }> = {};
  const headersObj = res.headers as unknown as { getSetCookie?: () => string[] };
  const list = typeof headersObj.getSetCookie === 'function' ? headersObj.getSetCookie() : [];
  for (const raw of list) {
    const first = raw.split(';', 1)[0] || '';
    const eq = first.indexOf('=');
    if (eq > 0) {
      const name = first.slice(0, eq).trim();
      const value = decodeURIComponent(first.slice(eq + 1).trim());
      out[name] = { value, raw };
    }
  }
  return out;
}

function generateTotp(secretBase32: string): string {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let val = 0;
  const bytes: number[] = [];
  for (const ch of secretBase32.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    const idx = alpha.indexOf(ch);
    if (idx === -1) continue;
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const key = Buffer.from(bytes);
  const step = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(step / 0x100000000), 0);
  buf.writeUInt32BE(step >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const num =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(num).padStart(6, '0');
}

async function setupIsolatedServer(): Promise<{
  dir: string;
  store: PlatformSqliteStore;
  scanStore: SqliteScanStore;
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk-security-test-'));
  const store = new PlatformSqliteStore(path.join(dir, 'saas', 'platform.sqlite'));
  const scanStore = new SqliteScanStore(path.join(dir, 'history', 'scans.sqlite'));
  await Promise.all([store.ensureReady(), scanStore.ensureReady()]);

  const app = express();
  app.use(express.json());
  app.use('/api/v1', createApiV1Router(store, { appVersion: '0.1.0', scanStore }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  return {
    dir,
    store,
    scanStore,
    baseUrl,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      store.close();
      scanStore.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('Strict Admin/User panel isolation, HttpOnly scoped cookies, CSRF enforcement, and no token previews', async () => {
  const env = await setupIsolatedServer();
  try {
    // 1. Weak admin password is rejected on claim
    const weakClaim = await fetch(`${env.baseUrl}/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'root@ajk.test', full_name: 'Root Admin', password: 'password123' }),
    });
    assert.equal(weakClaim.status, 400);

    // 2. Strong admin claim sets HttpOnly admin session cookie and CSRF cookie without returning raw token in JSON
    const claimRes = await fetch(`${env.baseUrl}/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'root@ajk.test',
        full_name: 'Ehtisham Ali Qadri',
        password: 'StrongAdminPassword!1',
      }),
    });
    assert.equal(claimRes.status, 200);
    const claimJson = (await claimRes.json()) as Record<string, unknown>;
    assert.equal('token' in claimJson, false, 'Web admin login/claim must not return raw session token in JSON');
    assert.equal(claimJson.panel_scope, 'admin');
    const adminCookies = extractSetCookies(claimRes);
    assert.ok(adminCookies[ADMIN_SESSION_COOKIE]?.value, 'Admin session cookie must be set');
    assert.match(adminCookies[ADMIN_SESSION_COOKIE].raw, /HttpOnly/i);
    assert.ok(adminCookies[CSRF_COOKIE_NAME]?.value, 'CSRF cookie must be set');

    // 3. Register normal web user -> HttpOnly user cookie, no raw token, no verification_token_local_preview
    const regRes = await fetch(`${env.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@ajk.test', full_name: 'Alice Dev', password: 'AlicePassword123' }),
    });
    assert.equal(regRes.status, 200);
    const regJson = (await regRes.json()) as Record<string, unknown>;
    assert.equal('token' in regJson, false, 'Web registration must not return raw session token in JSON');
    assert.equal('verification_token_local_preview' in regJson, false);
    const userCookies = extractSetCookies(regRes);
    assert.ok(userCookies[USER_SESSION_COOKIE]?.value);
    assert.match(userCookies[USER_SESSION_COOKIE].raw, /HttpOnly/i);

    // Password reset request never exposes reset_token_local_preview
    const resetReq = await fetch(`${env.baseUrl}/auth/request-password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@ajk.test' }),
    });
    assert.equal(resetReq.status, 200);
    const resetJson = (await resetReq.json()) as Record<string, unknown>;
    assert.equal('reset_token_local_preview' in resetJson, false);

    // 4. Admin cannot log in through User Portal web login
    const adminOnUserLogin = await fetch(`${env.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'root@ajk.test', password: 'StrongAdminPassword!1', client_type: 'web' }),
    });
    assert.equal(adminOnUserLogin.status, 403);

    // 5. Cross-panel isolation: user cookie denied on admin endpoints (403); admin cookie denied on user endpoints (403)
    const adminCookieHeader = `${ADMIN_SESSION_COOKIE}=${adminCookies[ADMIN_SESSION_COOKIE].value}; ${CSRF_COOKIE_NAME}=${adminCookies[CSRF_COOKIE_NAME].value}`;
    const userCookieHeader = `${USER_SESSION_COOKIE}=${userCookies[USER_SESSION_COOKIE].value}; ${CSRF_COOKIE_NAME}=${userCookies[CSRF_COOKIE_NAME].value}`;

    const userHitsAdmin = await fetch(`${env.baseUrl}/admin/overview`, {
      headers: { Cookie: userCookieHeader },
    });
    assert.equal(userHitsAdmin.status, 401);

    const userSendsAdminCookieSpoof = await fetch(`${env.baseUrl}/admin/overview`, {
      headers: { Cookie: `${ADMIN_SESSION_COOKIE}=${userCookies[USER_SESSION_COOKIE].value}` },
    });
    assert.equal(userSendsAdminCookieSpoof.status, 403);

    const adminHitsUser = await fetch(`${env.baseUrl}/account/overview`, {
      headers: { Cookie: adminCookieHeader },
    });
    assert.equal(adminHitsUser.status, 401);

    const adminSendsUserCookieSpoof = await fetch(`${env.baseUrl}/account/overview`, {
      headers: { Cookie: `${USER_SESSION_COOKIE}=${adminCookies[ADMIN_SESSION_COOKIE].value}` },
    });
    assert.equal(adminSendsUserCookieSpoof.status, 403);

    // 6. Double-submit CSRF enforcement on cookie-authenticated mutations
    const missingCsrf = await fetch(`${env.baseUrl}/account/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: userCookieHeader },
      body: JSON.stringify({ name: 'No CSRF Project' }),
    });
    assert.equal(missingCsrf.status, 403);

    const badOrigin = await fetch(`${env.baseUrl}/account/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userCookieHeader,
        'X-CSRF-Token': userCookies[CSRF_COOKIE_NAME].value,
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ name: 'Cross-Origin CSRF Project' }),
    });
    assert.equal(badOrigin.status, 403);

    const validMutation = await fetch(`${env.baseUrl}/account/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userCookieHeader,
        'X-CSRF-Token': userCookies[CSRF_COOKIE_NAME].value,
      },
      body: JSON.stringify({ name: 'Verified User Project', source_type: 'code' }),
    });
    assert.equal(validMutation.status, 201);
  } finally {
    await env.close();
  }
});

test('IDOR isolation prevents User B from modifying or deleting User A projects and scans', async () => {
  const env = await setupIsolatedServer();
  try {
    const alice = env.store.registerUser({
      email: 'alice@idor.test',
      full_name: 'Alice',
      password: 'Password123',
      client_type: 'desktop',
    });
    const bob = env.store.registerUser({
      email: 'bob@idor.test',
      full_name: 'Bob',
      password: 'Password123',
      client_type: 'desktop',
    });

    const createProj = await fetch(`${env.baseUrl}/account/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ name: 'Alice Confidential Repo' }),
    });
    assert.equal(createProj.status, 201);
    const { project } = (await createProj.json()) as { project: { id: string } };

    const bobReadProj = await fetch(`${env.baseUrl}/account/projects/${project.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    assert.equal(bobReadProj.status, 404);

    const bobDeleteProj = await fetch(`${env.baseUrl}/account/projects/${project.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${bob.token}` },
    });
    assert.equal(bobDeleteProj.status, 404);

    env.scanStore.saveScan(
      {
        id: 'scan_abcdef123456',
        project_label: 'Alice Private Code',
        scan_mode: 'full',
        status: 'COMPLETED',
        app_version: '0.1.0',
        is_laravel: false,
        summary: {
          files_examined: 1,
          files_skipped: 0,
          total_checks: 1,
          passed_count: 1,
          failed_count: 0,
          warning_count: 0,
          info_count: 0,
          skipped_count: 0,
          error_count: 0,
          critical_count: 0,
        },
        limitations: [],
        findings: [],
        file_breakdown: [],
        duration_ms: 10,
        created_at: new Date().toISOString(),
      },
      alice.user.id
    );

    const owned = env.scanStore.getScanWithOwner('scan_abcdef123456');
    assert.equal(owned?.user_id, alice.user.id);
    assert.equal(env.scanStore.deleteScanOwned('scan_abcdef123456', bob.user.id, false), false);
    assert.equal(env.scanStore.deleteScanOwned('scan_abcdef123456', alice.user.id, false), true);
  } finally {
    await env.close();
  }
});

test('Admin TOTP MFA challenge, session reauthentication, and immutable admin_audit_logs triggers work end-to-end', async () => {
  const env = await setupIsolatedServer();
  try {
    const claimRes = await fetch(`${env.baseUrl}/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mfa-admin@ajk.test',
        full_name: 'MFA Admin',
        password: 'StrongAdminPassword!1',
      }),
    });
    const claimCookies = extractSetCookies(claimRes);
    const cookieHdr = `${ADMIN_SESSION_COOKIE}=${claimCookies[ADMIN_SESSION_COOKIE].value}; ${CSRF_COOKIE_NAME}=${claimCookies[CSRF_COOKIE_NAME].value}`;
    const csrfVal = claimCookies[CSRF_COOKIE_NAME].value;

    // 1. Setup & Enable MFA
    const setupRes = await fetch(`${env.baseUrl}/admin/auth/mfa/setup`, {
      method: 'POST',
      headers: { Cookie: cookieHdr, 'X-CSRF-Token': csrfVal },
    });
    assert.equal(setupRes.status, 200);
    const { secret, otpauth_uri } = (await setupRes.json()) as { secret: string; otpauth_uri: string };
    assert.ok(secret.length >= 16);
    assert.match(otpauth_uri, /^otpauth:\/\/totp\//);

    const totpCode = generateTotp(secret);
    const enableRes = await fetch(`${env.baseUrl}/admin/auth/mfa/enable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHdr, 'X-CSRF-Token': csrfVal },
      body: JSON.stringify({ totp_code: totpCode }),
    });
    assert.equal(enableRes.status, 200);

    // 2. Login without TOTP fails with 403 mfa_required; login with valid TOTP succeeds
    const missingCodeRes = await fetch(`${env.baseUrl}/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mfa-admin@ajk.test', password: 'StrongAdminPassword!1' }),
    });
    assert.equal(missingCodeRes.status, 403);
    const missingJson = (await missingCodeRes.json()) as { mfa_required?: boolean };
    assert.equal(missingJson.mfa_required, true);

    const badCodeRes = await fetch(`${env.baseUrl}/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mfa-admin@ajk.test', password: 'StrongAdminPassword!1', totp_code: '000000' }),
    });
    assert.equal(badCodeRes.status, 401);

    const validLoginRes = await fetch(`${env.baseUrl}/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mfa-admin@ajk.test',
        password: 'StrongAdminPassword!1',
        totp_code: generateTotp(secret),
      }),
    });
    assert.equal(validLoginRes.status, 200);

    // 3. Session reauthentication updates last_reauth_at cleanly
    const reauthRes = await fetch(`${env.baseUrl}/admin/auth/reauth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHdr, 'X-CSRF-Token': csrfVal },
      body: JSON.stringify({ password: 'StrongAdminPassword!1', totp_code: generateTotp(secret) }),
    });
    assert.equal(reauthRes.status, 200);
    const reauthJson = (await reauthRes.json()) as { reauthenticated_at?: string };
    assert.ok(reauthJson.reauthenticated_at);

    // 4. SQLite triggers block UPDATE and DELETE on admin_audit_logs
    const rawDb = (env.store as unknown as { db: { run: (sql: string) => void } }).db;
    assert.throws(() => rawDb.run("UPDATE admin_audit_logs SET action = 'tampered'"));
    assert.throws(() => rawDb.run('DELETE FROM admin_audit_logs'));
  } finally {
    await env.close();
  }
});

test('SSRF blocker, ZIP Slip path traversal guard, quota caps, and Binance webhook verification reject malicious inputs', async () => {
  await assert.rejects(() => parseAndValidatePublicUrl('http://127.0.0.1/admin'), /SSRF Guard: blocked/i);
  await assert.rejects(() => parseAndValidatePublicUrl('http://169.254.169.254/latest/meta-data/'), /SSRF Guard: blocked/i);

  const zip = new JSZip();
  zip.file('../../evil.php', '<?php system($_GET["c"]);');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const zipRes = await extractZipInMemorySafely(buf);
  assert.equal(zipRes.ok, false);
  assert.match(zipRes.error || '', /ZIP Slip|unsafe path/i);

  const env = await setupIsolatedServer();
  try {
    const dev = env.store.registerUser({ email: 'cap@ajk.test', full_name: 'Cap Dev', password: 'Password123' });
    const ent = env.store.getUserEffectiveEntitlements(dev.user.id);
    const over = checkUploadAndScanQuota(ent, { incomingZipBytes: 120 * 1024 * 1024, isUploadAction: true });
    assert.equal(over.allowed, false);

    const unconfiguredWebhook = await fetch(`${env.baseUrl}/webhooks/payment/binance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bizIdStr: 'fake', bizStatus: 'PAY_SUCCESS' }),
    });
    assert.equal(unconfiguredWebhook.status, 503);

    process.env.AJK_PAYMENT_WEBHOOK_SECRET = 'sec_test_webhook_secret';
    try {
      const forgedWebhook = await fetch(`${env.baseUrl}/webhooks/payment/stripe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ajk-signature': 'forged_sig' },
        body: JSON.stringify({ payment_id: 'pay_fake', event_type: 'payment.succeeded' }),
      });
      assert.equal(forgedWebhook.status, 401);
    } finally {
      delete process.env.AJK_PAYMENT_WEBHOOK_SECRET;
    }
  } finally {
    await env.close();
  }
});

test('isHttpsRequest, HSTS, and Secure cookies strictly honor Express trust proxy and ignore spoofed X-Forwarded-Proto', async () => {
  const runProbe = async (
    trustProxy: boolean | number | string,
    headers: Record<string, string> = {}
  ): Promise<{ isHttps: boolean; protocol: string; hasHsts: boolean; setCookie: string[] }> => {
    const app = express();
    app.set('trust proxy', trustProxy);
    app.get('/probe', (req, res) => {
      const https = isHttpsRequest(req);
      if (https) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
      setScopedSessionCookies(req, res, 'user', 'tok_test_value', 3600);
      res.json({ isHttps: https, protocol: req.protocol });
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    try {
      const res = await fetch(`http://127.0.0.1:${addr.port}/probe`, { headers });
      const data = (await res.json()) as { isHttps: boolean; protocol: string };
      const headersObj = res.headers as unknown as { getSetCookie?: () => string[] };
      const setCookie = typeof headersObj.getSetCookie === 'function' ? headersObj.getSetCookie() : [];
      return {
        isHttps: data.isHttps,
        protocol: data.protocol,
        hasHsts: res.headers.has('strict-transport-security'),
        setCookie,
      };
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };

  // 1. Direct HTTP with trust proxy disabled
  const directHttp = await runProbe(false);
  assert.equal(directHttp.isHttps, false);
  assert.equal(directHttp.protocol, 'http');
  assert.equal(directHttp.hasHsts, false);
  assert.ok(directHttp.setCookie.every((c) => !/;\s*Secure\b/i.test(c)));
  assert.ok(directHttp.setCookie.every((c) => /SameSite=Lax/i.test(c)));

  // 2. Spoofed X-Forwarded-Proto: https with trust proxy disabled MUST be ignored
  const spoofedDirect = await runProbe(false, { 'X-Forwarded-Proto': 'https' });
  assert.equal(spoofedDirect.isHttps, false);
  assert.equal(spoofedDirect.protocol, 'http');
  assert.equal(spoofedDirect.hasHsts, false);
  assert.ok(spoofedDirect.setCookie.every((c) => !/;\s*Secure\b/i.test(c)));

  // 3. Trusted proxy forwarding HTTP
  const trustedProxyHttp = await runProbe('loopback', { 'X-Forwarded-Proto': 'http' });
  assert.equal(trustedProxyHttp.isHttps, false);
  assert.equal(trustedProxyHttp.hasHsts, false);
  assert.ok(trustedProxyHttp.setCookie.every((c) => !/;\s*Secure\b/i.test(c)));

  // 4. Trusted proxy forwarding HTTPS (loopback and 1-hop)
  for (const [tp, protoVal] of [
    ['loopback', 'https'],
    [1, 'https, http'],
    ['loopback', 'HTTPS'],
  ] as const) {
    const trustedProxyHttps = await runProbe(tp, { 'X-Forwarded-Proto': protoVal });
    assert.equal(trustedProxyHttps.isHttps, true);
    assert.equal(trustedProxyHttps.hasHsts, true);
    assert.ok(trustedProxyHttps.setCookie.every((c) => /;\s*Secure\b/i.test(c)));
    assert.ok(trustedProxyHttps.setCookie.every((c) => /SameSite=None/i.test(c)));
  }

  // 5. Non-matching trusted proxy CIDR/IP ignores spoofed forwarding header from loopback client
  const untrustedSource = await runProbe('10.20.30.40', { 'X-Forwarded-Proto': 'https' });
  assert.equal(untrustedSource.isHttps, false);
  assert.equal(untrustedSource.hasHsts, false);
  assert.ok(untrustedSource.setCookie.every((c) => !/;\s*Secure\b/i.test(c)));

  // 6. Direct HTTPS (TLS socket simulation)
  const tlsReq = {
    secure: true,
    protocol: 'https',
    get: () => undefined,
    headers: {},
  } as unknown as express.Request;
  assert.equal(isHttpsRequest(tlsReq), true);
});

test('Production CSP and SSR HTML handle GA4 securely with per-response nonces without unsafe-inline or unsafe-eval', () => {
  const template =
    '<!doctype html><html lang="en"><head><title>Old</title><meta name="description" content="old" /></head><body><div id="root"></div></body></html>';
  const baseSettings = buildDefaultSeoSettings('https://ajkcodedoctor.example');

  // 1. GA4 disabled: strict script-src 'self', no nonce, no googletagmanager, no GA4 scripts
  const disabledCsp = buildContentSecurityPolicyHeader({ isProd: true, ga4Enabled: false });
  assert.match(disabledCsp, /script-src 'self';/);
  assert.doesNotMatch(disabledCsp, /unsafe-inline.*googletagmanager|script-src[^;]*unsafe-inline/);
  assert.doesNotMatch(disabledCsp, /unsafe-eval/);
  assert.doesNotMatch(disabledCsp, /googletagmanager\.com/);
  assert.doesNotMatch(disabledCsp, /'nonce-/);

  const disabledHtml = injectRouteSeoIntoHtml(template, '/', 'https://ajkcodedoctor.example', baseSettings, []);
  assert.equal(disabledHtml.ga4Injected, false);
  assert.doesNotMatch(disabledHtml.html, /googletagmanager\.com/);
  assert.doesNotMatch(disabledHtml.html, /window\.dataLayer/);

  // 2. GA4 enabled with valid measurement ID + per-response nonce
  const ga4Settings = { ...baseSettings, ga4_measurement_id: 'G-AB12CD34EF' };
  assert.equal(isValidGa4MeasurementId(ga4Settings.ga4_measurement_id), true);
  assert.equal(isValidGa4MeasurementId('G-BAD"><script>'), false);

  const nonce1 = generateCspNonce();
  const nonce2 = generateCspNonce();
  assert.notEqual(nonce1, nonce2);

  const enabledCsp = buildContentSecurityPolicyHeader({ isProd: true, ga4Enabled: true, cspNonce: nonce1 });
  assert.ok(enabledCsp.includes(`script-src 'self' 'nonce-${nonce1}' https://www.googletagmanager.com;`));
  assert.doesNotMatch(enabledCsp, /script-src[^;]*unsafe-inline/);
  assert.doesNotMatch(enabledCsp, /unsafe-eval/);

  const enabledHtml = injectRouteSeoIntoHtml(template, '/', 'https://ajkcodedoctor.example', ga4Settings, [], {
    cspNonce: nonce1,
  });
  assert.equal(enabledHtml.ga4Injected, true);
  assert.ok(enabledHtml.html.includes(`<script nonce="${nonce1}" async src="https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF"></script>`));
  assert.ok(enabledHtml.html.includes(`<script nonce="${nonce1}">window.dataLayer=window.dataLayer||[];`));

  // 3. Invalid GA4 measurement ID produces no GA4 injection
  const badGa4Html = injectRouteSeoIntoHtml(
    template,
    '/',
    'https://ajkcodedoctor.example',
    { ...baseSettings, ga4_measurement_id: 'G-BAD"><script>' },
    [],
    { cspNonce: nonce1 }
  );
  assert.equal(badGa4Html.ga4Injected, false);
  assert.doesNotMatch(badGa4Html.html, /googletagmanager\.com/);

  // 4. Private /workbench and 404 routes never inject GA4 even when configured
  const workbenchHtml = injectRouteSeoIntoHtml(template, '/workbench', 'https://ajkcodedoctor.example', ga4Settings, [], {
    cspNonce: nonce1,
  });
  assert.equal(workbenchHtml.ga4Injected, false);
  assert.doesNotMatch(workbenchHtml.html, /googletagmanager\.com/);

  const missingHtml = injectRouteSeoIntoHtml(template, '/does-not-exist-404', 'https://ajkcodedoctor.example', ga4Settings, [], {
    cspNonce: nonce1,
  });
  assert.equal(missingHtml.ga4Injected, false);
  assert.doesNotMatch(missingHtml.html, /googletagmanager\.com/);

  // 5. Dev mode does NOT emit a nonce (so Vite's un-nonced inline HMR preamble keeps working)
  const devGa4Csp = buildContentSecurityPolicyHeader({ isProd: false, ga4Enabled: true, cspNonce: nonce1 });
  assert.doesNotMatch(devGa4Csp, /'nonce-/);
  assert.match(devGa4Csp, /https:\/\/www\.googletagmanager\.com/);
});

test('Desktop release registration, multi-OS download headers, SHA-256/ZIP integrity, 404 behavior, and safe X-File-Name decoding', async () => {
  const env = await setupIsolatedServer();
  try {
    // 1. Claim admin in isolated DB for upload tests
    const claimRes = await fetch(`${env.baseUrl}/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'release-admin@ajk.test',
        full_name: 'Release Admin',
        password: 'StrongReleasePassword!9',
      }),
    });
    assert.equal(claimRes.status, 200);
    const cookies = extractSetCookies(claimRes);
    const cookieHeader = `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(cookies[ADMIN_SESSION_COOKIE].value)}; ${CSRF_COOKIE_NAME}=${encodeURIComponent(cookies[CSRF_COOKIE_NAME].value)}`;
    const csrfHeader = cookies[CSRF_COOKIE_NAME].value;

    const release = env.store.upsertRelease({
      id: 'rel_test_v0_1_0',
      version: '0.1.0',
      title: 'Test Release v0.1.0',
      channel: 'stable',
      architecture: 'x64',
      min_os: 'Windows 10/11 x64',
      os_platform: 'cross-platform',
      access_level: 'public',
      is_latest: true,
      published: true,
      archived: false,
    });

    // 2. Unregistered artifacts MUST return 404 (never fall back to PHP source archive)
    for (const urlPath of [
      `/releases/${release.id}/download/setup`,
      `/releases/${release.id}/download-os/windows_setup`,
      `/releases/${release.id}/download-os/windows_zip`,
    ]) {
      const missingRes = await fetch(`${env.baseUrl}${urlPath}`);
      assert.equal(missingRes.status, 404, `Expected 404 for unregistered ${urlPath}`);
    }

    // 3. Malformed X-File-Name percent-encoding returns HTTP 400 cleanly (never 500)
    const badNameRes = await fetch(`${env.baseUrl}/admin/releases/${release.id}/upload-os/windows_setup`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader,
        'X-CSRF-Token': csrfHeader,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': '%E0%A4%A.exe',
      },
      body: Buffer.from('MZTEST'),
    });
    assert.equal(badNameRes.status, 400);

    // 4. .msi rejected on windows_setup slot (windows_msi is its own slot)
    const wrongExtRes = await fetch(`${env.baseUrl}/admin/releases/${release.id}/upload-os/windows_setup`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader,
        'X-CSRF-Token': csrfHeader,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent('AJK-CodeDoctor-AI-Setup-0.1.0.msi'),
      },
      body: Buffer.from('MSI-TEST-PAYLOAD'),
    });
    assert.equal(wrongExtRes.status, 400);

    // 5. Upload synthetic test .exe payload (isolated temp dir only) and verify mirroring to setup_*
    const setupBuf = Buffer.from('MZ\x90\x00TEST-INSTALLER-PAYLOAD-NOT-A-REAL-RELEASE');
    const setupSha = crypto.createHash('sha256').update(setupBuf).digest('hex');
    const upSetup = await fetch(`${env.baseUrl}/admin/releases/${release.id}/upload-os/windows_setup`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader,
        'X-CSRF-Token': csrfHeader,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent('AJK-CodeDoctor-AI-Setup-0.1.0.exe'),
      },
      body: setupBuf,
    });
    assert.equal(upSetup.status, 200);

    // 6. Upload real JSZip desktop archive payload for windows_zip
    const testZip = new JSZip();
    testZip.file('AJK-CodeDoctor-AI-Windows-0.1.0-x64/AJK CodeDoctor AI.exe', 'MZ_SYNTHETIC_ELECTRON_BIN');
    testZip.file('AJK-CodeDoctor-AI-Windows-0.1.0-x64/resources/app.asar', 'SYNTHETIC_ASAR_ARCHIVE');
    testZip.file('AJK-CodeDoctor-AI-Windows-0.1.0-x64/README.txt', 'Synthetic test archive for download endpoint verification.');
    const zipBuf = await testZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const zipSha = crypto.createHash('sha256').update(zipBuf).digest('hex');
    const upZip = await fetch(`${env.baseUrl}/admin/releases/${release.id}/upload-os/windows_zip`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader,
        'X-CSRF-Token': csrfHeader,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent('AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip'),
      },
      body: new Uint8Array(zipBuf),
    });
    assert.equal(upZip.status, 200);

    // 7. Public release listing reports live availability and matching SHA-256 digests
    const listRes = await fetch(`${env.baseUrl}/releases`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      releases: Array<{
        id: string;
        setup_available: boolean;
        setup_file_name: string;
        setup_sha256: string;
        artifacts: Record<string, { available: boolean; file_name: string; sha256: string; size_bytes: number }>;
      }>;
    };
    const listed = listJson.releases.find((r) => r.id === release.id);
    assert.ok(listed);
    assert.equal(listed.setup_available, true);
    assert.equal(listed.setup_file_name, 'AJK-CodeDoctor-AI-Setup-0.1.0.exe');
    assert.equal(listed.setup_sha256, setupSha);
    assert.equal(listed.artifacts.windows_setup?.available, true);
    assert.equal(listed.artifacts.windows_zip?.available, true);
    assert.equal(listed.artifacts.windows_zip?.sha256, zipSha);
    assert.equal(listed.artifacts.windows_zip?.size_bytes, zipBuf.byteLength);

    // 8. HEAD & GET verification for setup (legacy & multi-OS) and windows_zip
    for (const check of [
      {
        urlPath: `/releases/${release.id}/download/setup`,
        expectedMime: 'application/vnd.microsoft.portable-executable',
        expectedName: 'AJK-CodeDoctor-AI-Setup-0.1.0.exe',
        expectedBuf: setupBuf,
        expectedSha: setupSha,
      },
      {
        urlPath: `/releases/${release.id}/download-os/windows_setup`,
        expectedMime: 'application/vnd.microsoft.portable-executable',
        expectedName: 'AJK-CodeDoctor-AI-Setup-0.1.0.exe',
        expectedBuf: setupBuf,
        expectedSha: setupSha,
      },
      {
        urlPath: `/releases/${release.id}/download-os/windows_zip`,
        expectedMime: 'application/zip',
        expectedName: 'AJK-CodeDoctor-AI-Windows-0.1.0-x64.zip',
        expectedBuf: zipBuf,
        expectedSha: zipSha,
      },
    ]) {
      const headRes = await fetch(`${env.baseUrl}${check.urlPath}`, { method: 'HEAD' });
      assert.equal(headRes.status, 200);
      assert.equal(headRes.headers.get('content-type'), check.expectedMime);
      assert.equal(headRes.headers.get('content-length'), String(check.expectedBuf.byteLength));
      assert.equal(headRes.headers.get('content-disposition'), `attachment; filename="${check.expectedName}"`);
      assert.equal(headRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(headRes.headers.get('x-artifact-sha256'), check.expectedSha);

      const getRes = await fetch(`${env.baseUrl}${check.urlPath}`);
      assert.equal(getRes.status, 200);
      const bodyBuf = Buffer.from(await getRes.arrayBuffer());
      assert.equal(bodyBuf.byteLength, check.expectedBuf.byteLength);
      assert.equal(crypto.createHash('sha256').update(bodyBuf).digest('hex'), check.expectedSha);
      if (check.expectedName.endsWith('.zip')) {
        const loaded = await JSZip.loadAsync(bodyBuf);
        assert.ok(loaded.file('AJK-CodeDoctor-AI-Windows-0.1.0-x64/README.txt'));
      }
    }

    // 9. Removing backing file on disk flips availability to false and returns 404
    for (const file of fs.readdirSync(env.store.releasesDir)) {
      if (file.includes('windows_setup')) {
        fs.unlinkSync(path.join(env.store.releasesDir, file));
      }
    }
    const afterRemoveRes = await fetch(`${env.baseUrl}/releases/${release.id}/download/setup`);
    assert.equal(afterRemoveRes.status, 404);
    const listAfter = (await (await fetch(`${env.baseUrl}/releases`)).json()) as {
      releases: Array<{ id: string; setup_available: boolean }>;
    };
    assert.equal(listAfter.releases.find((r) => r.id === release.id)?.setup_available, false);

    // 10. Ensure register-built-releases.ts excludes PHP CLI / source ZIPs and enforces desktop ZIP inspection
    const regScript = fs.readFileSync(path.join(process.cwd(), 'scripts', 'register-built-releases.ts'), 'utf8');
    assert.match(regScript, /php\[-_\]\?cli\|developer\[-_\]\?source\|source/);
    assert.match(regScript, /\(win\|windows\)\.\*\\\.zip\$/);
    assert.match(regScript, /inspectZipEntriesForDesktopSlot/);
  } finally {
    await env.close();
  }
});

