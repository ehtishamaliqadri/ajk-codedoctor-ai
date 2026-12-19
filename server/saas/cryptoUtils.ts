/**
 * AJK CodeDoctor AI — SaaS Server Cryptographic Helpers
 * Handles scrypt password hashing, Bearer session hashing, and AES-256-GCM API key encryption.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let cachedMasterKey: Buffer | null = null;

function resolveServerMasterKey(storageDir = path.join(process.cwd(), 'storage', 'saas')): Buffer {
  if (cachedMasterKey) return cachedMasterKey;
  const envKey = (process.env.AJK_ENCRYPTION_KEY || '').trim();
  if (envKey.length >= 16) {
    cachedMasterKey = crypto.scryptSync(envKey, 'ajk-codedoctor-master-v1', 32);
    return cachedMasterKey;
  }

  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }
  const keyFile = path.join(storageDir, '.instance.key');
  if (fs.existsSync(keyFile)) {
    const raw = fs.readFileSync(keyFile, 'utf8').trim();
    if (/^[a-f0-9]{64}$/i.test(raw)) {
      cachedMasterKey = Buffer.from(raw, 'hex');
      return cachedMasterKey;
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(keyFile, generated.toString('hex'), { mode: 0o600 });
  cachedMasterKey = generated;
  return generated;
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hashHex: string, salt: string): boolean {
  if (!password || !hashHex || !salt) return false;
  try {
    const stored = Buffer.from(hashHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    return stored.length === derived.length && crypto.timingSafeEqual(stored, derived);
  } catch {
    return false;
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function encryptSecret(plaintext: string, storageDir?: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) return '';
  const key = resolveServerMasterKey(storageDir);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(ciphertext: string, storageDir?: string): string {
  if (!ciphertext || !ciphertext.startsWith('v1:')) return '';
  const parts = ciphertext.split(':');
  if (parts.length !== 4) return '';
  try {
    const key = resolveServerMasterKey(storageDir);
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const data = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecret(rawOrEmpty: string): string {
  const s = rawOrEmpty.trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

export function verifyHmacSignature(payload: string, signatureHeader: string, secret: string): boolean {
  if (!payload || !signatureHeader || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  const normalized = signatureHeader.trim().replace(/^sha256=/i, '');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(normalized, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signBinancePayPayload(timestampMs: string, nonce: string, bodyJson: string, secretKey: string): string {
  const payload = `${timestampMs}\n${nonce}\n${bodyJson}\n`;
  return crypto.createHmac('sha512', secretKey).update(payload, 'utf8').digest('hex').toUpperCase();
}

export function verifyRsaSha256Signature(payload: string, base64Signature: string, publicCertPem: string): boolean {
  if (!payload || !base64Signature || !publicCertPem) return false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(payload, 'utf8');
    verifier.end();
    return verifier.verify(publicCertPem, Buffer.from(base64Signature.trim(), 'base64'));
  } catch {
    return false;
  }
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function sanitizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 180;
}

export function isSafeHttpUrl(rawUrl: string, allowLocal = false): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    if (!allowLocal) {
      if (parsed.protocol !== 'https:') return false;
      if (
        isLoopback ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
        /^0\./.test(host) ||
        host.endsWith('.local') ||
        host.endsWith('.internal')
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function isStrongAdminPassword(password: string): { ok: boolean; error?: string } {
  const pw = String(password || '');
  if (pw.length < 12) {
    return { ok: false, error: 'Administrator password must be at least 12 characters long.' };
  }
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) {
    return {
      ok: false,
      error: 'Administrator password must include uppercase, lowercase, number, and special symbol characters.',
    };
  }
  return { ok: true };
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(bytes = 20): string {
  return encodeBase32(crypto.randomBytes(bytes));
}

export function buildTotpOtpAuthUri(
  email: string,
  secretBase32: string,
  issuer = 'AJK CodeDoctor AI Admin'
): string {
  const encIssuer = encodeURIComponent(issuer);
  const encLabel = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${encLabel}?secret=${encodeURIComponent(secretBase32)}&issuer=${encIssuer}&algorithm=SHA1&digits=6&period=30`;
}

function computeHotpCode(secretKey: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  let high = Math.floor(counter / 0x100000000);
  let low = counter >>> 0;
  buf.writeUInt32BE(high, 0);
  buf.writeUInt32BE(low, 4);
  const hmac = crypto.createHmac('sha1', secretKey).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

export function verifyTotpCode(secretBase32: string, rawCode: string, windowSteps = 1, nowMs = Date.now()): boolean {
  const code = String(rawCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code) || !secretBase32) return false;
  const key = decodeBase32(secretBase32);
  if (key.length === 0) return false;
  const currentStep = Math.floor(nowMs / 1000 / 30);
  const providedBuf = Buffer.from(code, 'utf8');
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const candidate = computeHotpCode(key, currentStep + delta);
    const candBuf = Buffer.from(candidate, 'utf8');
    if (candBuf.length === providedBuf.length && crypto.timingSafeEqual(candBuf, providedBuf)) {
      return true;
    }
  }
  return false;
}


