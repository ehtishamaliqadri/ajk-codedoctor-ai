/**
 * AJK CodeDoctor AI — Optional SSRF-Guarded Headless Chromium JS Renderer Adapter
 * Dynamically detects whether Playwright/Chromium is installed on the host machine.
 * Enforces strict request interception through ssrfGuard.ts, resource limits,
 * execution timeouts, and guaranteed context/browser cleanup in finally blocks.
 * Honestly reports `unavailable` when Chromium/Playwright is not installed — never fabricates output.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseAndValidatePublicUrl, type DnsLookupAllFn } from '../scanner/ssrfGuard.ts';

export interface JsRendererCapability {
  available: boolean;
  engine: 'playwright_chromium' | 'external_api' | 'none';
  executable_path: string | null;
  external_api_configured: boolean;
  reason: string;
  checked_at: string;
}

export interface JsRenderResult {
  status: 'rendered' | 'unavailable' | 'blocked' | 'failed';
  url: string;
  final_url: string;
  html: string;
  rendered_text_length: number;
  status_code: number | null;
  elapsed_ms: number;
  blocked_subrequests: number;
  note: string;
}

const CHROME_CANDIDATES = [
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

function detectChromiumExecutable(): string | null {
  const envPath = (process.env.CHROMIUM_EXECUTABLE_PATH || '').trim();
  if (envPath && fs.existsSync(envPath)) return envPath;
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const lookupCmd = process.platform === 'win32' ? 'where' : 'which';
  const lookupNames = process.platform === 'win32'
    ? ['chrome', 'chromium']
    : ['chromium', 'google-chrome', 'chromium-browser'];
  for (const name of lookupNames) {
    try {
      const out = execFileSync(lookupCmd, [name], {
        encoding: 'utf8',
        timeout: 2000,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      const first = out.split(/\r?\n/)[0]?.trim();
      if (first && fs.existsSync(first)) return first;
    } catch {
      // Candidate not found on PATH; continue checking remaining candidates
    }
  }
  return null;
}

interface PlaywrightRoute {
  request: () => { url: () => string; resourceType: () => string };
  abort: (reason?: string) => Promise<void>;
  continue: () => Promise<void>;
}

interface PlaywrightPage {
  goto: (url: string, opts: Record<string, unknown>) => Promise<{ status: () => number } | null>;
  waitForTimeout: (ms: number) => Promise<void>;
  content: () => Promise<string>;
  url: () => string;
  evaluate: <T>(fn: () => T) => Promise<T>;
}

interface PlaywrightContext {
  route: (pattern: string, handler: (route: PlaywrightRoute) => Promise<void>) => Promise<void>;
  newPage: () => Promise<PlaywrightPage>;
  close: () => Promise<void>;
}

interface PlaywrightBrowser {
  newContext: (opts: Record<string, unknown>) => Promise<PlaywrightContext>;
  close: () => Promise<void>;
}

interface PlaywrightModule {
  chromium: {
    launch: (opts: Record<string, unknown>) => Promise<PlaywrightBrowser>;
  };
}

async function tryImportPlaywright(): Promise<PlaywrightModule | null> {
  // Dynamically probe optional packages without static bundler coupling
  for (const pkgName of ['playwright-core', 'playwright']) {
    try {
      const mod = (await import(/* @vite-ignore */ pkgName)) as Partial<PlaywrightModule> & { default?: Partial<PlaywrightModule> };
      if (mod?.chromium && typeof mod.chromium.launch === 'function') {
        return mod as PlaywrightModule;
      }
      if (mod?.default?.chromium && typeof mod.default.chromium.launch === 'function') {
        return mod.default as PlaywrightModule;
      }
    } catch {
      // Package not installed — continue probing
    }
  }
  return null;
}

let cachedCap: JsRendererCapability | null = null;

export async function probeJsRendererCapability(forceRefresh = false): Promise<JsRendererCapability> {
  if (cachedCap && !forceRefresh) return cachedCap;
  const now = new Date().toISOString();
  const enabledFlag = (process.env.JS_RENDERING_ENABLED || 'true').toLowerCase() !== 'false';
  const extApiUrl = (process.env.JS_RENDER_API_URL || '').trim();
  const extApiKey = (process.env.JS_RENDER_API_KEY || '').trim();
  const extApiConfigured = Boolean(extApiUrl && /^https?:\/\//i.test(extApiUrl));

  if (!enabledFlag) {
    cachedCap = {
      available: false,
      engine: 'none',
      executable_path: null,
      external_api_configured: extApiConfigured,
      reason: 'Disabled via JS_RENDERING_ENABLED=false environment setting.',
      checked_at: now,
    };
    return cachedCap;
  }

  const exe = detectChromiumExecutable();
  const pw = await tryImportPlaywright();
  if (pw && exe) {
    cachedCap = {
      available: true,
      engine: 'playwright_chromium',
      executable_path: exe,
      external_api_configured: extApiConfigured,
      reason: 'Playwright + Chromium binary detected and ready for isolated SSRF-guarded rendering.',
      checked_at: now,
    };
    return cachedCap;
  }

  if (extApiConfigured) {
    cachedCap = {
      available: true,
      engine: 'external_api',
      executable_path: null,
      external_api_configured: true,
      reason: extApiKey
        ? 'External JS rendering API endpoint configured with server-side API key.'
        : 'External JS rendering API endpoint configured (no API key header set).',
      checked_at: now,
    };
    return cachedCap;
  }

  if (!pw) {
    cachedCap = {
      available: false,
      engine: 'none',
      executable_path: exe,
      external_api_configured: false,
      reason: 'Optional Playwright runtime (playwright-core / playwright) is not installed and no JS_RENDER_API_URL is configured. Raw HTTP HTML crawling remains active.',
      checked_at: now,
    };
    return cachedCap;
  }

  cachedCap = {
    available: false,
    engine: 'none',
    executable_path: null,
    external_api_configured: false,
    reason: 'Playwright package detected, but no Chromium/Chrome binary or JS_RENDER_API_URL was found.',
    checked_at: now,
  };
  return cachedCap;
}

export async function renderPageWithJsIfAvailable(
  targetUrl: string,
  opts: {
    timeoutMs?: number;
    maxHtmlBytes?: number;
    waitAfterLoadMs?: number;
    lookupFn?: DnsLookupAllFn;
    allowLocalForTests?: boolean;
    forceRefreshCapability?: boolean;
  } = {}
): Promise<JsRenderResult> {
  const started = Date.now();
  const timeoutMs = Math.max(2000, Math.min(20000, opts.timeoutMs ?? Number(process.env.JS_RENDER_TIMEOUT_MS || 12000)));
  const maxHtmlBytes = Math.max(64 * 1024, Math.min(2 * 1024 * 1024, opts.maxHtmlBytes ?? 1024 * 1024));
  const waitAfterLoadMs = Math.max(0, Math.min(3000, opts.waitAfterLoadMs ?? 600));

  try {
    await parseAndValidatePublicUrl(targetUrl, {
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
    });
  } catch (err) {
    return {
      status: 'blocked',
      url: targetUrl,
      final_url: targetUrl,
      html: '',
      rendered_text_length: 0,
      status_code: null,
      elapsed_ms: Date.now() - started,
      blocked_subrequests: 1,
      note: err instanceof Error ? err.message : 'Target URL blocked by SSRF guard.',
    };
  }

  const cap = await probeJsRendererCapability(Boolean(opts.forceRefreshCapability));
  if (!cap.available) {
    return {
      status: 'unavailable',
      url: targetUrl,
      final_url: targetUrl,
      html: '',
      rendered_text_length: 0,
      status_code: null,
      elapsed_ms: Date.now() - started,
      blocked_subrequests: 0,
      note: cap.reason,
    };
  }

  if (cap.engine === 'external_api') {
    const extApiUrl = (process.env.JS_RENDER_API_URL || '').trim();
    const extApiKey = (process.env.JS_RENDER_API_KEY || '').trim();
    try {
      await parseAndValidatePublicUrl(extApiUrl, {
        lookupFn: opts.lookupFn,
        allowLocalForTests: opts.allowLocalForTests,
      });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/html' };
        if (extApiKey) headers.Authorization = `Bearer ${extApiKey}`;
        const res = await fetch(extApiUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ url: targetUrl, wait_ms: waitAfterLoadMs }),
          signal: controller.signal,
        });
        if (!res.ok) {
          return {
            status: 'failed',
            url: targetUrl,
            final_url: targetUrl,
            html: '',
            rendered_text_length: 0,
            status_code: res.status,
            elapsed_ms: Date.now() - started,
            blocked_subrequests: 0,
            note: `External JS renderer returned HTTP ${res.status}.`,
          };
        }
        const ctype = res.headers.get('content-type') || '';
        let html = '';
        let finalUrl = targetUrl;
        if (ctype.includes('application/json')) {
          const json = (await res.json()) as { html?: string; content?: string; final_url?: string };
          html = String(json.html || json.content || '');
          if (json.final_url) finalUrl = String(json.final_url);
        } else {
          html = await res.text();
        }
        if (Buffer.byteLength(html, 'utf8') > maxHtmlBytes) {
          html = html.slice(0, maxHtmlBytes);
        }
        const textOnly = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ').replace(/\s+/g, ' ').trim();
        return {
          status: 'rendered',
          url: targetUrl,
          final_url: finalUrl,
          html,
          rendered_text_length: textOnly.length,
          status_code: res.status,
          elapsed_ms: Date.now() - started,
          blocked_subrequests: 0,
          note: 'Rendered via configured external JS rendering API.',
        };
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      return {
        status: 'failed',
        url: targetUrl,
        final_url: targetUrl,
        html: '',
        rendered_text_length: 0,
        status_code: null,
        elapsed_ms: Date.now() - started,
        blocked_subrequests: 0,
        note: err instanceof Error ? err.message : 'External JS rendering request failed.',
      };
    }
  }

  if (!cap.executable_path) {
    return {
      status: 'unavailable',
      url: targetUrl,
      final_url: targetUrl,
      html: '',
      rendered_text_length: 0,
      status_code: null,
      elapsed_ms: Date.now() - started,
      blocked_subrequests: 0,
      note: cap.reason,
    };
  }

  const pw = await tryImportPlaywright();
  if (!pw) {
    return {
      status: 'unavailable',
      url: targetUrl,
      final_url: targetUrl,
      html: '',
      rendered_text_length: 0,
      status_code: null,
      elapsed_ms: Date.now() - started,
      blocked_subrequests: 0,
      note: 'Playwright package is unavailable; falling back to raw HTTP HTML crawl.',
    };
  }

  let browser: PlaywrightBrowser | null = null;
  let context: PlaywrightContext | null = null;
  let blockedSubrequests = 0;

  try {
    const launchedBrowser = await pw.chromium.launch({
      executablePath: cap.executable_path,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-default-apps',
        '--no-first-run',
      ],
    });
    browser = launchedBrowser;
    const browserCtx = await launchedBrowser.newContext({
      javaScriptEnabled: true,
      ignoreHTTPSErrors: false,
      acceptDownloads: false,
      bypassCSP: false,
      userAgent: 'AJK-CodeDoctor-AI-Renderer/0.1 (+https://ajkcodedoctor.local)',
    });
    context = browserCtx;

    await browserCtx.route('**/*', async (route: PlaywrightRoute) => {
      const req = route.request();
      const reqUrl = req.url();
      const resType = req.resourceType();
      // Abort heavy binary media to save CPU/RAM/bandwidth
      if (['image', 'media', 'font', 'websocket', 'eventsource'].includes(resType)) {
        await route.abort('blockedbyclient');
        return;
      }
      if (!/^https?:\/\//i.test(reqUrl)) {
        blockedSubrequests += 1;
        await route.abort('accessdenied');
        return;
      }
      try {
        await parseAndValidatePublicUrl(reqUrl, {
          lookupFn: opts.lookupFn,
          allowLocalForTests: opts.allowLocalForTests,
        });
        await route.continue();
      } catch {
        blockedSubrequests += 1;
        await route.abort('accessdenied');
      }
    });

    const page = await browserCtx.newPage();
    const response = await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: timeoutMs,
    });
    if (waitAfterLoadMs > 0) {
      await page.waitForTimeout(waitAfterLoadMs);
    }
    const finalUrl = page.url();
    await parseAndValidatePublicUrl(finalUrl, {
      lookupFn: opts.lookupFn,
      allowLocalForTests: opts.allowLocalForTests,
    });

    let html = await page.content();
    if (Buffer.byteLength(html, 'utf8') > maxHtmlBytes) {
      html = html.slice(0, maxHtmlBytes);
    }
    const textLen = await page.evaluate(() => (document.body?.innerText || '').trim().length);
    return {
      status: 'rendered',
      url: targetUrl,
      final_url: finalUrl,
      html,
      rendered_text_length: textLen,
      status_code: response ? response.status() : null,
      elapsed_ms: Date.now() - started,
      blocked_subrequests: blockedSubrequests,
      note: 'Rendered inside isolated headless Chromium context with SSRF request interception.',
    };
  } catch (err) {
    return {
      status: 'failed',
      url: targetUrl,
      final_url: targetUrl,
      html: '',
      rendered_text_length: 0,
      status_code: null,
      elapsed_ms: Date.now() - started,
      blocked_subrequests: blockedSubrequests,
      note: err instanceof Error ? err.message : 'Headless rendering failed.',
    };
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}
