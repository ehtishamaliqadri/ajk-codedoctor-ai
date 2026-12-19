import { useEffect, useRef, useState } from 'react';
import { Code2, FileArchive, FolderOpen, GitBranch, Layers, Loader2, Play, Square } from 'lucide-react';
import {
  fetchScanLimits,
  isDesktopRuntime,
  pickDesktopFolderAndScan,
  pickDesktopZipAndScan,
  runFilesScan,
  runFixtureScan,
  runGitRepoScan,
  runZipStreamScan,
} from '../api';
import type { EffectiveEntitlements, FixtureItem, ScanMode, ScanReport } from '../types';

interface NewScanPanelProps {
  fixtures: FixtureItem[];
  defaultMode: ScanMode;
  entitlements?: EffectiveEntitlements | null;
  onScanComplete: (report: ScanReport) => void;
}

type SourceTab = 'folder' | 'zip' | 'git' | 'fixture' | 'snippet';

const ALL_CATEGORIES = [
  { id: 'syntax', label: 'PHP Syntax & Delimiters' },
  { id: 'static', label: 'Static Bug & Tokenizer Checks' },
  { id: 'version', label: 'PHP 8.2+ Compatibility' },
  { id: 'extensions', label: 'PHP Extensions' },
  { id: 'laravel', label: 'Laravel Structure & APP_KEY' },
  { id: 'composer', label: 'Composer Manifest & Lock' },
  { id: 'environment', label: 'Environment (.env) Safety' },
  { id: 'database', label: 'Database Configuration' },
  { id: 'security', label: 'Static Security Rules (PHP / JS / PY / HTML)' },
  { id: 'permissions', label: 'File Permissions' },
  { id: 'deployment', label: 'Deployment Readiness' },
  { id: 'quality', label: 'Code Quality' },
  { id: 'errors', label: 'Error Handling' },
  { id: 'python', label: 'Python Static Security' },
  { id: 'frontend', label: 'HTML & CSS Security' },
];

export function NewScanPanel({ fixtures, defaultMode, entitlements, onScanComplete }: NewScanPanelProps) {
  const desktopMode = isDesktopRuntime();
  const [sourceTab, setSourceTab] = useState<SourceTab>(desktopMode || fixtures.length === 0 ? 'folder' : 'fixture');
  const [projectLabel, setProjectLabel] = useState('Local Code Project');
  const [scanMode, setScanMode] = useState<ScanMode>(defaultMode);
  const [customCategories, setCustomCategories] = useState<string[]>(['syntax', 'static', 'security', 'environment', 'python', 'frontend']);
  const [selectedFixture, setSelectedFixture] = useState<string>(fixtures[0]?.id || 'laravel-sample');
  const [selectedFiles, setSelectedFiles] = useState<{ relative_path: string; content: string }[]>([]);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [gitRepoUrl, setGitRepoUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('main');
  const [snippetFilename, setSnippetFilename] = useState('index.php');
  const [snippetCode, setSnippetCode] = useState(
    `<?php\ndeclare(strict_types=1);\n\n$id = $_GET['id'] ?? '1';\n$pdo = new PDO('sqlite::memory:');\n$stmt = $pdo->prepare('SELECT * FROM users WHERE id = :id');\n$stmt->execute([':id' => $id]);\n`
  );

  const [scanning, setScanning] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [liveLimits, setLiveLimits] = useState<{
    package_zip_bytes: number;
    effective_zip_bytes: number;
    server_ceiling_bytes: number;
    max_file_bytes: number;
    plan_name: string;
  } | null>(null);

  const [limitsLoading, setLimitsLoading] = useState(false);

  useEffect(() => {
    if (desktopMode) return;
    let active = true;
    setLimitsLoading(true);
    void fetchScanLimits()
      .then((res) => {
        if (active && res) setLiveLimits(res);
      })
      .catch(() => {
        if (active) setLiveLimits(null);
      })
      .finally(() => {
        if (active) setLimitsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [desktopMode, entitlements?.user?.id, entitlements?.plan?.id, entitlements?.max_zip_bytes, entitlements?.server_max_upload_bytes]);

  const packageZipBytes = liveLimits?.package_zip_bytes ?? entitlements?.max_zip_bytes ?? null;
  const serverCeilingBytes = liveLimits?.server_ceiling_bytes ?? entitlements?.server_max_upload_bytes ?? 512 * 1024 * 1024;
  const effectiveZipBytes =
    liveLimits?.effective_zip_bytes ??
    (packageZipBytes === null
      ? null
      : packageZipBytes === -1
        ? serverCeilingBytes
        : Math.min(packageZipBytes, serverCeilingBytes));
  const maxFileBytes = liveLimits?.max_file_bytes ?? entitlements?.max_file_bytes ?? 5 * 1024 * 1024;
  const planName = liveLimits?.plan_name ?? entitlements?.plan?.name ?? 'Current';
  const formatCap = (bytes: number | null) =>
    bytes === null
      ? limitsLoading ? 'Loading…' : 'Plan Limit'
      : bytes === -1
        ? 'Unlimited'
        : bytes >= 1024 * 1024 * 1024
          ? `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
          : `${Math.round(bytes / (1024 * 1024))} MB`;

  const toggleCategory = (catId: string) => {
    setCustomCategories((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  };

  const handleFolderPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const list = e.target.files;
    if (!list || list.length === 0) return;

    const loaded: { relative_path: string; content: string }[] = [];
    const firstRel = (list[0] as File & { webkitRelativePath?: string }).webkitRelativePath || list[0].name;
    const rootFolderName = firstRel.includes('/') ? firstRel.split('/')[0] : 'Local Folder';
    setProjectLabel(rootFolderName);

    const allowedExt = /\.(php|phtml|inc|json|lock|env|example|htaccess|conf|yml|yaml|xml|sql|md|js|mjs|cjs|ts|tsx|jsx|py|html|htm|css|scss|vue|svelte)$/i;
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      const fullRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const stripped = fullRel.startsWith(`${rootFolderName}/`) ? fullRel.slice(rootFolderName.length + 1) : fullRel;
      if (!stripped) continue;
      if (stripped.startsWith('vendor/') || stripped.startsWith('node_modules/') || stripped.startsWith('.git/') || stripped.startsWith('__pycache__/')) continue;
      if (!allowedExt.test(file.name) && !file.name.startsWith('.env') && file.name !== 'artisan' && file.name !== 'requirements.txt') continue;
      if (maxFileBytes !== -1 && file.size > maxFileBytes) continue;
      const content = await file.text();
      loaded.push({ relative_path: stripped, content });
      if (loaded.length >= 5000) break;
    }

    setSelectedFiles(loaded);
  };

  const handleZipPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0] || null;
    setZipFile(file);
    if (file) {
      setProjectLabel(file.name.replace(/\.zip$/i, ''));
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setScanning(false);
    setProgressStage('');
    setErrorMsg('Scan cancelled safely by user. Unfinished scan was not recorded.');
  };

  const handleNativeDesktopPick = async (kind: 'folder' | 'zip') => {
    setErrorMsg(null);
    if (scanMode === 'custom' && customCategories.length === 0) {
      setErrorMsg('Select at least one analyzer category for Custom Scan.');
      return;
    }

    setScanning(true);
    setProgressStage(
      kind === 'folder'
        ? 'Selecting local project folder via native dialog...'
        : 'Selecting ZIP archive via native dialog...'
    );
    try {
      const res =
        kind === 'folder'
          ? await pickDesktopFolderAndScan(scanMode, customCategories)
          : await pickDesktopZipAndScan(scanMode, customCategories);
      if (!res.cancelled && res.scan) {
        onScanComplete(res.scan);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setScanning(false);
      setProgressStage('');
    }
  };

  const handleStartScan = async () => {
    setErrorMsg(null);
    if (scanMode === 'custom' && customCategories.length === 0) {
      setErrorMsg('Select at least one analyzer category for Custom Scan.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setScanning(true);
    setProgressStage('Validating paths & project structure...');

    try {
      let report: ScanReport;
      if (sourceTab === 'fixture') {
        setProgressStage('Collecting isolated fixture files & running analyzers...');
        report = await runFixtureScan(selectedFixture, scanMode, customCategories, controller.signal);
      } else if (sourceTab === 'folder') {
        if (selectedFiles.length === 0) {
          throw new Error('Select a project folder containing source or configuration files first.');
        }
        setProgressStage(`Analyzing ${selectedFiles.length} locally read file(s)...`);
        report = await runFilesScan(projectLabel, selectedFiles, scanMode, customCategories, controller.signal);
      } else if (sourceTab === 'zip') {
        if (!zipFile) {
          throw new Error('Select a .zip project archive first.');
        }
        if (packageZipBytes !== null && packageZipBytes !== -1 && zipFile.size > packageZipBytes) {
          throw new Error(`ZIP archive (${(zipFile.size / (1024 * 1024)).toFixed(1)} MB) exceeds your ${planName} plan limit of ${formatCap(packageZipBytes)}.`);
        }
        if (zipFile.size > serverCeilingBytes) {
          throw new Error(`Hosting server upload ceiling reached: this server accepts up to ${formatCap(serverCeilingBytes)} per upload (your ${planName} plan allows ${formatCap(packageZipBytes)}).`);
        }
        setProgressStage(`Streaming ${zipFile.name} (${(zipFile.size / (1024 * 1024)).toFixed(1)} MB) & validating ZIP Slip boundaries...`);
        report = await runZipStreamScan(projectLabel, zipFile, scanMode, customCategories, controller.signal);
      } else if (sourceTab === 'git') {
        if (!gitRepoUrl.trim().startsWith('https://')) {
          throw new Error('Provide a public HTTPS Git repository URL (e.g. https://github.com/owner/repo).');
        }
        setProgressStage('Downloading public Git archive safely & running multi-language analyzers...');
        report = await runGitRepoScan(
          gitRepoUrl.trim(),
          gitBranch.trim() || 'main',
          projectLabel || gitRepoUrl.trim(),
          scanMode,
          customCategories,
          controller.signal
        );
      } else {
        if (!snippetCode.trim()) {
          throw new Error('Enter PHP, Python, JS/TS, HTML, CSS, .env, or composer.json content to scan.');
        }
        setProgressStage('Running deterministic snippet analysis...');
        report = await runFilesScan(
          projectLabel || 'Code Snippet',
          [{ relative_path: snippetFilename.trim() || 'index.php', content: snippetCode }],
          scanMode,
          customCategories,
          controller.signal
        );
      }

      onScanComplete(report);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setScanning(false);
      setProgressStage('');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">New Project Scan</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Static multi-language analysis for PHP, Laravel, JavaScript/TypeScript, Python, HTML, CSS, and `.env` without execution. Secrets are redacted automatically.
        </p>
      </div>

      {/* Source Selection Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg w-fit">
          {[
            ...(fixtures.length > 0 ? [{ id: 'fixture', label: 'Test Fixtures', icon: Layers }] : []),
            { id: 'folder', label: 'Local Folder', icon: FolderOpen },
            { id: 'zip', label: 'ZIP Archive', icon: FileArchive },
            { id: 'git', label: 'Git Repository', icon: GitBranch },
            { id: 'snippet', label: 'Code Snippet', icon: Code2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = sourceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSourceTab(tab.id as SourceTab);
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {sourceTab !== 'fixture' && !desktopMode && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Project Label</label>
            <input
              type="text"
              value={projectLabel}
              onChange={(e) => setProjectLabel(e.target.value)}
              placeholder="e.g. Client Storefront App"
              className="w-full max-w-md px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        )}

        {sourceTab === 'fixture' && fixtures.length > 0 && (
          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Select Isolated Test Fixture Project (Real Files in `AJK-CodeDoctor-AI/tests/Fixtures/`)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fixtures.map((f) => {
                const selected = selectedFixture === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFixture(f.id)}
                    className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{f.label}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">{f.description}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {sourceTab === 'folder' && (
          <div className="space-y-3">
            {desktopMode ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Open a native Windows folder dialog to scan any local PHP or Laravel project directly on disk (`vendor/`, `node_modules/`, and `.git/` are skipped automatically).
                </p>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void handleNativeDesktopPick('folder')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  Browse Windows Folder &amp; Scan
                </button>
              </div>
            ) : (
              <>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Choose Project Folder (Browser excludes `vendor/`, `node_modules/`, and `.git/` automatically)
                </label>
                <input
                  type="file"
                  webkitdirectory=""
                  multiple
                  onChange={handleFolderPick}
                  className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-900 dark:file:bg-slate-800 file:text-white hover:file:bg-slate-800 cursor-pointer"
                />
                {selectedFiles.length > 0 && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                    Ready to scan {selectedFiles.length} eligible source/config file(s) from "{projectLabel}".
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {sourceTab === 'zip' && (
          <div className="space-y-3">
            {desktopMode ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Select a `.zip` project archive via native dialog (Authorized Limit: {formatCap(effectiveZipBytes)} · ZIP Slip, Symlink &amp; Bomb Protected).
                </p>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void handleNativeDesktopPick('zip')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <FileArchive className="w-4 h-4" />
                  Browse ZIP Archive &amp; Scan
                </button>
              </div>
            ) : (
              <>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Select `.zip` Archive (Plan Limit: {formatCap(packageZipBytes)}
                  {packageZipBytes !== null && (packageZipBytes === -1 || packageZipBytes > serverCeilingBytes)
                    ? ` · Server Upload Ceiling: ${formatCap(serverCeilingBytes)}`
                    : ''}{' '}
                  · ZIP Slip, Symlink &amp; Bomb Protected)
                </label>
                <input
                  type="file"
                  accept=".zip"
                  onChange={handleZipPick}
                  className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-900 dark:file:bg-slate-800 file:text-white hover:file:bg-slate-800 cursor-pointer"
                />
                {zipFile && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    Selected: {zipFile.name} ({zipFile.size >= 1024 * 1024 ? `${(zipFile.size / (1024 * 1024)).toFixed(2)} MB` : `${(zipFile.size / 1024).toFixed(1)} KB`})
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {sourceTab === 'git' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Public HTTPS Git Repository URL
                </label>
                <input
                  type="url"
                  value={gitRepoUrl}
                  onChange={(e) => setGitRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Branch
                </label>
                <input
                  type="text"
                  value={gitBranch}
                  onChange={(e) => setGitBranch(e.target.value)}
                  placeholder="main"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Downloads a shallow archive tarball of the public HTTPS repository (SSRF &amp; ZIP-slip verified) and scans PHP, JS/TS, Python, HTML, CSS, Composer, and environment files.
            </p>
          </div>
        )}

        {sourceTab === 'snippet' && (
          <div className="space-y-3">
            <div className="max-w-xs">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Virtual File Path</label>
              <input
                type="text"
                value={snippetFilename}
                onChange={(e) => setSnippetFilename(e.target.value)}
                placeholder="index.php or .env or composer.json"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Source Content</label>
              <textarea
                rows={8}
                value={snippetCode}
                onChange={(e) => setSnippetCode(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        )}

        {/* Scan Mode Selector */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">Scan Mode</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'full', label: 'Full Scan' },
                { id: 'quick', label: 'Quick Scan' },
                { id: 'php', label: 'PHP Scan' },
                { id: 'laravel', label: 'Laravel Scan' },
                { id: 'security', label: 'Security Scan' },
                { id: 'deployment', label: 'Deployment Scan' },
                { id: 'custom', label: 'Custom Scan' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setScanMode(m.id as ScanMode)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    scanMode === m.id
                      ? 'bg-blue-700 text-white border-blue-700 dark:bg-blue-600 dark:border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {scanMode === 'custom' && (
            <div className="space-y-2 pt-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">Select Analyzer Categories</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {ALL_CATEGORIES.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customCategories.includes(cat.id)}
                      onChange={() => toggleCategory(cat.id)}
                      className="rounded border-slate-300 dark:border-slate-700"
                    />
                    {cat.label}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {scanning && (
          <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs text-blue-900 dark:text-blue-200">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{progressStage || 'Executing static analyzers...'}</span>
            </div>
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3 h-3" />
              Cancel Scan
            </button>
          </div>
        )}

        {(!desktopMode || (sourceTab !== 'folder' && sourceTab !== 'zip')) && (
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={scanning}
              onClick={handleStartScan}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              {scanning ? 'Scanning...' : 'Run Static Analysis'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
