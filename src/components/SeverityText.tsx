import { AlertOctagon, AlertTriangle, CheckCircle2, Info, MinusCircle, XCircle } from 'lucide-react';
import type { CheckStatus, SeverityLevel } from '../types';

export function StatusIndicator({ status }: { status: CheckStatus }) {
  switch (status) {
    case 'PASS':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          PASS
        </span>
      );
    case 'FAIL':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          FAIL
        </span>
      );
    case 'WARNING':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          WARNING
        </span>
      );
    case 'SKIPPED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
          <MinusCircle className="w-3.5 h-3.5 shrink-0" />
          SKIPPED
        </span>
      );
    case 'ERROR':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400 whitespace-nowrap">
          <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
          ERROR
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
          <Info className="w-3.5 h-3.5 shrink-0" />
          INFO
        </span>
      );
  }
}

export function SeverityText({ severity }: { severity: SeverityLevel }) {
  const color =
    severity === 'CRITICAL'
      ? 'text-red-700 dark:text-red-400 font-semibold'
      : severity === 'HIGH'
        ? 'text-orange-700 dark:text-orange-400 font-semibold'
        : severity === 'MEDIUM'
          ? 'text-amber-700 dark:text-amber-400 font-medium'
          : severity === 'LOW'
            ? 'text-slate-700 dark:text-slate-300'
            : 'text-slate-500 dark:text-slate-400';

  return <span className={`text-xs tracking-wide whitespace-nowrap ${color}`}>{severity}</span>;
}
