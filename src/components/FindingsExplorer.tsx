import { useEffect, useMemo, useState } from 'react';
import { Bot, Download, Loader2, Search, X } from 'lucide-react';
import { exportReportFile, requestAiAssist } from '../api';
import type { AiAssistResponse, CheckStatus, ScanFinding, ScanReport, SeverityLevel } from '../types';
import { SeverityText, StatusIndicator } from './SeverityText';

interface FindingsExplorerProps {
  title: string;
  subtitle: string;
  scan: ScanReport | null;
  categoryFilter?: string[];
  onStartNewScan: () => void;
  onOpenAccount?: () => void;
}

export function FindingsExplorer({ title, subtitle, scan, categoryFilter, onStartNewScan, onOpenAccount }: FindingsExplorerProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | CheckStatus>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | SeverityLevel>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [fileFilter, setFileFilter] = useState<string | null>(null);
  const [showFileBreakdown, setShowFileBreakdown] = useState(true);
  const [selectedFinding, setSelectedFinding] = useState<ScanFinding | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState<AiAssistResponse | null>(null);

  useEffect(() => {
    setAiResult(null);
    setAiBusy(false);
  }, [selectedFinding]);

  const handleAiAssist = async (action: 'explain_issue' | 'suggest_fix' | 'refactoring_guidance') => {
    if (!selectedFinding) return;
    setAiBusy(true);
    setAiResult(null);
    try {
      const res = await requestAiAssist({
        action,
        finding_check_id: selectedFinding.check_id,
        finding_title: selectedFinding.check_name,
        finding_description: `${selectedFinding.error_description}\n${selectedFinding.technical_explanation}`,
        finding_file_path: selectedFinding.file_path,
        finding_line: selectedFinding.line_number,
      });
      setAiResult(res);
    } catch (err: unknown) {
      setAiResult({
        ok: false,
        status_code: 500,
        error: err instanceof Error ? err.message : 'Unable to reach AI assistance service.',
      });
    } finally {
      setAiBusy(false);
    }
  };

  const scopedFindings = useMemo(() => {
    if (!scan) return [];
    return scan.findings.filter((f) => {
      if (categoryFilter && categoryFilter.length > 0 && !categoryFilter.includes(f.category)) {
        return false;
      }
      if (fileFilter && f.file_path !== fileFilter) return false;
      if (statusFilter !== 'ALL' && f.status !== statusFilter) return false;
      if (severityFilter !== 'ALL' && f.severity !== severityFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          f.check_name.toLowerCase().includes(q) ||
          f.file_path.toLowerCase().includes(q) ||
          f.error_description.toLowerCase().includes(q) ||
          f.check_id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scan, categoryFilter, fileFilter, statusFilter, severityFilter, searchQuery]);

  if (!scan) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          No active scan selected. Run a new scan or open a saved scan from Scan History to inspect findings.
        </p>
        <button
          type="button"
          onClick={onStartNewScan}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
        >
          New Scan
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span>{subtitle}</span>
            <span aria-hidden="true">·</span>
            <span>{scan.project_label}</span>
            <span aria-hidden="true">·</span>
            <span>Mode: {scan.scan_mode}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{scan.duration_ms} ms</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void exportReportFile(scan.id, 'json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => void exportReportFile(scan.id, 'csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => void exportReportFile(scan.id, 'html')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg text-white bg-blue-700 hover:bg-blue-800 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            HTML Report
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: 'Files Examined', value: scan.summary.files_examined },
          { label: 'Passed', value: scan.summary.passed_count },
          { label: 'Failed', value: scan.summary.failed_count },
          { label: 'Warnings', value: scan.summary.warning_count },
          { label: 'Critical', value: scan.summary.critical_count },
        ].map((metric) => (
          <div key={metric.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">{metric.label}</div>
            <div className="text-2xl font-display font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {/* File-by-File Security Breakdown */}
      {scan.file_breakdown && scan.file_breakdown.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                File-by-File Security Breakdown ({scan.file_breakdown.length})
              </h2>
              {fileFilter && (
                <button
                  type="button"
                  onClick={() => setFileFilter(null)}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Clear file filter ({fileFilter})
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowFileBreakdown((v) => !v)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {showFileBreakdown ? 'Hide' : 'Show'}
            </button>
          </div>
          {showFileBreakdown && (
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 px-4">File Path</th>
                    <th className="py-2 px-3">Highest</th>
                    <th className="py-2 px-3 text-right">Critical</th>
                    <th className="py-2 px-3 text-right">High</th>
                    <th className="py-2 px-3 text-right">Medium</th>
                    <th className="py-2 px-3 text-right">Low</th>
                    <th className="py-2 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 tabular-nums">
                  {scan.file_breakdown.map((fb) => (
                    <tr
                      key={fb.file_path}
                      onClick={() => setFileFilter((prev) => (prev === fb.file_path ? null : fb.file_path))}
                      className={`cursor-pointer ${fileFilter === fb.file_path ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}
                    >
                      <td className="py-2 px-4 font-mono text-slate-800 dark:text-slate-200">{fb.file_path}</td>
                      <td className="py-2 px-3"><SeverityText severity={fb.highest_severity} /></td>
                      <td className="py-2 px-3 text-right text-red-700 dark:text-red-400 font-medium">{fb.critical}</td>
                      <td className="py-2 px-3 text-right text-amber-700 dark:text-amber-400">{fb.high}</td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">{fb.medium}</td>
                      <td className="py-2 px-3 text-right text-slate-500">{fb.low}</td>
                      <td className="py-2 px-4 text-right font-semibold text-slate-900 dark:text-white">{fb.total_findings}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
          {(['ALL', 'FAIL', 'WARNING', 'PASS', 'INFO', 'SKIPPED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | SeverityLevel)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="INFO">Info</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search file or check..."
              className="pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-52"
            />
          </div>
        </div>
      </div>

      {/* Findings Table + Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className={`${selectedFinding ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
          {scopedFindings.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No findings match the current filter criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Severity</th>
                    <th className="py-2.5 px-4">Check</th>
                    <th className="py-2.5 px-4">Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {scopedFindings.map((f, idx) => {
                    const isSelected = selectedFinding === f;
                    return (
                      <tr
                        key={`${f.check_id}-${f.file_path}-${idx}`}
                        onClick={() => setSelectedFinding(f)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <StatusIndicator status={f.status} />
                        </td>
                        <td className="py-3 px-4">
                          <SeverityText severity={f.severity} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">{f.check_name}</div>
                          <div className="text-slate-500 dark:text-slate-400 truncate max-w-md mt-0.5">
                            {f.error_description}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {f.file_path}
                          {f.line_number !== null ? `:${f.line_number}` : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedFinding && (
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{selectedFinding.check_id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedFinding.scanner_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedFinding.verification_status}</span>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-1">
                  {selectedFinding.check_name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close issue detail"
                onClick={() => setSelectedFinding(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs pt-1">
              <StatusIndicator status={selectedFinding.status} />
              <SeverityText severity={selectedFinding.severity} />
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {selectedFinding.file_path}
                {selectedFinding.line_number !== null ? `:${selectedFinding.line_number}` : ''}
              </span>
            </div>

            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Finding</div>
                <p className="text-slate-800 dark:text-slate-200">{selectedFinding.error_description}</p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Technical Explanation</div>
                <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                  {selectedFinding.technical_explanation}
                </p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Suggested Remediation</div>
                <p className="text-slate-800 dark:text-slate-200 text-xs leading-relaxed">
                  {selectedFinding.suggested_fix}
                </p>
              </div>

              {/* Modular Server-Side AI Code Assistance */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Bot className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    AI Code Assistance
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Secrets redacted before request</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleAiAssist('explain_issue')}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Explain Issue
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleAiAssist('suggest_fix')}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Suggest Secure Fix
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleAiAssist('refactoring_guidance')}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Refactor Guide
                  </button>
                </div>

                {aiBusy && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Requesting authorized AI guidance...
                  </div>
                )}

                {aiResult && !aiResult.ok && (
                  <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-300 space-y-2">
                    <div>{aiResult.error || 'AI assistance unavailable.'}</div>
                    {onOpenAccount && (aiResult.status_code === 401 || aiResult.status_code === 403) && (
                      <button
                        type="button"
                        onClick={onOpenAccount}
                        className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Manage Account &amp; Subscription Plan
                      </button>
                    )}
                  </div>
                )}

                {aiResult?.ok && aiResult.response_markdown && (
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs space-y-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>
                        {aiResult.provider_name} · {aiResult.model_used}
                      </span>
                      <span className="tabular-nums">
                        {aiResult.usage?.latency_ms ?? 0} ms
                      </span>
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {aiResult.response_markdown}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
