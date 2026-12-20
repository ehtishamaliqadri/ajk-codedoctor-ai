/**
 * AJK CodeDoctor AI — Hardened Windows Desktop Main Process (Electron)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 *
 * Security design:
 * - Zero listening TCP ports (uses Electron IPC only)
 * - Zero outbound telemetry (renderer blocks non-app:// requests; optional HTTPS SaaS sign-in via main-process IPC)
 * - contextIsolation: true, nodeIntegration: false, sandbox: true
 * - IPC sender origin check (app://codedoctor/) + permission lockdown
 * - Persists SQLite history in OS userData directory (%APPDATA%\AJK CodeDoctor AI)
 */

import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, safeStorage, session, type IpcMainInvokeEvent } from 'electron';
import JSZip from 'jszip';
import { SqliteScanStore } from '../server/db/sqliteStore.ts';
import { hasPhpCliBinary } from '../server/engine/analyzers.ts';
import { generateCsvReport, generateHtmlReport, generateJsonReport } from '../server/engine/reportGenerator.ts';
import { buildProjectContext, collectDirectorySafely, executeScan } from '../server/engine/scanRunner.ts';
import {
  extractZipInMemorySafely,
  isPathInsideBase,
  isScannableFile,
  isUnsafeRelativePath,
  sanitizeProjectLabel,
  SECURITY_LIMITS,
  shouldExcludePath,
} from '../server/engine/securityUtils.ts';
import type { ScanMode, ScannedFileInput } from '../server/types.ts';

const ALLOWED_MODES = new Set<ScanMode>(['quick', 'full', 'php', 'laravel', 'security', 'deployment', 'custom']);
const ALLOWED_CATEGORIES = new Set<string>([
  'syntax', 'static', 'version', 'extensions', 'laravel', 'composer',
  'environment', 'database', 'security', 'permissions', 'deployment', 'quality', 'errors',
]);
const SCAN_ID_REGEX = /^scan_[a-f0-9]{12,16}$/;

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: false,
    },
  },
]);

function validateMode(raw: unknown): ScanMode {
  const m = String(raw || 'full').toLowerCase() as ScanMode;
  return ALLOWED_MODES.has(m) ? m : 'full';
}

function validateCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(String).filter((c) => ALLOWED_CATEGORIES.has(c));
}

function assertAuthorizedSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url || '';
  if (!url.startsWith('app://codedoctor/')) {
    throw new Error('Security violation: unauthorized IPC sender frame.');
  }
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unexpected desktop application error.';
  return raw.replace(/[A-Za-z]:\\[^\s"']+|\/(?:Users|home|app|tmp|var|etc)\/[^\s"']+/g, '[LOCAL_PATH]').slice(0, 300);
}

function resolveAppDistDir(): string {
  return path.resolve(app.getAppPath(), 'dist');
}

function resolvePhpRepoDir(): string {
  const packagedPath = path.join(process.resourcesPath, 'AJK-CodeDoctor-AI');
  if (fs.existsSync(packagedPath)) {
    return packagedPath;
  }
  return path.resolve(app.getAppPath(), 'AJK-CodeDoctor-AI');
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.html':
      return 'text/html; charset=UTF-8';
    case '.js':
    case '.mjs':
      return 'application/javascript; charset=UTF-8';
    case '.css':
      return 'text/css; charset=UTF-8';
    case '.json':
      return 'application/json; charset=UTF-8';
    case '.svg':
      return 'image/svg+xml';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.ico':
      return 'image/x-icon';
    default:
      return 'application/octet-stream';
  }
}

let mainWindow: BrowserWindow | null = null;
let store: SqliteScanStore | null = null;
let inMemoryDesktopToken: string | null = null;

interface DesktopSaasConfig {
  apiBaseUrl: string;
  encryptedTokenB64: string;
}

function getSaasConfigPath(): string {
  return path.join(app.getPath('userData'), 'saas-account.json');
}

function validateApiBaseUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  const parsed = new URL(cleaned);
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
    throw new Error('SaaS API URL must use HTTPS (or http://127.0.0.1 / http://localhost for local servers).');
  }
  return cleaned;
}

function loadDesktopSaasConfig(): DesktopSaasConfig {
  const cfgPath = getSaasConfigPath();
  if (!fs.existsSync(cfgPath)) {
    return { apiBaseUrl: 'http://127.0.0.1:3000', encryptedTokenB64: '' };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<DesktopSaasConfig>;
    return {
      apiBaseUrl: parsed.apiBaseUrl ? validateApiBaseUrl(parsed.apiBaseUrl) : 'http://127.0.0.1:3000',
      encryptedTokenB64: String(parsed.encryptedTokenB64 || ''),
    };
  } catch {
    return { apiBaseUrl: 'http://127.0.0.1:3000', encryptedTokenB64: '' };
  }
}

function saveDesktopSaasConfig(cfg: DesktopSaasConfig): void {
  fs.writeFileSync(getSaasConfigPath(), JSON.stringify(cfg), { mode: 0o600 });
}

function readDesktopToken(): string | null {
  if (inMemoryDesktopToken) return inMemoryDesktopToken;
  const cfg = loadDesktopSaasConfig();
  if (!cfg.encryptedTokenB64 || !safeStorage.isEncryptionAvailable()) return null;
  try {
    const dec = safeStorage.decryptString(Buffer.from(cfg.encryptedTokenB64, 'base64'));
    inMemoryDesktopToken = dec;
    return dec;
  } catch {
    return null;
  }
}

function persistDesktopToken(token: string | null): void {
  inMemoryDesktopToken = token;
  const cfg = loadDesktopSaasConfig();
  if (!token) {
    cfg.encryptedTokenB64 = '';
    saveDesktopSaasConfig(cfg);
    return;
  }
  if (safeStorage.isEncryptionAvailable()) {
    cfg.encryptedTokenB64 = safeStorage.encryptString(token).toString('base64');
  } else {
    cfg.encryptedTokenB64 = '';
  }
  saveDesktopSaasConfig(cfg);
}

async function callDesktopSaasApi<T>(
  endpointPath: string,
  init: { method?: string; body?: unknown; requireAuth?: boolean } = {}
): Promise<T> {
  const cfg = loadDesktopSaasConfig();
  const base = validateApiBaseUrl(cfg.apiBaseUrl);
  const token = readDesktopToken();
  if (init.requireAuth && !token) {
    throw new Error('Desktop account is not signed in.');
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${base}${endpointPath}`, {
    method: init.method || 'GET',
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      persistDesktopToken(null);
    }
    throw new Error(data?.error || `SaaS API error (${res.status})`);
  }
  return data;
}

async function resolveActiveZipLimits(): Promise<{
  maxArchiveBytes?: number;
  maxProjectBytes?: number;
  maxFileBytes?: number;
  maxFileCount?: number;
  allowedExtensions?: string[];
  blockedExtensions?: string[];
} | undefined> {
  const token = readDesktopToken();
  if (!token) return undefined;
  const check = await callDesktopSaasApi<{
    allowed: boolean;
    error?: string;
    zip_limits?: {
      maxArchiveBytes?: number;
      maxProjectBytes?: number;
      maxFileBytes?: number;
      maxFileCount?: number;
      allowedExtensions?: string[];
      blockedExtensions?: string[];
    };
  }>('/api/v1/account/scans/quota-check', {
    method: 'POST',
    body: { is_upload: false },
    requireAuth: true,
  });
  if (!check.allowed) {
    throw new Error(check.error || 'Account scan quota exceeded.');
  }
  return check.zip_limits;
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (ev) => {
    ev.preventDefault();
  });
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

function buildAppMenu(): Menu {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: [
        { role: 'quit', label: 'Exit AJK CodeDoctor AI' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About AJK CodeDoctor AI',
          click: () => {
            if (!mainWindow) return;
            void dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About AJK CodeDoctor AI',
              message: 'AJK CodeDoctor AI v0.1.0',
              detail:
                'Intelligent Code Analysis, Bug Detection & Deployment Readiness.\n\n© 2026 AJK CodeDoctor AI. All Rights Reserved.\nDeveloper By: Ehtisham Ali Qadri\n\nScans run locally with zero outbound telemetry. Optional HTTPS account sync is user-initiated.',
            });
          },
        },
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

async function createDesktopWindow(): Promise<void> {
  const iconPath = path.resolve(app.getAppPath(), 'build', 'icon.png');
  const preloadPath = path.resolve(__dirname, 'preload.cjs');

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'AJK CodeDoctor AI',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#020617',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://codedoctor/')) {
      event.preventDefault();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL('app://codedoctor/index.html');
}

function registerIpcHandlers(): void {
  const getStore = (): SqliteScanStore => {
    if (!store) throw new Error('SQLite store not initialized.');
    return store;
  };

  ipcMain.handle('ajk:health', (e) => {
    assertAuthorizedSender(e);
    return {
      ok: true,
      app: 'AJK CodeDoctor AI',
      version: '0.1.0',
      creator: 'Ehtisham Ali Qadri',
      php_cli_available: hasPhpCliBinary(),
      online_scanning_enabled: false,
      ai_api_required: false,
      runtime: 'desktop',
      recovery_notice: getStore().getRecoveryNotice(),
    };
  });

  ipcMain.handle('ajk:fixtures', (e) => {
    assertAuthorizedSender(e);
    return [];
  });

  ipcMain.handle('ajk:history:list', (e) => {
    assertAuthorizedSender(e);
    return getStore().listScans();
  });

  ipcMain.handle('ajk:history:get', (e, id: string) => {
    assertAuthorizedSender(e);
    const cleanId = String(id || '');
    if (!SCAN_ID_REGEX.test(cleanId)) throw new Error('Invalid scan identifier.');
    const scan = getStore().getScan(cleanId);
    if (!scan) throw new Error('Scan report not found.');
    return scan;
  });

  ipcMain.handle('ajk:history:delete', (e, id: string) => {
    assertAuthorizedSender(e);
    const cleanId = String(id || '');
    if (!SCAN_ID_REGEX.test(cleanId)) throw new Error('Invalid scan identifier.');
    const ok = getStore().deleteScan(cleanId);
    if (!ok) throw new Error('Scan report not found.');
    return { ok: true };
  });

  ipcMain.handle('ajk:history:clear', (e) => {
    assertAuthorizedSender(e);
    getStore().clearAll();
    return { ok: true };
  });

  ipcMain.handle('ajk:history:backup', async (e) => {
    assertAuthorizedSender(e);
    if (!mainWindow) return { ok: false, canceled: true };
    const saveRes = await dialog.showSaveDialog(mainWindow, {
      title: 'Backup Scan History Database',
      defaultPath: `AJK-CodeDoctor-History-${new Date().toISOString().slice(0, 10)}.sqlite`,
      filters: [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, canceled: true };
    }
    try {
      getStore().backupTo(saveRes.filePath);
      return { ok: true, filePath: saveRes.filePath };
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:history:restore', async (e) => {
    assertAuthorizedSender(e);
    if (!mainWindow) return { ok: false, canceled: true };
    const openRes = await dialog.showOpenDialog(mainWindow, {
      title: 'Restore Scan History Database Backup',
      filters: [{ name: 'SQLite Database', extensions: ['sqlite', 'db'] }],
      properties: ['openFile'],
    });
    if (openRes.canceled || openRes.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    try {
      const bytes = fs.readFileSync(openRes.filePaths[0]);
      const result = await getStore().restoreFromBytes(bytes);
      return { ok: true, restoredCount: result.restoredCount };
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:scan:fixture', (e) => {
    assertAuthorizedSender(e);
    throw new Error('Development test fixtures are excluded from the production desktop release. Select a local folder or ZIP archive.');
  });

  ipcMain.handle('ajk:scan:files', async (e, payload: {
    projectLabel: string;
    files: { relative_path: string; content: string }[];
    scanMode: ScanMode;
    customCategories: string[];
  }) => {
    assertAuthorizedSender(e);
    const label = sanitizeProjectLabel(String(payload?.projectLabel || 'Local Project'));
    const mode = validateMode(payload?.scanMode);
    const customCategories = validateCategories(payload?.customCategories);
    const rawFiles = Array.isArray(payload?.files) ? payload.files : [];

    const zipLimits = await resolveActiveZipLimits();
    const maxFiles = zipLimits?.maxFileCount ?? SECURITY_LIMITS.MAX_FILE_COUNT;
    const maxFileBytes = zipLimits?.maxFileBytes ?? SECURITY_LIMITS.MAX_FILE_BYTES;
    const maxProjectBytes = zipLimits?.maxProjectBytes ?? SECURITY_LIMITS.MAX_PROJECT_BYTES;

    if (rawFiles.length === 0) throw new Error('No files provided for scanning.');
    if (rawFiles.length > maxFiles) {
      throw new Error(`Exceeds maximum file limit (${maxFiles}).`);
    }

    const validFiles: ScannedFileInput[] = [];
    const skipped: { relative_path: string; reason: string }[] = [];
    let totalBytes = 0;

    for (const item of rawFiles) {
      const rel = String(item?.relative_path || '').replace(/\\/g, '/').replace(/^\/+/, '');
      const content = typeof item?.content === 'string' ? item.content : '';
      if (isUnsafeRelativePath(rel)) throw new Error(`Security violation: invalid path "${rel}".`);
      if (shouldExcludePath(rel)) {
        skipped.push({ relative_path: rel, reason: 'Excluded directory (vendor/node_modules/.git)' });
        continue;
      }
      if (!isScannableFile(rel, zipLimits?.allowedExtensions, zipLimits?.blockedExtensions)) {
        skipped.push({ relative_path: rel, reason: 'Non-target or blocked extension' });
        continue;
      }
      const byteSize = Buffer.byteLength(content, 'utf8');
      if (byteSize > maxFileBytes) {
        skipped.push({ relative_path: rel, reason: `Exceeds ${Math.round(maxFileBytes / 1024)} KB per-file limit` });
        continue;
      }
      totalBytes += byteSize;
      if (totalBytes > maxProjectBytes) {
        throw new Error(`Project exceeds maximum scan size (${Math.round(maxProjectBytes / (1024 * 1024))} MB).`);
      }
      validFiles.push({ relative_path: rel, content, size: byteSize });
    }

    const ctx = buildProjectContext(label, validFiles, skipped);
    const report = executeScan(ctx, mode, customCategories);
    getStore().saveScan(report);
    return report;
  });

  ipcMain.handle('ajk:scan:zip', async (e, payload: {
    projectLabel: string;
    zipBase64: string;
    scanMode: ScanMode;
    customCategories: string[];
  }) => {
    assertAuthorizedSender(e);
    const label = sanitizeProjectLabel(String(payload?.projectLabel || 'ZIP Project'));
    const mode = validateMode(payload?.scanMode);
    const customCategories = validateCategories(payload?.customCategories);
    const buf = Buffer.from(String(payload?.zipBase64 || ''), 'base64');
    if (buf.byteLength === 0) throw new Error('Missing ZIP archive payload.');

    const zipLimits = await resolveActiveZipLimits();
    const extracted = await extractZipInMemorySafely(buf, zipLimits);
    if (!extracted.ok || !extracted.files) {
      throw new Error(extracted.error || 'Failed to extract ZIP archive safely.');
    }

    const ctx = buildProjectContext(label, extracted.files, extracted.skipped ?? []);
    const report = executeScan(ctx, mode, customCategories);
    getStore().saveScan(report);
    return report;
  });

  ipcMain.handle('ajk:dialog:scan-directory', async (e, payload: {
    scanMode: ScanMode;
    customCategories: string[];
  }) => {
    assertAuthorizedSender(e);
    if (!mainWindow) return { cancelled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select PHP or Laravel Project Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true };
    }
    try {
      await resolveActiveZipLimits();
      const selectedDir = result.filePaths[0];
      const mode = validateMode(payload?.scanMode);
      const customCategories = validateCategories(payload?.customCategories);
      const collected = collectDirectorySafely(selectedDir);
      const ctx = buildProjectContext(path.basename(selectedDir), collected.files, collected.skipped, collected.directorySet);
      const report = executeScan(ctx, mode, customCategories);
      getStore().saveScan(report);
      return { cancelled: false, scan: report };
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:dialog:scan-zip', async (e, payload: {
    scanMode: ScanMode;
    customCategories: string[];
  }) => {
    assertAuthorizedSender(e);
    if (!mainWindow) return { cancelled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Project ZIP Archive',
      filters: [{ name: 'ZIP Archives', extensions: ['zip'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true };
    }
    try {
      const zipLimits = await resolveActiveZipLimits();
      const zipPath = result.filePaths[0];
      const stat = fs.statSync(zipPath);
      const maxArc = zipLimits?.maxArchiveBytes ?? SECURITY_LIMITS.MAX_ARCHIVE_BYTES;
      if (stat.size > maxArc) {
        throw new Error(`Archive exceeds maximum ${Math.round(maxArc / (1024 * 1024))} MB size limit.`);
      }
      const buf = fs.readFileSync(zipPath);
      const extracted = await extractZipInMemorySafely(buf, zipLimits);
      if (!extracted.ok || !extracted.files) {
        throw new Error(extracted.error || 'Failed to extract ZIP archive safely.');
      }
      const mode = validateMode(payload?.scanMode);
      const customCategories = validateCategories(payload?.customCategories);
      const label = path.basename(zipPath, '.zip');
      const ctx = buildProjectContext(label, extracted.files, extracted.skipped ?? []);
      const report = executeScan(ctx, mode, customCategories);
      getStore().saveScan(report);
      return { cancelled: false, scan: report };
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  // --- Connected SaaS Account, Entitlements, Update Check & AI Bridge ---

  ipcMain.handle('ajk:saas:getConfig', (e) => {
    assertAuthorizedSender(e);
    const cfg = loadDesktopSaasConfig();
    const isSignedIn = Boolean(readDesktopToken());
    return {
      apiBaseUrl: cfg.apiBaseUrl,
      authenticated: isSignedIn,
      signedIn: isSignedIn,
      safeStorageAvailable: safeStorage.isEncryptionAvailable(),
    };
  });

  ipcMain.handle('ajk:saas:setApiBaseUrl', (e, apiBaseUrl: string) => {
    assertAuthorizedSender(e);
    const clean = validateApiBaseUrl(String(apiBaseUrl || ''));
    const cfg = loadDesktopSaasConfig();
    cfg.apiBaseUrl = clean;
    saveDesktopSaasConfig(cfg);
    return { ok: true, apiBaseUrl: clean };
  });

  ipcMain.handle('ajk:saas:login', async (e, payload: { email: string; password: string }) => {
    assertAuthorizedSender(e);
    try {
      const data = await callDesktopSaasApi<{ user: unknown; token: string }>('/api/v1/auth/login', {
        method: 'POST',
        body: { email: String(payload?.email || ''), password: String(payload?.password || ''), client_type: 'desktop' },
      });
      persistDesktopToken(data.token);
      const profile = await callDesktopSaasApi<Record<string, unknown>>('/api/v1/auth/me', { requireAuth: true });
      return profile;
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:saas:loginApiKey', async (e, apiKey: string) => {
    assertAuthorizedSender(e);
    const cleanKey = String(apiKey || '').trim();
    if (!cleanKey.startsWith('ajk_key_')) {
      throw new Error('Invalid Personal API Key format (must start with ajk_key_).');
    }
    try {
      persistDesktopToken(cleanKey);
      const profile = await callDesktopSaasApi<Record<string, unknown>>('/api/v1/auth/me', { requireAuth: true });
      return profile;
    } catch (err) {
      persistDesktopToken(null);
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:saas:logout', async (e) => {
    assertAuthorizedSender(e);
    try {
      if (readDesktopToken()) {
        await callDesktopSaasApi('/api/v1/auth/logout', { method: 'POST', requireAuth: true }).catch(() => {});
      }
    } finally {
      persistDesktopToken(null);
    }
    return { ok: true };
  });

  ipcMain.handle('ajk:saas:getProfile', async (e) => {
    assertAuthorizedSender(e);
    if (!readDesktopToken()) return null;
    try {
      return await callDesktopSaasApi<Record<string, unknown>>('/api/v1/auth/me', { requireAuth: true });
    } catch {
      return null;
    }
  });

  ipcMain.handle('ajk:desktop:getPlatformInfo', (e) => {
    assertAuthorizedSender(e);
    return {
      platform: process.platform,
      arch: process.arch,
      appVersion: '0.1.0',
    };
  });

  ipcMain.handle('ajk:saas:checkUpdate', async (e) => {
    assertAuthorizedSender(e);
    try {
      return await callDesktopSaasApi<Record<string, unknown>>(
        `/api/v1/desktop/update-check?version=0.1.0&platform=${encodeURIComponent(process.platform)}&arch=${encodeURIComponent(process.arch)}`
      );
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:saas:aiAssist', async (e, payload: Record<string, unknown>) => {
    assertAuthorizedSender(e);
    try {
      return await callDesktopSaasApi<Record<string, unknown>>('/api/v1/ai/assist', {
        method: 'POST',
        body: payload,
        requireAuth: true,
      });
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:export:report', async (e, payload: { id: string; format: 'html' | 'json' | 'csv' }) => {
    assertAuthorizedSender(e);
    if (!mainWindow) return { ok: false, canceled: true };
    const cleanId = String(payload?.id || '');
    if (!SCAN_ID_REGEX.test(cleanId)) throw new Error('Invalid scan identifier.');
    const scan = getStore().getScan(cleanId);
    if (!scan) throw new Error('Scan report not found.');

    const fmt = payload.format === 'html' || payload.format === 'csv' ? payload.format : 'json';
    const safeId = scan.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const saveRes = await dialog.showSaveDialog(mainWindow, {
      title: `Save ${fmt.toUpperCase()} Diagnostic Report`,
      defaultPath: `${safeId}.${fmt}`,
      filters: [{ name: `${fmt.toUpperCase()} Report`, extensions: [fmt] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, canceled: true };
    }

    try {
      const content = fmt === 'html'
        ? generateHtmlReport(scan)
        : fmt === 'csv'
          ? generateCsvReport(scan)
          : generateJsonReport(scan);

      fs.writeFileSync(saveRes.filePath, content, 'utf8');
      return { ok: true, filePath: saveRes.filePath };
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });

  ipcMain.handle('ajk:export:php-release', async (e) => {
    assertAuthorizedSender(e);
    if (!mainWindow) return { ok: false, canceled: true };
    const phpDir = resolvePhpRepoDir();
    if (!fs.existsSync(phpDir)) {
      throw new Error('Bundled PHP CLI source package was not found.');
    }
    const saveRes = await dialog.showSaveDialog(mainWindow, {
      title: 'Save AJK CodeDoctor AI PHP CLI Source Archive',
      defaultPath: 'AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip',
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, canceled: true };
    }

    try {
      const zip = new JSZip();
      const walk = (dir: string, prefix: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.isSymbolicLink()) continue;
          if (entry.isDirectory()) {
            if (['tests', 'storage', 'vendor', '.git'].includes(entry.name)) continue;
            walk(full, rel);
          } else if (entry.isFile()) {
            if (entry.name === '.env') continue;
            zip.file(`AJK-CodeDoctor-AI/${rel}`, fs.readFileSync(full));
          }
        }
      };
      walk(phpDir, '');
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      fs.writeFileSync(saveRes.filePath, buffer);
      return { ok: true, filePath: saveRes.filePath };
    } catch (err) {
      throw new Error(sanitizeErrorMessage(err));
    }
  });
}

app.whenReady().then(async () => {
  const dbPath = path.join(app.getPath('userData'), 'history', 'codedoctor.sqlite');
  const wasmPath = path.join(__dirname, 'sql-wasm.wasm');
  store = new SqliteScanStore(dbPath, { preferSqlJs: true, wasmPath });
  await store.ensureReady();

  // Deny all browser hardware/media/geolocation/notification permissions
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);

  // Strictly block outbound external HTTP/HTTPS requests from the desktop renderer
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const allowed =
      details.url.startsWith('app://codedoctor/') ||
      details.url.startsWith('data:image/') ||
      details.url.startsWith('blob:app://codedoctor/');
    callback({ cancel: !allowed });
  });

  // Serve bundled frontend strictly from dist/ via secure app://codedoctor/ origin
  const distDir = resolveAppDistDir();
  protocol.handle('app', (request) => {
    const parsed = new URL(request.url);
    const reqPath = decodeURIComponent(parsed.pathname === '/' ? '/index.html' : parsed.pathname);
    const candidate = path.resolve(distDir, reqPath.replace(/^\/+/, ''));
    const targetFile = isPathInsideBase(distDir, candidate) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(distDir, 'index.html');

    const body = fs.readFileSync(targetFile);
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': getMimeType(targetFile),
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';",
      },
    });
  });

  Menu.setApplicationMenu(buildAppMenu());
  registerIpcHandlers();
  await createDesktopWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createDesktopWindow();
    }
  });
}).catch((err) => {
  dialog.showErrorBox('AJK CodeDoctor AI Startup Error', sanitizeErrorMessage(err));
  app.quit();
});

app.on('before-quit', () => {
  store?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
