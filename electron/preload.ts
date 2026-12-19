/**
 * AJK CodeDoctor AI — Hardened Electron Preload Bridge
 * Exposes strictly typed, allowlisted IPC channels only (contextIsolation: true, sandbox: true).
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { contextBridge, ipcRenderer } from 'electron';
import type { ScanMode } from '../server/types.ts';

contextBridge.exposeInMainWorld('ajkDesktop', {
  isDesktop: true,
  getHealth: () => ipcRenderer.invoke('ajk:health'),
  getFixtures: () => ipcRenderer.invoke('ajk:fixtures'),
  getHistory: () => ipcRenderer.invoke('ajk:history:list'),
  getScanById: (id: string) => ipcRenderer.invoke('ajk:history:get', id),
  deleteScanById: (id: string) => ipcRenderer.invoke('ajk:history:delete', id),
  clearAllHistory: () => ipcRenderer.invoke('ajk:history:clear'),
  backupHistory: () => ipcRenderer.invoke('ajk:history:backup'),
  restoreHistory: () => ipcRenderer.invoke('ajk:history:restore'),
  scanFixture: (fixtureId: string, scanMode: ScanMode, customCategories: string[]) =>
    ipcRenderer.invoke('ajk:scan:fixture', { fixtureId, scanMode, customCategories }),
  scanFiles: (
    projectLabel: string,
    files: { relative_path: string; content: string }[],
    scanMode: ScanMode,
    customCategories: string[]
  ) => ipcRenderer.invoke('ajk:scan:files', { projectLabel, files, scanMode, customCategories }),
  scanZipBase64: (
    projectLabel: string,
    zipBase64: string,
    scanMode: ScanMode,
    customCategories: string[]
  ) => ipcRenderer.invoke('ajk:scan:zip', { projectLabel, zipBase64, scanMode, customCategories }),
  pickDirectoryAndScan: (scanMode: ScanMode, customCategories: string[]) =>
    ipcRenderer.invoke('ajk:dialog:scan-directory', { scanMode, customCategories }),
  pickZipAndScan: (scanMode: ScanMode, customCategories: string[]) =>
    ipcRenderer.invoke('ajk:dialog:scan-zip', { scanMode, customCategories }),
  exportReport: (id: string, format: 'html' | 'json' | 'csv') =>
    ipcRenderer.invoke('ajk:export:report', { id, format }),
  savePhpReleaseBundle: () => ipcRenderer.invoke('ajk:export:php-release'),
  saasGetConfig: () => ipcRenderer.invoke('ajk:saas:getConfig'),
  saasSetApiBaseUrl: (apiBaseUrl: string) => ipcRenderer.invoke('ajk:saas:setApiBaseUrl', apiBaseUrl),
  saasLogin: (email: string, password: string) => ipcRenderer.invoke('ajk:saas:login', { email, password }),
  saasLoginApiKey: (apiKey: string) => ipcRenderer.invoke('ajk:saas:loginApiKey', apiKey),
  saasLogout: () => ipcRenderer.invoke('ajk:saas:logout'),
  saasGetProfile: () => ipcRenderer.invoke('ajk:saas:getProfile'),
  saasCheckUpdate: () => ipcRenderer.invoke('ajk:saas:checkUpdate'),
  saasAiAssist: (payload: Record<string, unknown>) => ipcRenderer.invoke('ajk:saas:aiAssist', payload),
  getPlatformInfo: () => ipcRenderer.invoke('ajk:desktop:getPlatformInfo'),
});

