/**
 * AJK CodeDoctor AI — Scoped HttpOnly Session Cookie & Double-Submit CSRF Security
 * Strictly separates User Panel cookies (ajk_user_session) from Admin Panel cookies (ajk_admin_session).
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import type express from 'express';
import { generateToken } from './cryptoUtils.ts';
import type { PlatformSqliteStore, SaasUser } from './platformStore.ts';

export const USER_SESSION_COOKIE = 'ajk_user_session';
export const ADMIN_SESSION_COOKIE = 'ajk_admin_session';
export const CSRF_COOKIE_NAME = 'ajk_csrf_token';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function parseCookieHeader(rawCookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!rawCookieHeader) return out;
  for (const part of rawCookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function isHttpsRequest(req: express.Request): boolean {
  const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  return req.secure || forwardedProto === 'https';
}

function formatCookie(
  name: string,
  value: string,
  req: express.Request,
  opts: { httpOnly: boolean; maxAgeSeconds: number }
): string {
  const https = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(opts.maxAgeSeconds))}`,
  ];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function setScopedSessionCookies(
  req: express.Request,
  res: express.Response,
  scope: 'user' | 'admin',
  rawSessionToken: string,
  ttlSeconds: number
): string {
  const existingCookies = parseCookieHeader(req.headers.cookie);
  const csrfToken =
    existingCookies[CSRF_COOKIE_NAME] && /^[a-f0-9]{32,128}$/i.test(existingCookies[CSRF_COOKIE_NAME])
      ? existingCookies[CSRF_COOKIE_NAME]
      : generateToken(24);
  const sessionCookieName = scope === 'admin' ? ADMIN_SESSION_COOKIE : USER_SESSION_COOKIE;
  res.setHeader('Set-Cookie', [
    formatCookie(sessionCookieName, rawSessionToken, req, { httpOnly: true, maxAgeSeconds: ttlSeconds }),
    formatCookie(CSRF_COOKIE_NAME, csrfToken, req, { httpOnly: false, maxAgeSeconds: Math.max(ttlSeconds, 86400) }),
  ]);
  return csrfToken;
}

export function ensureCsrfCookie(req: express.Request, res: express.Response): string {
  const cookies = parseCookieHeader(req.headers.cookie);
  const existing = cookies[CSRF_COOKIE_NAME];
  if (existing && /^[a-f0-9]{32,128}$/i.test(existing)) {
    return existing;
  }
  const csrfToken = generateToken(24);
  res.append('Set-Cookie', formatCookie(CSRF_COOKIE_NAME, csrfToken, req, { httpOnly: false, maxAgeSeconds: 86400 }));
  return csrfToken;
}

export function clearScopedSessionCookie(req: express.Request, res: express.Response, scope: 'user' | 'admin'): void {
  const sessionCookieName = scope === 'admin' ? ADMIN_SESSION_COOKIE : USER_SESSION_COOKIE;
  res.setHeader('Set-Cookie', [formatCookie(sessionCookieName, '', req, { httpOnly: true, maxAgeSeconds: 0 })]);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function verifyRequestOriginMatchesHost(req: express.Request): boolean {
  const rawHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
  if (!rawHost) return false;
  const origin = String(req.get('origin') || '').trim();
  if (origin) {
    try {
      const parsed = new URL(origin);
      return parsed.host.toLowerCase() === rawHost;
    } catch {
      return false;
    }
  }
  const referer = String(req.get('referer') || '').trim();
  if (referer) {
    try {
      const parsed = new URL(referer);
      return parsed.host.toLowerCase() === rawHost;
    } catch {
      return false;
    }
  }
  return true;
}

export function verifyCsrfForCookieAuth(req: express.Request): { ok: boolean; error?: string } {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return { ok: true };
  }
  if (!verifyRequestOriginMatchesHost(req)) {
    return { ok: false, error: 'Blocked cross-origin state-changing request.' };
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = String(cookies[CSRF_COOKIE_NAME] || '').trim();
  const headerToken = String(req.get('x-csrf-token') || '').trim();
  if (!cookieToken || !headerToken || !timingSafeEqualStr(cookieToken, headerToken)) {
    return { ok: false, error: 'Invalid or missing CSRF protection token.' };
  }
  return { ok: true };
}

export interface ScopedAuthResolution {
  ok: boolean;
  statusCode?: number;
  error?: string;
  authMethod?: 'bearer' | 'cookie';
  session?: {
    user: SaasUser;
    session_id: string;
    client_type: 'web' | 'desktop';
    panel_scope: 'user' | 'admin';
    last_reauth_at: string | null;
  };
}

export function resolveScopedSession(
  req: express.Request,
  store: PlatformSqliteStore,
  expectedScope: 'user' | 'admin'
): ScopedAuthResolution {
  const authHeader = req.headers.authorization;
  const cookies = parseCookieHeader(req.headers.cookie);

  let rawToken = '';
  let authMethod: 'bearer' | 'cookie' = 'bearer';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
    authMethod = 'bearer';
  } else {
    const cookieName = expectedScope === 'admin' ? ADMIN_SESSION_COOKIE : USER_SESSION_COOKIE;
    rawToken = String(cookies[cookieName] || '').trim();
    authMethod = 'cookie';
  }

  if (!rawToken) {
    return {
      ok: false,
      statusCode: 401,
      error:
        expectedScope === 'admin'
          ? 'Administrator authentication required.'
          : 'Authentication required. Please sign in.',
    };
  }

  if (authMethod === 'cookie') {
    const csrf = verifyCsrfForCookieAuth(req);
    if (!csrf.ok) {
      return { ok: false, statusCode: 403, error: csrf.error || 'CSRF verification failed.' };
    }
  }

  const session = store.verifyRawToken(rawToken);
  if (!session) {
    return {
      ok: false,
      statusCode: 401,
      error:
        expectedScope === 'admin'
          ? 'Administrator authentication required or session expired.'
          : 'Authentication required or session expired.',
    };
  }

  if (expectedScope === 'admin') {
    if (session.user.role !== 'admin' || session.panel_scope !== 'admin') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Forbidden: administrator session required.',
      };
    }
  } else {
    if (session.user.role === 'admin' || session.panel_scope === 'admin') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Forbidden: administrator sessions cannot operate through user routes.',
      };
    }
  }

  return { ok: true, authMethod, session };
}

export function resolveOptionalViewer(
  req: express.Request,
  store: PlatformSqliteStore
): { user: SaasUser; panel_scope: 'user' | 'admin' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const s = store.verifyRawToken(authHeader.slice(7));
    return s ? { user: s.user, panel_scope: s.panel_scope } : null;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const adminTok = cookies[ADMIN_SESSION_COOKIE];
  if (adminTok) {
    const s = store.verifyRawToken(adminTok);
    if (s && s.user.role === 'admin' && s.panel_scope === 'admin') {
      return { user: s.user, panel_scope: 'admin' };
    }
  }
  const userTok = cookies[USER_SESSION_COOKIE];
  if (userTok) {
    const s = store.verifyRawToken(userTok);
    if (s && s.user.role !== 'admin' && s.panel_scope === 'user') {
      return { user: s.user, panel_scope: 'user' };
    }
  }
  return null;
}
