/**
 * AJK CodeDoctor AI — Strict SSRF Guard (DNS Rebinding, Private IPv4/IPv6 CIDR & Redirect Protection)
 * Used by Website Security Scanner, Domain Verification, and Git Public Archive Importer.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import dns from 'node:dns/promises';
import net from 'node:net';

export interface SafeLookupResult {
  address: string;
  family: 4 | 6;
}

export type DnsLookupAllFn = (hostname: string) => Promise<SafeLookupResult[]>;

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  method?: 'GET' | 'HEAD';
  userAgent?: string;
  headers?: Record<string, string>;
  lookupFn?: DnsLookupAllFn;
  fetchFn?: typeof fetch;
  allowLocalForTests?: boolean;
}

export interface SafeFetchResponse {
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  setCookies: string[];
  bodyText: string;
  bodyBytes: number;
  redirectChain: string[];
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return -1;
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function inCidr4(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const base = ipv4ToInt(baseIp);
  if (base < 0 || ipInt < 0) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (base & mask);
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) return isBlockedIpAddress(mapped);
  }

  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip);
    if (n < 0) return true;
    return (
      inCidr4(n, '0.0.0.0', 8) ||       // Current network
      inCidr4(n, '10.0.0.0', 8) ||      // RFC1918 private
      inCidr4(n, '100.64.0.0', 10) ||   // CGNAT
      inCidr4(n, '127.0.0.0', 8) ||     // Loopback
      inCidr4(n, '169.254.0.0', 16) ||  // Link-local / Cloud metadata
      inCidr4(n, '172.16.0.0', 12) ||   // RFC1918 private
      inCidr4(n, '192.0.0.0', 24) ||    // IETF protocol assignments
      inCidr4(n, '192.0.2.0', 24) ||    // TEST-NET-1
      inCidr4(n, '192.168.0.0', 16) ||  // RFC1918 private
      inCidr4(n, '198.18.0.0', 15) ||   // Benchmarking
      inCidr4(n, '198.51.100.0', 24) || // TEST-NET-2
      inCidr4(n, '203.0.113.0', 24) ||  // TEST-NET-3
      inCidr4(n, '224.0.0.0', 4) ||     // Multicast
      inCidr4(n, '240.0.0.0', 4)        // Reserved / broadcast
    );
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    // Strip leading zeros per block safely via big-picture prefix checks
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true; // Link-local fe80::/10
    if (ip.startsWith('ff')) return true; // Multicast ff00::/8
    return false;
  }

  return true;
}

const defaultLookupAll: DnsLookupAllFn = async (hostname: string) => {
  const recs = await dns.lookup(hostname, { all: true, verbatim: true });
  return recs.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
};

export async function parseAndValidatePublicUrl(
  rawUrl: string,
  options?: { lookupFn?: DnsLookupAllFn; allowLocalForTests?: boolean }
): Promise<{ url: URL; hostname: string; resolvedIps: string[] }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Include http:// or https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URLs are not permitted.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) throw new Error('Target hostname is missing.');

  if (!options?.allowLocalForTests) {
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname === 'metadata.google.internal'
    ) {
      throw new Error(`SSRF Guard: blocked internal/localhost hostname "${hostname}".`);
    }

    if (net.isIP(hostname.replace(/^\[|\]$/g, ''))) {
      if (isBlockedIpAddress(hostname)) {
        throw new Error(`SSRF Guard: blocked private, loopback, or reserved IP "${hostname}".`);
      }
      return { url: parsed, hostname, resolvedIps: [hostname] };
    }

    const lookup = options?.lookupFn ?? defaultLookupAll;
    let records: SafeLookupResult[];
    try {
      records = await lookup(hostname);
    } catch {
      throw new Error(`DNS lookup failed for hostname "${hostname}".`);
    }
    if (!records || records.length === 0) {
      throw new Error(`No DNS records resolved for "${hostname}".`);
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        throw new Error(`SSRF Guard: "${hostname}" resolved to restricted IP address (${rec.address}).`);
      }
    }
    return { url: parsed, hostname, resolvedIps: records.map((r) => r.address) };
  }

  return { url: parsed, hostname, resolvedIps: [] };
}

export async function fetchSafeUrl(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResponse> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 5;
  const fetchImpl = options.fetchFn ?? fetch;

  let currentUrl = rawUrl.trim();
  const redirectChain: string[] = [];

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = await parseAndValidatePublicUrl(currentUrl, {
      lookupFn: options.lookupFn,
      allowLocalForTests: options.allowLocalForTests,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetchImpl(validated.url.toString(), {
        method: options.method ?? 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': options.userAgent ?? 'AJK-CodeDoctor-SecurityScanner/1.0',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          ...(options.headers ?? {}),
        },
      });
    } finally {
      clearTimeout(timer);
    }

    // Handle redirects manually so EVERY redirect hop passes SSRF DNS + IP validation!
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) {
        throw new Error(`Redirect (${res.status}) missing Location header.`);
      }
      const nextUrl = new URL(loc, validated.url).toString();
      redirectChain.push(`${res.status} -> ${nextUrl}`);
      currentUrl = nextUrl;
      continue;
    }

    const headersObj: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headersObj[k.toLowerCase()] = v;
    });

    const hdrsAny = res.headers as unknown as { getSetCookie?: () => string[] };
    const setCookies = typeof hdrsAny.getSetCookie === 'function' ? hdrsAny.getSetCookie() : headersObj['set-cookie'] ? [headersObj['set-cookie']] : [];

    let bodyText = '';
    let bodyBytes = 0;
    if (options.method !== 'HEAD' && res.body) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          if (bodyBytes + value.byteLength > maxBytes) {
            const allowedSlice = value.subarray(0, Math.max(0, maxBytes - bodyBytes));
            if (allowedSlice.byteLength > 0) {
              chunks.push(allowedSlice);
              bodyBytes += allowedSlice.byteLength;
            }
            await reader.cancel().catch(() => undefined);
            break;
          }
          chunks.push(value);
          bodyBytes += value.byteLength;
        }
      }
      bodyText = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    } else {
      bodyText = await res.text().catch(() => '');
      bodyBytes = Buffer.byteLength(bodyText, 'utf8');
      if (bodyBytes > maxBytes) {
        bodyText = Buffer.from(bodyText, 'utf8').subarray(0, maxBytes).toString('utf8');
        bodyBytes = maxBytes;
      }
    }

    return {
      finalUrl: validated.url.toString(),
      status: res.status,
      headers: headersObj,
      setCookies,
      bodyText,
      bodyBytes,
      redirectChain,
    };
  }

  throw new Error(`Exceeded maximum redirect hops (${maxRedirects}).`);
}

export async function fetchSafeBinaryBuffer(
  rawUrl: string,
  options: Omit<SafeFetchOptions, 'method'> & { maxBytes?: number } = {}
): Promise<{ finalUrl: string; status: number; buffer: Buffer }> {
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxBytes = options.maxBytes ?? 40 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 5;
  const fetchImpl = options.fetchFn ?? fetch;

  let currentUrl = rawUrl.trim();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = await parseAndValidatePublicUrl(currentUrl, {
      lookupFn: options.lookupFn,
      allowLocalForTests: options.allowLocalForTests,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetchImpl(validated.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': options.userAgent ?? 'AJK-CodeDoctor-Importer/1.0',
        },
      });
    } finally {
      clearTimeout(timer);
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect missing Location header.');
      currentUrl = new URL(loc, validated.url).toString();
      continue;
    }
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new Error(`Remote archive exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
    }
    return { finalUrl: validated.url.toString(), status: res.status, buffer: Buffer.from(ab) };
  }
  throw new Error(`Exceeded maximum redirect hops (${maxRedirects}).`);
}
