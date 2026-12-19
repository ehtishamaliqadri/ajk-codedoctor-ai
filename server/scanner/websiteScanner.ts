/**
 * AJK CodeDoctor AI — Real Website Security Scanner & Domain Ownership Verifier
 * Supports:
 * - Domain Ownership Verification (DNS TXT, .well-known HTML file, HTML Meta tag)
 * - Async Website Scan Lifecycle (pending -> running -> completed/completed_with_warnings/failed/cancelled)
 * - Real TLS Certificate Inspection, Security Headers, Set-Cookie Flags, Tech/CMS Fingerprinting,
 *   Authorized Exposed-Path Verification, Separated Technical SEO Checks, and HTML/JSON/CSV Reports.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import dns from 'node:dns/promises';
import tls from 'node:tls';
import type { PlatformSqliteStore } from '../saas/platformStore.ts';
import { fetchSafeUrl, parseAndValidatePublicUrl, type SafeFetchOptions, type SafeFetchResponse } from './ssrfGuard.ts';

export type WebsiteFindingConfidence = 'CONFIRMED' | 'POTENTIAL' | 'WARNING' | 'INFO';
export type WebsiteFindingSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export interface WebsiteSecurityFinding {
  id: string;
  category: 'TLS / HTTPS' | 'Security Headers' | 'Cookies' | 'Exposed Files' | 'CORS & API' | 'Web & CMS' | 'Mixed Content' | 'Information Disclosure';
  title: string;
  severity: WebsiteFindingSeverity;
  confidence: WebsiteFindingConfidence;
  url: string;
  evidence: string;
  recommendation: string;
}

export interface WebsiteSeoCheck {
  id: string;
  check_name: string;
  status: 'PASS' | 'WARNING' | 'FAIL';
  details: string;
  recommendation: string;
}

export interface TlsCertificateInfo {
  checked: boolean;
  https: boolean;
  protocol: string;
  cipher: string;
  subject: string;
  issuer: string;
  valid_from: string;
  valid_to: string;
  days_remaining: number | null;
  authorized: boolean;
  authorization_error: string;
}

export interface WebsiteScanReportPayload {
  job_id: string;
  target_url: string;
  final_url: string;
  hostname: string;
  scan_mode: 'passive' | 'verified_deep';
  domain_verified: boolean;
  http_status: number;
  response_ms: number;
  redirect_chain: string[];
  risk_score: number;
  tls: TlsCertificateInfo;
  headers_summary: Record<string, string | null>;
  cookies_audited: { name: string; secure: boolean; httpOnly: boolean; sameSite: string | null }[];
  tech_stack: string[];
  crawled_pages: { url: string; status: number; title: string; response_ms: number }[];
  security_findings: WebsiteSecurityFinding[];
  seo_checks: WebsiteSeoCheck[];
  limitations: string[];
  generated_at: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function verifyDomainOwnership(
  domain: string,
  expectedToken: string,
  method: 'dns_txt' | 'html_file' | 'meta_tag',
  opts: { resolveTxtFn?: (host: string) => Promise<string[][]>; fetchOpts?: SafeFetchOptions } = {}
): Promise<{ verified: boolean; details: string }> {
  const cleanDomain = domain.trim().toLowerCase();
  if (method === 'dns_txt') {
    const resolveFn = opts.resolveTxtFn ?? ((host: string) => dns.resolveTxt(host));
    const candidates = [cleanDomain, `_ajk-verify.${cleanDomain}`];
    for (const host of candidates) {
      try {
        const records = await resolveFn(host);
        const flat = records.map((chunks) => chunks.join('').trim());
        if (flat.some((val) => val.includes(expectedToken))) {
          return { verified: true, details: `DNS TXT verification token matched on ${host}.` };
        }
      } catch {
        // Continue checking next host
      }
    }
    return {
      verified: false,
      details: `Expected TXT record containing "${expectedToken}" not found on ${cleanDomain} or _ajk-verify.${cleanDomain}.`,
    };
  }

  if (method === 'html_file') {
    for (const proto of ['https', 'http']) {
      try {
        const res = await fetchSafeUrl(`${proto}://${cleanDomain}/.well-known/ajk-codedoctor-verify.txt`, opts.fetchOpts);
        if (res.status >= 200 && res.status < 300 && res.bodyText.includes(expectedToken)) {
          return { verified: true, details: `Verification token matched at ${res.finalUrl}.` };
        }
      } catch {
        // Try next scheme
      }
    }
    return {
      verified: false,
      details: `Could not locate "${expectedToken}" at /.well-known/ajk-codedoctor-verify.txt on ${cleanDomain}.`,
    };
  }

  // meta_tag
  for (const proto of ['https', 'http']) {
    try {
      const res = await fetchSafeUrl(`${proto}://${cleanDomain}/`, opts.fetchOpts);
      const metaRegex = /<meta\b[^>]*name\s*=\s*["']ajk-codedoctor-verify["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i;
      const metaRevRegex = /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']ajk-codedoctor-verify["'][^>]*>/i;
      const m = metaRegex.exec(res.bodyText) || metaRevRegex.exec(res.bodyText);
      if (m && m[1]?.trim() === expectedToken) {
        return { verified: true, details: `Meta verification tag matched on ${res.finalUrl}.` };
      }
    } catch {
      // Try next scheme
    }
  }
  return {
    verified: false,
    details: `HTML meta tag <meta name="ajk-codedoctor-verify" content="${expectedToken}"> not found on homepage.`,
  };
}

export async function inspectTlsCertificate(hostname: string, port = 443, timeoutMs = 6000): Promise<TlsCertificateInfo> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (info: TlsCertificateInfo) => {
      if (settled) return;
      settled = true;
      resolve(info);
    };

    try {
      const socket = tls.connect(
        {
          host: hostname,
          port,
          servername: hostname,
          rejectUnauthorized: false,
        },
        () => {
          try {
            const cert = socket.getPeerCertificate(false);
            const protocol = socket.getProtocol() || 'unknown';
            const cipherObj = socket.getCipher();
            const validTo = cert?.valid_to ? new Date(cert.valid_to).toISOString() : '';
            const validFrom = cert?.valid_from ? new Date(cert.valid_from).toISOString() : '';
            const daysRemaining = cert?.valid_to
              ? Math.floor((Date.parse(cert.valid_to) - Date.now()) / 86400_000)
              : null;

            finish({
              checked: true,
              https: true,
              protocol,
              cipher: cipherObj?.name || 'unknown',
              subject: String(cert?.subject?.CN || hostname),
              issuer: String(cert?.issuer?.O || cert?.issuer?.CN || 'Unknown Issuer'),
              valid_from: validFrom,
              valid_to: validTo,
              days_remaining: daysRemaining,
              authorized: socket.authorized,
              authorization_error: socket.authorizationError ? String(socket.authorizationError) : '',
            });
          } catch (err) {
            finish({
              checked: false,
              https: true,
              protocol: 'unknown',
              cipher: 'unknown',
              subject: hostname,
              issuer: '',
              valid_from: '',
              valid_to: '',
              days_remaining: null,
              authorized: false,
              authorization_error: err instanceof Error ? err.message : 'TLS inspection failed',
            });
          } finally {
            socket.end();
          }
        }
      );

      socket.setTimeout(timeoutMs, () => {
        socket.destroy();
        finish({
          checked: false,
          https: true,
          protocol: 'unknown',
          cipher: 'unknown',
          subject: hostname,
          issuer: '',
          valid_from: '',
          valid_to: '',
          days_remaining: null,
          authorized: false,
          authorization_error: 'TLS handshake timeout',
        });
      });

      socket.on('error', (err) => {
        finish({
          checked: false,
          https: true,
          protocol: 'unknown',
          cipher: 'unknown',
          subject: hostname,
          issuer: '',
          valid_from: '',
          valid_to: '',
          days_remaining: null,
          authorized: false,
          authorization_error: err.message,
        });
      });
    } catch (err) {
      finish({
        checked: false,
        https: true,
        protocol: 'unknown',
        cipher: 'unknown',
        subject: hostname,
        issuer: '',
        valid_from: '',
        valid_to: '',
        days_remaining: null,
        authorized: false,
        authorization_error: err instanceof Error ? err.message : 'Unable to initialize TLS check',
      });
    }
  });
}

function parseSetCookieAttributes(raw: string): { name: string; secure: boolean; httpOnly: boolean; sameSite: string | null } {
  const parts = raw.split(';').map((s) => s.trim());
  const nameVal = parts[0] || '';
  const name = nameVal.split('=')[0]?.trim() || 'cookie';
  const attrs = parts.slice(1).map((p) => p.toLowerCase());
  const sameSiteAttr = attrs.find((a) => a.startsWith('samesite='));
  return {
    name,
    secure: attrs.includes('secure'),
    httpOnly: attrs.includes('httponly'),
    sameSite: sameSiteAttr ? sameSiteAttr.split('=')[1] || null : null,
  };
}

export function analyzeWebsiteSnapshot(input: {
  jobId: string;
  targetUrl: string;
  scanMode: 'passive' | 'verified_deep';
  domainVerified: boolean;
  response: SafeFetchResponse;
  responseMs: number;
  tls: TlsCertificateInfo;
  exposedPaths?: { path: string; status: number; evidence: string }[];
  robotsOk?: boolean;
  sitemapOk?: boolean;
  crawledPages?: { url: string; status: number; title: string; response_ms: number }[];
}): WebsiteScanReportPayload {
  const { response, tls: tlsInfo } = input;
  const parsedFinal = new URL(response.finalUrl);
  const isHttps = parsedFinal.protocol === 'https:';
  const hdrs = response.headers;
  const html = response.bodyText;

  const securityFindings: WebsiteSecurityFinding[] = [];
  const seoChecks: WebsiteSeoCheck[] = [];
  let fid = 1;
  const addFinding = (f: Omit<WebsiteSecurityFinding, 'id'>) => {
    securityFindings.push({ id: `WSEC-${String(fid++).padStart(3, '0')}`, ...f });
  };

  // 1. HTTPS / TLS inspection
  if (!isHttps) {
    addFinding({
      category: 'TLS / HTTPS',
      title: 'Site Served Over Unencrypted HTTP',
      severity: 'HIGH',
      confidence: 'CONFIRMED',
      url: response.finalUrl,
      evidence: `Final URL scheme is ${parsedFinal.protocol}`,
      recommendation: 'Serve all traffic over HTTPS with a valid TLS certificate and redirect HTTP to HTTPS.',
    });
  } else if (tlsInfo.checked) {
    if (!tlsInfo.authorized) {
      addFinding({
        category: 'TLS / HTTPS',
        title: 'TLS Certificate Trust / Validation Warning',
        severity: 'HIGH',
        confidence: 'CONFIRMED',
        url: response.finalUrl,
        evidence: tlsInfo.authorization_error || 'TLS peer certificate failed verification.',
        recommendation: 'Install a complete, valid certificate chain from a trusted Certificate Authority.',
      });
    }
    if (tlsInfo.days_remaining !== null && tlsInfo.days_remaining < 0) {
      addFinding({
        category: 'TLS / HTTPS',
        title: 'Expired TLS Certificate',
        severity: 'CRITICAL',
        confidence: 'CONFIRMED',
        url: response.finalUrl,
        evidence: `Certificate expired on ${tlsInfo.valid_to}`,
        recommendation: 'Renew and deploy a valid TLS certificate immediately.',
      });
    } else if (tlsInfo.days_remaining !== null && tlsInfo.days_remaining <= 21) {
      addFinding({
        category: 'TLS / HTTPS',
        title: 'TLS Certificate Expiring Soon',
        severity: 'MEDIUM',
        confidence: 'WARNING',
        url: response.finalUrl,
        evidence: `Certificate expires in ${tlsInfo.days_remaining} day(s) (${tlsInfo.valid_to}).`,
        recommendation: 'Enable automated certificate renewal (e.g., ACME / Certbot).',
      });
    }
    if (tlsInfo.protocol === 'TLSv1' || tlsInfo.protocol === 'TLSv1.1') {
      addFinding({
        category: 'TLS / HTTPS',
        title: `Deprecated TLS Protocol Negotiated (${tlsInfo.protocol})`,
        severity: 'HIGH',
        confidence: 'CONFIRMED',
        url: response.finalUrl,
        evidence: `Negotiated protocol: ${tlsInfo.protocol}`,
        recommendation: 'Disable TLS 1.0/1.1 and enforce TLS 1.2 and TLS 1.3 only.',
      });
    }
  }

  // 2. Security Headers
  const headersSummary: Record<string, string | null> = {
    'strict-transport-security': hdrs['strict-transport-security'] ?? null,
    'content-security-policy': hdrs['content-security-policy'] ?? null,
    'x-frame-options': hdrs['x-frame-options'] ?? null,
    'x-content-type-options': hdrs['x-content-type-options'] ?? null,
    'referrer-policy': hdrs['referrer-policy'] ?? null,
    'permissions-policy': hdrs['permissions-policy'] ?? null,
    'access-control-allow-origin': hdrs['access-control-allow-origin'] ?? null,
    server: hdrs['server'] ?? null,
    'x-powered-by': hdrs['x-powered-by'] ?? null,
  };

  if (isHttps && !hdrs['strict-transport-security']) {
    addFinding({
      category: 'Security Headers',
      title: 'Missing Strict-Transport-Security (HSTS) Header',
      severity: 'MEDIUM',
      confidence: 'CONFIRMED',
      url: response.finalUrl,
      evidence: 'Strict-Transport-Security header not returned.',
      recommendation: 'Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` over HTTPS.',
    });
  }
  if (!hdrs['content-security-policy']) {
    addFinding({
      category: 'Security Headers',
      title: 'Missing Content-Security-Policy (CSP) Header',
      severity: 'MEDIUM',
      confidence: 'CONFIRMED',
      url: response.finalUrl,
      evidence: 'Content-Security-Policy header is absent.',
      recommendation: 'Define a restrictive Content-Security-Policy to mitigate XSS and unauthorized script execution.',
    });
  }
  if (!hdrs['x-frame-options'] && !(hdrs['content-security-policy'] || '').toLowerCase().includes('frame-ancestors')) {
    addFinding({
      category: 'Security Headers',
      title: 'Missing Clickjacking Protection (X-Frame-Options / frame-ancestors)',
      severity: 'MEDIUM',
      confidence: 'CONFIRMED',
      url: response.finalUrl,
      evidence: 'Neither X-Frame-Options nor CSP frame-ancestors is configured.',
      recommendation: 'Set `X-Frame-Options: SAMEORIGIN` or CSP `frame-ancestors \'self\'`.',
    });
  }
  if ((hdrs['x-content-type-options'] || '').toLowerCase() !== 'nosniff') {
    addFinding({
      category: 'Security Headers',
      title: 'Missing X-Content-Type-Options: nosniff',
      severity: 'LOW',
      confidence: 'CONFIRMED',
      url: response.finalUrl,
      evidence: `Header value: ${hdrs['x-content-type-options'] ?? 'missing'}`,
      recommendation: 'Set `X-Content-Type-Options: nosniff` to prevent MIME-sniffing.',
    });
  }
  if (!hdrs['referrer-policy']) {
    addFinding({
      category: 'Security Headers',
      title: 'Missing Referrer-Policy Header',
      severity: 'LOW',
      confidence: 'INFO',
      url: response.finalUrl,
      evidence: 'Referrer-Policy header absent.',
      recommendation: 'Set `Referrer-Policy: strict-origin-when-cross-origin`.',
    });
  }

  // CORS check
  const acao = hdrs['access-control-allow-origin'];
  const acac = hdrs['access-control-allow-credentials'];
  if (acao === '*' && acac === 'true') {
    addFinding({
      category: 'CORS & API',
      title: 'Dangerous CORS Configuration (Wildcard Origin with Credentials)',
      severity: 'HIGH',
      confidence: 'CONFIRMED',
      url: response.finalUrl,
      evidence: 'Access-Control-Allow-Origin: * alongside Access-Control-Allow-Credentials: true',
      recommendation: 'Restrict Access-Control-Allow-Origin to explicit trusted origins.',
    });
  } else if (acao === '*') {
    addFinding({
      category: 'CORS & API',
      title: 'Permissive Wildcard CORS Header',
      severity: 'LOW',
      confidence: 'INFO',
      url: response.finalUrl,
      evidence: 'Access-Control-Allow-Origin: *',
      recommendation: 'Ensure only intentional public APIs return wildcard CORS headers.',
    });
  }

  // Server / version banner disclosure
  if (hdrs['x-powered-by']) {
    addFinding({
      category: 'Information Disclosure',
      title: 'Technology Stack Exposed via X-Powered-By Header',
      severity: 'LOW',
      confidence: 'CONFIRMED',
      url: response.finalUrl,
      evidence: `X-Powered-By: ${hdrs['x-powered-by']}`,
      recommendation: 'Disable `X-Powered-By` (e.g. `expose_php = Off` or `app.disable("x-powered-by")`).',
    });
  }

  // 3. Cookies audit
  const cookiesAudited = response.setCookies.map(parseSetCookieAttributes);
  for (const ck of cookiesAudited) {
    if (isHttps && !ck.secure) {
      addFinding({
        category: 'Cookies',
        title: `Cookie "${ck.name}" Missing Secure Flag`,
        severity: 'MEDIUM',
        confidence: 'CONFIRMED',
        url: response.finalUrl,
        evidence: `Set-Cookie for "${ck.name}" lacks Secure attribute over HTTPS.`,
        recommendation: 'Add the `Secure` flag to all cookies transmitted over HTTPS.',
      });
    }
    if (!ck.httpOnly && /sess|auth|token|jwt|laravel_session|phpsessid/i.test(ck.name)) {
      addFinding({
        category: 'Cookies',
        title: `Session/Auth Cookie "${ck.name}" Missing HttpOnly Flag`,
        severity: 'HIGH',
        confidence: 'CONFIRMED',
        url: response.finalUrl,
        evidence: `Set-Cookie for "${ck.name}" lacks HttpOnly attribute.`,
        recommendation: 'Set `HttpOnly` on session and authentication cookies to prevent XSS theft.',
      });
    }
    if (!ck.sameSite) {
      addFinding({
        category: 'Cookies',
        title: `Cookie "${ck.name}" Missing SameSite Attribute`,
        severity: 'LOW',
        confidence: 'WARNING',
        url: response.finalUrl,
        evidence: `Set-Cookie for "${ck.name}" omits SameSite.`,
        recommendation: 'Set `SameSite=Lax` or `SameSite=Strict` to reduce CSRF exposure.',
      });
    }
  }

  // 4. Tech / CMS Detection & HTML Weakness Heuristics
  const techStack: string[] = [];
  if (hdrs['server']) techStack.push(`Server: ${hdrs['server']}`);
  if (hdrs['x-powered-by']) techStack.push(hdrs['x-powered-by']);
  if (/wp-content|wp-includes|name=["']generator["'][^>]*WordPress/i.test(html)) techStack.push('WordPress CMS');
  if (/laravel_session|csrf-token/i.test(response.setCookies.join(' ') + ' ' + html)) techStack.push('Laravel Framework');
  if (/__NEXT_DATA__|\/_next\/static/i.test(html)) techStack.push('Next.js');
  if (/data-reactroot|react-dom/i.test(html)) techStack.push('React');
  if (/cloudflare/i.test(hdrs['server'] || '')) techStack.push('Cloudflare');

  if (isHttps) {
    const mixedAssets = html.match(/<(?:script|img|link|iframe)\b[^>]*(?:src|href)\s*=\s*["']http:\/\/[^"']+["']/gi) ?? [];
    if (mixedAssets.length > 0) {
      addFinding({
        category: 'Mixed Content',
        title: 'Mixed Content Detected on HTTPS Page',
        severity: 'MEDIUM',
        confidence: 'CONFIRMED',
        url: response.finalUrl,
        evidence: `${mixedAssets.length} asset reference(s) use insecure http:// URLs on an HTTPS page.`,
        recommendation: 'Update embedded script, stylesheet, and media URLs to https://.',
      });
    }
    if (/<form\b[^>]*action\s*=\s*["']http:\/\//i.test(html)) {
      addFinding({
        category: 'Mixed Content',
        title: 'Insecure HTTP Form Submission Target',
        severity: 'HIGH',
        confidence: 'CONFIRMED',
        url: response.finalUrl,
        evidence: 'Form action points to an unencrypted http:// endpoint.',
        recommendation: 'Submit all forms to HTTPS endpoints.',
      });
    }
  }

  if (/(?:Fatal error:|Parse error:|SQLSTATE\[|Whoops! There was an error|Traceback \(most recent call last\))/i.test(html)) {
    addFinding({
      category: 'Information Disclosure',
      title: 'Potential Server Debug / Stack Trace Output Detected',
      severity: 'HIGH',
      confidence: 'POTENTIAL',
      url: response.finalUrl,
      evidence: 'Response body contains error trace keywords (stack trace / SQLSTATE / Fatal error).',
      recommendation: 'Disable debug output in production (`APP_DEBUG=false`, `display_errors=Off`).',
    });
  }

  const externalScriptsNoSri = (html.match(/<script\b[^>]*src\s*=\s*["']https?:\/\/[^"']+["'][^>]*>/gi) ?? []).filter(
    (tag) => !tag.toLowerCase().includes('integrity=') && !tag.toLowerCase().includes(parsedFinal.hostname)
  );
  if (externalScriptsNoSri.length > 0) {
    addFinding({
      category: 'Web & CMS',
      title: 'Third-Party Scripts Missing Subresource Integrity (SRI)',
      severity: 'LOW',
      confidence: 'WARNING',
      url: response.finalUrl,
      evidence: `${externalScriptsNoSri.length} external script tag(s) omit integrity="..." hashes.`,
      recommendation: 'Add `integrity="sha384-..."` and `crossorigin="anonymous"` for external CDN scripts.',
    });
  }

  // 5. Verified Deep Exposed Path Results (authorized domains only)
  for (const probe of input.exposedPaths ?? []) {
    if (probe.status === 200) {
      addFinding({
        category: 'Exposed Files',
        title: `Sensitive Path Accessible (${probe.path})`,
        severity: probe.path === '/.env' || probe.path === '/.git/HEAD' || probe.path.includes('wp-config') ? 'CRITICAL' : 'HIGH',
        confidence: 'CONFIRMED',
        url: `${parsedFinal.origin}${probe.path}`,
        evidence: probe.evidence || `HTTP 200 returned for ${probe.path}`,
        recommendation: `Block public web access to ${probe.path} in web server rules and rotate any exposed secrets immediately.`,
      });
    }
  }

  // 6. Separated Technical SEO Checks (clearly distinct from Security Findings!)
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const titleText = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
  const descMatch = /<meta\b[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([^"']*)["'][^>]*>/i.exec(html);
  const canonicalMatch = /<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*href\s*=\s*["']([^"']*)["'][^>]*>/i.exec(html);
  const h1Count = (html.match(/<h1\b/gi) ?? []).length;

  seoChecks.push(
    {
      id: 'SEO-TITLE',
      check_name: 'Document <title> Tag',
      status: titleText.length >= 15 && titleText.length <= 70 ? 'PASS' : titleText ? 'WARNING' : 'FAIL',
      details: titleText ? `"${titleText.slice(0, 90)}" (${titleText.length} chars)` : 'Missing <title> element.',
      recommendation: 'Include a unique, descriptive 30-65 character <title>.',
    },
    {
      id: 'SEO-DESC',
      check_name: 'Meta Description',
      status: descMatch && descMatch[1].trim().length >= 50 ? 'PASS' : descMatch ? 'WARNING' : 'FAIL',
      details: descMatch ? `${descMatch[1].trim().length} characters` : 'Missing meta description.',
      recommendation: 'Provide a concise 110-160 character meta description.',
    },
    {
      id: 'SEO-CANONICAL',
      check_name: 'Canonical Link Tag',
      status: canonicalMatch ? 'PASS' : 'WARNING',
      details: canonicalMatch ? canonicalMatch[1] : 'No <link rel="canonical"> tag detected.',
      recommendation: 'Add a self-referencing canonical URL tag to consolidate indexing signals.',
    },
    {
      id: 'SEO-H1',
      check_name: 'Primary Heading (H1)',
      status: h1Count === 1 ? 'PASS' : 'WARNING',
      details: `${h1Count} H1 heading(s) found on landing document.`,
      recommendation: 'Use exactly one descriptive <h1> heading per page.',
    }
  );
  if (input.robotsOk !== undefined) {
    seoChecks.push({
      id: 'SEO-ROBOTS',
      check_name: 'robots.txt Availability',
      status: input.robotsOk ? 'PASS' : 'WARNING',
      details: input.robotsOk ? 'robots.txt reachable (HTTP 200).' : 'robots.txt missing or non-200.',
      recommendation: 'Serve a valid /robots.txt referencing your XML sitemap.',
    });
  }
  if (input.sitemapOk !== undefined) {
    seoChecks.push({
      id: 'SEO-SITEMAP',
      check_name: 'sitemap.xml Availability',
      status: input.sitemapOk ? 'PASS' : 'WARNING',
      details: input.sitemapOk ? 'sitemap.xml reachable (HTTP 200).' : 'sitemap.xml missing or non-200.',
      recommendation: 'Provide an XML sitemap of canonical public URLs.',
    });
  }

  // Risk Score computation (0 = very clean, 100 = high risk)
  const weights: Record<WebsiteFindingSeverity, number> = {
    CRITICAL: 30,
    HIGH: 18,
    MEDIUM: 9,
    LOW: 3,
    INFO: 0,
  };
  const rawScore = securityFindings.reduce((sum, f) => sum + weights[f.severity], 0);
  const riskScore = Math.min(100, rawScore);

  return {
    job_id: input.jobId,
    target_url: input.targetUrl,
    final_url: response.finalUrl,
    hostname: parsedFinal.hostname,
    scan_mode: input.scanMode,
    domain_verified: input.domainVerified,
    http_status: response.status,
    response_ms: input.responseMs,
    redirect_chain: response.redirectChain,
    risk_score: riskScore,
    tls: tlsInfo,
    headers_summary: headersSummary,
    cookies_audited: cookiesAudited,
    tech_stack: techStack,
    crawled_pages: input.crawledPages ?? [
      { url: response.finalUrl, status: response.status, title: titleText || parsedFinal.hostname, response_ms: input.responseMs },
    ],
    security_findings: securityFindings,
    seo_checks: seoChecks,
    limitations: [
      input.scanMode === 'passive'
        ? 'Passive mode audited public landing headers, TLS, cookies, and HTML only. Verify domain ownership to enable safe authorized path & multi-page inspection.'
        : 'Verified deep mode inspected headers, TLS, cookies, shallow same-origin links, and bounded exposed-file checks without intrusive payloads.',
      'Does not run brute-force fuzzing, denial-of-service, or exploitation attacks against target infrastructure.',
    ],
    generated_at: new Date().toISOString(),
  };
}

export async function runWebsiteSecurityScanJob(
  store: PlatformSqliteStore,
  jobId: string,
  fetchOpts?: SafeFetchOptions
): Promise<WebsiteScanReportPayload | null> {
  const job = store.ext.getWebsiteScanJob(jobId);
  if (!job) return null;
  if (String(job.status) === 'cancelled') return null;

  const isCancelled = () => {
    const cur = store.ext.getWebsiteScanJob(jobId);
    return !cur || String(cur.status) === 'cancelled';
  };

  const settings = store.ext.getScannerSettings();
  const timeoutMs = Number(settings.request_timeout_ms || 8000);
  const maxBytes = Number(settings.max_response_bytes || 2 * 1024 * 1024);
  const maxCrawl = Math.min(20, Math.max(1, Number(settings.max_crawl_pages || 10)));
  const userAgent = String(settings.user_agent || 'AJK-CodeDoctor-SecurityScanner/1.0');
  const effectiveFetchOpts: SafeFetchOptions = {
    timeoutMs,
    maxBytes,
    userAgent,
    ...(fetchOpts ?? {}),
  };

  try {
    store.ext.updateWebsiteScanJob(jobId, {
      status: 'running',
      progress_pct: 15,
      current_stage: 'Inspecting TLS certificate and DNS boundary',
      started_at: new Date().toISOString(),
    });

    const targetUrl = String(job.target_url);
    const validated = await parseAndValidatePublicUrl(targetUrl, {
      lookupFn: effectiveFetchOpts.lookupFn,
      allowLocalForTests: effectiveFetchOpts.allowLocalForTests,
    });
    if (isCancelled()) return null;

    const tlsInfo: TlsCertificateInfo =
      validated.url.protocol === 'https:' && !effectiveFetchOpts.allowLocalForTests
        ? await inspectTlsCertificate(validated.hostname, Number(validated.url.port || 443), Math.min(timeoutMs, 6000))
        : {
            checked: false,
            https: validated.url.protocol === 'https:',
            protocol: 'none',
            cipher: 'none',
            subject: validated.hostname,
            issuer: '',
            valid_from: '',
            valid_to: '',
            days_remaining: null,
            authorized: false,
            authorization_error: '',
          };

    if (isCancelled()) return null;
    store.ext.updateWebsiteScanJob(jobId, {
      progress_pct: 40,
      current_stage: 'Fetching HTTP headers, cookies, and document body',
    });

    const t0 = Date.now();
    const response = await fetchSafeUrl(targetUrl, effectiveFetchOpts);
    const responseMs = Math.max(1, Date.now() - t0);
    if (isCancelled()) return null;

    const scanMode = String(job.scan_mode) === 'verified_deep' && Boolean(job.domain_verified) ? 'verified_deep' : 'passive';
    const exposedPaths: { path: string; status: number; evidence: string }[] = [];
    const crawledPages: { url: string; status: number; title: string; response_ms: number }[] = [
      {
        url: response.finalUrl,
        status: response.status,
        title: (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(response.bodyText)?.[1] || validated.hostname).trim().slice(0, 100),
        response_ms: responseMs,
      },
    ];

    let robotsOk: boolean | undefined;
    let sitemapOk: boolean | undefined;
    const origin = new URL(response.finalUrl).origin;

    // Lightweight SEO endpoints check
    try {
      const rb = await fetchSafeUrl(`${origin}/robots.txt`, { ...effectiveFetchOpts, timeoutMs: 4000 });
      robotsOk = rb.status === 200;
    } catch {
      robotsOk = false;
    }
    try {
      const sm = await fetchSafeUrl(`${origin}/sitemap.xml`, { ...effectiveFetchOpts, timeoutMs: 4000 });
      sitemapOk = sm.status === 200 && /<(?:urlset|sitemapindex)\b/i.test(sm.bodyText);
    } catch {
      sitemapOk = false;
    }

    if (scanMode === 'verified_deep' && Boolean(settings.allow_exposed_path_probe)) {
      if (isCancelled()) return null;
      store.ext.updateWebsiteScanJob(jobId, {
        progress_pct: 70,
        current_stage: 'Running authorized exposure & same-origin page checks',
      });

      const sensitiveProbes = [
        { path: '/.env', marker: /APP_KEY=|DB_PASSWORD=|DB_HOST=/i },
        { path: '/.git/HEAD', marker: /^ref:\s+refs\//i },
        { path: '/phpinfo.php', marker: /PHP Version|<title>phpinfo\(\)/i },
        { path: '/wp-config.php.bak', marker: /DB_NAME|DB_PASSWORD/i },
      ];
      for (const sp of sensitiveProbes) {
        if (isCancelled()) return null;
        try {
          const probeRes = await fetchSafeUrl(`${origin}${sp.path}`, { ...effectiveFetchOpts, timeoutMs: 4000, maxBytes: 32768 });
          if (probeRes.status === 200 && sp.marker.test(probeRes.bodyText)) {
            exposedPaths.push({
              path: sp.path,
              status: 200,
              evidence: `Exposed sensitive configuration/metadata signature detected at ${sp.path} (raw values omitted).`,
            });
          }
        } catch {
          // Ignore individual probe timeout
        }
      }

      // Shallow bounded same-origin crawl
      const hrefs = [...response.bodyText.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["']/gi)].map((m) => m[1]);
      const seen = new Set<string>([response.finalUrl]);
      for (const href of hrefs) {
        if (crawledPages.length >= maxCrawl || isCancelled()) break;
        try {
          const u = new URL(href, response.finalUrl);
          if (u.origin !== origin || /\.(png|jpg|jpeg|gif|svg|css|js|pdf|zip)$/i.test(u.pathname)) continue;
          const clean = u.toString();
          if (seen.has(clean)) continue;
          seen.add(clean);
          const p0 = Date.now();
          const pRes = await fetchSafeUrl(clean, { ...effectiveFetchOpts, timeoutMs: 4000, maxBytes: 256 * 1024 });
          const pTitle = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(pRes.bodyText)?.[1] || u.pathname).trim().slice(0, 100);
          crawledPages.push({ url: pRes.finalUrl, status: pRes.status, title: pTitle, response_ms: Math.max(1, Date.now() - p0) });
        } catch {
          // Ignore unreachable internal link
        }
      }
    }

    if (isCancelled()) return null;
    const report = analyzeWebsiteSnapshot({
      jobId,
      targetUrl,
      scanMode,
      domainVerified: Boolean(job.domain_verified),
      response,
      responseMs,
      tls: tlsInfo,
      exposedPaths,
      robotsOk,
      sitemapOk,
      crawledPages,
    });

    const criticalCount = report.security_findings.filter((f) => f.severity === 'CRITICAL').length;
    const highCount = report.security_findings.filter((f) => f.severity === 'HIGH').length;
    const mediumCount = report.security_findings.filter((f) => f.severity === 'MEDIUM').length;
    const lowCount = report.security_findings.filter((f) => f.severity === 'LOW').length;
    const hasWarnings = criticalCount + highCount + mediumCount > 0 || (tlsInfo.https && !tlsInfo.checked);

    store.ext.updateWebsiteScanJob(jobId, {
      status: hasWarnings ? 'completed_with_warnings' : 'completed',
      progress_pct: 100,
      current_stage: 'Completed',
      risk_score: report.risk_score,
      findings_count: report.security_findings.length,
      critical_count: criticalCount,
      high_count: highCount,
      medium_count: mediumCount,
      low_count: lowCount,
      result_json: JSON.stringify(report),
      completed_at: new Date().toISOString(),
    });
    return report;
  } catch (err) {
    if (!isCancelled()) {
      store.ext.updateWebsiteScanJob(jobId, {
        status: 'failed',
        progress_pct: 100,
        current_stage: 'Failed',
        error_message: err instanceof Error ? err.message : 'Website scan failed.',
        completed_at: new Date().toISOString(),
      });
    }
    return null;
  }
}

export function generateWebsiteScanHtmlReport(report: WebsiteScanReportPayload, brandName = 'AJK CodeDoctor AI'): string {
  const rows = report.security_findings
    .map(
      (f) => `<tr>
        <td>${escapeHtml(f.severity)}</td>
        <td>${escapeHtml(f.confidence)}</td>
        <td>${escapeHtml(f.category)}</td>
        <td><strong>${escapeHtml(f.title)}</strong><div style="color:#475569;font-size:12px">${escapeHtml(f.evidence)}</div></td>
        <td>${escapeHtml(f.recommendation)}</td>
      </tr>`
    )
    .join('\n');

  const seoRows = report.seo_checks
    .map(
      (s) => `<tr>
        <td>${escapeHtml(s.status)}</td>
        <td>${escapeHtml(s.check_name)}</td>
        <td>${escapeHtml(s.details)}</td>
        <td>${escapeHtml(s.recommendation)}</td>
      </tr>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(brandName)} — Website Security Report (${escapeHtml(report.hostname)})</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 1040px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
    h1, h2 { margin-bottom: 8px; }
    .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 18px 0 26px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; background: #f8fafc; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 28px; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(brandName)} — Website Security &amp; Technical Audit</h1>
  <p>Target: <strong>${escapeHtml(report.target_url)}</strong> • Mode: ${escapeHtml(report.scan_mode)} • Verified Domain: ${report.domain_verified ? 'Yes' : 'No'} • Generated: ${escapeHtml(report.generated_at)}</p>
  <div class="meta">
    <div class="card"><div>Risk Score</div><strong>${report.risk_score} / 100</strong></div>
    <div class="card"><div>HTTP Status</div><strong>${report.http_status} (${report.response_ms} ms)</strong></div>
    <div class="card"><div>Security Findings</div><strong>${report.security_findings.length}</strong></div>
    <div class="card"><div>TLS Protocol</div><strong>${escapeHtml(report.tls.protocol)}</strong></div>
  </div>
  <h2>Security Findings</h2>
  <table>
    <thead><tr><th>Severity</th><th>Confidence</th><th>Category</th><th>Finding &amp; Evidence</th><th>Remediation</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">No security warnings detected in this scope.</td></tr>'}</tbody>
  </table>
  <h2>Technical SEO Checks (Separated)</h2>
  <table>
    <thead><tr><th>Status</th><th>Check</th><th>Details</th><th>Recommendation</th></tr></thead>
    <tbody>${seoRows}</tbody>
  </table>
  <p style="font-size:12px;color:#64748b">Scope Limitations: ${escapeHtml(report.limitations.join(' '))}</p>
</body>
</html>`;
}

export function generateWebsiteScanCsvReport(report: WebsiteScanReportPayload): string {
  const safeCell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = ['Finding ID', 'Severity', 'Confidence', 'Category', 'Title', 'URL', 'Evidence', 'Recommendation'].map(safeCell).join(',');
  const lines = report.security_findings.map((f) =>
    [f.id, f.severity, f.confidence, f.category, f.title, f.url, f.evidence, f.recommendation].map(safeCell).join(',')
  );
  return [header, ...lines].join('\n');
}
