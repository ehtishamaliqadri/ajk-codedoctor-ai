import { useRef, useState } from 'react';
import { DatabaseBackup, Download, ExternalLink, Trash2, Upload } from 'lucide-react';
import { backupHistoryDatabase, exportReportFile, isDesktopRuntime, restoreHistoryDatabase } from '../api';
import type { ScanHistoryItem } from '../types';

interface HistoryViewProps {
  history: ScanHistoryItem[];
  onOpenScan: (id: string) => void;
  onDeleteScan: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onHistoryRestored: () => Promise<void>;
  onStartNewScan: () => void;
}

export function ScanHistoryView({
  history,
  onOpenScan,
  onDeleteScan,
  onClearAll,
  onHistoryRestored,
  onStartNewScan,
}: HistoryViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const desktopMode = isDesktopRuntime();

  const handleBackup = async () => {
    setBackupMsg(null);
    setBackupErr(null);
    try {
      const res = await backupHistoryDatabase();
      if (res.ok) {
        setBackupMsg('Scan history SQLite database backed up safely.');
      }
    } catch (err: unknown) {
      setBackupErr(err instanceof Error ? err.message : 'Failed to back up history database.');
    }
  };

  const handleRestoreClick = async () => {
    setBackupMsg(null);
    setBackupErr(null);
    if (desktopMode) {
      try {
        const res = await restoreHistoryDatabase();
        if (res.ok && !res.canceled) {
          await onHistoryRestored();
          setBackupMsg(`Restored ${res.restoredCount ?? 0} scan record(s) from backup.`);
        }
      } catch (err: unknown) {
        setBackupErr(err instanceof Error ? err.message : 'Failed to restore history database.');
      }
    } else {
      restoreInputRef.current?.click();
    }
  };

  const handleWebRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupMsg(null);
    setBackupErr(null);
    try {
      const res = await restoreHistoryDatabase(file);
      if (res.ok) {
        await onHistoryRestored();
        setBackupMsg(`Restored ${res.restoredCount ?? 0} scan record(s) from backup.`);
      }
    } catch (err: unknown) {
      setBackupErr(err instanceof Error ? err.message : 'Invalid SQLite backup file.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Scan History</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Persisted in local SQLite (`codedoctor.sqlite`). Source files and secret values are never stored.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleBackup()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <DatabaseBackup className="w-3.5 h-3.5" />
            Backup DB
          </button>
          <button
            type="button"
            onClick={() => void handleRestoreClick()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore DB
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".sqlite,.db"
            onChange={(e) => void handleWebRestoreFile(e)}
            className="hidden"
          />
          {history.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap"
            >
              Clear All History
            </button>
          )}
        </div>
        {confirmClear && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-red-700 dark:text-red-400 font-medium">Confirm delete all records?</span>
            <button
              type="button"
              onClick={async () => {
                await onClearAll();
                setConfirmClear(false);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
            >
              Delete All
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {backupMsg && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {backupMsg}
        </div>
      )}
      {backupErr && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {backupErr}
        </div>
      )}

      {history.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">No scans have been recorded in SQLite yet.</p>
          <button
            type="button"
            onClick={onStartNewScan}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Run First Scan
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Project</th>
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4 text-right">Files</th>
                  <th className="py-2.5 px-4 text-right">Passed</th>
                  <th className="py-2.5 px-4 text-right">Failed</th>
                  <th className="py-2.5 px-4 text-right">Warnings</th>
                  <th className="py-2.5 px-4 text-right">Critical</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {history.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{row.project_label}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{row.scan_mode}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{row.summary.files_examined}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{row.summary.passed_count}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-red-700 dark:text-red-400">{row.summary.failed_count}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-amber-700 dark:text-amber-400">{row.summary.warning_count}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-red-700 dark:text-red-400">{row.summary.critical_count}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenScan(row.id)}
                          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete scan ${row.project_label}`}
                          onClick={() => onDeleteScan(row.id)}
                          className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReportsExportView({ history, onOpenScan }: { history: ScanHistoryItem[]; onOpenScan: (id: string) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Reports &amp; Exports</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Download diagnostic reports in HTML, JSON, or CSV format. Secret values are redacted automatically.
        </p>
      </div>

      {history.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
          Complete a scan first to generate downloadable HTML, JSON, and CSV reports.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {history.map((item) => (
            <div key={item.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenScan(item.id)}
                    className="font-display font-semibold text-base text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 text-left cursor-pointer"
                  >
                    {item.project_label}
                  </button>
                  <span className="text-xs font-mono text-slate-500">{item.scan_mode}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  <span>{item.summary.files_examined} files</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.summary.failed_count} failed</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.summary.warning_count} warnings</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(item.created_at).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => void exportReportFile(item.id, 'html')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  HTML
                </button>
                <button
                  type="button"
                  onClick={() => void exportReportFile(item.id, 'json')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => void exportReportFile(item.id, 'csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
